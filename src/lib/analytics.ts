// Google Analytics events, sent from the browser. They carry the Book, zone, quantity, total and CHIP's purchase ID,
// never the buyer's details. A failure here must not stop an order, so every function swallows its errors.
import { forgetOrder } from "./saved-order";

export interface TrackedOrder {
  transactionId: string;
  bookId: string;
  bookTitle: string;
  zone: string;
  price: number;
  quantity: number;
}

export type BookEvent = "view_item" | "preview_open" | "preview_finish" | "preview_order_click";

type Gtag = (command: "event", name: string, params: Record<string, unknown>) => void;

const KEY = "pending-order";
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

const gtag: Gtag = (...args) =>
  // absent on preview builds, which don't load Google Analytics
  (window as unknown as { gtag?: Gtag }).gtag?.(...args);

const send = (name: string, order: TrackedOrder, extra: Record<string, unknown> = {}): void =>
  gtag("event", name, {
    currency: "MYR",
    value: order.price * order.quantity,
    items: [
      {
        item_id: order.bookId,
        item_name: order.bookTitle,
        item_variant: order.zone,
        price: order.price,
        quantity: order.quantity,
      },
    ],
    ...extra,
  });

/** What a reader does with a Book before ordering it. */
export function trackBook(name: BookEvent, book: { slug: string; title: string; price: number }): void {
  try {
    gtag("event", name, {
      currency: "MYR",
      value: book.price,
      items: [{ item_id: book.slug, item_name: book.title, price: book.price, quantity: 1 }],
    });
  } catch (error) {
    console.error(`[analytics] could not record ${name}`, error);
  }
}

/** CHIP's payment page is ready: record the checkout, and keep the order for when the buyer returns. */
export function trackCheckout(order: TrackedOrder): void {
  try {
    // localStorage, because a bank app can bring the buyer back in a new tab
    localStorage.setItem(KEY, JSON.stringify({ ...order, savedAt: Date.now() }));
    send("begin_checkout", order);
  } catch (error) {
    console.error("[analytics] could not record the checkout", error);
  }
}

/** CHIP sent the buyer to the order-received page. The saved order is removed, so a reload doesn't count twice. */
export function trackPurchase(): void {
  forgetOrder();
  try {
    const saved = localStorage.getItem(KEY);
    if (!saved) return;
    localStorage.removeItem(KEY);
    const { savedAt, ...order } = JSON.parse(saved) as TrackedOrder & { savedAt: number };
    if (Date.now() - savedAt > MAX_AGE_MS) return;
    send("purchase", order, { transaction_id: order.transactionId });
  } catch (error) {
    console.error("[analytics] could not record the purchase", error);
  }
}
