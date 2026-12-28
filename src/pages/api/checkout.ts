import type { APIRoute } from 'astro';
import { env } from 'cloudflare:workers';
import { canOrder, getBook, type Book } from '../../lib/catalog';
import { checkOrder, normalisePhone, type OrderInput } from '../../lib/order';
import { lookupPostcode, ZONE_LABEL } from '../../lib/postcode';

declare const __BUILD_CHIP_SECRET_KEY__: string | undefined;
declare const __BUILD_CHIP_BRAND_ID__: string | undefined;

export const prerender = false;

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

/** Only the fields the form sends, each trimmed and cut to a safe length. */
function readOrder(body: Record<string, unknown>): OrderInput {
  const text = (value: unknown, max: number) =>
    (typeof value === 'string' ? value : '').replace(/\s+/g, ' ').trim().slice(0, max);
  return {
    quantity: Number(body.quantity),
    postcode: text(body.postcode, 5),
    address: text(body.address, 500),
    name: text(body.name, 128),
    phone: text(body.phone, 32),
    email: text(body.email, 254),
  };
}

/**
 * The CHIP purchase. The price comes from the Book in EmDash and the zone from the postcode; the browser sends
 * neither, so a reader can't change what is charged.
 */
function buildPurchase(order: OrderInput, book: Book, page: string, brandId: string, origin: string) {
  const { state, zone } = lookupPostcode(order.postcode)!;
  const phone = normalisePhone(order.phone)!;
  const unitSen = Math.round((zone === 'borneo' ? book.priceSabahSarawak : book.priceSemenanjung) * 100);
  const totalRM = ((unitSen * order.quantity) / 100).toFixed(2);
  const address = `${order.address}, ${order.postcode} ${state}`;
  // CHIP cuts a street address at 128 characters; the notes carry all of it
  const street = order.address.slice(0, 128);

  return {
    brand_id: brandId,
    client: {
      email: order.email,
      full_name: order.name,
      phone,
      street_address: street,
      zip_code: order.postcode,
      state,
      country: 'MY',
      shipping_street_address: street,
      shipping_zip_code: order.postcode,
      shipping_state: state,
      shipping_country: 'MY',
    },
    purchase: {
      currency: 'MYR',
      products: [{ name: `${book.title} (${ZONE_LABEL[zone]})`, price: unitSen, quantity: order.quantity }],
      notes: `Nama: ${order.name} | Tel: ${phone} | E-mel: ${order.email} | Zon: ${ZONE_LABEL[zone]} | Kuantiti: ${order.quantity} naskhah | Jumlah: RM${totalRM} | Alamat: ${address}`,
    },
    success_callback: `${origin}/api/webhook`,
    success_redirect: `${origin}/berjaya?buku=${encodeURIComponent(book.slug)}`,
    failure_redirect: `${origin}${page}?status=gagal#tempah`,
    // reference is left unset so CHIP uses reference_generated (e.g. CH15) as the Receipt Invoice number
  };
}

export const GET: APIRoute = async () =>
  json({
    service: 'CHIP Collect Checkout Endpoint',
    status: 'sedia',
    message: 'Gunakan kaedah POST untuk mencipta transaksi pembelian buku.',
  });

export const POST: APIRoute = async ({ request }) => {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return json({ message: 'Borang tidak dapat dibaca. Muat semula halaman dan cuba sekali lagi.' }, 400);
  }

  if (typeof body?.book !== 'string' || !body.book || typeof body.postcode !== 'string') {
    // a page left open since before the form changed
    return json({ message: 'Halaman ini sudah lama dibuka. Muat semula halaman dan cuba sekali lagi.' }, 400);
  }

  const order = readOrder(body);
  const errors = checkOrder(order);
  if (Object.keys(errors).length > 0) {
    return json({ message: 'Ada ruangan yang perlu dibetulkan.', errors }, 400);
  }

  try {
    const book = await getBook(body.book);
    if (!book || !canOrder(book)) {
      return json({ message: 'Buku ini tidak boleh ditempah buat masa ini.' }, 400);
    }

    const runtimeEnv = (env || {}) as unknown as Record<string, string | undefined>;
    const secretKey = (
      runtimeEnv.CHIP_SECRET_KEY ||
      (typeof __BUILD_CHIP_SECRET_KEY__ !== 'undefined' ? __BUILD_CHIP_SECRET_KEY__ : '') ||
      ''
    ).trim();
    const brandId = (
      runtimeEnv.CHIP_BRAND_ID ||
      (typeof __BUILD_CHIP_BRAND_ID__ !== 'undefined' ? __BUILD_CHIP_BRAND_ID__ : '') ||
      'db3280df-c2eb-48e5-bdcb-b757e269de69'
    ).trim();

    if (!secretKey) {
      console.error('[Checkout] CHIP_SECRET_KEY tidak ditetapkan; bayaran tidak boleh dibuka.');
      return json({ message: 'Halaman bayaran belum tersedia. Hubungi kami di WhatsApp untuk menempah.' }, 503);
    }

    // CHIP_API_BASE is set only in local tests, to answer from a stand-in instead of CHIP
    const chip = (runtimeEnv.CHIP_API_BASE || 'https://gate.chip-in.asia/api/v1').replace(/\/+$/, '');
    const origin = new URL(request.url).origin;
    // where an unfinished payment returns to: only a path shaped like a Book Page, never another site
    const page = typeof body.page === 'string' && /^\/[a-z0-9-]+\/[a-z0-9-]+$/.test(body.page) ? body.page : '/';
    const response = await fetch(`${chip}/purchases/`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${secretKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(buildPurchase(order, book, page, brandId, origin)),
      signal: AbortSignal.timeout(20_000),
    });
    const purchase = (await response.json().catch(() => ({}))) as { id?: string; checkout_url?: string };
    if (!response.ok || !purchase.checkout_url) {
      console.error('[Checkout] CHIP refused the purchase', response.status);
      return json({ message: 'Halaman bayaran tidak dapat dibuka.' }, 502);
    }
    return json({ id: purchase.id, checkout_url: purchase.checkout_url });
  } catch (error) {
    console.error('[Checkout API Error]:', error);
    return json({ message: 'Halaman bayaran tidak dapat dibuka.' }, 500);
  }
};
