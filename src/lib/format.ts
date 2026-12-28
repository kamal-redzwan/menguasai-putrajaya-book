/** "56", or "56.50" when there are sen. */
export const amount = (value: number): string => (Number.isInteger(value) ? String(value) : value.toFixed(2));

/** "RM56" */
export const rm = (value: number): string => `RM${amount(value)}`;

export const WHATSAPP = "https://wa.me/60108725969";

export const whatsapp = (message: string): string => `${WHATSAPP}?text=${encodeURIComponent(message)}`;
