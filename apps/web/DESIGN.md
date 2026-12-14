---
name: AskFlow
colors:
  ink: '#17233c'
  body: '#384964'
  muted: '#596a84'
  paper: '#ffffff'
  canvas: '#f3f6fb'
  line: '#dce3ee'
  control-line: '#c9d4e4'
  field-line: '#aebdd4'
  blue: '#3058cd'
  blue-dark: '#2243a1'
  blue-wash: '#eaf0ff'
  amber: '#92500a'
  amber-wash: '#fff3da'
  recommendation: '#176455'
  recommendation-wash: '#e0f5ed'
  error: '#ac303c'
typography:
  headline: { fontSize: '2rem', lineHeight: 1.3, letterSpacing: '-0.035em' }
  title: { fontSize: '1.25rem', fontWeight: 650, lineHeight: 1.3 }
  label: { fontSize: '0.875rem', fontWeight: 550 }
rounded:
  badge: '0.3rem'
  index: '0.45rem'
  field: '0.55rem'
  sheet: '0.9rem'
  progress: '1rem'
components:
  button-primary:
    backgroundColor: '{colors.blue}'
    textColor: '{colors.paper}'
    rounded: '{rounded.field}'
    padding: '0.6rem 0.95rem'
  question:
    backgroundColor: '{colors.paper}'
    textColor: '{colors.ink}'
    rounded: '{rounded.sheet}'
---

# AskFlow web interface

## Overview

A review sheet for people who need to find their own questions, compare options, and distinguish an answer from a suggestion. The numbered index and the questions use the same order.

## Colors

Use blue for actions and answered questions, amber for discussion, and green for recommendations. Pair state colors with a label or icon. A recommendation never gets a selection border unless the participant selects it.

## Typography

Use the system sans-serif stack with tabular figures for counts and question numbers. Keep numbers on one line. The flow title and question titles step down to 1.625rem and 1.125rem on small screens.

## Layout

Keep sections in a continuous column. The desktop index stays visible beside the questions. At 54rem and below, collapse the index into a sticky disclosure. Wide comparison tables scroll inside their description, never across the whole page.

## Elevation & Depth

Use a cool canvas, white writing surfaces, and thin borders instead of shadows.

## Components

Use native radios for one choice and checkboxes for multiple choices. Make the entire label clickable. Keep the note and discussion controls separate from the answer options. Render discussion in the index even when an answer is present. For a confirmed question, show the locked decision in a blue-tinted summary with the source name and confirmation time. Keep personal answers and other replies separate below it.
