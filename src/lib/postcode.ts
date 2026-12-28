// Malaysian postcodes: the state a parcel goes to, and with it the price zone. Used in the browser to show the price
// and again on the server to set it, so both always agree.
export type Zone = "semenanjung" | "borneo";

export const ZONE_LABEL: Record<Zone, string> = { semenanjung: "Semenanjung", borneo: "Sabah & Sarawak" };

/** First two digits, inclusive ranges. Pos Malaysia leaves the gaps unused. */
const STATES: Array<[from: number, to: number, state: string]> = [
  [1, 2, "Perlis"],
  [5, 9, "Kedah"],
  [10, 14, "Pulau Pinang"],
  [15, 18, "Kelantan"],
  [20, 24, "Terengganu"],
  [25, 28, "Pahang"],
  [30, 36, "Perak"],
  [39, 39, "Pahang"],
  [40, 48, "Selangor"],
  [49, 49, "Pahang"],
  [50, 60, "Kuala Lumpur"],
  [62, 62, "Putrajaya"],
  [63, 64, "Selangor"],
  [68, 68, "Selangor"],
  [69, 69, "Pahang"],
  [70, 73, "Negeri Sembilan"],
  [75, 78, "Melaka"],
  [79, 86, "Johor"],
  [87, 87, "Labuan"],
  [88, 91, "Sabah"],
  [93, 98, "Sarawak"],
];

/** The state and price zone for a postcode, or null when no such postcode exists. */
export function lookupPostcode(postcode: string): { state: string; zone: Zone } | null {
  if (!/^\d{5}$/.test(postcode)) return null;
  const prefix = Number(postcode.slice(0, 2));
  const match = STATES.find(([from, to]) => prefix >= from && prefix <= to);
  return match ? { state: match[2], zone: prefix >= 87 ? "borneo" : "semenanjung" } : null;
}
