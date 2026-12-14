---
name: AskFlow
themes:
  light:
    bg: '#f8f8f6'
    surface: '#ffffff'
    ink: '#14171c'
    body: '#3b4048'
    muted: '#616770'
    accent: '#1f4e84'
    accent-ink: '#f8f8f6'
    accent-hover: '#173d68'
    discuss: '#9e4614'
    recommend: '#1e664b'
    error: '#ad2a36'
  dark:
    bg: '#0c0e11'
    surface: '#14171c'
    ink: '#f0f2f5'
    body: '#b8bec7'
    muted: '#8b939f'
    accent: '#7aa7e0'
    accent-ink: '#0c0e11'
    accent-hover: '#94baea'
    discuss: '#e59a54'
    recommend: '#76c2a1'
    error: '#ec7e86'
typography:
  display: "'Bodoni Moda', 'Bodoni 72', Didot, 'Songti SC', 'Noto Serif CJK SC', serif"
  body: "'DM Sans', 'Avenir Next', 'PingFang SC', 'Hiragino Sans GB', 'Noto Sans CJK SC', sans-serif"
  detail: "'JetBrains Mono', 'SF Mono', Menlo, monospace"
---

# AskFlow web interface

## Overview

A minimalist editorial review sheet combining typography-first hierarchy, crisp 1px hairlines instead of card chrome, generous spacing, and zero redundant descriptive boilerplate.

## Themes & Color

Supports both Light (alabaster paper `#f8f8f6` with archival Prussian ink `#1f4e84`) and Dark (obsidian slate `#0c0e11` with luminous slate-cobalt `#7aa7e0`). Defaults to the OS color scheme and persists manual toggles in `localStorage`.

All structural lines, surface washes, focus rings, and text selections derive from core theme primitives via `color-mix()` in `apps/web/src/base.css` so no component hardcodes colors.

- **Archival Ink / Slate-Cobalt (`--accent`)**: Progress, answered states, selected options, confirmed decisions, focus states, and compact primary form actions (`--action-bg`).
- **Burnt Ochre / Terracotta (`--discuss`)**: Discussion flags, high-priority labels, and closed-review notices.
- **Pine Sage (`--recommend`)**: Recommended option badge and rationale. A recommendation never gets a selection border unless selected.
- **Archival Crimson / Muted Rose (`--error`)**: Load and validation errors.

## Focus & Interaction

Bordered inputs (`<input>`, `<textarea>`), option rows (`.choice`), ghost buttons, circular/pill controls, and index tiles use shape-following `box-shadow` focus rings (`--focus-border`, `--focus-ring`, `--focus-ring-offset`) with `outline: 2px solid transparent` preserved for high-contrast modes—avoiding double-box outlines on text fields. Keyboard focus on radio/checkbox controls promotes cleanly to the full option row via `:has(input:focus-visible)`.

## Brand Mark

`apps/web/src/mark.svg` depicts two option paths converging into a single square decision node. The header renders the same geometry inline bound to `--accent` and `--accent-ink` so it stays synchronized with manual theme toggles; the standalone favicon adapts via `prefers-color-scheme`.

## Typography

Three self-hosted Latin faces paired with native CJK fallbacks:

- **Display (`Bodoni Moda` / `Songti SC`)**: Brand wordmark, flow title (`h1`), and section titles (`h2`) at regular 400 weight.
- **Body (`DM Sans` / `PingFang SC`)**: Question titles (`h3`), option labels, descriptions, and form controls.
- **Detail (`JetBrains Mono`)**: Tabular question numbers (`01`, `02`), progress ratios, metadata tags, timestamps, and the `EN / 中` pill switch.

## Layout & Restraint

Questions sit directly on the page background separated by 1px horizontal hairlines—no nested card boxes or drop shadows. The left sidebar stays minimal with a 2px progress hairline and sharp-cornered (`0px`) numbered index tiles; at `54rem` and below it collapses into a sticky disclosure bar. Omit self-evident descriptive copy while preserving all user-authored question content, comparison tables, accessibility labels, and status feedback.

## Cover Folio & Motion

Unjoined guests visiting an open shared review arrive on a centered editorial cover folio (`FlowCover.vue`) displaying the questionnaire title, Markdown overview, section/question counts, nickname join form, and a secondary **View only** entry. Local preview provides an optional **Cover** toggle in the header so authors can inspect the same cover experience.

Entering the worksheet from the cover runs a GSAP 3D book page-turn timeline (`BookStage.vue` / `motion.ts`) hinged on the left spine with dynamic crease shading, then clears all inline transform and perspective properties so sticky positioning remains intact. Supporting micro-interactions (editorial entrances, smooth note/alternative disclosures, mobile index drawer, GPU progress bar fill, and subtle selection settles) are driven by GSAP with scoped `gsap.context()` cleanup and full `prefers-reduced-motion` compliance.
