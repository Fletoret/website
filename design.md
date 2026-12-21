# Fletoret — Design System

Reference for anyone (human or agent) adding UI to this project. It describes what
the design *is* and the conventions that keep new work indistinguishable from
existing work. Source of truth for the tokens is `src/lib/css/app.css`; long-form
reading styles live in `src/lib/css/blog.css`.

---

## 1. What this site is

A digital library of Albanian public-domain literature. The design is **flat,
minimal and functional**: warm cream paper and near-black ink, one accent colour,
Inter Tight for headings, Inter for the interface, and Source Serif for what is
read at length: blog articles and the literary works. No shadows, halos, scrims or ornaments. Typography and spacing carry
the hierarchy, not colour, borders or gradients.

Three principles, in priority order:

1. **Reading comes first.** Body copy is serif, measured to ~660px, and nothing
   competes with it. Chrome recedes.
2. **One accent.** Terracotta (light) / apricot (dark). It marks links, eyebrows,
   and hover. Introducing a second accent hue is a regression.
3. **Warmth over neutrality.** Every grey is warmed. There is no `#000`, no `#fff`,
   and no cool grey anywhere in the palette. If a new colour looks "clean and
   neutral," it's wrong for this site.

Content language is Albanian (`sq_AL`). All UI strings are Albanian; diacritics
(`ë`, `ç`, `â`, `ê`) must survive whatever you do to a font stack or a slug.

---

## 2. Typography

The rule: **serif for reading, Inter Tight for headings, Inter for everything else.**

| Token | Face | Use it for |
|---|---|---|
| `--sans-heading` | Inter Tight Variable (self-hosted via `@fontsource-variable/inter-tight`) | Headings: homepage wordmark, page/post/book titles, author names, part headings, blog list titles, article `h2`–`h6`, footer wordmark |
| `--sans-serif` | InterVariable (400–600 only, `static/fonts`) | UI and site copy: nav (header wordmark included), ledes, section leads, mastheads' subtitles and bylines, captions, dates, contents rows, buttons, FAQ, footers |
| `--serif` | Source Serif 4 Variable | Body text of blog articles and chapters (`.post-container`), headings inside a work (`.post-container.literary`), blockquotes, `/copeza` quotes, game hint definitions and found-word lists |
| `--serif-display` | Instrument Serif | Not used in site UI or the games. Kept only for the generated images (`/kopertina`, `/social-images`, OG images) |
| `--mono-font` | System mono stack | Code |

Inter Tight is Inter with its spacing already closed up, so headings take little
negative tracking: 0 at body sizes, −0.01 to −0.02em at `--text-xl`/`--text-2xl`,
−0.025em for the homepage wordmark. Weight 600, `line-height` 1–1.1. Only the
upright cut is loaded, so don't italicise headings.

### Scale

```
--text-sm   0.8rem    --text-lg2  1.4rem
--text-md   1rem      --text-xl   1.8rem
--text-lg   1.2rem    --text-2xl  2.4rem
```

Beyond `--text-2xl`, use a fluid `clamp()` rather than adding a token. Existing
clamps to match:

```css
/* Homepage hero */      font-size: clamp(3.75rem, 11vw, 6.25rem);
/* Hero, ≤600px */       font-size: clamp(3.5rem, 22vw, 6.25rem);
/* Article title */      font-size: clamp(2.4rem, 1.8rem + 2.6vw, 3.4rem);
/* Article body */       font-size: clamp(1.0625rem, 1.02rem + 0.25vw, 1.125rem);
```

⚠️ **`--text-xs` does not exist.** `blog.css` and `copeza/+page.svelte` reference
it; those rules silently fall back to inherited size. Don't add new references —
use `--text-sm`, or define the token deliberately if you genuinely need a step
below it.

### Metrics

Display type is tight and slightly negative-tracked; body type is loose and
untracked.

