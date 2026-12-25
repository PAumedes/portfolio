# Design

Approved by Patricio on 24 December 2026. Mockups: `docs/mockups/` (reference markup; image URLs in them do not resolve here).

## The idea: Seamless

Patricio lights his backdrops so evenly that a photo's edge disappears into a page of the same colour. The page behaves like studio paper. Two colours come from each series: the **paper** (its backdrop) and the **ink** (a colour from the makeup or clothes). Nothing else decorates the page.

This is the one memorable thing. Everything around it stays quiet.

## Home: the paper rack

- A row of papers runs across the top. Each segment is one series, in its paper colour, with its name in its ink. 48 px high on desktop, 44 px and unlabelled on phones (the name is an accessible label).
- Choosing a paper pulls it down: it drops from its own segment to the bottom of the screen, widens to fill it, and only then does the photo appear. About 0.95 s in total. Timings and keyframes are in `RollHome.dc.html`.
- The first series shows the photographer's name very large. Where hair crosses the letters, `mix-blend-mode: multiply` lets it pass in front.
- Desktop footer: name, team credits of the current series, navigation. Phone: name and "All work" on top, then series name and credits, then the photo.
- A series can use one of four layouts:
  - `cover`: one landscape photo fills the stage.
  - `single`: one photo standing on its paper, edges feathered into it.
  - `pair`: two verticals side by side.
  - `framed`: whole photos beside a flat paper, for busy locations with no plain backdrop.
- A series title is never laid over a photo. Where photos reach the sides (`cover` and `pair` on wide screens), the footer leads with it. Only the name on a `cover` that opens the rack lies over its photo, and never over a face.
- Upright screens (phones, tablets held upright) show one vertical photo per series, under a band of paper with the name or title.
- Feathering is at the sides only: a top edge would fade hair.
- Photos are sized by the available height. A face must never be cropped at the lips or eyes on a short laptop screen (check 1280 x 680).

## All work: the swatch wall

- Every published photo is a tile. Verticals are 2:3; landscapes span two columns at 4:3. Five columns on desktop, two on phones.
- About half the tiles start as plain paper with a name in ink; the others show the photo. Pointing at a tile, or focusing it, swaps the two.
- Touch screens have no pointer: plain tiles develop as they scroll into view.
- A plain tile that follows a plain one of the same paper starts developed. This goes by list order, not by which tiles touch on screen.

## Series page

Large title in ink on paper, the full credit list, then the photos large, edge to edge, in the order set in the admin. It ends with a link to the next series in that series' colours.

## Admin

A quiet tool for one person, on a laptop and a phone, to get a series looking right without touching code. The papers and photos of the series are its only colour: they appear as large flat areas (the strips of the list, the head of the editor), so it feels like the site.

- White page, near-black text, Host Grotesk. No cards, shadows or grey boxes: space and thin rules separate things.
- One column on phones, two at most on wide screens. The section menu of the editor stays in sight on wide screens and is a plain list of links on phones.
- Targets of 44 px, inputs of 16 px, visible focus, labels always in sight, errors in words. What destroys is set apart and says so, not only in red.
- Warnings never block, except that a series without photos cannot be published. Deleting the last photo of a published series makes it a draft.
- The photos of a series are a contact sheet: five columns on wide screens, three on phones and two on the narrowest, each photo whole, with its number and, in words, whether it opens the home page or lacks a description. Its fields are on a page of their own, beside it at full size.
- A draft says so in words, outlined. Facts about a series are set apart by space, not by dots.
- Colours suggested from a photo are swatches to tap, beside a live sample. Nothing is saved until Save.
- Whatever dragging does, a button does too.

## Credits

Full team credits are a first-class feature: model, agency, makeup, hair, styling, retouch, publication. Every name links to a page listing the series that person worked on. An outside retouch studio is credited as retoucher only where the admin says so. Never invent or guess a credit; an empty role is not shown.

## Type and colour

- One typeface: **Host Grotesk**, 400 and 500, self-hosted. No all-caps labels.
- Display sizes are tight: letter-spacing about -0.06em, line-height about 0.86.
- Body text 16 px or larger.
- Ink on paper must reach 4.5:1. The admin warns below that and never blocks saving.

## Quality floor

- Usable by keyboard, visible focus, real links and buttons.
- `prefers-reduced-motion`: papers swap instantly.
- Works without JavaScript: rack segments are links to the series pages.
- Spanish at `/`, English at `/en/`.
- LCP under 2.5 s on a mid-range phone on 4G. Photos keep their colour: sRGB output, no visible banding.

## Do not

- Copy a reference site. Their role was to teach principles: colour as navigation (dylan.camera), tint before photo (vivmgmt.com), scale (a24films.com), quiet interface (malikkotb.com), a changing background (laurenbamford.com).
- Alter a photo. Feathering applies only to backdrop, never to a person.
- Add sliders, cookie banners, pop-ups or stock effects.
