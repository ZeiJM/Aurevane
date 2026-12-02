# Painterly 2.5D World character sprites

**Type:** Character art and World animation

**Scope:** The existing World player and NPC appearance roster in PR #1068

**Status:** Reference scout rendered. All 160 authored variants have versioned World sheets. Desktop and mobile roster review is pending.

The white-haired scout establishes the reference for the slightly overhead north-up camera, the split navy cloak, platinum hair and the gold-and-silver Aurevane clasp. Develop each existing character from their own art so that hair, outfit, equipment silhouette and skin tone remain recognizable. Preserve existing players’ selected appearances and NPC identities.

## Coverage

- The authored catalog contains 80 character identities with two variants each. Match each current identity with a reviewed model and four correctly oriented views. Preserve asymmetric equipment placement.
- World also accepts saved appearance recipes from versions 1–6. Cover those composable wardrobes through their supported body, clothing, hair, equipment and color selections. A finite replacement atlas list cannot cover all saved recipes.
- Compare the World NPC roster with both appearance sources. Verify any NPC using a dedicated sprite in its own scene.

## Output

Use one articulated model per identity or composable appearance. Render front, back, left and right idle poses and eight walk frames per direction, with a stable foot anchor and cloth motion appropriate to each outfit. The runtime deliverable is a transparent, versioned WebP atlas using the existing frame order, cache and visible-actor budget. Preserve the existing battle-specific poses and historical catalogs.

Review the complete roster’s silhouettes at normal zoom on desktop and mobile. Verify arrow keys, WASD, click-to-walk, starts, stops and quick reversals. Compare the upgraded roster on the same populated route and report p95 frame time, decoded RGBA sprite bytes and cold asset payload size. Include real World screenshots and a clip showing all four directions.

The reproducible scout render and its World preview evidence are in [the sprite verification folder](../../docs/verification/2026-12-01-world-sprite-roster/).

The roster pass uses each character's existing painted views to retain its appearance. It adds a distinct eight-frame gait to every facing. Recipes 1–6 render their selected wardrobe into the same two-row format. The source facings and their handedness follow the existing art. The scout is the separately rigged reference for any later hand-authored replacements.
