# New engine integration plan

## Goal

Use the Owner’s supplied code for the new engine to improve Aurevane’s world, battlefield, and appearance runtime while preserving established presentation and gameplay authority.

## Reference

TheNinjaRPG source archive for the new engine at commit `4c4d92340a2eca7c43f8ea704782abd43c5fedf2`. Aurevane’s Art Bible, World, Combat, and existing layouts govern the integration.

## Work and verification

1. Add the new engine’s flat-top odd-column hex geometry to a shared combat spatial module. Pin it per supported new encounter. Preserve legacy saved boards, guide scenarios, and their action shapes. Check distance, all neighbors, exact Line lanes, blocked sight, and old board behavior. Trace AI and player preview through server movement, target selection, forced movement, and saved viewer state.
2. Connect both participant and spectator boards to the same Aurevane tile projection. Reuse existing tokens, terrain colors and imagery, Ground effects, cockpit, Disciplines, Skill icons, Chronicle, and input handlers. Check desktop and touch hit regions, width and height, raised tiles, and frozen/steam/void markers.
3. Reuse decoded public map art across Local Map and Atlas transitions with the new engine’s bounded scene leases. Keep the local renderer on its native browser frame loop. Make the Atlas controls available as soon as the player switches modes and warm the globe artwork on intent. Generate the detailed globe terrain and settled software frames off the main thread. Verify the existing mobile crowd and sustained desktop walking budgets.
4. Deduplicate decoded appearance previews and retain the last complete look during rapid selection or failures. Load the full builder when opened and request the original authored portrait files directly for previews. Reuse the existing portrait, sprite, appearance token and validation contracts. Verify shared in-flight work, retry after errors, bounded caching, dialog loading and responsive layout.
5. Compare the patch against refreshed `origin/main`, run `pnpm check`, then run focused native World, battle, and appearance coverage. Record head SHA, actual check results and rollout conditions in a new PR. Production is a separate release action.

## Aurevane visual refresh

Use Aurevane’s own ink, river teal, antique brass and warm parchment across the entry, header, shared panels, and appearance dialog. Preserve semantic Skill and status colors and existing layout and keyboard behavior. Use the original citadel loggia painting through separate small desktop and mobile WebP derivatives, with the master digest and dimensions in the adjacent provenance record. Check the public entry, focus rings, responsive fit and asset requests in Chromium. The battle keeps its authored art and current combat presentation.

## December 11 overworld and character creation revision

Use the Owner-supplied travel implementation as the new engine’s reference for retained WebGL terrain meshes, viewport bounds and incremental sector preparation. `new-engine-travel-terrain.ts` holds the meshes in a persistent world container and uploads one completed terrain raster per warm slice. Treat sector addresses as coordinates into one walkable world. Preserve the shared camera across sector receipts. The current Aurevane ground and coast painters supply textures, bridges, scenery and water. Missing terrain can draw on the foreground canvas while neighboring meshes continue to render. WebGL unavailability and context loss use the Canvas path. The server still owns route legality, saved coordinates, ferries and private visibility.

The World presents one visible WebGL canvas. Its Pixi scene contains retained terrain meshes, the painted foreground and the native-density player and location labels. The existing painters supply textures so coastlines, scenery, effects and ferries keep their visual order. The sea texture moves with the camera and refreshes on a slower clock. The renderer reduces decorative motion when walking frames fall behind. Known software graphics backends and devices that repeatedly miss the walking frame budget use the Canvas path. The signed-in Isola test forces WebGL on its disposable runner and verifies that the active scene falls back after context loss.

Character creation and the account wardrobe use Aurevane’s original painted catalogue. Players select a completed look and authored variant from the eight races. The World atlas preserves each sprite’s painted detail and antialiased outline, with 16-frame walks for cardinal and diagonal directions. The Field preview plays the same cardinal walk served on the World map. Appearance saves and token purchases use the existing version 7 contract.

Run `pnpm check` and the World timing repeat and Living Atlas browser workflows on the revised head. Living Atlas exercises the WebGL terrain, its context-loss fallback and Isola ferries. The character browser suite selects race presets, checks their Field previews, saves an authored variant and reloads it from account settings. Judge walking lag against the existing movement and continuity budgets. The previous candidate’s Atlas load measurements apply to Atlas only.

## December 12 overworld cutover

The World entry mounts the supplied engine’s frame scheduler, pointer controls, and retained terrain program as a standalone scene. Its terrain adapter batches Aurevane’s disclosed cells and painted textures into the engine's ground meshes. Adjacent sectors share one projection and the same shoreline vertices. The scene uses the existing movement snapshots, inputs, art, nameplates, and animated sprite atlas. The ferry interiors load their deck renderer independently when the player boards. Devices without a suitable WebGL context display the travel scene’s Canvas terrain with the same authority and input.

Bound database lock waits on movement and scene registration. A compact movement command may retry once after a lock timeout with its original command ID and expected version. The disposable travel lock test holds an account lock through the timeout, checks the saved position and route, then releases it and verifies the receipt replay.

Restore the shared and account palettes from the preceding release while keeping the new citadel artwork, typography, and page layout. Verify authored Isola crossings, ferries, and the renderer fallback in the Living Atlas browser workflow. Run the World timing repeat workflow, existing map and art suites, and shared shell checks before production promotion.