| | line-height | letter-spacing | weight |
|---|---|---|---|
| Headings (Inter Tight) | 1 – 1.1 | −0.025em … 0 | 600 (500 for blog list titles) |
| Body / lede | 1.5 – 1.6 | 0 to −0.01em | 400, or 420 for optical balance in Source Serif |
| Eyebrow | 1 | **+0.16em**, uppercase | 600 |
| UI labels | 1.4 | −0.011em | 400–600 |

`420` is not a typo — Source Serif is variable and a few ledes use the
in-between weight. Reuse it rather than rounding to 400.

### Typographic details that are house style

- `text-wrap: balance` on headings, ledes, and section leads.
- `text-wrap: pretty` on longer body-ish copy (page descriptions, subtitles).
- `&nbsp;` before an em dash so it never starts a wrapped line:
  `Katalogu ynë i shkrimtarëve&nbsp;— në rritje e sipër.`
- Measures are capped in `rem`/`ch`, not percentages: `32rem` lede, `34rem`
  section lead, `42ch` page description, `41.25rem` reading column.

### The eyebrow

A recurring element: a small uppercase terracotta label above a section heading.

```css
.eyebrow {
  font-family: var(--sans-serif);
  text-transform: uppercase;
  letter-spacing: 0.16em;
  font-size: var(--text-sm);
  font-weight: 600;
  color: var(--link-primary);   /* accent, and it clears AA at this size */
  margin: 0 0 var(--spacing-md);
}
```

On the homepage it stands alone as the section's `h2` (`<h2 class="eyebrow
block-heading">`), with no lead sentence under it: the content below explains
itself. Interior pages may still pair it with a `.section-lead`.

---

## 3. Colour

**Never write a raw colour value.** Use the semantic tokens; they're already wired
to all three theme states.

| Token | Light | Dark | Role |
|---|---|---|---|
| `--bg-primary` | `#fbf9f3` | `#1a1712` | Page (cream paper) |
| `--bg-primary-glassy` | `#fbf9f3e6` | `#1a1712e0` | Sticky header behind `backdrop-filter` |
| `--bg-secondary` | `#f2eee4` | `#23201a` | Panels, hover fills, code blocks, chips |
| `--text-primary` | `#1f1c17` | `#e6dfcf` | Body and headings |
| `--text-secondary` | `#736b5e` | `#978d7b` | Supporting copy, captions, dates, icons at rest |
| `--link-primary` | `#a8442a` | `#e79a72` | Links, accent, hover |
| `--border-color` | `#e2dccd` | `#352f26` | Hairline rules, 1px borders. Dark enough to read as printed rules |
| `--bg-selection` | accent @ 15% | accent @ 15% | `::selection` |
| `--shadow` | warm, two-layer | black, two-layer | Elevation — used once, in `/kopertina` |

### Gotchas

- **`--color-blue` is not blue.** It's an alias for the same terracotta/apricot as
  `--link-primary` (kept from an earlier palette). `--color-orange` is a distinct
  amber, effectively unused. Don't reintroduce a real blue; don't rely on the
  names.
- **The theme assignments carry `!important`.** You cannot override
  `--text-primary`, `--bg-primary`, `--border-color`, etc. from a scoped component
  block. If you need a variant colour, introduce a *new* token, or use
  `color-mix()` off an existing one — which is the established escape hatch:
  ```css
  border-left: 2px solid color-mix(in srgb, var(--text-secondary) 60%, transparent);
  text-decoration-color: color-mix(in srgb, var(--text-primary) 32%, transparent);
  ```
- **Flat.** No `box-shadow`, blurred halos or gradient scrims. Depth comes from
  `1px solid var(--border-color)` and `--bg-secondary` fills. A pale cover gets
  an inset hairline (`outline: 1px solid var(--border-color); outline-offset: -1px`)
  rather than a shadow.

### Theming mechanics

Three states, all handled in `app.css`:

