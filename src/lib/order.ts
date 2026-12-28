// What a valid Order looks like. The form checks it as the reader types, and /api/checkout checks it again.
import { lookupPostcode } from "./postcode";

export const MAX_QUANTITY = 10;

export interface OrderInput {
  quantity: number;
  postcode: string;
  address: string;
  name: string;
  phone: string;
  email: string;
}

export type OrderField = keyof OrderInput;

/** "012-345 6789" and "+60 12 345 6789" both become "+60123456789"; anything that isn't a Malaysian number is null. */
export function normalisePhone(value: string): string | null {
  const digits = value.replace(/[\s()+.-]/g, "").replace(/^60/, "0");
  return /^0(1\d{8,9}|[3-9]\d{7,8})$/.test(digits) ? `+6${digits}` : null;
}

// In the order the fields stand on the form
const CHECKS: Record<OrderField, (input: OrderInput) => string | undefined> = {
  address: ({ address }) =>
    address.trim().length >= 12 && /\s/.test(address.trim())
      ? undefined
      : "Tulis alamat penuh: nombor rumah, jalan dan bandar.",
  postcode: ({ postcode }) =>
    !/^\d{5}$/.test(postcode)
      ? "Tulis poskod 5 angka, contohnya 68000."
      : lookupPostcode(postcode)
        ? undefined
        : "Poskod ini tidak dijumpai. Semak semula angkanya.",
  name: ({ name }) => (name.trim().length >= 2 ? undefined : "Tulis nama penerima buku."),
  phone: ({ phone }) => (normalisePhone(phone) ? undefined : "Semak nombor telefon, contohnya 012-345 6789."),
  email: ({ email }) =>
    email.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@.]{2,}$/.test(email.trim())
      ? undefined
      : "Semak alamat e-mel, contohnya nama@gmail.com.",
  quantity: ({ quantity }) =>
    Number.isInteger(quantity) && quantity >= 1 && quantity <= MAX_QUANTITY
      ? undefined
      : `Pilih antara 1 hingga ${MAX_QUANTITY} naskhah.`,
};

export const ORDER_FIELDS = Object.keys(CHECKS) as OrderField[];

export const checkField = (field: OrderField, input: OrderInput): string | undefined => CHECKS[field](input);

export function checkOrder(input: OrderInput): Partial<Record<OrderField, string>> {
  const errors: Partial<Record<OrderField, string>> = {};
  for (const field of ORDER_FIELDS) {
    const message = checkField(field, input);
    if (message) errors[field] = message;
  }
  return errors;
}
