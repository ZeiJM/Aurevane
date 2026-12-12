# Aurevane roadmap systems

This design follows the requested implementation order of ranked PvP, economy, social, and nations, with the remaining Living World, co-op, expeditions, engine, Incarnations, and Closed Alpha work in the same roadmap pull request. The Master Game Plan, released rules, and approved canon govern each system. This document records the product design and acceptance boundaries. The pull request and task ledger record what the current code actually delivers.

## How the systems connect

A party prepares for a crossing in Haven. It learns which routes and supplies could matter, buys or commissions a missing consumable, then decides how far to push into the frontier. The outcome can yield discoveries, materials, and an authored continuation. A guild preserves those discoveries and organizes future runs. A nation offers optional civic objectives that draw on the same world activity. The materials economy rewards exploration, and ranked PvP gives combat builds a separate place to compete on transparent terms.

Every shared reward needs an authoritative originating receipt. The battle, gathering node, expedition, trade, and event services each record their own outcome. Downstream activity credits link to that outcome, using unique receipt identities and server-side eligibility checks. Browsing, joining a social group, and changing allegiances do not create reward receipts.

| Activity | Player decision | Outcome worth preserving |
| --- | --- | --- |
| Ranked duel | Commit a compatible build and adapt to the opponent | Match result, archived ruleset, competitive record |
| Gathering and crafting | Choose a route, materials, and a profession specialty | Repeatable material provenance and a useful tradeoff in the crafted Item |
| Guild membership | Choose people and projects with shared interests | Consent, earned recognition, and access to shared plans |
| Nation campaign | Support a civic objective or stay independent | Collective progress, civic reputation, and visible world consequences |
| Expedition | Choose the route, budget, risk, and extraction point | Shared encounter receipts, individual claims, and private discovery where appropriate |
| Living World | Interpret a place or NPC and decide how to act | The quest outcome, the player's knowledge, and a meaningful reason to return |

## Ranked PvP

**First playable format.** 1v1 Elimination begins in Battle Hall. The server pairs distinct accounts within a bounded rating range, widening it as the queue ages. An offer expires unless both players accept. A match captures the current approved rules, arena, equipment, abilities, character identity, and team seats before the first command. Reconnect opens the same saved battle. The result comes from authoritative combat events and applies to ratings exactly once. The opening pilot is closed to spectators.

**Depth of competition.** Give players a stable, readable rating and tier. Matchmaking rating remains account-scoped so changing a character cannot erase results. Start a season with a separately versioned standing and bind every offered match to one season, including results settled after its closing time. Cosmetic rewards can recognize participation and achievement. Ordinary Discipline acquisition remains independent of tier. Bronze through Mythic follow the Master Game Plan. Thresholds, placements, and announcement dates are playtest decisions.

**Fairness.** Arena Tempering compresses extreme equipment-stat contribution while retaining useful gear choices. Save the effective rules alongside the build and the committed outcome. Standard ranked excludes gameplay-affecting Anomalies and temporary test grants whose rules disallow competitive play. Presence and timeout rules distinguish an expired round clock from deliberate idle play and give a disconnected player time to return. Record sufficient metadata to investigate repeated pairings, coordinated surrender, griefing, biased spawns, and suspicious rating movement. Review evidence before adding penalties or public labels.

**Expansion.** Add a separate 2v2 rating and keep premade and solo participation visible in matchmaking telemetry. A premade must commit both members' consent and the pair receives one shared offer. Tournaments use immutable bracket versions and actual battle receipts, with scheduled single-elimination rounds and explicit handling for withdrawals. Support resumable lobby-to-match handoffs and a moderator audit trail. Spectation and public replays need one enforced delayed projection across reconnect and history readers before competitive visibility opens.

**Proof.** Two signed-in humans queue, accept, play, disconnect, resume, finish, and see matching season updates. Replay cannot change the result. Held or edited requests cannot swap a locked build or substitute an opponent. Casual matches do not rate. Measure queue ages, actual eligible concurrency, abandonment, repeat opponents, rating spread, completion, and side balance before opening permanent queues.

## Economy

