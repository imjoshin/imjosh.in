# Gear timeline

## Overview

Uses reconstructs the equipment on hand at the end of a selected month. The same history provides a Changes timeline for the selected year.

## Architecture

### Data model

Each gear record has an acquisition date and either an active flag or a retirement date. The source preserves year, month, or day precision and records replacements explicitly. Display categories are a projection of the source subtypes. For example, AV presents webcams and microphones together while their records retain their own types and history. [Gear records](../../content/uses.ts) · [Inventory derivation](../../src/lib/uses.ts)

### Services and jobs

`usesAt` includes items acquired through the month’s cutoff and removes items retired by then. It also checks prior ownership to distinguish an empty category before its first acquisition from one that used to contain gear. `buildEvents` derives acquisition and retirement entries from the same records and sorts tied dates with retirements first. [Inventory and event derivation](../../src/lib/uses.ts) · [Timeline tests](../../tests/uses.test.ts)

### Routes and views

- **Selection.** The server renders an initial month. The explorer uses the visitor’s local month and URL on hydration. The thumb moves continuously, while the displayed inventory rounds to a month. Committing a selection updates browser history with `?month=YYYY-MM` while retaining the thumb’s fractional position. Back and Forward restore the month from the URL, and legacy `?year=YYYY` links open at year-end, capped at the current month. [Uses page](../../src/app/uses/page.tsx) · [Explorer](../../src/components/uses-explorer.tsx)
- **Layout.** Each card reserves the largest rendered snapshot for that category at the current width. Sizing derives distinct inventories at acquisition and retirement boundaries, using inert copies of the visible summary. Measured row spans enable staggered packing while the DOM stays in category order. An ordinary grid displays before measurement. [Snapshot derivation](../../src/lib/uses.ts) · [Explorer styles](../../src/components/uses-explorer.module.css)
- **Changes.** At desktop widths the panel sits beside the full grid and scrolls within its height. At smaller widths it follows the cards. Month headings group dated entries, and year-only events have their own group. Changing years resets the panel’s scroll. The date control sticks below the measured header. [Explorer](../../src/components/uses-explorer.tsx) · [Explorer styles](../../src/components/uses-explorer.module.css) · [Gear product images](../gear-assets.md)
