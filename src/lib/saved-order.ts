// What a reader typed in the order form, kept on their own device from the moment they go to pay until the payment
// succeeds, or for 24 hours. It is never sent anywhere from here.
const KEY = "order-details";
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

export type SavedOrder = Record<string, string>;

export function saveOrder(details: SavedOrder): void {
  try {
    // localStorage, because a bank app can bring the buyer back in a new tab
    localStorage.setItem(KEY, JSON.stringify({ savedAt: Date.now(), details }));
  } catch {
    // private browsing can refuse storage; the order goes ahead without a saved copy
  }
}

export function readOrder(): SavedOrder | null {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) ?? "null") as { savedAt: number; details: SavedOrder } | null;
    if (saved && Date.now() - saved.savedAt < MAX_AGE_MS) return saved.details;
    localStorage.removeItem(KEY);
  } catch {
    // unreadable or refused: start with an empty form
  }
  return null;
}

export function forgetOrder(): void {
  try {
    localStorage.removeItem(KEY);
  } catch {
    // nothing was stored
  }
}