**Professions.** Use one craft specialization and one gathering specialization, each from the approved profession list at levels 1–5. Weaponwright, Outfitter, and Enchanter produce different services. Prospector, Forager, and Tracker open different routes and materials. Basic crafting stays legible at the station. A specialized recipe offers a known choice such as durability, weight, a permitted effects band, or a secondary versioned Item property. Show the resulting Item, exact inputs, fee, and inventory fit before commitment.

**Supply and demand.** Regions, structured world hunts, expedition encounters, and salvage create different sources. A new player can obtain essential supplies by recurring independent routes. Cross-profession materials and one bounded enchantment slot give specialists something to trade. Progression rewards relevant work and recipe discovery. Repeat purchase, resale, and bulk production of trivial recipes give no profession progress. Published economy tuning controls the output range, not the client's recipe preview.

**Trade House and contracts.** Listing places the exact eligible stack or Item version into escrow. Purchase and cancellation settle under the same lock; one final outcome transfers either ownership or returned stock. Currency movement uses an auditable receipt with a clear sink. Commission requests pin materials, acceptable outputs, fee, expiry, and eligible artisans before acceptance. Buyers see recent completed sale ranges when the sample is sufficient. Lots retain provenance through crafted variants and sales; binding and private Item policies travel with the lot.

**Proof.** Deliver one consumable or equipment version through gathering, craft, trade, and use. Confirm repeated commands settle once, simultaneous buyers produce one winner, and full inventories leave inputs and payment recoverable. Track value creation, volume, stock concentration, time to first craft, and price spread. Launch a market sized to demonstrated activity.

## Social world

**Relationships and consent.** Reuse the current friends, blocking, messaging, presence, player profile, and moderation authority. An offered alliance or guild invitation belongs to the intended recipient and expires. An account block suppresses new contact and avoids making hidden presence visible through guild discovery. Current consent, visibility, and permissions are checked at the action boundary. Roles remain scoped to a guild and separate from staff authority.

**Guilds.** A charter records the guild's intent. Let guilds choose a focus such as frontier surveys, escorting, crafting services, or competition. Players can share eligible route notes and build summaries, take rotating projects together, and earn visible recognition from validated participation. Officers can invite and coordinate projects; membership, role changes, and ownership transfer are auditable. Guild progression should unlock organization, recognition, and cooperative conveniences without forcing guild membership for core character progression.

**Long-term identity.** Give profiles a place for opted-in achievements, verified discovery credit, and guild history. Build Vowbond through explicit two-person consent, with a safe dissolution path and auditable relationship state. Keep shared collection, visibility, and travel features within the already approved limits. Public logs expose completed, shareable deeds. Private notes and unapproved discoveries stay private.

**Proof.** Two players establish a relationship and a guild, complete an activity, see justified credit, and can manage participation and privacy. Validate invitation retries, declined and blocked paths, revoked roles, leadership transfer, disconnect, and moderator recovery.

## Nations

**Allegiance.** Introduce each approved nation through its representative, local obligations, and an observable civic problem. The player can defer, review what membership changes, or join by committing to the nation charter. The nation and guild relationships remain distinct. The same character movement, build, inventory, and event authority continues to apply after a change of allegiance.

**Campaigns.** Use timed civic objectives with different ways to contribute. A player might escort a supply route, take a world defense contract, or deliver a bounded set of materials. Contributions come from durable receipts with a rule version and a per-objective eligibility cap. Leading nations receive visibility or cosmetic recognition. Underdogs can recover through smaller objectives and calendar resets. Baseline vendors and competitive materials remain accessible across allegiance choices.

**Territory and warfare.** Start with narrative and logistical consequences. Live warfare follows evidence that rivals can field healthy populations at scheduled windows. Model an offensive objective and a defender response, with meaningful participation for non-PvP players through routes, scouting, and supply. Avoid recurring passive taxes or permanent core power advantages. Effects expire at campaign settlement and backfill is possible through audited operations.

**Proof.** A character can defer, earn relevant civic credit after joining, and later change allegiance without duplicating a reward. Validate one shared campaign, modest and imbalanced population cases, archived settlement, and protection of private account information.

