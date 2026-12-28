# Design

Approved by Patricio on 24 December 2026 and changed by him after the launch: photos first, and no large name, as visitors know whose site they are on. Mockups: `docs/mockups/` (reference markup; image URLs in them do not resolve here). Where a mockup sets the name large, this document wins.

## The idea: Seamless

Patricio lights his backdrops so evenly that a photo's edge disappears into a page of the same colour. The page behaves like studio paper. Two colours come from each series: the **paper** (its backdrop) and the **ink** (a colour from the makeup or clothes). Nothing else decorates the page.

This is the one memorable thing. Everything around it stays quiet.

## Home: the paper rack

- A row of papers runs across the top. Each segment is one series, in its paper colour, with its name in its ink. 48 px high on desktop, 44 px and unlabelled on phones (the name is an accessible label).
- Choosing a paper pulls it down: it drops from its own segment to the bottom of the screen, widens to fill it, and only then does the photo appear. About 0.95 s in total. Timings and keyframes are in `RollHome.dc.html`.
- The name is not in sight on the home page: visitors know whose it is. It stays as the page's heading for screen readers, and the other pages keep it small at the top left, as the way home. The first paper is treated like every other: its photos have the whole stage.
- With no series there is the bar alone, with the small name.
- Wide screens: the bar holds the title (where the photos leave no paper for it), the columns of credits of the current series and the navigation, in two lines of text (72 px). Columns that do not fit whole are left out, those after them still showing, and where none fits the category stands there; the series page has them all. Without JavaScript the columns past the edge are clipped and a first one too wide is shortened. A known limit: a name clipped that way can still be reached with the keyboard, out of sight. Upright screens: "Portfolio" on top, then the series name, its credits in two columns and two rows at most (one row on a short screen), then the photo.
- A series can use one of four layouts:
  - `cover`: one landscape photo fills the stage.
  - `single`: one photo standing on its paper, edges feathered into it.
  - `pair`: two verticals side by side.
  - `framed`: whole photos beside a flat paper, for busy locations with no plain backdrop.
- A series title is never laid over a photo. Where photos reach the sides (`cover` and `pair` on wide screens), the footer leads with it; `single` and `framed` show it on their paper.
- Upright screens (phones, tablets held upright) show one vertical photo per series, under a band of paper with the title.
- Feathering is at the sides only: a top edge would fade hair.
- Photos are sized by the available height. A face must never be cropped at the lips or eyes on a short laptop screen (check 1280 x 680).

## Portfolio: the swatch wall

- The wall starts under a slim row with the name, small at the left, and the navigation, as a series page does. Its heading is for screen readers alone.
- Every published photo is a tile, with its title and category and no credits, which would repeat on every tile. Its link is named by those words; the photo's description is read on the series page.
- Verticals are 2:3; landscapes span two columns at 4:3. Five columns on desktop, two on phones.
- About half the tiles start as plain paper with a name in ink; the others show the photo. Pointing at a tile, or focusing it, swaps the two.
- Touch screens have no pointer: plain tiles develop as they scroll into view.
- A plain tile that follows a plain one of the same paper starts developed. This goes by list order, not by which tiles touch on screen.

## Series page

Large title in ink on paper, the columns of all the credits, then the photos large, edge to edge, in the order set in the admin. It ends with a link to the next series in that series' colours.

A vertical first photo stands beside the title, which fills the screen's height. Before a landscape the title block is only as high as what it holds, the credits beside the title where each has room (else under it), in two columns where they fit, and the title never under 2.5rem: at least half of the first screen is photo, and on a phone the photo starts within it. (A single 3:2 landscape on an upright tablet cannot reach half without being cropped.)

## About

The about text leads, at a large reading size. The name is not set large; the heading is for screen readers.

## Admin

A quiet tool for one person, on a laptop and a phone, to get a series looking right without touching code. The papers and photos of the series are its only colour: they appear as large flat areas (the strips of the list, the head of the editor), so it feels like the site.

- White page, near-black text, Host Grotesk. No cards, shadows or grey boxes: space and thin rules separate things.
- One column on phones, two at most on wide screens. The section menu of the editor stays in sight on wide screens and is a plain list of links on phones.
- Targets of 44 px, inputs of 16 px, visible focus, labels always in sight, errors in words. What destroys is set apart and says so, not only in red.
- Warnings never block, except that a series without photos cannot be published. Deleting the last photo of a published series makes it a draft.
- The photos of a series are a contact sheet: five columns on wide screens, three on phones and two on the narrowest, each photo whole, with its number and, in words, whether it opens the home page or lacks a description. Its fields are on a page of their own, beside it at full size.
- A draft says so in words, outlined. Facts about a series are set apart by space, not by dots.
- A series gets its look by itself from its first photos: paper and ink from the opening photo, and a layout (busy edges, `framed`; a landscape first, `cover`; two verticals first, `pair`; else `single`). It says so in the Look section. It never touches a look saved by hand or a series that had photos; what is being chosen while it is on its way stays, and the rest is filled. Where no ink can be read on a gradient, the saved paper is the one colour of it.
- On a black backdrop (black at most of its edges, their top included) the paper is that black, whatever of the sitter reaches its edges, and the inks are light ones: from makeup and clothes before skin.
- Colours suggested from a photo are swatches to tap, beside a live sample. A tap saves nothing.
- A series still on white is warned about first, with a button that takes the colours of its photo.
- Publishing puts a series last on the home page, unless the box beside the button is cleared.
- The Publish section shows the home page as it will be: the papers in the order they will have (a series new to them last), open on this series, on a laptop's screen or a phone's. A line under it says where the series will be and leads to their order. It is to be looked at, not used.
- Whatever dragging does, a button does too.

## Credits

Full team credits are a first-class feature: model, agency, makeup, hair, styling, retouch, publication. Every name links to a page listing the series that person worked on. An outside retouch studio is credited as retoucher only where the admin says so. Never invent or guess a credit; an empty role is not shown.

They are set like the credits of a magazine: a small column for each role, the role over the names, both 1rem (0.875rem under a title on upright screens), the role in the same ink held back to 65%, or as far as the paper lets it be read at 4.5:1. No commas between roles, no full stops. Two people in a role stand one under the other where there is room, else with a comma. Roles held by exactly the same people are told once ("Maquillaje y pelo"), in the order of the first of them. The category is the first column only where nobody is credited. Where it was published is a column of its own. Descriptions for search and shared links say the same in sentences.

## Words

Spanish in Argentina does not translate the trade's terms: "Beauty", "Test shot", "Editorial", "Portfolio". Both languages use them. Spanish text is natural Rioplatense and short, never translated word for word.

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
