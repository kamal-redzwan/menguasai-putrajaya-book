---
name: Brainwave Communications storefront
description: Setem. Each book has its own two inks and its price set as large as a stamp's value.
colors:
  sky: "#bfe1ef"
  ink: "#1b1950"
  paper: "#ffffff"
  crimson: "#b8122f"
  soft: "#4c4b78"
  political-ground: "#0b1836"
  political-price: "#ffd31a"
  romantic-ground: "#f3a58c"
  romantic-price: "#16321a"
  motivation-ground: "#2b3fd0"
  motivation-price: "#ffe25c"
  children-ground: "#ffcb2e"
  children-price: "#3a0f5c"
  biography-ground: "#6b1230"
  biography-price: "#ffc4b0"
  academic-ground: "#d9d2f2"
  academic-price: "#2a1a5e"
typography:
  price:
    fontFamily: "Sofia Sans Extra Condensed Variable, Arial Narrow, sans-serif"
    fontWeight: 800
    lineHeight: 0.78
    letterSpacing: "-0.02em"
  display:
    fontFamily: "Sofia Sans Extra Condensed Variable, Arial Narrow, sans-serif"
    fontSize: "clamp(34px, 4.6vw, 54px)"
    fontWeight: 800
    lineHeight: 0.96
    letterSpacing: "-0.005em"
  title-romantic:
    fontFamily: "Rosarivo, Georgia, serif"
    fontWeight: 400
    lineHeight: 0.96
  body:
    fontFamily: "Sofia Sans Variable, system-ui, sans-serif"
    fontSize: "17px"
    fontWeight: 400
    lineHeight: 1.55
rounded:
  control: "4px"
spacing:
  section: "clamp(56px, 9vw, 112px)"
components:
  button:
    backgroundColor: "{colors.crimson}"
    textColor: "{colors.paper}"
    rounded: "{rounded.control}"
    padding: "10px 22px"
    height: "52px"
  button-political:
    backgroundColor: "{colors.political-price}"
    textColor: "{colors.political-ground}"
    rounded: "{rounded.control}"
  button-romantic:
    backgroundColor: "{colors.romantic-price}"
    textColor: "{colors.paper}"
    rounded: "{rounded.control}"
  input:
    backgroundColor: "{colors.paper}"
    textColor: "{colors.ink}"
    rounded: "{rounded.control}"
---

# Design: Setem

All of it lives in `src/styles/site.css`: tokens first, then shared parts, then one block per page section.

## Overview

**Creative North Star: "The value is the picture."** A stamp shows what it is worth before anything else. Every Book does the same: cover and price side by side, the price huge, postage already inside it. The shop around the Books stays plain sky blue, white and ink.

The owner asked for clean covers: no perforated edges, no postmark. The stamp idea lives in colour and numerals only.

## Colors

The shop uses four colours: sky, ink, paper and crimson. A Book brings two more, its ground and its price ink, through `data-mood`. Setting `data-mood` on an element changes `--ground`, `--on`, `--soft`, `--price`, `--act`, `--on-act`, `--rule` and `--board` for everything inside.

**The Two Inks Rule.** A Book's area uses its own ground and price ink, and nothing from another Book. The button takes the price ink.

**The Crimson Rule.** Crimson belongs to the shop's own button (paying, the last page of the preview) and to form errors.

Moods come from the "Page colours" field in EmDash. Left blank, a Book follows its Category.

## Typography

Extra-condensed numerals carry the prices and headings; Sofia Sans carries everything that is read. Rosarivo is for romantic Books only: their title, hook and first synopsis paragraph.

**The Price Rule.** On a Book Page the price is the largest thing on the first screen. Sen and a third digit make it smaller, never wider (`Price.astro`).

Small text is 15px or larger. Fonts are self-hosted with fontsource.

## Layout

Phones first. One `.wrap` of 1280px with 20px sides, 40px from 700px. Main breakpoints are 700px, 800px and 900px.

**The Stage.** The homepage opens with one headline as wide as the sheet and two Books standing up out of their grounds into it. On wide screens they meet at the seam between the two colours and their words stand on the outside.

**The Sheet Rule.** Books sit edge to edge with no gap, two across on phones and four on wide screens. Neighbouring colours do the separating, not cards or borders. Tiles share out each row, so one, two or three Books always fill it, and each tile centres its Book and sizes it by the tile's own width.

**The Shelf.** Categories are spines on a shelf (`Shelf.astro`). One with Books is a link and stands tall; an upcoming one is a shorter label. A long name gets smaller type.

The first phone screen of a Book Page holds the cover, price, title, hook, both buttons and the four buying facts. The order bar appears once that is scrolled past and hides while the order form is on screen.

## Elevation & Depth

The shop is flat and the Books are solid. Every cover is a CSS 3D volume with a spine, page edges and a back, and it alone casts a shadow. In the preview, depth is the 3D book itself.

## Shapes

Square areas, 4px corners on buttons, inputs and notes. Rules are 1px in a tint of the text colour.

## Components

- **Cover** (`Cover.astro`): the Book as an object, with clean edges and no library. A button when the Book has sample pages, otherwise a link or a plain picture. With `live` it spins once on arrival, falls open at the real first sample page, and turns with drag, mouse or scroll (`scripts/volume.ts`).
- **Price** (`Price.astro`): small RM, large number.
- **Baca dulu** (`Baca.astro`, `scripts/baca.ts`, `scripts/book3d.ts`): the preview. Phones show one page, wide screens a spread. The 3D code loads on opening. The plain view replaces it for reduced motion, no WebGL, data saving, slow connections, low memory and phones held sideways. The order button stays visible, and the last page is the price and the order button.
- **Order form** (`OrderSection.astro`, `scripts/order-form.ts`): address, postcode, name, phone, e-mail, then the number of copies last. The postcode decides the zone and the price. The total and the pay button stick to the bottom of the screen. Errors sit under their field.
- **Special sections** (`src/components/special/<slug>.astro`): for sections one Book needs. Ordinary extra sections come from the "Extra sections" field in EmDash.

Motion belongs to the Books: they spin and open on arrival, face the reader as they scroll up the sheet, and are shelved as spines one by one. Nothing else on the page moves beyond short state changes. All of it is transforms, stops off screen, and is removed by `prefers-reduced-motion`; browsers without scroll timelines show the finished pose.

## Do's and Don'ts

### Do:

- **Do** keep covers as supplied, with straight edges.
- **Do** read every price from EmDash.
- **Do** keep the phone number, full address and SSM number visible. CHIP Collect's card activation needs them.
- **Do** check a new mood at 4.5:1 for text and 3:1 for large numerals.

### Don't:

- **Don't** add perforated edges, postmarks or "Pos termasuk" stamps.
- **Don't** put Books in rounded cards with shadows.
- **Don't** add reviews, sales numbers, countdowns or stock claims that the owner has not supplied.
- **Don't** invent sample pages. The labelled "Halaman contoh" pages show on previews only, never on the live site.

`.taste-skill/` records the design this one replaced.
