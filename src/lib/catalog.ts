// The storefront's view of EmDash: the Categories as the owner names and orders them in the admin, which of them
// have a Book a reader can order, and the Books on a Category's shelf.
import { getEmDashCollection, getEmDashEntry, getTaxonomyTerms } from "emdash";

export interface Category {
  slug: string;
  label: string;
}

/** Used only when EmDash cannot be read; the live names, slugs and order come from the admin's Categories. */
const FALLBACK_CATEGORIES: Category[] = [
  { slug: "umum-politik", label: "Umum Politik" },
  { slug: "umum-motivasi", label: "Umum Motivasi" },
  { slug: "novel-remaja", label: "Novel Remaja" },
  { slug: "kanak-kanak", label: "Novel Kanak-kanak" },
  { slug: "tokoh-tokoh", label: "Tokoh-tokoh" },
  { slug: "ilmiah", label: "Ilmiah" },
];

/** The Categories as the admin lists them (its sort order, then name). */
export async function getCategories(): Promise<Category[]> {
  try {
    const terms = await getTaxonomyTerms("category", { includeCounts: false });
    if (terms.length > 0) return terms.map((t) => ({ slug: t.slug, label: t.label }));
  } catch (error) {
    console.error("[catalog] could not read the Categories", error);
  }
  return FALLBACK_CATEGORIES;
}

/** Availability values that let a reader place an Order. */
const ORDERABLE = new Set(["Pre-order", "On sale"]);

export const isOrderable = (availability: string): boolean => ORDERABLE.has(availability);

/** Availability as readers see it, in Malay. */
export const AVAILABILITY_LABEL: Record<string, string> = { "Pre-order": "Pra-tempahan", "On sale": "Dijual", "Akan datang": "Akan datang" };

/** Placeholder Books show on every build except the production branch (Q9: never on the live site). */
declare const __BUILD_BRANCH__: string;
export const IS_PRODUCTION_BUILD = ["master", "main"].includes(__BUILD_BRANCH__);
export const SHOW_PLACEHOLDERS = !IS_PRODUCTION_BUILD;

/** The colours a Book's card and page are set in. The owner picks one in the admin; blank follows the Category. */
export type Mood = "political" | "romantic" | "motivation" | "children" | "biography" | "academic" | "neutral";

const MOODS: Record<string, Mood> = {
  Political: "political",
  Romantic: "romantic",
  Motivation: "motivation",
  Children: "children",
  Biography: "biography",
  Academic: "academic",
};

const CATEGORY_MOOD: Record<string, Mood> = {
  "umum-politik": "political",
  "umum-motivasi": "motivation",
  "novel-remaja": "romantic",
  "kanak-kanak": "children",
  "tokoh-tokoh": "biography",
  ilmiah: "academic",
};

export const categoryMood = (slug: string): Mood => CATEGORY_MOOD[slug] ?? "neutral";

export interface Picture {
  /** the file as uploaded */
  src: string;
  /** EmDash's storage key, for resized copies; absent for pictures that ship with the code */
  key?: string;
  alt: string;
  width?: number;
  height?: number;
}

export interface SamplePage {
  src: string;
  width: number;
  height: number;
  /** what the page says, when the owner supplied it */
  text: string;
}

export interface Book {
  slug: string;
  title: string;
  author: string;
  availability: string;
  featured: boolean;
  priceSemenanjung: number;
  priceSabahSarawak: number;
  cover?: Picture;
  isbn: string;
  pages?: number;
  synopsis: string;
  hook: string;
  mood: Mood;
  samplePages: SamplePage[];
  sections: Array<{ heading: string; body: string[]; image?: Picture }>;
  category: Category;
  href: string;
}

export interface Shelf extends Category {
  books: Book[];
}

type MediaValue = { alt?: string; width?: number; height?: number; meta?: { storageKey?: string } };
type Entry = { id: string; data: Record<string, unknown> & { terms?: Record<string, Array<{ slug: string }>> } };

const text = (value: unknown): string => String(value ?? "").trim();
const rows = (value: unknown): Array<Record<string, unknown>> => (Array.isArray(value) ? value : []);

function toPicture(value: unknown, alt = ""): Picture | undefined {
  const media = value as MediaValue | undefined;
  const key = media?.meta?.storageKey;
  if (!key) return undefined;
  return { src: `/_emdash/api/media/file/${key}`, key, alt: media.alt || alt, width: media.width, height: media.height };
}

