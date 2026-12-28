// Replaces EmDash's own sitemap, which lists Books at /books/<slug> and leaves out the homepage, Category and policy pages.
import type { APIRoute } from "astro";
import { getShelves, isOrderable } from "../lib/catalog";

export const prerender = false;

// Prerendered pages end in a slash: Cloudflare redirects the address without one.
const PRERENDERED = [
  "/polisi-penghantaran",
  "/polisi-pemulangan",
  "/terma-dan-syarat",
  "/polisi-privasi",
].map((path) => `${path}/`);

const escapeXml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

export const GET: APIRoute = async ({ site }) => {
  const paths = new Set(["/"]);
  for (const { slug, books } of await getShelves()) {
    if (books.some((book) => isOrderable(book.availability))) paths.add(`/${slug}`);
    for (const book of books) paths.add(book.href);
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
