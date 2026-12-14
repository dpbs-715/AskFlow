---
name: AskFlow
themes:
  light:
    bg: '#faf8f4'
    surface: '#ffffff'
    cover-bg: '#f4f1ea'
    cover-verso-bg: '#ebe6dc'
    ink: '#141311'
    body: '#3e3b36'
    muted: '#6c675e'
    accent: '#865e14'
    accent-ink: '#faf8f4'
    accent-hover: '#6b4a0d'
    action-bg: '#141311'
    discuss: '#b04324'
    recommend: '#20634a'
    error: '#a82834'
  dark:
    bg: '#090908'
    surface: '#111110'
    cover-bg: '#0e0e0c'
    cover-verso-bg: '#171613'
    ink: '#f5f4f0'
    body: '#c2bfb8'
    muted: '#908c84'
    accent: '#eac474'
    accent-ink: '#090908'
    accent-hover: '#f3d492'
    action-bg: '#eac474'
    discuss: '#df7e5d'
    recommend: '#7cc2a2'
    error: '#e6787e'
typography:
  display: "'Bodoni Moda', 'Bodoni 72', Didot, 'Songti SC', 'Noto Serif CJK SC', serif"
  body: "'DM Sans', 'Avenir Next', 'PingFang SC', 'Hiragino Sans GB', 'Noto Sans CJK SC', sans-serif"
  detail: "'JetBrains Mono', 'SF Mono', Menlo, monospace"
---

# AskFlow web interface

## Overview

A minimalist editorial review sheet combining typography-first hierarchy, crisp 1px hairlines instead of card chrome, generous spacing, and zero redundant descriptive boilerplate.

## Themes & Color

Supports both Dark (warm obsidian `#090908` with champagne gold `#eac474`, inspired by `dpbs.site`) and Light (warm cotton paper `#faf8f4` with deep charcoal ink `#141311` primary actions and antique bronze-gold `#865e14` accents). Defaults to the OS color scheme and persists manual toggles in `localStorage`.

All structural lines, surface washes, focus rings, and text selections derive from core theme primitives via `color-mix()` in `apps/web/src/base.css` so no component hardcodes colors.

- **Champagne Gold / Antique Bronze (`--accent`)**: Progress, answered states, selected options, confirmed decisions, focus rings, and dark-mode primary actions (`--action-bg` uses charcoal ink `#141311` on light paper and champagne gold `#eac474` on obsidian).
- **Terracotta Coral / Rust (`--discuss`)**: Discussion flags, high-priority labels, and closed-review notices—shifted red-clay to stay unmistakable from gold.
- **Eucalyptus Sage / Botanical Pine (`--recommend`)**: Recommended option badge and rationale. A recommendation never gets a selection border unless selected.
- **Archival Crimson / Muted Rose (`--error`)**: Load and validation errors.

## Focus & Interaction

Bordered inputs (`<input>`, `<textarea>`), option rows (`.choice`), ghost buttons, circular/pill controls, and index tiles use shape-following `box-shadow` focus rings (`--focus-border`, `--focus-ring`, `--focus-ring-offset`) with `outline: 2px solid transparent` preserved for high-contrast modes—avoiding double-box outlines on text fields. Keyboard focus on radio/checkbox controls promotes cleanly to the full option row via `:has(input:focus-visible)`.

## Brand Mark

`apps/web/src/mark.svg` depicts two option paths converging into a single square decision node in obsidian and champagne gold. The header and page loader render the same geometry inline bound to `--mark-bg` and `--mark-ink` so they stay synchronized with manual theme toggles; the standalone favicon adapts via `prefers-color-scheme`.

## Typography

Three self-hosted Latin faces paired with native CJK fallbacks:

- **Display (`Bodoni Moda` / `Songti SC`)**: Brand wordmark, flow title (`h1`), and section titles (`h2`) at regular 400 weight.
- **Body (`DM Sans` / `PingFang SC`)**: Question titles (`h3`), option labels, descriptions, and form controls.
- **Detail (`JetBrains Mono`)**: Tabular question numbers (`01`, `02`), progress ratios, metadata tags, timestamps, and the `EN / 中` pill switch.

## Layout & Restraint

Questions sit directly on the page background separated by 1px horizontal hairlines—no nested card boxes or drop shadows. The left sidebar stays minimal with a 2px progress hairline and sharp-cornered (`0px`) numbered index tiles; at `54rem` and below it collapses into a sticky disclosure bar. Omit self-evident descriptive copy while preserving all user-authored question content, comparison tables, accessibility labels, and status feedback.

## Cover & Book Page-Curl Motion

Unjoined guests visiting an open shared review arrive on a full-bleed minimalist cover (`FlowCover.vue`) aligned to the worksheet's two-column editorial grid, showing section/question/confirmed counts, the `Bodoni Moda` title, Markdown overview, nickname join form, and a secondary **View only** entry—without floating card chrome or decorative border bars. Local preview provides an optional **Cover** toggle in the header.

Entering the worksheet from the cover runs a zero-dependency WebGL2 cylindrical page-curl shader (`book-curl.ts` / `BookStage.vue`) driven by GSAP: a Retina 2D Canvas snapshot of the cover bends across a `128 × 80` 3D subdivided cylinder mesh with curved shading, a matte archival paper verso, and a dynamic cast shadow sweeping across the live worksheet underneath. On completion, all GPU buffers and textures are disposed and the canvas unmounts cleanly so sticky positioning and native interactions remain unaffected. Respects `prefers-reduced-motion` and falls back to an instant swap when WebGL2 is unavailable.
