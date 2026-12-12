---
version: 3
name: Buku Rembug
description: A community agreement book with one indigo interface, a vermilion seal, and clear, spacious records.
colors:
  cover: "#0E0C27"
  cover_deep: "#060318"
  cover_raise: "#1C1C3C"
  on_cover: "#ECEFFE"
  paper: "#F2EFE6"
  paper_deep: "#E8DFCB"
  rail: "#DDD2BE"
  ink: "#131C15"
  ink_soft: "#4D574F"
  rule: "#D1C8B6"
  indigo: "#1A1740"
  indigo_inline: "#292850"
  indigo_deep: "#B9BBD8"
  indigo_soft: "#E2E4FF"
  indigo_lift: "#424363"
  vermilion: "#B32F25"
  vermilion_inline: "#5D0000"
  vermilion_deep: "#F4A79B"
  vermilion_soft: "#FBDCD7"
  vermilion_lift: "#D67669"
  moss: "#1D4D32"
  moss_inline: "#07371F"
  moss_deep: "#ABC6B4"
  moss_soft: "#D1EAD9"
  moss_lift: "#577862"
  brass: "#9A7B37"
  brass_inline: "#3C2B00"
  brass_deep: "#CDBC98"
  brass_soft: "#E8D5AF"
  brass_lift: "#C5AE7F"
typography:
  display:
    family: "Manrope"
    weights: [500, 700]
    usage: "Page titles, verdict headlines, the wordmark"
  body:
    family: "Plus Jakarta Sans"
    weights: [400, 500, 600]
    usage: "Prose, labels, forms, buttons"
  data:
    family: "IBM Plex Mono"
    weights: [400, 500]
    usage: "Amounts, addresses, deal IDs, timestamps, countdowns"
radii:
  none: "0px"
  hair: "2px"
spacing:
  unit: "4px"
  page_gutter: "clamp(22px, 5vw, 72px)"
  section: "64px"
motion:
  hover: "120ms cubic-bezier(0.2, 0, 0, 1)"
  enter: "320ms cubic-bezier(0.16, 1, 0.3, 1)"
  exit: "160ms cubic-bezier(0.4, 0, 1, 1)"
  stamp: "460ms cubic-bezier(0.34, 1.4, 0.64, 1)"
---

# Buku Rembug

## Overview

Rembug records community trade agreements, holds the agreed funds in a contract,
and lets evidence determine the remedy when a trade goes wrong. The visual
identity is an agreement book and its seal.

The entire frontend uses the hero's deep indigo palette: header, landing chapters,
application routes, forms, contract reference and footer. Material colours in the
frontmatter remain available to the seal artwork; interface colours are the
semantic tokens in `frontend/src/styles/tokens.css`.

## Interface colours

- Surface `#0E0C27`, inset `#0A081E`, raised `#17152F`, hover `#211E3D`.
- Primary text `#ECEFFE`, secondary text `#B7B4CD`.
- Divider `#34304F`, control border `#5D567A`.
- Actions use vermilion `#B32F25` with pale text; text accents use `#F4A79B`.
- Agreement metadata uses indigo `#C9C5E8`; record labels use brass `#C5AE7F`.
- Completed states use moss `#ABC6B4`. Tint backgrounds stay dark.

Use semantic tokens for interface colours, material tokens for the seal artwork.
Do not reintroduce pale page backgrounds or dark text on indigo. Text and controls
must stay legible on their actual surface, including hover and selected states.

## Typography

- Manrope 600/700 for headings and the wordmark. Page titles are 30–44px;
  hero titles 34–60px. Line-height is at least 1.1, with deliberate line breaks.
- Plus Jakarta Sans 400/500/600 for prose and controls. Body text is 15–16px with
  1.75 line-height; prose stays near 56 characters per line.
- IBM Plex Mono 400/500 for amounts, addresses, docket IDs and timestamps.
- Form labels use sentence case at 13px. Metadata may use uppercase at 11–12px.

## Layout

