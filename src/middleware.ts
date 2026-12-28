import { defineMiddleware } from "astro:middleware";

// Covers and sample pages are resized on request. EmDash marks the copies "check every time", because a file can be
// replaced under the same name; a day is a fair wait for that, and saves every other visitor the resizing.
export const onRequest = defineMiddleware(async ({ url }, next) => {
  const response = await next();
  if (url.pathname !== "/_image" || response.status !== 200) return response;
  const headers = new Headers(response.headers);
  headers.set("Cache-Control", "public, max-age=86400, stale-while-revalidate=604800");
  return new Response(response.body, { status: 200, headers });
});
