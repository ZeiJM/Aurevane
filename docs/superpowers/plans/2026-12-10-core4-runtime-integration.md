# Core 4 runtime integration implementation plan

## Goal

Use the Owner’s Core 4 code to improve Aurevane’s world, battlefield, and appearance runtime while preserving established presentation and gameplay authority.

## Reference

TheNinjaRPG Core 4 archive commit `4c4d92340a2eca7c43f8ea704782abd43c5fedf2`. Aurevane’s Art Bible, World, Combat, and existing layouts govern the integration.

## Work and verification

1. Add the Core 4 flat-top odd-column hex geometry to a shared combat spatial module. Pin it per supported new encounter. Preserve legacy saved boards, guide scenarios, and their action shapes. Check distance, all neighbors, exact Line lanes, blocked sight, and old board behavior. Trace AI and player preview through server movement, target selection, forced movement, and saved viewer state.
2. Connect both participant and spectator boards to the same Aurevane tile projection. Reuse existing tokens, terrain colors and imagery, Ground effects, cockpit, Disciplines, Skill icons, Chronicle, and input handlers. Check desktop and touch hit regions, width and height, raised tiles, and frozen/steam/void markers.
3. Reuse decoded public map art across Local Map and Atlas transitions with bounded Core 4 scene leases. Keep the local renderer on its native browser frame loop. Make the Atlas controls available as soon as the player switches modes and warm the globe artwork on intent. Generate the detailed globe terrain and settled software frames off the main thread. Verify the existing mobile crowd and sustained desktop walking budgets.
4. Deduplicate decoded appearance previews and retain the last complete look during rapid selection or failures. Load the full builder when opened and request the original authored portrait files directly for previews. Reuse the existing portrait, sprite, appearance token and validation contracts. Verify shared in-flight work, retry after errors, bounded caching, dialog loading and responsive layout.
5. Compare the patch against refreshed `origin/main`, run `pnpm check`, then run focused native World, battle, and appearance coverage. Record head SHA, actual check results and rollout conditions in a new PR. Production is a separate release action.

## Aurevane visual refresh

Use Aurevane’s own ink, river teal, antique brass and warm parchment across the entry, header, shared panels, and appearance dialog. Preserve semantic Skill and status colors and existing layout and keyboard behavior. Use the original citadel loggia painting through separate small desktop and mobile WebP derivatives, with the master digest and dimensions in the adjacent provenance record. Check the public entry, focus rings, responsive fit and asset requests in Chromium. The battle keeps its authored art and current combat presentation.

## December 11 overworld and character creation revision

Use the Owner-supplied Core 4 travel implementation as the reference for retained WebGL terrain meshes, viewport bounds and incremental sector preparation. `core4-travel-terrain.ts` holds the meshes in a persistent world container and uploads one completed terrain raster per warm slice. Treat sector addresses as coordinates into one walkable world. Preserve the shared camera across sector receipts. The current Aurevane ground and coast painters supply textures, bridges, scenery and water. Missing terrain can draw on the foreground canvas while neighboring meshes continue to render. WebGL unavailability and context loss use the Canvas path. The server still owns route legality, saved coordinates, ferries and private visibility.

The character studio applies Core 4’s logical wardrobe-slot editing and render-time replacement rules to Aurevane’s original painted rigs. The Human studio exposes independently selectable faces, hair, garments, accessories and pigments. Existing race presets are still available. Portraits, the world walk and battle previews share the saved recipe. Version 8 URLs use the existing painted recipe validation in the database and keep their own public identity. Apply the additive appearance migration before any rollout that enables saving these choices.

Run `pnpm check` and the World timing repeat and Living Atlas browser workflows on the revised head. Living Atlas must exercise the WebGL terrain, its context-loss fallback and Isola ferries. The character browser suite must create a modular appearance, reload it from account settings and preserve independent selections. Judge the walking lag against the existing movement and continuity budgets. The previous candidate’s Atlas load measurements apply to Atlas only.
