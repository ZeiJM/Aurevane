# Archive Fragment Sets

The World Missions drawer groups recorded sources by Fragment Set and shows progress, original summaries, locations, and provenance. A set appears after the first recorded source. The response includes the total source count and the recorded source IDs. A complete set shows a reconstruction alongside the evidence.

The first playable set, Beyond the Last Map, joins the existing arrival objective at the Last reliable survey in Umbral March with the Field Observation at the Weathered Observatory. The reconstruction compares only what those two receipts establish. Expedition Reflections groups the Violet Mirror and Twin Glass for characters with those observations from the legacy expedition geography. The comparison leaves their relationship unresolved.

The server projects each set from the character’s persisted objective completions and expedition observations. The authored set definitions stay in `apps/web/src/server/world/world-archive.ts` alongside the existing Archive projection. Each set has a stable ID, a version, the IDs of its approved evidence, and its reconstruction. Current private World responses and scene refreshes carry the viewer’s projected sets. Location visibility, ferry and travel rules, and the persisted World schema retain their existing authority.

Phase 5 Archive acceptance still requires approved evidence for the active Void realms, approved historical documents and testimony, and human testing of the progression and spoiler boundaries. A later connection to the War of the Last Horizon requires the corresponding story-stage evidence described in [Lore Frontier Continuity](../../LORE_FRONTIER_CONTINUITY.md).
