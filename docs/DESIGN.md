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
- Upright screens (phones, tablets held upright) show one photo per series, under a band of paper with the title: the first of the opening where it is vertical; else the one chosen for phones, or without a choice the first vertical of the series. A horizontal one chosen for phones fills the stage, cropped around its focus point; one shown there for want of any vertical is not: it is as large as keeps at least 78% of it in sight.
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

A quiet tool for one person, on a laptop and a phone, to get a series looking right without touching code. The papers and photos of the series are its only colour: they appear as large flat areas (the strips of the list, the preview of a series), so it feels like the site.

- White page, near-black text, Host Grotesk, square corners. No cards or shadows: space and thin rules separate things. The one grey is the ground of the preview, so that a white paper has an edge.
- One column on phones, two at most on wide screens.
- Targets of 44 px, inputs of 16 px, visible focus, labels always in sight, errors in words. What destroys is set apart and says so, not only in red.
- Warnings never block, except that a series without photos cannot be published. Deleting the last photo of a published series makes it a draft.
- A draft says so in words, outlined. Facts about a series are set apart by space, not by dots.
- A series gets its look by itself from its first photos: paper and ink from the opening photo, and a layout (busy edges, `framed`; a landscape first, `cover`; two verticals first, `pair`; else `single`). It says so under Look. It never touches a look saved by hand or a series that had photos; what is being chosen while it is on its way stays, and the rest is filled. Where no ink can be read on a gradient, the saved paper is the one colour of it.
- On a black backdrop (black at most of its edges, their top included) the paper is that black, whatever of the sitter reaches its edges, and the inks are light ones: from makeup and clothes before skin.
- Whatever dragging does, a button does too.

### The editor of a series

One page, one form, one Save. All it holds is saved together or not at all.

- A bar that stays in sight: the way back, the title, whether it is published, how saving stands, "Undo changes", "Save" and, on a draft, "Publish", which saves too. On a phone, a draft with nothing unsaved has Publish where Save was, and Undo and Save come back with a change; without the script Publish is at the end of Details. A save made by the pointer leaves no ring on the tab it returns to; one made by keys does.
- On a laptop (from 1024 px) the page does not scroll: four parts (Photos, Look, Credits, Details), shown one at a time as tabs, scroll in a column beside the preview. The address keeps the part, so that Save, Undo and a refusal come back to it. A line below says which tab is chosen; nothing is underlined. On a phone the preview stays at the top, small, and lets go while a keyboard is up.
- The bar says "Saved" or "Not saved yet. The site has not changed.", and Save and Undo are quiet with nothing to save. Going back by hand to what is stored counts as saved. Undo asks once and opens what is stored; leaving with something unsaved asks.
- What is missing is a short list that leads to the part with each thing, folded to one line when it is long.
- Photos: a contact sheet three across, each photo cropped to its frame around its focus point. A tap or tick opens the series with it, marked in words ("Opens", "Second"); it is dragged by itself, and a small "Edit" leads to its page. The buttons that move it show to the keyboard, and always without the script. Added photos are saved at once, and what was added folds into one line, what failed staying with its reason. Until an opening is chosen, the marks, the preview and what is stored follow the photos as they arrive.
- Only while the opening begins with a horizontal photo, a switch above the sheet says what taps choose, "Computer" or "Phone", with one line: why phones show another; with no vertical photo, that they show almost all of this one; or, for a chosen horizontal one, that they crop it, with the way to its focus point. The switch says what a tap does, so the hint over it keeps to the order. It is remembered with the preview's page and screen, and after a load the two agree. The sheet marks the phone's photo "Phone", chosen or not. With Phone, a tap chooses it, a tap on the chosen one goes back to the automatic one, and the preview turns to the home page on a phone. A choice stays stored while the opening is vertical. Without the script each photo has a radio, "On phones", beside "The first vertical one" ("Automatic" with no vertical).
- Tapping chooses the opening as the layout has room: one photo for `cover` and `single`, two for `pair` and `framed`. A new one takes the place of the oldest, and the last cannot be unticked. A layout with less room shows and saves the first alone; going back before saving brings the second again.
- Look: the four layouts drawn with the series' own photos and paper; up to five ready pairs of paper and ink, the one in use marked and the stored one kept on offer; and, folded, "Choose my own colours", with the figure of the contrast. Outside the fold the contrast is spoken of only when the ink is hard to read, in plain words.
- The pairs come from the colours of the photos, those that open the series first (six photos at most): inks that are vivid in them and unlike in hue, at most one grey or white; papers from the backdrop of an opening photo or from a colour the photos are known for, never from skin. Every pair reads at 4.5:1 or better.
- Credits: no "Up" on the first row, nor "Down" where nobody is below.
- Details: a title, with another in English only if asked for; the kind of work; the magazine on an editorial alone; "Show it on the home page"; the address, folded; "Take it off the site" (which says that it saves too only while something is unsaved) and "Delete this series".
- A new series has a place on the home page, the last one. A draft without a place stays off its papers, and is told so.
- A save that is refused keeps all that was typed and leads to the part that is wrong. So does one the server fails to write, which says it was not saved.
- With large text the bar wraps and grows, breaking no word, and on a phone the preview gives way to it. A series changed elsewhere since the page was opened is not written over: the page says so, and saving again writes what it holds.
- Without the script everything works but uploading and drawing what is not saved. Enter saves, and never publishes, removes or moves.
- The preview shows the page as it would be saved: the home page on this series or the series page, on a laptop's screen or a phone's (below 1024 px, a phone alone), with where it stands among the papers, the way to their order and the saved pages, the last three once there is a photo. It follows each choice, waits while words are typed, says in words when it cannot be drawn, and keeps its scroll. The home page is to be looked at, not used; the series page can be scrolled. Without the script it shows what is saved.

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