## Parties, expeditions, and frontier

**Party lifecycle.** Membership authority is durable across reconnect and explicit about leader, invited, ready, active, and departed states. Each participant supplies their own character and consent. The expedition captures a fixed participant roster on launch. Joining or leaving before launch invalidates stale ready receipts. Players each control their own combatants.

**Expedition decisions.** At a frontier approach players choose among an objective, a risk band, and supplies. Route pressure can influence herding, enemies, and how safely the crew can extract. The encounter contract seats eligible humans, publishes each role, and commits turn and reconnect state through the battle runtime. A boss has telegraphed phase changes and escalating costs. Objectives can target an anchor, a discovery, or rescue as well as combat success. Count a team win once, then settle each eligible player's claim. Failed runs can preserve discoveries that the party actually made and give a clear route home.

**Deep frontier.** Use the published Anchor, Cartographic Drift, and Archive rules. Only grant the party access to areas and disclosures permitted by shared progression. Idempotently merge any legitimately shared discoveries into each character's own Archive. Expeditions and Rekindling support long-term identity through distinct play and exploration. Neither should create a compulsory progression reset.

**Proof.** An invited second player joins deliberately, starts the same expedition, controls their own combatant, disconnects and rejoins, and sees the same mission progression. Validate disconnect during launch, split arrival, identical route choices on reload, success and extraction, individual recovery when inventory is full, and replay-safe loot.

## Living World and engine

**Living World.** Make the first session proceed from a meaningful choice of build to travel, a contextual NPC branch, an objective, a World encounter, and a durable result. Add region-specific vendors, coherent battle locations, and Archive Fragment Sets through current authoring authority. Fragment provenance ties clues to places, people, and earlier observations. Vendor destinations and quest starts have clear landmarks and match the playable route. Preserve live ferry and island rules and existing private Veilwatch and Void disclosures.

**Engine and performance.** Integrate the travel renderer, painted sprites, and hex-battle candidate under the actual release evidence for the combined branch. Use the same authoritative legal-route, collision, visibility, ferry, weather, and saved-coordinate contracts. Retain the existing square geometry for pinned fights. Hex acceptance covers pure movement, line of sight, area shapes, forced movement, elevation, AI, PvP and viewers. Benchmark reserved desktop and physical mobile routes under cold and warm loads. Record input-to-paint, p95 frame gaps, long frames, server-confirmed arrival, asset sizes, and nearby-player continuity.

**Incarnations and the Crown.** Use the current published Incarnation and Starless Crown definitions, preserving battle-local Ascension or Severence, the shared Skill engine, and captured Eye reports. Balance across pure and mixed Disciplines, low-resource and late-round play, and reloaded battles. Public playtest access and established release flags stay distinct from mature canon acquisition and standard ranked legality.

## Operations and Closed Alpha

Extend existing Master Panel authority with season, competition, profession, market, guild, nation, and expedition receipts. Every privileged correction records its actor, reason, and before/after identities. Give support paths for abandoned matches, stuck escrow, unclaimed rewards, unauthorized social actions, and misattributed campaign credit. Publish migrations and content versions before depending on new contracts at runtime. Rehearse backward-compatible rollback.

Formal closeout needs coded features and observed play. Product validation covers first-session and return play, co-op, minimum viable ranked population, pricing, accessibility, security/authorization, support recovery, sustained load, phone performance, and a real Closed Alpha cohort. Record checks and real findings per exact build. Product gates stay open when there is no observed proof.

## new engine reference

The supplied reference snapshot `4c4d92340a2eca7c43f8ea704782abd43c5fedf2` contains widening ranked search, explicit loadout admission, asynchronous crafting orders, clan requests and orders, regional duties, quest parties, and raid browsing. The adopted ideas are time-bounded matchmaking, upfront clarity on eligible builds, explicit transaction states, relationship consent, multiple ways to support a region, and a readable party objective. Aurevane uses its own Discipline, Item, character, NPC, event, politics, privacy, and art authorities. Balance values and data contracts for the systems above are Aurevane's.
