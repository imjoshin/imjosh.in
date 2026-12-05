# Liquid Chrome

## Overview

One WebGL canvas provides the shared chrome background. Home exposes the interactive simulation, and inner pages keep the same simulation moving slowly behind the content.

## Architecture

### Key concepts

- **Canvas lifetime.** `BlobCanvas` initializes the renderer on demand and forwards route changes to the existing engine. Inner pages blur the canvas and disable its pointer interactions while easing the simulation to a lower speed. Visibility and reduced-motion preferences pause the engine, and the page stays readable without WebGL. [Canvas](../../src/components/blob-canvas.tsx) · [Renderer](../../src/lib/blob.js)
- **Volume and root identity.** Each starting particle has an immutable identity and volume. Eligible splits create equal-volume fragments. Fragments of the same root can merge on contact after a cooldown until they restore the original volume. Different roots retain separate identities even when their rendered surfaces join. [Simulation](../../src/lib/blob-physics.ts) · [Physics tests](../../tests/blob-physics.test.ts)
- **One surface model.** The renderer preserves the design handoff’s chrome shading. Hit-testing and particle connection checks use the same smooth surface model so interactions follow the visible shape. The renderer chooses its particle capacity from available WebGL uniforms and lowers the pixel budget as particle count grows. [Renderer](../../src/lib/blob.js) · [Simulation](../../src/lib/blob-physics.ts) · [Design handoff](../design/handoff.md)

### Routes and views

On Home, pointer gravity adds to the particle forces. Right-button hold boosts that gravity, and release, cancellation, blur, or navigation clears it. A normal click hit-tests the surface and applies a local burst to the hit particle and its connected group. Pew mode adds projectiles that can split the particle they hit. Completed bursts, shots, and hits use the shared analytics counters. [Input handling](../../src/lib/blob.js) · [Pew mode](../../src/lib/blob-pew.ts) · [Site analytics](site_analytics.md)