Every header, main area and footer shares a centred 1240px content measure and
responsive outer gutters of `clamp(22px, 5vw, 72px)`. Application pages have two
columns: a flexible article and a 260–300px contract reference, separated by
40–72px. There is no unused rail column. Below 980px they stack.

Main content starts 64px below the header on desktop, 40px on smaller screens.
Reference panels have 24px internal padding on every side. Sections use 36–72px
vertical spacing. Rows keep labels and values aligned without crowding.

The hero pairs its argument with one seal plate. The worked docket follows in its
own section. Its verdict stamp sits below the sheet, clear of fields and Replay.

## Controls and shapes

Use a restrained 6px radius for controls and functional panels. Fields have a
48px minimum height, 12px by 14px padding and a visible border on an inset indigo
surface. Buttons are at least 44px high. Textareas have generous writing space.
Selected tabs and role choices use a lifted indigo surface and a seal accent.

Use fine dividers for records; raised surfaces identify actual functional groups.
Keep focus visible and reduced motion respected. No glass, neon, or decorative
shadows on application chrome. Physical shadows belong to the 3D seal.

## Identity

The favicon is an authored vermilion wax seal with a pale `[r]` mark on indigo.
`public/favicon.svg` is the vector source; ICO, PNG and Apple touch variants carry
the same geometry. Favicon links and the dark theme colour live in `index.html`.

## The 3D seal (hero only)

The hero's animated object is **the seal**: an indigo stamp die and vermilion wax
on ruled paper — the moment a deal becomes a record. Not a particle field, not a
torus, not a floating logo.

- Scene: an indigo ground, warm studio lighting and physical seal materials in
  indigo, vermilion, brass and cool highlights.
- Beat: the die descends, presses, the vermilion wax deforms and spreads, the die
  lifts clear of the mark. It then holds and restarts on a long, uneven
  cycle — it must never read as a spinner.
- An orthographic camera keeps the entire press travel in frame at every aspect
  ratio. Pointer gives restrained camera and light parallax; scroll gently lifts
  the camera. Touch uses the same path, no drag.
- It is decorative: `aria-hidden`, no interaction, never hijacks scroll.
- Fallback ladder — no WebGL, `prefers-reduced-motion`, save-data, or a viewport
  under 720px: a single composed still (the pressed seal) drawn in CSS from the
  same palette. Never an empty rectangle, never a spinner.
- Budget: one renderer, DPR capped 2 (1.5 on mobile), ≤ 120k triangles, ≤ 40 draw
  calls, paused on `document.hidden` and when off-screen, fully disposed on
  unmount.

## Background motion

The interface carries one restrained indigo atmosphere. Two low-contrast layers
move slowly behind the text:

- Fine ledger rules drifting upward, ~40s per cycle, masked behind the content.
- A low-contrast indigo and brass wash breathing over 26s, with a separate
  28s drafting rule inside the dark cover. The rule never moves the text.

Rules: slower than the reader's eye and barely visible around text. No particles
or dot grids. Ambient washes stay in the existing colour families.
`prefers-reduced-motion` freezes both layers to their composed still.

## Motion

Motion is restrained and physical, never decorative:

- Hover/focus: 120ms, `cubic-bezier(0.2, 0, 0, 1)` — colour and underline only.
- Enter (route change, new ledger row): 320ms, `cubic-bezier(0.16, 1, 0.3, 1)`,
  translateY 8px + fade.
- Exit: 160ms, ease-in, fade only.
- Verdict stamp: 460ms with a slight overshoot
  (`cubic-bezier(0.34, 1.4, 0.64, 1)`): scale 1.06 → 1, rotate -3deg → -2deg. It
  plays once when a resolved verdict is revealed, and never loops.
- Countdowns tick without animation; no pulsing.

Respect `prefers-reduced-motion`: all transforms become opacity-only and the stamp
appears instantly.

## Components and copy

Keep navigation, CTA names, states and validation messages consistent across all
routes. Buttons name the action. Money uses mono and GEN; addresses remain
copyable and wrap safely. Show actual contract limits next to affected actions.
Empty states explain the next step. Preserve wallet and contract behaviour when
changing presentation. Write product copy in plain English.
