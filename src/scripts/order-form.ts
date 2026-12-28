import { trackCheckout } from "../lib/analytics";
import { amount, rm } from "../lib/format";
import { checkField, checkOrder, MAX_QUANTITY, ORDER_FIELDS, type OrderField, type OrderInput } from "../lib/order";
import { lookupPostcode, ZONE_LABEL } from "../lib/postcode";
import { forgetOrder, readOrder, saveOrder } from "../lib/saved-order";

const form = document.querySelector<HTMLFormElement>("#borang");
if (form) setUp(form);

function setUp(form: HTMLFormElement) {
  const field = (name: OrderField) => form.elements.namedItem(name) as HTMLInputElement | HTMLTextAreaElement;
  const zone = form.querySelector<HTMLElement>("#zone")!;
  const zoneHelp = zone.textContent!;
  const total = form.querySelector<HTMLElement>("[data-total]")!;
  const sumNote = form.querySelector<HTMLElement>("[data-sum-note]")!;
  const status = form.querySelector<HTMLElement>("#status")!;
  const kept = form.querySelector<HTMLElement>("[data-kept]")!;
  const submit = form.querySelector<HTMLButtonElement>('button[type="submit"]')!;
  const steppers = form.querySelectorAll<HTMLButtonElement>("[data-step]");
  /** fields the reader has finished with once, and so may be corrected as they type */
  const visited = new Set<OrderField>();

  const values = (): OrderInput => ({
    quantity: Number(field("quantity").value),
    postcode: field("postcode").value.trim(),
    address: field("address").value.replace(/\s+/g, " ").trim(),
    name: field("name").value.trim(),
    phone: field("phone").value.trim(),
    email: field("email").value.trim(),
  });

  const say = (text: string, bad = false) => {
    status.textContent = text;
    status.toggleAttribute("data-bad", bad);
  };

  const unitPrice = () => {
    const place = lookupPostcode(values().postcode);
    return Number(place?.zone === "borneo" ? form.dataset.borneo : form.dataset.semenanjung);
  };

  function mark(name: OrderField, message?: string) {
    const input = field(name);
    const error = form.querySelector<HTMLElement>(`#${name}-err`)!;
    if (message) input.setAttribute("aria-invalid", "true");
    else input.removeAttribute("aria-invalid");
    error.textContent = message ?? "";
    error.hidden = !message;
  }

  function update() {
    const { quantity, postcode } = values();
    const copies = Number.isInteger(quantity) ? Math.min(MAX_QUANTITY, Math.max(1, quantity)) : 1;
    const place = lookupPostcode(postcode);
    const unit = unitPrice();
    if (place) {
      const where = document.createElement("strong");
      where.textContent = place.state;
      zone.replaceChildren(where, `: ${rm(unit)} senaskhah, harga ${ZONE_LABEL[place.zone]}. Pos termasuk.`);
    } else zone.textContent = zoneHelp;
    total.textContent = amount(unit * copies);
    sumNote.textContent = copies > 1 ? `${copies} naskhah, pos termasuk` : "Jumlah, pos termasuk";
    steppers.forEach((button) => {
      button.disabled = button.dataset.step === "1" ? copies >= MAX_QUANTITY : copies <= 1;
    });
  }

  steppers.forEach((button) =>
    button.addEventListener("click", () => {
      const input = field("quantity");
      const next = (Number.parseInt(input.value, 10) || 1) + Number(button.dataset.step);
      input.value = String(Math.min(MAX_QUANTITY, Math.max(1, next)));
      mark("quantity");
      update();
    }),
  );

  for (const name of ORDER_FIELDS) {
    const input = field(name);
    input.addEventListener("input", () => {
      if (name === "postcode") {
        input.value = input.value.replace(/\D/g, "").slice(0, 5);
        // five digits is a finished postcode, so say at once if it doesn't exist
        if (input.value.length === 5) visited.add(name);
      }
      if (visited.has(name)) mark(name, checkField(name, values()));
      update();
      recount();
    });
    input.addEventListener("blur", () => {
      if (!input.value) return;
      visited.add(name);
      mark(name, checkField(name, values()));
    });
  }

  const count = (n: number) => (n === 1 ? "Satu ruangan perlu dibetulkan." : `${n} ruangan perlu dibetulkan.`);
  /** true while the message above the button is counting mistakes */
  let counting = false;

  /** Keeps that count honest as the reader puts things right. */
  function recount() {
    if (!counting) return;
    const left = Object.keys(checkOrder(values())).length;
    counting = left > 0;
    say(left > 0 ? count(left) : "", left > 0);
  }

  function showErrors(errors: Partial<Record<OrderField, string>>): boolean {
    const wrong = ORDER_FIELDS.filter((name) => errors[name]);
    for (const name of ORDER_FIELDS) {
      visited.add(name);
      mark(name, errors[name]);
    }
    if (wrong.length === 0) return false;
    say(count(wrong.length), true);
    counting = true;
    // in the order they stand on the page, which is the order ORDER_FIELDS lists them
    field(wrong[0]).focus();
    return true;
  }

  function busy(on: boolean) {
    submit.disabled = on;
    submit.setAttribute("aria-busy", String(on));
  }

  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    if (submit.disabled) return;
    const order = values();
    if (showErrors(checkOrder(order))) return;
    const { zone: zoneId } = lookupPostcode(order.postcode)!;
    const price = unitPrice();
    saveOrder({ ...order, quantity: String(order.quantity) });
    kept.hidden = false;
    busy(true);
    counting = false;
    say("Membuka halaman bayaran");
    try {
      const response = await fetch(form.action, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...order, book: form.dataset.book, page: location.pathname.replace(/\/$/, "") }),
        signal: AbortSignal.timeout(30_000),
      });
      const result = (await response.json().catch(() => ({}))) as {
        id?: string;
        checkout_url?: string;
        message?: string;
        errors?: Partial<Record<OrderField, string>>;
      };
      if (response.ok && result.checkout_url) {
        trackCheckout({
          transactionId: result.id ?? "",
          bookId: form.dataset.book!,
          bookTitle: form.dataset.title!,
          zone: ZONE_LABEL[zoneId],
          price,
          quantity: order.quantity,
        });
        location.href = result.checkout_url;
        // stays busy while the payment page loads; coming back with the Back button frees it, see pageshow
        return;
      }
      if (!(result.errors && showErrors(result.errors))) {
        say(`${result.message ?? "Halaman bayaran tidak dapat dibuka."} Tiada bayaran dibuat, dan butiran anda masih di sini.`, true);
      }
    } catch {
      say("Sambungan terputus. Tiada bayaran dibuat, dan butiran anda masih di sini. Cuba sekali lagi.", true);
    }
    busy(false);
  });

  form.querySelector("[data-forget]")!.addEventListener("click", () => {
    forgetOrder();
    form.reset();
    kept.hidden = true;
    for (const name of ORDER_FIELDS) mark(name);
    visited.clear();
    say("Butiran dipadam.");
    update();
    field("postcode").focus();
  });

  // Back from the payment page: the browser may restore this page exactly as it was left
  addEventListener("pageshow", (event) => {
    if (!event.persisted) return;
    busy(false);
    say("");
  });

  const saved = readOrder();
  if (saved) {
    for (const name of ORDER_FIELDS) if (saved[name]) field(name).value = saved[name];
    kept.hidden = false;
  }
  update();

  const url = new URL(location.href);
  if (url.searchParams.get("status") === "gagal") {
    say(`Bayaran tidak selesai.${saved ? " Butiran anda masih di sini, jadi cuba sekali lagi." : " Cuba sekali lagi."}`, true);
    // so a reload or a shared link doesn't repeat the message
    url.searchParams.delete("status");
    history.replaceState(history.state, "", url);
  }
}
