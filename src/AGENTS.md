# Application source

Read the [site shell](../docs/architecture/site_shell.md) for routing, shared layout, and metadata changes. For changes in shared components or libraries, use the relevant architecture topic.

- [Liquid Chrome](../docs/architecture/liquid_chrome.md) for the canvas, simulation, and input.
- [Gear timeline](../docs/architecture/gear_timeline.md) for Uses data derivation and interaction.
- [Music](../docs/architecture/music.md) for public data, artist profiles, and playback.
- [Site analytics](../docs/architecture/site_analytics.md) for interaction attribution and delivery.

Follow the root instructions and design handoff. Pages and layouts are Server Components unless they need browser APIs. Keep the canvas mounted in the root layout across client navigation. Use semantic headings, native controls, Next.js links for internal navigation, and shared design tokens. Preserve the original chrome shading in `lib/blob.js` while using `lib/blob-physics.ts` for the user-requested independent particle gravity and inertial click bursts.

Inner pages blur the background, ease animation to 4% of homepage speed, and remove pointer listeners. Returning Home clears the blur and eases back up to full speed. Route changes and tab visibility must not reset particle positions or velocities. Keep page entrance animations outside the persistent background and header.

Hit-test clicks against the rendered surface. Apply eased velocity impulses and local burst shapes only to the clicked bubble and its connected component, using the surface-gap threshold. Empty-space clicks must not burst any bubbles. Keep gradual recovery and individual pointer gravity.

Preserve immutable root identities and volumes. An isolated root or its fragments can split into equal half-volume pieces, down to one thirty-second of the root's volume (five split levels). Normal clicks separate attached different roots without further fragmentation. Pew impacts also split only the hit particle, while pushing its connected component apart. Minimum-size pieces still receive a velocity impulse. Same-root fragments coalesce on contact after a cooldown, conserving volume and restoring the original count and exact sizes; complete roots never over-merge. Ease the displayed volume and merge positions, and pass actual dynamic radii/counts to the shader. Keep CPU hit-testing and the shader's surface field in sync. Allow up to 128 fragments within the device's uniform limit, and lower the canvas pixel budget as fragment counts rise.

Use the order-independent exponential surface union and its analytic normals. Blend widths are properties of individual blobs; do not vary them with spatially blended radii or burst states, which creates creases in surface normals. Keep the conservative march distance and connection gap consistent with that field. Click impulses reach nearly full velocity in about 55 ms while preserving position and velocity at the instant of the click.

On Home, holding the right mouse button over the canvas multiplies cursor gravity by ten and suppresses the mouse context menu there. Preserve native context menus on links and controls. Release, cancellation, window blur, and navigation must clear the boost. Fast particles can split from velocity alone, with equal-volume fragments, opposite separation impulses, and a cooldown; recent click and pellet bursts must settle before velocity can trigger another split. Preserve total actual and displayed root volumes during partial splits and merges.

All pages must remain readable with reduced motion and without WebGL. Follow the OS theme by default, with a desktop-only animated sun/moon icon styled like the other navigation items. Do not show the theme control in the mobile menu. Persist explicit `light` or `dark` choices in `localStorage["imjosh.in:theme"]`. Keep print-specific résumé behavior in the global print stylesheet.