1. `html[data-theme='light']`
2. `html[data-theme='dark']`
3. Unset → `@media (prefers-color-scheme: dark)`, else the light defaults on `:root`

`src/lib/theme.ts` exposes `getAndLoadTheme()` and `chooseTheme()`; the toggle
lives in `Header.svelte`. Any top-level page that renders a `Header` calls
`void getAndLoadTheme()` in its `<script>`.

**Because theming is applied client-side, both themes must be legible before JS
runs.** Never encode meaning in a colour that only resolves after hydration.

---

## 4. Space, radius, layout

### Spacing — use the tokens, only the tokens

```
--spacing-sm    4px     --spacing-xxl   24px
--spacing-md    8px     --spacing-2xxl  48px
--spacing-lg   12px     --spacing-3xxl  80px
--spacing-xl   16px
```

The scale jumps 24 → 48. When 24 is tight and 48 is too open, compose rather than
inventing a value — this is the established idiom:

```css
--section-y: calc(var(--spacing-xxl) + var(--spacing-md));  /* 32px */
--gutter: calc(2 * var(--spacing-xxl));                     /* 48px */
```

### Radius

```
--radius-sm     4px    → inline code, small chips
--radius-md     8px    → nav pills, header icon buttons
--radius-lg    12px    → thumbnails, book covers, contents rows
--radius-xl    16px    → cards, portraits, buttons, badges
--radius-xxl   24px    → sheets, large panels on mobile
--radius-2xxl  48px    → large panels on desktop, game pills
--radius-full  100%    → circular icon chips
```

Children inherit with `border-radius: inherit` rather than restating a token —
see the `img` inside `.card`.

### Widths

| Context | Width |
|---|---|
| `.container` | `1000px` (`--w` override-able) |
| `.container-lg` | `1400px` |
| Header inner | `min(90%, 1000px)` |
| Reading column (`.post-container`) | `41.25rem` / 660px |
| Blog index | `660px` |
| FAQ section, footer | `720px` (via `--w: 720px`) |
| Author page | `1000px`, split 30% sidebar / 70% content |
| `--container-width` | `600px` — legacy, used once in `BookProfile` |

Both `.container` and `.container-lg` set width via a local `--w`, so a section
can narrow the same container without a new class:

```css
.faq-section .container { --w: 720px; }
```

### The page-rhythm idiom

Declare vertical rhythm and the side gutter **once per page root**, then let every
section inherit. This is what keeps cadence identical across sections at all
widths. From `src/routes/+page.svelte`:

```css
main, .footer {
  --section-y: var(--spacing-3xxl);
  --gutter: calc(2 * var(--spacing-xxl));
}
section          { padding: var(--section-y) 0; }
.container       { padding: 0 var(--gutter); }

@media (max-width: 600px) {
  main, .footer {
    --section-y: calc(var(--spacing-xxl) + var(--spacing-md));
    --gutter: var(--spacing-xxl);
  }
}
```

Note both roots are listed because the footer sits outside `<main>`.

### Breakpoints

- **600px** — the primary mobile breakpoint. Most responsive work happens here.
- **900px** — sidebar collapse (author/book pages), card size step-down.
- 576px / 320px appear in two older components (`TocItemList`, `BookEntryPoint`).
  Don't add more; use 600 and 900.

`--breakpoint-mobile-ui: 900px` is documentation only — CSS custom properties
can't be used in media queries.

---

## 5. Components and patterns

### Header (`Header.svelte`)

Sticky, `backdrop-filter: blur(5px)`, `--bg-primary-glassy`, `z-index: 2`. Props:
`borderBottom` (default `true`) and `bgSecondary` (default `false`). The homepage
passes both `false` so the hero floats; interior pages take the default hairline.

Nav links are `--text-secondary` at rest → `--text-primary` + `--bg-secondary`
fill on hover, `--radius-md`. Everything in the bar is sans (`--sans-serif-display`),
wordmark included, so it looks the same on every page. Don't switch it to the
display serif or tracked capitals. The games use the same header, with no variant.