/** A resized WebP copy. A picture without a storage key is returned as it is. */
export function resized(picture: Picture, width: number): string {
  if (!picture.key) return picture.src;
  return `/_image?href=${encodeURIComponent(picture.src)}&w=${width}&f=webp`;
}

/** The first sentence, used as the hook when the owner has not written one. */
const firstSentence = (value: string): string => value.match(/^[^.!?]+[.!?]/)?.[0].trim() ?? "";

function toBook(category: Category, entry: Entry): Book {
  const d = entry.data;
  const slug = String(d.slug ?? entry.id);
  const title = text(d.title);
  const author = text(d.author);
  const synopsis = text(d.synopsis);
  const pages = Number(d.pages);
  const book: Book = {
    slug,
    title,
    author,
    availability: text(d.availability),
    featured: Boolean(d.featured),
    priceSemenanjung: Number(d.price_semenanjung ?? 0),
    priceSabahSarawak: Number(d.price_sabah_sarawak ?? 0),
    cover: toPicture(d.cover, `Kulit hadapan buku ${title} karya ${author}`),
    isbn: text(d.isbn),
    pages: Number.isFinite(pages) && pages > 0 ? pages : undefined,
    synopsis,
    hook: text(d.hook) || firstSentence(synopsis),
    mood: MOODS[text(d.mood)] ?? categoryMood(category.slug),
    samplePages: samplePages(d.sample_pages),
    sections: rows(d.sections)
      .map((s) => ({
        heading: text(s.heading),
        body: text(s.body).split(/\n\s*\n/).filter(Boolean),
        image: toPicture(s.image),
      }))
      .filter((s) => s.heading),
    category,
    href: `/${category.slug}/${slug}`,
  };
  // the preview leads to an order, so it waits until the Book can be ordered
  return canOrder(book) ? book : { ...book, samplePages: [] };
}

function samplePages(value: unknown): SamplePage[] {
  const pages = rows(value).flatMap((row) => {
    const picture = toPicture(row.image);
    if (!picture) return [];
    return [{ src: resized(picture, 1080), width: picture.width ?? 1080, height: picture.height ?? 1532, text: text(row.text) }];
  });
  if (pages.length > 0 || !SHOW_PLACEHOLDERS) return pages;
  return EXAMPLE_PAGES;
}

/** Marked "Halaman contoh", for trying the preview before the owner's real pages arrive. Never on the live site. */
const EXAMPLE_PAGES: SamplePage[] = Object.entries(
  import.meta.glob<ImageMetadata>("../assets/contoh/*.png", { eager: true, import: "default" }),
)
  .sort(([a], [b]) => a.localeCompare(b))
  .map(([, image], i) => ({ src: image.src, width: image.width, height: image.height, text: `Halaman contoh ${i + 1}.` }));

/** True when a reader can order the Book: open for orders, with both prices set. */
export const canOrder = (book: Book): boolean =>
  isOrderable(book.availability) && book.priceSemenanjung > 0 && book.priceSabahSarawak > 0;

/**
 * Every Category with its Books, in the admin's order. The Books are read once, with their Categories, because every
 * extra read is another trip to the database. Books that can't be read leave the shelves empty, so the homepage still
 * renders without EmDash.
 */
export async function getShelves(): Promise<Shelf[]> {
  const [categories, entries] = await Promise.all([getCategories(), getEntries()]);
  return categories.map((category) => ({
    ...category,
    books: entries
      .filter((entry) => entry.data.terms?.category?.some((term) => term.slug === category.slug))
      .map((entry) => toBook(category, entry)),
  }));
}

async function getEntries(): Promise<Entry[]> {
  try {
    const { entries, error } = await getEmDashCollection("books");
    if (error) throw error;
    return entries as unknown as Entry[];
  } catch (error) {
    console.error("[catalog] could not read the Books", error);
    return [];
  }
}

/** One Book by slug, or null when it is not published. Throws when EmDash can't be read. */
export async function getBook(bookSlug: string): Promise<Book | null> {
  const { entry, error } = await getEmDashEntry("books", bookSlug);
  if (error) throw error;
  // drafts reach this only in preview or edit mode; an order is only ever for the published Book
  if (!entry || (entry.data.status && entry.data.status !== "published")) return null;
  return toBook({ slug: "", label: "" }, { id: entry.id, data: entry.data as unknown as Record<string, unknown> });
}

