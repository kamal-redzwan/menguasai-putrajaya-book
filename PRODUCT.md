# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Malay-speaking readers in Malaysia buying one printed book at a time. The owner believes most arrive on a phone from
a WhatsApp or Facebook link (not yet measured). They often land straight on a Book Page, do not know the publisher,
and decide within a short visit whether the book is worth it and whether it is safe to pay.

Secondary: the owner, who adds Books, Categories, prices and sample pages in the EmDash admin without a developer.

## Product Purpose

The storefront of Brainwave Communications. It lets a reader look inside a Book, trust the publisher and place an
Order paid through CHIP Collect. Success is more visitors completing an Order.

## Positioning

Bought directly from the publisher, at one price that already includes postage for the reader's zone. Readers can
turn real sample pages before paying ("Baca dulu").

## Operating Context

- Traffic comes from shared links, so the share image, page title and first phone screen are one continuous moment.
- Payment happens on CHIP Collect's own page (FPX, DuitNow QR, card, e-wallet), then returns to /berjaya.
- Help is by WhatsApp at +6010 872 5969 or by e-mail.
- Staging has its own EmDash database and may not hold every Book.

## Capabilities and Constraints

- Astro and EmDash on Cloudflare Workers, D1 and R2. Books, Categories and prices come from EmDash.
- Two Books on sale: *Siapa Akan Menguasai Putrajaya?* (Umum Politik, 430 pages) and *Deklarasi Cinta* (Novel Remaja,
  221 pages), both by Ronifira Rejab. The storefront must work for 20.
- Prices are set on the server. One Order is one Book, 1 to 10 copies, to one address.
- In-stock Books are posted 2 to 3 working days after the Order and expected 3 to 5 working days after the Order.
  Pre-orders are posted once printed and expected 3 to 5 working days after posting. (/polisi-penghantaran)
- Damaged or wrong Books: contact within 7 days with photos. (/polisi-pemulangan)
- Policy page wording is fixed.
- Analytics never carry names, e-mails, phone numbers or addresses.
- Vocabulary: GLOSSARY.md.
- Sample pages: supplied by the owner per Book. None supplied yet. The preview is hidden for a Book with none.

## Brand Commitments

- Name: Brainwave Communications. No logo supplied; the name is set in type.
- One brand and layout for every Book, with a mood per Book: political and sharp for *Siapa Akan Menguasai
  Putrajaya?*, warm and romantic for *Deklarasi Cinta*.
- Site language is Malay.

## Evidence on Hand

- Front covers of both Books, the back cover of *Siapa Akan Menguasai Putrajaya?*, two short videos about it, the
  owner's images in public/img, and share images.
- No testimonials, reviews or sales figures. The testimonials section stays hidden until the owner supplies real ones.
- The "200 naskhah" first-print limit is no longer true (owner, 28 December 2026) and must not be used.

## Product Principles

1. The book leads, the company follows.
2. Let the reader look inside before asking for money.
3. The price a reader sees is the price they pay, postage included.
4. Never pressure with claims that are not true.
5. The owner can add a Book without a developer.

## Accessibility & Inclusion

Usable by keyboard and screen reader, with reduced motion and without WebGL. Target WCAG 2.2 AA.
