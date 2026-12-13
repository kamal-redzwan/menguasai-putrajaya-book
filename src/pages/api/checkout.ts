import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { getOrderableBook } from '../../lib/catalog';

declare const __BUILD_CHIP_SECRET_KEY__: string | undefined;
declare const __BUILD_CHIP_BRAND_ID__: string | undefined;

export const prerender = false;

/** A Book read from EmDash: its title and the price for the reader's zone, in RM. */
type PricedBook = { title: string; priceRM: number; regionLabel: string };

/**
 * The hand-built Book Page for Siapa Akan Menguasai Putrajaya? sends no Book slug, so its prices live here on the
 * server, matching the ones OrderSection shows, and nothing the browser sends can change them.
 */
function defaultBook(borneo: boolean): PricedBook {
  return {
    title: 'Siapa Akan Menguasai Putrajaya?',
    priceRM: borneo ? 70 : 56,
    regionLabel: borneo ? 'Sabah & Sarawak' : 'Semenanjung Malaysia',
  };
}

/** A redirect the browser asked for, kept only when it points back at this site. */
function sameOriginUrl(value: unknown, origin: string): string | undefined {
  if (typeof value !== 'string' || !value) return undefined;
  try {
    const url = new URL(value, origin);
    return url.origin === origin ? url.toString() : undefined;
  } catch {
    return undefined;
  }
}

/**
 * Builds the CHIP purchase from an allowlist. The product line, price, total and callback are set here; from the
 * browser only the buyer's details, the quantity (1 to 10) and same-site redirects are kept.
 */
function buildChipPayload(
  body: Record<string, any>,
  brandId: string,
  origin: string,
  pricedBook: PricedBook
): Record<string, any> {
  const rawClient = (body.client || {}) as Record<string, any>;
  const rawPurchase = (body.purchase || {}) as Record<string, any>;
  const rawProducts = Array.isArray(rawPurchase.products) ? rawPurchase.products : [];

  const str = (v: unknown, max: number) => String(v ?? '').trim().slice(0, max);
  const fullName = str(rawClient.full_name || rawClient.name || body.full_name, 128);
  const email = str(rawClient.email || body.email, 254);
  const phone = str(rawClient.phone || rawClient.phone_number || body.phone, 32);
  const cleanAddress = str(
    rawClient.shipping_street_address ||
      rawClient.street_address ||
      rawClient.shipping_address ||
      body.shipping_address,
    2000
  ).replace(/\s+/g, ' ');
  const shortAddress = cleanAddress.slice(0, 128);

  const requested = Math.round(Number(rawProducts[0]?.quantity || 1));
  const quantity = Number.isFinite(requested) ? Math.min(10, Math.max(1, requested)) : 1;
  const unitPriceSen = Math.round(pricedBook.priceRM * 100);
  const totalRM = ((unitPriceSen * quantity) / 100).toFixed(2);
  const productName = `${pricedBook.title} (${pricedBook.regionLabel})`;

  const client: Record<string, any> = { email, full_name: fullName, phone };
  if (shortAddress) {
    client.street_address = shortAddress;
    client.shipping_street_address = shortAddress;
  }

  const notes = `Nama: ${fullName} | Tel: ${phone} | E-mel: ${email} | Zon: ${pricedBook.regionLabel} | Kuantiti: ${quantity} naskhah | Jumlah: RM${totalRM} | Alamat: ${cleanAddress}`;

  const payload: Record<string, any> = {
    brand_id: brandId,
    client,
    purchase: {
      currency: 'MYR',
      products: [{ name: productName, price: unitPriceSen, quantity }],
      notes: notes.slice(0, 10000),
    },
    success_callback: `${origin}/api/webhook`,
  };
  const successRedirect = sameOriginUrl(body.success_redirect, origin);
  const failureRedirect = sameOriginUrl(body.failure_redirect, origin);
  if (successRedirect) payload.success_redirect = successRedirect;
  if (failureRedirect) payload.failure_redirect = failureRedirect;

  // reference is left unset so CHIP uses reference_generated (e.g. CH15) as the Receipt Invoice number
  return payload;
}

export const GET: APIRoute = async () => {
  return new Response(
    JSON.stringify({
      service: 'CHIP Collect Checkout Endpoint',
      status: 'sedia',
      message: 'Gunakan kaedah POST untuk mencipta transaksi pembelian buku.',
    }),
    { status: 200, headers: { 'Content-Type': 'application/json' } }
  );
};

export const POST: APIRoute = async ({ request }) => {
  try {
    const body = (await request.json()) as Record<string, any>;

    const borneo = body.region === 'borneo';
    let pricedBook = defaultBook(borneo);
    if (typeof body.book === 'string' && body.book) {
      const book = await getOrderableBook(body.book);
      if (!book) {
        return new Response(
          JSON.stringify({ message: 'Buku ini tidak boleh ditempah buat masa ini' }),
          { status: 400, headers: { 'Content-Type': 'application/json' } }
        );
      }
      pricedBook = {
        title: book.title,
        priceRM: borneo ? book.priceSabahSarawak : book.priceSemenanjung,
        regionLabel: borneo ? 'Sabah & Sarawak' : 'Semenanjung Malaysia',
      };
    }

    const runtimeEnv = (env || {}) as Record<string, any>;

    const secretKey = (
      (runtimeEnv.CHIP_SECRET_KEY as string) ||
      (typeof __BUILD_CHIP_SECRET_KEY__ !== 'undefined' ? __BUILD_CHIP_SECRET_KEY__ : '') ||
      ''
    ).trim();

    const brandId = (
      (runtimeEnv.CHIP_BRAND_ID as string) ||
      (typeof __BUILD_CHIP_BRAND_ID__ !== 'undefined' ? __BUILD_CHIP_BRAND_ID__ : '') ||
      'db3280df-c2eb-48e5-bdcb-b757e269de69'
    ).trim();

    if (!secretKey || !brandId || brandId === 'CHIP_BRAND_ID_ANDA') {
      return new Response(
        JSON.stringify({
          status: 'konfigurasi_diperlukan',
          message:
            'Makluman Konfigurasi CHIP Collect: Sila tetapkan pemboleh ubah persekitaran CHIP_SECRET_KEY dan CHIP_BRAND_ID untuk mengaktifkan pengalihan pembayaran sebenar CHIP Collect.',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }

    const origin = new URL(request.url).origin;
    const enrichedPayload = buildChipPayload(body, brandId, origin, pricedBook);

    const chipResponse = await fetch('https://gate.chip-in.asia/api/v1/purchases/', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${secretKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(enrichedPayload),
    });

    const data = (await chipResponse.json()) as Record<string, any>;

    if (!chipResponse.ok) {
      return new Response(
        JSON.stringify({
          message: 'Gagal mencipta transaksi pada pelayan CHIP Collect.',
          details: data,
        }),
        { status: chipResponse.status, headers: { 'Content-Type': 'application/json' } }
      );
    }

    return new Response(JSON.stringify(data), {
      status: 200,
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error: any) {
    console.error('[Checkout API Error]:', error);
    return new Response(
      JSON.stringify({
        message: `Ralat pelayan semasa memproses permintaan pembayaran. Butiran: ${error.message || 'Ralat tidak diketahui'}`,
      }),
      { status: 500, headers: { 'Content-Type': 'application/json' } }
    );
  }
};
