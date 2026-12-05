# Site analytics

## Overview

A single root observer owns GA4 pageviews and shared interactions. Feature components report actions and attach the public context needed to attribute them.

## Architecture

### Key concepts

- **One visit per pathname change.** `SiteAnalytics` watches the pathname and delegates link and scroll tracking. The sender deduplicates pageviews and retains the previous tracked URL for attribution. Query-only changes such as timeline and period selections use interaction events. [Root observer](../../src/components/site-analytics.tsx) · [Sender and route titles](../../src/lib/analytics.ts)
- **Qualified observations.** Exposure, hover, and inspection events qualify after a dwell period. Repeated inspections and hovers deduplicate by their full context. The observer filters out hidden and inert content. [Root observer](../../src/components/site-analytics.tsx) · [Event contract](../analytics.md#event-contract)
- **Context at the source.** The shared context helper reads stable data attributes from an element and its ancestors. Music cards capture that context when opened and carry it into the portal so the reported item stays tied to the section and period that displayed it. [Context helper](../../src/lib/analytics-context.ts) · [Music entity links](../../src/components/music-entity-link.tsx)

### Services and jobs

Feature handlers use `trackEvent` for completed actions. `countEvent` batches frequent actions by event and original context for five seconds, sending the exact `interaction_count`. Navigation, tab hiding, and page exit flush pending counts. [Sender](../../src/lib/analytics.ts) · [Root observer](../../src/components/site-analytics.tsx) · [Analytics tests](../../tests/analytics.test.ts)

### Infrastructure

Production collection requires a configured measurement ID and an approved hostname. Explicit debug mode supports local verification. The sender honors Do Not Track and Global Privacy Control, disables advertising signals, and strips arbitrary URL parameters. The reporting guide owns GA4 setup, event definitions, and verification. [Sender](../../src/lib/analytics.ts) · [Reporting guide](../analytics.md)