### Small devices

- **`.smallcaps`**: small tracked capitals (sans, 500, +0.14em). Available, but
  used sparingly. Not for the header.
- **Footer**: the wordmark in Inter Tight 600, then the tagline in plain sans.
- No ornaments: no fleurons, dotted leaders, ruled section heads or frames.

### Author portraits (`ImageCard`)

On the homepage each author is a 4:5 portrait at `--radius-xl`, with the name in
Inter Tight 600 and the life years (when both are known) in small sans
**below** it. There's no scrim. The grid is `auto-fill, minmax(10rem, 1fr)`, three columns at ≤600px (where the card drops the life years and sets the name at `--text-sm`),
`align-items: start`. Hover recolours the name and nudges the photo
(`scale(1.06)`).

### Author sidebar (`AuthorCard`)

A fixed 300×400 portrait (200×250 at ≤900px), `cover` crop, `--radius-xl`, with
the name as an Inter Tight 600 `h1` **below** it, then the description. There's no
scrim and no halo. Fixed both ways because some portraits are landscape.

On the homepage, unavailable authors get reduced opacity and `cursor: default`.
`ImageCardWrapper` drops the `<a>` entirely when `progressState === 'missing'`.

### Contents lists (`TocItemList`, `BookEntryPoint`)

The dominant "list of links" pattern. Keep it as is:

- Part heading: roman numeral in `--text-secondary`, then the part name in
  Inter Tight 600.
- Container: `1px solid var(--border-color)`, `--radius-xl`, no padding.
- Rows: `border-top` hairline; `:first-child` and `:last-child` clear theirs.
- Hover: `--bg-secondary` fill, and the first/last row re-round their outer
  corners so the fill doesn't square off the container.
- Leading icon: a circular arrow (`--size: 24px`, `--radius-full`, `1px`
  border), `--text-secondary` → `--text-primary` + `--bg-primary` on row hover.

### Accordion (`FAQItem`)

Dividers **between** items only (`:not(:last-child)`) — a rule under the last
item just fences the list off from what follows. Question is sans/600/`--text-md`
even on mobile (heavier or larger made it outweigh the section heading above it).
Chevron rotates 90° → −90°. Body reveals with
`transition:slide={{ duration: 150, easing: cubicInOut }}`.

It's a `div` with `role="button" tabindex="0" aria-expanded`, handling Enter and
Space. **This is the required pattern** for any non-`<button>` interactive
element, along with the focus ring:

```css
.question:focus-visible {
  outline: 2px solid var(--link-primary);
  outline-offset: 4px;
  border-radius: var(--radius-sm);
}
```

### Index rows (blog list)

`grid-template-columns: 8.5rem 1fr` — sans date, serif title, baseline-aligned,
`border-top` per row with `border-bottom` on the last. At ≤600px it collapses to
one column and **reorders so the title comes first** (`order: 1` / `order: 2`).

### Buttons

`.btn` and `.btn-sm` are global; `variant="outline"` maps to `.bordered`
(transparent + border, `--bg-secondary` on hover).

⚠️ `app.css` sets `button { all: unset }`. Every button styles itself from
nothing — including `cursor`, `font`, and focus. Don't assume any UA defaults.

### The `.icon` knob

Icons size through a local custom property, so a wrapper can rescale without
touching the SVG:

```css
.icon { --size: 24px; width: var(--size); height: var(--size); }
```

`.icon-bordered` adds the hairline. Header overrides to `--size: 36px`.

### Long-form reading (`blog.css`)

Applies under `.post-container`, at a 660px measure. Body text of both blog
articles and chapters is **serif** (Source Serif, fluid ~17→18px,
`line-height: 1.6`). Titles are Inter Tight, and subtitles and bylines are Inter.
Article headings are Inter Tight. A chapter's body carries
`.post-container.literary`, which keeps its headings in serif because they're
part of the work. Highlights:

