// Replaces EmDash's own sitemap, which lists Books at /books/<slug> and leaves out the homepage, Category and policy pages.
import type { APIRoute } from "astro";
import { BOOK_PAGES, getCategories, getShelf, isOrderable } from "../lib/catalog";

export const prerender = false;

// Prerendered pages end in a slash: Cloudflare redirects the address without one.
const PRERENDERED = [
  ...Object.values(BOOK_PAGES),
  "/polisi-penghantaran",
  "/polisi-pemulangan",
  "/terma-dan-syarat",
  "/polisi-privasi",
].map((path) => `${path}/`);

const escapeXml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const GET: APIRoute = async ({ site }) => {
  const categories = await getCategories();
  const shelves = await Promise.all(categories.map(async ({ slug }) => ({ slug, books: await getShelf(slug) })));
  const handBuilt = new Set(Object.values(BOOK_PAGES));

  const paths = new Set(["/"]);
  for (const { slug, books } of shelves) {
    if (books.some((book) => isOrderable(book.availability))) paths.add(`/${slug}`);
    for (const book of books) if (!handBuilt.has(book.href)) paths.add(book.href);
  }
  for (const path of PRERENDERED) paths.add(path);

  const urls = [...paths].map((path) => `  <url><loc>${escapeXml(new URL(path, site).href)}</loc></url>`);
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
    ...urls,
    "</urlset>",
    "",
  ].join("\n");
  return new Response(xml, {
    headers: { "Content-Type": "application/xml; charset=utf-8", "Cache-Control": "public, max-age=3600" },
  });
};