- Headings 600, `scroll-margin-top: 5rem` for anchor links. An Inter Tight `h4`
  steps down by colour; inside `.literary` it's serif italic at 400. `h6` is
  uppercase secondary.
- Vertical rhythm in this file is in `rem`, not spacing tokens (`2.75rem` between
  blocks, `1.3rem` after a paragraph). Match the file's units when editing it.
- Prose links are near-monochrome: `--text-primary` with a 32%-alpha underline,
  going *lighter* on hover. Accent is reserved for chrome links.
- Blog mastheads are centred; **book chapters are left-aligned** (a centred
  masthead looks wrong above verse) and get **no drop cap** (enlarged first
  letters break the line rhythm of poetry and collide with descenders). The
  distinction is drawn with `:has(.breadcrumbs)`.
- Custom elements the markdown pipeline emits and this file styles: `epigraph`,
  `footnote`, `caps`, `.asterism` (a `* * *` section break), `.editor-note-ref`.
- ⚠️ `.editor-note-ref:hover` references undefined `--bg-tertiary`. Fix it to
  `--bg-secondary` or define the token; don't copy the reference.

### Games (`/lojra`)

The games use the same paper and ink, made playful. Shared chrome lives in
`src/lib/css/lojra.css`, scoped under the `.lojra` wrapper from
`routes/lojra/+layout.svelte`; each game page styles only its own board.

- **Type does the work.** Same rule as the site. `--sans-heading` (Inter Tight
  600) for moments and pieces: game names, the timer (tabular), results, stats,
  tile and letter glyphs, the typed word (tracked capitals). `--serif` only for
  what's read as language: hint definitions (italic, like a dictionary entry)
  and the list of words found. Inter for instructions, descriptions and
  controls: keys, buttons, eyebrows.
- **Fills, not outlines.** Tiles, letters, keys and buttons are one
  `--game-empty` fill with no border. A typed tile becomes a `--bg-primary`
  slot ringed in ink. Hairlines are kept for the header and the help sheet.
- **Rounder.** Tiles and keys `--radius-lg`, cards and sheets `--radius-xxl`,
  every button a pill (`--pill`, i.e. `--radius-2xxl`), icon buttons circles.
- **One scale.** 40px targets in the game toolbars (the site header is the
  standard one), 46px pills where the thumb rests, a shared 16px edge.
- Olive marks a solved letter or word, beside the single accent. It's the one
  sanctioned second hue, and only inside the games.

---

## 6. Motion and interaction

| What | Value |
|---|---|
| Colour / decoration transitions | `0.15s ease` |
| Image transforms in cards | `0.3s ease` |
| Accordion / disclosure | Native `<details>`, opens instantly (keeps answers in the SSR HTML) |
| Page entrance | `.rise` (`app.css`): fade up 10px, `0.45s`, staggered 70ms by `--n` |
| List fades | Svelte `fade`, `out` `150ms` |

Hover states change **colour or background fill**, never size or elevation — the
one exception being the portrait `scale(1.06)` on the homepage, which is deliberate and scoped to
artwork. There is no scroll-triggered motion; keep it that way.

**Page entrance.** Each page's main blocks fade up once as it opens: add
`class="rise"` and stagger with `style="--n: 1"`, `2`… in reading order. Keep
it to a handful of top-level blocks (hero, sidebar, header, image, body); for
lists, cap the stagger (`--n: {Math.min(i, 8)}`) so nothing waits over ~0.7s.
It's off under `prefers-reduced-motion`.

**The games are the exception.** `/lojra` is allowed real motion: tile flips,
staggered letters, a shuffle that glides, panels that rise in, press feedback.
All of it is gated: CSS by the `prefers-reduced-motion` rule in `lojra.css`, and
Svelte transitions through `ms()` in `src/lib/lojra/motion.ts`. Beyond the
page entrance, keep the rest of the site still.

---

## 7. Accessibility baseline

- Both themes must be legible without JS (theming is client-side).
- Interactive non-buttons: `role="button"`, `tabindex="0"`, Enter + Space
  handlers, `aria-expanded` where it discloses. See `FAQItem`.
- Visible focus: `2px solid var(--link-primary)`, `outline-offset: 4px`.
- Mobile tap targets ≥32px, and 44px where a thumb is the primary input. Footer
  links carry an explicit `min-height` for exactly this reason.
- `alt` on every image; `aria-label` on icon-only and wordmark links.
- Decorative overlays get `pointer-events: none`.
- Images: `loading="lazy"` in lists, `fetchpriority="high"` for the one hero
  image on a page.

---

## 8. Writing CSS here

**Scoped styles in the component.** Svelte `<style>` blocks own component styling.
`app.css` holds tokens, resets, and a small set of genuinely global utilities
(`.container`, `.btn`, `.icon`, `.divider`, font/colour helpers).
Add to `app.css` only when a third component needs the same thing.

**SCSS where nesting helps.** Several components use `<style lang="scss">`
(`sass` is a dependency). Fine to use, not required.

**`:global()` sparingly** — only for markdown-rendered HTML (`.answer :global(p)`)
or reaching into a child component's markup, and preferably from the parent that
owns the layout.

**Comment the *why*, including what you rejected.** This is the strongest
convention in the codebase and the easiest to under-deliver on. Existing comments
read like:

> `/* Deliberately no mask here: mask-image clips to the border box, which cuts off the blur's spread and turns the halo into a hard-edged rectangle. */`

> `/* Was 1.2rem/600 — heavier than the section heading above it. Keep the body size; 16px of padding still clears a 44px tap target. */`

> `/* 32px: the scale jumps 24 → 48, and 24 left the sections crowding each other while 48 reopened the gap this pass was closing. */`

A magic number, a media-query override, or an unusual property gets a sentence
explaining the constraint that produced it. A comment restating the code
("/* set the padding */") is worse than none.

---

## 9. Checklist before you call UI work done

- [ ] Zero raw colour values: semantic tokens or `color-mix()`.
- [ ] Serif for article and chapter text; Inter Tight for headings; Inter for UI.
- [ ] Flat: no shadows, halos or scrims.
- [ ] Zero raw spacing/radius values — tokens, or `calc()` composed from tokens.
- [ ] Verified in **light and dark**, and with no theme set (system).
- [ ] Verified at **≤600px** and, if there's a sidebar, at **≤900px**.
- [ ] Tap targets ≥32px on mobile; keyboard-reachable with a visible focus ring.
- [ ] Headings/ledes have `text-wrap: balance`; measures capped in `rem`/`ch`.
- [ ] Hover changes colour or fill, not size or elevation.
- [ ] Albanian strings, diacritics intact; `&nbsp;` before em dashes.
- [ ] Every magic number carries a comment saying why.
- [ ] Not referencing `--text-xs` or `--bg-tertiary` (neither exists).

---

## 10. Known inconsistencies

Not blockers, but don't propagate them; fix opportunistically when you're already
in the file.

| Where | What |
|---|---|
| `blog.css:490,544`, `copeza/+page.svelte:944` | `--text-xs` is undefined |
| `blog.css:663` | `--bg-tertiary` is undefined |
| `app.css` | `--color-blue` is terracotta, not blue; `--link-visited` is defined but commented out |
| `BookEntryPoint` | Uses a 576px breakpoint instead of 600px |
| `app.css` | `--container-width: 600px` is used exactly once (`BookProfile`) |
| `Header.svelte` | Dead `showTOC` variable and a large commented-out `#toc-header` block |
| `theme.ts` | `window.matchMedia('(prefers-color-scheme: dark)')` is truthy regardless of match — the `.matches` check is missing, so an unset theme resolves to dark |
