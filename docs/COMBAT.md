November 6 Range tags — **source followup, not live**: Range Up and Range Down are delayed, panel-timed tags with editable tile strength and duration. In newly admitted battles carrying `rangeModifierPolicyVersion: 1`, they change maximum aim range for Attack/Utility/Recovery Basic Attacks, Discipline Skills and weapon imbued techniques. Target All, self-only actions, consumables, movement allowance, effect footprints and minimum range stay unchanged; reductions stop at the authored minimum. Ordinary status stacking/lifecycle and beneficial/harmful removal rules apply. Historical encounters without the policy preserve their recorded targeting. Both tags release with the Item/Technique Manager batch after combined verification. Authority: `docs/superpowers/specs/2026-11-06-item-readers-and-technique-media.md`.

November 5 Items — **LIVE for Owner testing** at https://aurevane-rpg.com: compact authoring, Class/Position/Type, optional weapon Imbued Techniques, equip requirements, automatic inventory actions and actual consumable stock settlement are released. All 19 source workflows pass; four guarded migrations and three exact v5 Item publications preserve prior versions, drafts, inventory and frozen encounters. Production `dpl_D79wgdgrFWWjf3kom6sfypujPk6F`, source `0fd6cb6144da1624e88d3c58a24f224693f541b2`; admission/authoring hold removed, nine retirement guards retained. This supersedes source-only Items checkpoints below. [Release receipt](verification/2026-11-05-items-production-release.md); Owner acceptance remains open.

November 4 Seal and Damage Up — **LIVE for Owner testing**: PR #1015 merge `dc6ba0349dc127018044fd59dcc78ed9316f9d61`, exact tested tree `7d88851e41518c374ce384df8c7be99d6f791f82`, READY Production `dpl_E9j4htHeNBGb5a385ea3H5TuhxJT`. All 19 workflows pass; additive Seal registration and guarded preservation verified, Master hold removed, all 12 canonical checks pass. Both tags shipped together; no content republication or Owner data/history rewrite. Git deployment lock and nine retirement rules remain. This supersedes source-only Seal/Damage Up checkpoints below. Receipt: `docs/verification/2026-11-04-seal-damage-up-production-release.md`. Owner acceptance remains open.

November 4 Damage Up expansion — **implemented, not live**: Owner approved All Damage or any nonempty combination of Pierce/Fire/Water/Ice/Storm sharing one percentage, with ordinary duration and stacking. Packet-scoped resolution applies once even when multiple selected identities match; copying, saved captures and shared reports retain each application’s scope. Existing absent-scope tags keep All Damage. Owner authorizes one coordinated release with Seal after combined exact-head verification; do not deploy either separately or overwrite drafts/inventory/history. Spec: `docs/superpowers/specs/2026-11-04-damage-up-types-design.md`.

November 4 Seal followup — **implemented, not live**: separate from Items PR #1011, tracked by #1012. Seal blocks any selected Attack/Recovery/Utility discipline skill categories; Essence, Resonance, Support, Severance, Ascension and non-discipline actions remain usable. Uses ordinary editable Turns and Cleanse rules; existing committed effects continue. Owner authorizes its additive registration and one coordinated production release with Damage Up after final combined exact-head verification in PR #1015; do not deploy separately or broadly republish content. Authority: `docs/superpowers/specs/2026-11-04-seal-design.md`.

November 4 Owner followup — **LIVE for Owner testing**: current equipment has eight positions (four armor, Main Hand weapon/shield, Off Hand passive armor, two independent consumable slots); two-handed weapons block Off Hand only. The cockpit begins Inspect → Item → Move → Basic Attack → Support. Compact shared reports use Turns and explicit Instant for instant standard Damage; current Chilled-only removal is Conditional Cleanse. Equipment templates are detailed, presentation-specific, neutral and faceless. Compact inventory/report layout, packed filters, actual equipment stat deltas and accurate shared editor text guidance supersede older designs. Follow the [current authority and regression boundaries](superpowers/specs/2026-11-04-items-presentation-followup.md) before reusing an earlier component, fixture or checkpoint. Released through PR #1011, merge `121297dc4a0d564fac7348e6c9f999dff7efc53e`, Production `dpl_4oqVgUh9J6PJKEuw5NwepntitgS2`. The eight-slot migration and 13 reviewed Item publications are applied; historical sources and Owner drafts remain preserved. See `verification/2026-11-04-items-production-release.md`. Human acceptance remains open.

November 3 Quality Point Items — **implemented on the feature branch; not live**: 47 genuine illustrated defaults use the shared source/current/pinned publication authority and atomic starter receipt. Six categories each hold 40 positions; Gear stacks to 1 and other Items to 99. Equipment has Head, Body, Pants, Boots, Main Hand and Off Hand, capped at 100 QP. Weapons supply Basic Attack; equipped supplies refill their finite uses each battle without consuming owned quantities; one selected equipment Support can replace normal Support. The cockpit is Inspect → Move → Basic Attack → Item → Support, retaining internal custom binding keys. Archived/disabled owned Items remain repairable; first-load grants defer clearly for capacity or pending/active battles. This supersedes older five-slot and locked Items-placeholder direction. Independent whole-branch review, exact-head CI, coordinated migrations/current publications and Owner release/testing remain open. No deployment or hosted publication is claimed. Full 47 reference, balance and lifecycle: [starter Items reference](verification/2026-11-03-starter-items-reference.md).

November 3 combat, media and support follow-up — **implemented, independently reviewed and locally verified; not live**: Barrier absorption activates damage triggers once per packet; new encounters support authored Self/Anyone damage and battle-wide Once per action limits, with Once per round resetting globally. Shared targeting colors are uniform red; Move elevation/LOS live under Range & Area. Valid oversized finalized crops automatically fit within 2 MiB through compression/downscaling, with truthful crop metadata and a narrow source-only finalizer migration. Current support artwork reaches Skill Manager/Arsenal; captured Vesper skill names and owner colors are preserved. Replacement Pilfer/Invocation default art is included; current custom Invocation artwork needs a media-only versioned selection at release. Historical encounters and content remain pinned. Prior production is PR #1006; no follow-up migration, content publication or deployment is applied. All16,100 Vitest tests, seven Node tests,164 native browser cases and the clean production build pass. Exact-head CI is required before integration. Later assigned Items/Reckless/Requirements work continues separately. Evidence: `docs/verification/2026-11-03-barrier-self-move.md`.

## November 2 targeting and displacement continuation — source pending release

New encounters pin optional `displacementOriginPolicyVersion: 1`. Self Push moves opposite cast-time facing; Self Pull follows it. Explicit Ground Push/Pull resolves away from/toward the selected point; Pull may reach an empty anchor and stops there. Unit-target displacement keeps its caster origin. Pending packets and persistent Ground fields freeze the original point/facing, including reload and later caster movement. Root, terrain, elevation, occupied destinations, summons, actual-distance reporting and costs retain authority. Policy-absent captures keep their recorded behavior.

All recipient selection does not enlarge an aimed action’s legal aiming footprint. No-aim Self-anchored All actions accept any living unit click as the same canonical Self command. Shared tile presentation and submitted-Move feedback preserve PvE/PvP parity without changing command legality.

Resonance authoring places Prerequisite tags and Automatic activation inside Requirements, derived from existing `requirements`/`automaticTrigger` fields. Automatic event mode hides Requirement target; the two condition-entry choices are not event options. Current reports include the selected event and any retained historical predicate. Opening or editing unrelated values never drops historical combined conditions. Ground’s shared controls live in the first eligible effect’s Edit parameters card; they remain one field profile, not per-effect copies. No hosted mutation or release is authorized by this continuation.

November 2 support-action continuation — **implemented and independently reviewed; full local quality gate passed, not live**: retire Guard as a current Skill, retain Guarded/status mechanics and historical captures, and add Pilfer (4 base Pierce plus inert Loot), Fleetstep (4 extra legal movement tiles) and Invocation (universal Vesper summon). The Owner rejected “Call Companion”; use Invocation. Vesper is a cute silver-blue mythical moon drake with curled horns and a crescent tail, not a plant. Current Summon belongs only to Invocation and Loot only to Pilfer. Wildwarden's former Summon receives a new Briar Snare version while old versions remain pinned. Current/saved Guard support choices migrate to HP Recovery with audit and exact historical replay preserved. Original action and creature art is included. See `docs/superpowers/plans/2026-11-02-universal-support-actions.md`; compatible source migration and application release remain pending, with no hosted mutation or deployment in this implementation step. The final assembled `pnpm check` passes 15,984 Vitest tests, seven Node tests, formatting, lint, types and the production build; final Chromium command feedback and 76 targeting cases pass. Verification: `docs/verification/2026-11-02-battle-support-feedback.md`.

November 1 Summon and Chronicle continuation — **implemented and independently reviewed; full local quality gate passed, not live**: Chronicle outcomes use saved effect-specific strength metadata with concise narrative wording shared by the clipboard; absent historical values remain qualitative and concealed data remains private. Current Summon potency uses a frozen spawn-time damage budget from the geometric mean of the summoner’s normalized offensive potential and the strongest living opponent’s, multiplied by authored potency, shared across outgoing damage each global round. The Owner’s newer balancing instruction removes the proposed enemy-relative ceiling and arbitrary Summon potency caps; retain only technical numeric validity and existing engine geometry/authority. Automatically link elemental/dependent tags in native Summon AI Skills through the ordinary dependency mechanism. Repair legitimate target metadata allowlists and Circle15 save roundtrips without accepting unknown garbage or exposing internal fields. Add an authored Summon portrait carried into battle. Historical captures remain pinned; no catalogue publication, hosted mutation or application deployment is authorized. The combined `pnpm check` passes formatting, lint, types,15372Vitest tests,7Node tests and the production build. Native CI is tracked on PR1002. Details and verification: `docs/superpowers/specs/2026-11-01-ground-contact-followups.md` and its plan.

November 1 Ruin/Pierce continuation — **implemented and independently reviewed; full local gate passed, not live**: the Owner wants Ruin's applied bonus on the same Chronicle damage line, and Ruin to spend existing debuffs for one big hit. Current Ruin will consume exact captured, still-active consumable applications on its first qualifying landed boosted packet per target; misses/Reversal prevention do not spend them, Barrier-landed hits do, and later/queued packets cannot reuse consumed applications. Preserve newly applied prefix/suffix effects, private application identities, ordinary/DoT lifecycle and historical absent-policy behavior. Protected Reversal Strain is excluded from current consumable counting; neutral Reckless/Fortified stay unchanged. Current Pierce can never crit, including Weak Point/Spike/forced outcomes; ordinary Damage siblings may crit and Ruin may still boost Pierce. New encounters pin optional Ruin and Pierce critical policies; historical captures stay literal. No catalogue republication, hosted mutation or application deployment is authorized.

November 1 Reversal continuation — **implemented and independently reviewed; full local gate passed, not live**: the Owner removed next-owner-turn expiry and both maximum-HP caps. New encounters pin `reversalPolicyVersion:1`: Reversal arms immediately, can intercept a qualifying hit in the same turn, and stays armed across turns/rounds until triggered or cancelled, with established Reveal/defeat/battle-end cleanup. Return damage is the saved percentage of prevented HP damage without attacker/defender max-HP clamps; preserve exact rounding, Barrier, actual HP settlement/overkill presentation and authored Summon outgoing limits. Historical absent-policy captures retain the old expiry and caps. Current cap controls are removed and explanations shortened; linked help must respect captured history. The recorded Basic Attack counterexample was checked read-only: the defender faced away from the attacker, so those hits came from the rear and correctly bypassed the existing front/side rule. Do not broaden arcs or families implicitly. No hosted data mutation, catalogue publication or application deployment is authorized by this follow-up.

November 1 Ground and battle follow-ups — **implemented and independently reviewed on the feature branch; full local gate passed, not live**: new battles pin Ground contact policy1. Active fields affect eligible occupants immediately, once per logical effect type per character own-turn cycle across casts/tiles, and reapply on later cycles; authored activation timing and small pending tile clocks remain. Current Freeze Ground becomes ordinary Chilled Ground with icy visuals, preserving linked effects, references and historical captures. Recipient effects have distinct compact tile identities; controller effects keep their existing destinations. Haste can reduce entered-tile Move AP to0 while physical Movement remains bounded. Current MP Restore choices/usages display as MP Recovery while saved flat amounts remain flat. Acting-player AP/HP/MP cost proposals use matching authoritative quotes and yellow resource segments. Blind reduces Accuracy by static percentage points (80%-30%=50%), supports999%/99turn authoring, Cleanse and Copy Debuffs; its additive database/timing registration is source-only pending release. Explicit effect All includes all living characters/summons including the caster, independent of inherited team/footprint filters; sibling targets remain local. Push/Pull reports actual distance without coordinates, and blocked displacement has simple prose. Reveal links Reversal, Reversal Strain and Revealed through existing semantic information popups. The Owner's withdrawn Reckless/Fortified reclassification remains withdrawn. No application deployment, catalogue republication or phase closure is authorized. Spec and plan: `docs/superpowers/specs/2026-11-01-ground-contact-followups.md`, `docs/superpowers/plans/2026-11-01-ground-contact-followups.md`.

Current pending terrain presentation/Circle extension: modern Circle radius accepts1–15 in shared authoring, correction, captured definitions and runtime targeting; unversioned historical geometry is preserved. Terrain forecasts group identical outcomes by actual unique tile count, lifetime and activation while preserving distinct transitions and unit outcomes. Compact rails omit position-derived elevation indicators only. Tile overlay glyphs/counts use smaller elevation-style sizing in mobile queries; desktop presentation and game mechanics are unchanged.

Owner finishing-hit / Endure follow-up (application changes not live; narrow Master recovery DB correction applied): new damage receipts may include display-only `resolvedDamage` when a finishing hit exceeds remaining HP. It is post-defense, post-summon-cap and post-Barrier; exact oversized values use decimal strings. Reversal uses equivalent optional `resolvedReturnedHpDamage` metadata while its actual `returnedDamage` is preserved. Chronicle and Copy Full Log use the display value, with actual `amount` retained for HP loss, DoT capture, reflection, recovery and Endure accumulation. Historical receipts without it retain their recorded number. Full encounter metadata must survive tactical rebuilds while Endure is active; never construct and validate a temporary encounter with active Endure status but no private ledger, and never expose that ledger in public projections.

Owner Copy/Reflect follow-up — implemented pending integrated verification, not live: new/edited Copy policies restore the captured full source lifetime. Copy can follow other effects; newly supported nonfirst delayed copies use the source at activation, while existing first-Copy commands retain their cast snapshots. Earlier queued source effects resolve by activation round and authored order for ties. Current Copy Debuffs excludes Burn, Bleed and Poison. Endure cannot be dispelled. Current Dispel can select Invisible through a packet-specific captured policy without granting other hostile packets Reveal. Covert applied to an enemy gives the caster team an opaque Active/Pending confirmation; other hidden buffs, source applications and shared clocks remain private. Current Counter names are Reflect, Physical Reflect, Magical Reflect and Full Reflect; backend identities and numeric mechanics remain. Current tag percentage authoring permits999%, with effective resource/probability/floor rules intact. Reckless and Fortified retain their existing neutral classification. Historical captures retain their pinned behavior except presentation refinements and Endure's authored-removal protection. No deployment or automatic republication.

Owner Copy Buffs follow-up — November 1, 2026 (implemented, not live): current Copy Buffs choices exclude Blindside and include Covert. Current authoring captures an explicit status selection and optional `invisibleDonorPolicyVersion: 1`, allowing an Invisible donor to be selected for copying. Ordinary hostile effects in the same command keep their own concealment checks unless actual Reveal permits them. Donors retain their effects; copied duration, source lineage and viewer privacy remain authoritative. Historical absent-policy targeting and omitted-All Covert exclusion are preserved; saved Blindside selections remain readable. Editing an old All Buffs selection adopts the current list, while edited subsets only lose Blindside. No deployment or catalogue republication is authorized.

Owner percentage precision and potency follow-up — November 1, 2026 (implemented, not live): Burn Ward and Conductive accept authored potency through 100%; Suppress keeps its existing 100% limit and other generic status potency limits stay unchanged. The editor, conservative corrector, native/canonical authoring, application and restored-state validators share the ceiling. Newly created PvE, both PvP paths and Master previews pin optional `conditionalDamageRoundingPolicyVersion: 1`, retaining exact conditional and Inspired ratios through the final damage/Suppress floor. Defense, duel, critical, level, facing and ordinary incoming-status floors keep their established stages. A single 50% reduction on 11 still deals 5; five such reductions on 32 deal 1 without premature basis-point truncation. Captures without this new policy preserve their arithmetic and integer multiplier API. Description cleanup removes cleansing advice and the Chilled movement claim; actual Cleanse actions and mechanics are unchanged.

Owner editor-duration follow-up — November 1, 2026 (implemented, not live): editable effect lifetimes accept whole turns through 99 across shared Skill, Essence, Resonance and native Summon authoring, publication, captured state and combat expiry. Ground areas and Summon profiles share the 99-turn authoring limit. Recovery duration counts future applications after the immediate application, so duration 99 saves 100 total applications. Percentage Burn/Poison/Bleed support 99 scheduled ticks, with Burn decay still required to remain positive on every tick. Duration 100 is rejected; fixed lifecycle mechanics such as Blindside, Reversal and Frozen Ground retain their own timing. Retained fixed-damage Bleed keeps its per-tick formula and extends the duration-derived raw budget to 20 × 99 = 1,980 damage per application. Existing catalogue defaults, other balance arithmetic, cooldowns, historical captures and pinned timing policies remain unchanged. No deployment or catalogue republication is authorized by this change.

October 31 shared editor/tag batch — **LIVE for Owner testing** through PR #1000, merge `c6351856fd1974691e3e17aca1ae8a7909ca6957`, identical tested tree `ab3282e10eea39d5793eff2667d3fda28a817aa6`. Production `dpl_9vmqZ8Che4Nb2RHDpVZwKuVsgqbf` is READY at https://aurevane.vercel.app. All 19 candidate and 11 merged-source workflows pass; 17 staged and 25 canonical probes pass, with a clear initial runtime scan. Four tag-registration migrations are applied; 1,319 immutable versions, 301 publications, two Owner drafts, eight timing rows and all 193 prior migration-history rows are unchanged. Skills, Essences, Resonances and native Summon Skills share the new editors/mechanics. Commit Now upgrades only the edited current record; historical captures stay pinned. MP Restore remains flat and distinct from percentage MP Recovery. Git deployment and automatic domain-assignment locks remain in place. No automatic catalogue republication, human acceptance or Phase 5 closure is claimed. See `docs/verification/2026-10-31-editor-tag-standardization.md` for exact evidence and the separate pre-existing Supabase Git-history drift.

November 2 Ground Owner follow-up — **source implementation in progress, not live**: current explicit authoring makes Ground effects persistent automatically, with duration, animation and standing-recipient choices in Effects beside Ground parameters; without a Ground tag those controls are hidden. New Ground profiles carry optional placement timing version1 to default the whole field to Instant placement while retaining existing immediate active-contact delivery; explicit field timing remains authoritative, and optional source-relative recipient scope (everyone, everyone except caster, enemies, allies including caster, allies except caster, caster only). Historical missing fields retain previous semantics. Explicit caster-inclusive scopes may apply Ground Damage to the caster; source-only payloads remain ordinary. Successful Ground casts clear completed targeting while genuine delayed fields retain their clocks. Twenty authored animation presets control actual field material, retaining logical effect markers, Steam, overlap and reduced-motion rules. No hosted mutation or release is included; implementation plan is `docs/superpowers/plans/2026-11-02-ground-authoring-feedback.md`.

November 2 Owner corrections — **implemented and independently reviewed; full local gate and native command fixture passed, not live**: Endure, armed Reversal and Reversal Strain visibly lock all offensive Manual commands, including inherent Basic Attack, Discipline, Essence and equipment attacks; preparation cannot bypass the lock. Strain’s earlier inherent Basic fallback is withdrawn. Movement, Guard, Recover, healing and non-offensive utility remain legal. Reversal preparation narration and opponent/spectator armed-status readers conceal the saved Physical/Mystic family. Endure empty natural expiry has a qualitative receipt without its private stored total. Status execution lines use concise captured values and timing; Blind does not repeat the Accuracy floor. Single utility/recovery targeting highlights the full legal tile footprint without changing recipient legality.

October 30 targeting/authoring refinement — pending application release: authored Lines permit lengths 1–15 and clip to actual board bounds in each cardinal direction. Circle/Single limits, terrain, line of sight, elevation and occupants policy remain unchanged. New editor Usage choices omit once-per-owner-turn, while retained definitions and captures keep its distinct reset semantics. Element companion tags follow explicit element/recipient changes with no strict-validator relaxation or historical rewrite. Target prerequisites require an explicit authoritative unit aim and still gate the whole activation before costs. See `docs/verification/2026-10-30-master-authoring-portraits.md`.

October30 automatic Damage authoring — local implementation, pending release: current edited Skill, Essence and Resonance ordinary external Damage/Pierce uses its declared Physical/Mystic attack family for both offensive Power and matching Physical/Mystic Defense. Shared-format payloads capture the existing standard formula `AuthoredPower + floor(FamilyPower × 2500 / 10000)` before the existing Defense, critical, level, status, elemental and Barrier pipeline. Native adapters retain their existing packet-policy formula without selectable scaling overrides. Damage no longer exposes Defense kind, Damage scaling or generic Facing damage choices; explicit Blindside retains its separate Side/Rear damage percentages and timing. Older drafts require an explicit save before publication. Universal Basic formulas, true/piercing legacy damage, Vengeance, self damage, resource costs, periodic damage and immutable captures retain their recorded semantics. No automatic catalogue publication or migration is authorized by this source change. This supersedes older ordinary-damage scaling/facing authoring directions below for newly edited definitions only.

October29 authoring consolidation — pending release: current Cleanse Chilled becomes Conditional Cleanse selecting only Chilled, with explicit Self targeting preserving existing delivery. Append only reviewed immutable versions; retain historical classifications and timing. Owner-turn usage resets at that owner’s next actual turn start; round usage resets at the next global round. They remain distinct for Automatic/reactions. Follow `verification/2026-10-29-player-skills-cleanup.md` for scope and verification.

## October28 Master Panel usability — local implementation, pending release

The Owner-approved authoring model uses one shared aim per cast and explicit per-effect Self, Ally, Enemy, Anyone, All, Ground or Empty Tile recipients. All is effect scope, while authorable shapes are Single, Circle and Line. Range, line of sight, elevation, occupancy and engine-specific restrictions remain authoritative; unsupported target combinations are explained in the editor. Mixed Ground/unit delivery is supported per effect, including Airborne immunity, delayed packets, repeated packets, terrain creation and persistent-area entrants. Ground immunity does not suppress independent unit delivery. Legacy packets without explicit targets retain their captured recipient/geometry rules, and merely opening an editor does not rewrite them.

Pierce and Vengeance are distinct authoring identities backed by existing handlers. Pierce retains Barrier removal before HP damage; Vengeance retains bounded prior-damage conversion and incompatible-scaling checks. Shared HP/MP costs are paid once; HP payment remains nonlethal. Ordinary accuracy authoring offers Accuracy Roll or Always Hit, while retained fixed rules and historical captures remain readable. Removed per-Skill accuracy modifiers cannot enter newly authored current publications; global/status accuracy remains separate. The nine-row full-report contract places an orange target bracket on every effect and omits the redundant overall Target row. Details, evidence and pending release gates: [usability receipt](verification/2026-10-27-master-panel-usability.md). Nothing in this section claims a live release.

Owner UI audit continuation (pending release): the authorized batch is recorded in `docs/verification/2026-10-24-ui-audit-refinements.md`. Desktop End Turn follows the special slots; all facing arrows live only in the preview. Mobile hides cockpit hotkeys and Coming soon, moves full Skill readers to the preview menu, and replaces cockpit contents with Chronicle action details until the same action or red close control is selected. Terrain choices explain their current-snapshot effects in the preview on desktop/mobile. The mobile Chronicle badge stacks Current: above Round X without changing its allotted width or height. Preserve shared PvE/PvP presentation, combat authority, and the one-final-production/no-preview release gate.

## Owner independent Skill Move and passive readiness — 2026-10-22 (LIVE for testing)

Released through PR #971; source and publication receipts: `docs/verification/2026-10-22-combat-mobile-release.md`. Refresh and start a new battle; historical captures retain their saved definitions.

An authored Skill Move uses its own entered-tile distance and the Skill's overall costs. It neither spends nor requires the ordinary walking Movement allowance, so walking and Blood Rush can both move in either order. Root, actual terrain/elevation/occupancy legality, authored destination limits and the Skill's costs still apply. Ordinary Basic Move keeps its own AP costs and Movement allowance. This supersedes older statements that attached Move requires remaining ordinary Movement.

Automatic action behaviors may select **When Requirements Are Satisfied** in Master. They retry after real state changes, including intermediate walking/Skill Move tiles and Controlled preparation, when their actual target, range, line of sight, resources and authored requirements permit execution. An illegal or out-of-range target does not consume readiness. Successful execution retains authored costs, cooldowns, usage limits and bounded reaction protection. A marked-enemy prerequisite can be distinct from the authored Self/Ally effect target; it does not retarget beneficial effects onto the enemy. Explicit event-triggered behaviors and ongoing modifiers retain their authored paths. Published versions and saved battle captures remain immutable.

## Owner simple requirement correction — 2026-10-19 (pending release)

Simple-profile abilities store one supported active status/Primed requirement, one strict HP/MP percentage comparison, or no requirement. A tag on the selected native Self/Target subject qualifies; pending statuses do not qualify as active. Primed reads the native Controlled state. Percentage evaluation compares current resource and maximum exactly in integer basis points; less-than and more-than exclude equality and missing/zero maxima fail closed.

Automatic event timing is independent finite execution metadata. Damage Dealt requires actual positive hostile HP damage; a fully absorbed hit is not Damage Dealt. Owner state-entry fires on becoming eligible, while an automatic None without an event preset fires only on fresh source activation. Existing costs, cooldowns, usage limits, geometry, captured policy and recursive automatic-command guards still apply. Modifiers use their native Attack composition path; ongoing modifiers check current state. Historical predicates and captures are retained.

The 166-version candidate simplifies all 136 current Resonances and older affected Skill/Essence/Basic prerequisites without changing authored effects, costs or two-turn Barrier clocks. Conditional Cleanse changes the label of existing limited negative-status removal, not its effect. Release evidence: `verification/2026-10-19-simple-requirements.md`.

Owner Blindside facing correction — October19: **LIVE for testing** through PR #941, merge `28ff6a1b0113cf7183ddd2fc513397a96a2b7a18`, identical tested tree `bae82959a6e6ee3ec1a88c1dd84a3552cc037499`. Production `dpl_9mHT3oy3YxhmZvVp1rcFP6Z2Dxre` is READY since `2026-10-19T03:15:49.229Z` (October18,23:15:49 Trinidad), https://aurevane.vercel.app. Current enemy Blindside applies/refreshes only on an eligible successful side/rear hit against that same enemy, from the reached actor position; head-on hits grant no debuff. All six exact-head workflows pass:10,260 Vitest plus7Node,357fullChromium,73focused and10Edge cases with documented project skips. Canonical deployment/source, six public/account-gateway responses and the initial deployment warning/error/fatal scan pass. Preserve World #940/#942, earned pending/copy behavior and historical absent-policy captures. No migration, catalogue publication or phase closure. Human gameplay acceptance remains open; Git auto deployments stay locked. Broader Master work resumes Task8 Staff & Access, whose local source/publication boundary remains separate. Full receipts: `docs/verification/2026-10-19-blindside-facing.md`.

Owner modular correction direction — October18 (in progress, NOT live): ship all screenshot and follow-up corrections together before resuming broader Master work. Current authoring uses global Master tag timing, Attack/Utility/Heal, concise shared readers, conflict-only recipient brackets, no once-per-game/battle Skill limits, and a captured Primed indicator. New correction content uses Ground Move, mostly elevation0, one-stack enemy Blindside and percent-of-maximum-HP Barrier shattered by Pierce. Preserve old captures and the live roster until the full tested correction cohort is activated. Staff remains isolated at0350184a9. See `docs/superpowers/specs/2026-10-18-modular-corrections.md` and `docs/verification/2026-10-18-modular-corrections-progress.md`.

Unreleased roster publication checkpoint — October16: the existing remove-status payload optionally accepts `removalMode: 'specified'` for explicitly named consumption/removal. That mode removes only its listed statuses and does not add Suppress implicitly. Omission preserves historical Cleanse/Dispel and Chilled contracts; standard partial Cleanse remains rejected. Ten already-reviewed unpublished packets (one Skill and nine Resonances) use the explicit mode without cost/target/timing/status-list changes. Master authoring/readers expose the distinction, canonical-root Essence validation uses actual execution authority, and explicit positive Covert removal is labelled Dispel while absent-mode captures retain the historical classification/settlement. Disabled Essence authoring does not invoke combat-usability assertions. This is local source evidence, not roster activation or a live release; native/hosted acceptance and full roster balance remain open. See `docs/verification/2026-10-16-roster-publication-readiness.md`.

Owner elemental cleanup — October 9 live review: new encounters pin elementalDamagePolicyVersion 2. Ice, Water and Storm require separate authored Chilled, Drenched and Conductive tags, settled once per recipient after positive hostile HP damage. Current Fire Skills include an explicit actor-only Cleanse Chilled effect using the existing remove-status primitive; it removes only Chilled, respects captured timing, and never cleanses enemy statuses. Fire damage converts Frozen Ground to Steam with its original expiry. Current Fire Target reads Enemy / Ground and ordinary unit/tile selection derives intent without extra cockpit buttons. Drenched reduces effective Initiative by 10% per active application, additive up to 100% and rounded once; current and completed turns remain pinned. Storm vulnerability uses one strongest captured bonus per Drenched/Conductive status. Prior Skill versions and policy 1 or absent historical battles retain their captured behavior. LIVE for testing through PR #856, merge `25c0779f9bbf895e1be2a139d94f76e180b062d6`, production `dpl_68dL6NwV2s8CrqjV4cXQWub6YxiP`, READY at https://aurevane.vercel.app since `2026-10-09T22:24:17.685Z`. All 12 exact-head workflows and 4,797 Vitest plus seven Node checks pass; seven public routes and the bounded runtime-log smoke pass. Human gameplay acceptance remains pending. See docs/verification/2026-10-09-elemental-cleanup.md.

October9 combined follow-ups are LIVE for testing through PR #854, merge `dedb3d52876b494aaa7bafa916e42d7a5a7ad5b8`, production `dpl_4cv2DhwMGceW5jv6dwCk7Ct5AdSN`, READY at https://aurevane.vercel.app since `2026-10-09T19:39:19.428Z`. All16 exact-head workflows and final4720Vitest+7Node checks passed; hosted Suppress timing append preserves all7Owner versions. Exact evidence and the10-point Owner checklist: `docs/verification/2026-10-09-combat-release.md`. Human gameplay acceptance remains pending.

Owner Suppress follow-up — October9: register negative `suppress` without assigning it to current Skills, Essences, summons or rosters. Author 1–100% outgoing direct-damage reduction (integer 100–10000 basis points, 0.01% precision), default25%, independently lasting1–4 turns, default2. Apply once at the shared final direct-damage rounding boundary outside the generic modifier minimum;100% gives0 for Basic/Skill/Essence/pending/Ground hits using their existing live/captured source contract. Suppress never stacks: retain strongest percentage and longest actual remaining clock independently, merging on activation only. Preserve Instant affected-turn expiry, Normal/Delayed full-round expiry, captured copy/restore and historical policies. Cleanse removes it; Dispel excludes it; Copy Debuffs remains eligible. New percentage DoTs still capture actual settled HP loss after suppression/Barrier/HP cap; zero loss cannot seed a DoT. Already captured ticks and actual-damage Burn backlash remain authoritative. Shared editor/readers/rails/forecast/Chronicle/clipboard show percentage and duration. The additive timing allowlist preserves Owner history/gates. Released for testing through PR #854; see `docs/verification/2026-10-09-combat-release.md`.

Owner elemental follow-up — October9: new PvE/PvP/Master encounters pin optional `elementalDamagePolicyVersion:1` and `dynamicInitiativePolicyVersion:1`. Typed Ice applies Chilled and locks only the final facing choice. Water applies Drenched (stable wet identity), reducing active effective Initiative by10% once including current-round tempo; future unacted actors reorder without interrupting the current turn or granting extra turns. Storm consumes an old Conductive charge for its captured bonus and applies one fresh charge after the command’s damage packets settle. Drenched and Conductive additional Storm bonuses default20%, authored/captured in the existing1–50% potency budget. Debuffs require positive hostile actual HP loss after Barrier and a surviving recipient; default Instant duration is2affected turns, while explicit Normal/Delayed overrides use captured full rounds. Fire supports enemy and Ground intent, cleanses caster Chilled on legal commit even empty/missed/delayed, and preserves ordinary/persistent ice expiry when converting to Steam. Area Fire uses explicit ground:true on direction/activate; unflagged enemy intent is unchanged. Shared mist supports reduced motion. New immutable Frostweaver/Tidecaller/Stormsinger versions append elemental typing only; historical absence preserves mechanics and stored definitions. Released for testing through PR #854; see `docs/verification/2026-10-09-combat-release.md`.

Owner Ground copy follow-up — October9: compact tile inspection retains the effect name and remaining rounds without repeated rules. Shared Ground forecast/Chronicle/Copy Full Log summaries omit tile counts, target-team notes and Airborne exemptions, retaining transition, activation round, lifetime and a short AP/sight result. Full rules remain in accessible tile descriptions and help; grouping/privacy/recorded outcomes remain unchanged. Released for testing through PR #854; see `docs/verification/2026-10-09-combat-release.md`.

Owner Airborne follow-up — October9: new PvE/PvP/Master encounters pin optional `airborneJumpPolicyVersion:1`. Active Airborne temporarily sets Jump to3 for movement and retains Attack-only Target Elevation3 under existing Airborne policy1. Shared movement preview/commit, board reach and AI planning derive the effective profile without rewriting saved stats/movement profiles; pending/expired Airborne does not grant Jump. After expiry, characters can cross level elevated tiles and descend even when their baseline Jump is lower, paying ordinary costs. Rooted, Slow, AP/Movement, obstacles and occupancy remain authoritative. Historical absent Jump policy retains original movement. Captured readers report the correct policy. Released for testing through PR #854; see `docs/verification/2026-10-09-combat-release.md`.

Owner targeting follow-up — October9: restore the full potential Skill footprint for Single, Line, Circle, All and Ground independently of occupied targets and forecast selection. Ground Single aiming retains its potential range. Clear target-specific inline borders/background/shadows on tiles vacated by movement, Push or Pull, preserving current range glows and canonical legality. Shared desktop/mobile PvE/PvP and spectator inspection remain authoritative. Verification/release evidence: `docs/verification/2026-10-09-summon-readers-blindside.md`; released for testing through PR #854. See `docs/verification/2026-10-09-combat-release.md`.

# AUREVANE Combat Design Bible

Owner follow-ups — October9: summon inspect lists only ability names and the cockpit-style ! trigger; the popout retains all ten characteristics and complete pinned explanations. Chronicle and Copy Full Log preserve names through visible exact-version summon spawn receipts, including moves/incoming attacks without an ability cast, and narrate defeat (dispelled after defeat) or duration expiry. Skill information displays Damage before Blindside while preserving authored execution order and effect-description indices. New encounters pin optional `blindsideActivationPolicyVersion:1`: grant/refresh the one-turn buff only for a successful damaging side/rear enemy hit whose authored modifier exceeds100%; front, missed, friendly and100% hits do not grant/refresh it. Existing active applications retain normal expiry. Historical encounters without the policy retain their saved activation rules. Release evidence is tracked in `docs/verification/2026-10-09-summon-readers-blindside.md`; released for testing through PR #854; see `docs/verification/2026-10-09-combat-release.md`.

October8/9 Owner follow-ups are released for testing through PR #852, merge `e68c1b66e8608b13ef791ce592920a6b6b0fe69c`. All 17 exact-head workflows passed for `4c79a8cb22cd2deea423d8cecf73ea99337ef9c0`; the merged tree `f02000544256ccb476afe51d4b62c9b9abe5de77` matches the final local verification (4,522 Vitest tests plus seven Node checks, formatting/lint/eight-package types/build). Production `dpl_Bf3k5k72q9XMW96n1DTBxCWvxQv3` is READY at https://aurevane.vercel.app since `2026-10-09T03:40:43.703Z`. The additive Push/Pull/Blindside timing migration preserves all six published policy versions and service-only grants; no new security-advisor groups were introduced. Seven public-route checks return HTTP 200, and the bounded initial runtime window shows no warning/error/fatal entries. Fresh battles pin the new policies, including Poison2; historical encounters retain their recorded rules. Human gameplay acceptance remains the Owner checklist in `docs/verification/2026-10-08-ground-airborne-readers.md`. Automatic Git deployments remain locked and this release implies no phase change.

Owner follow-ups — October8/9: summon inspect ability cards use the shared ten-characteristic contract and a cockpit-style ! full reader on hover/tap, across desktop/mobile PvE/PvP/spectators. Readers consume pinned abilities and the inspected battle’s saved policies; inspection never grants command authority. Ground delivery notes belong in the Target row, with duration/activation/entry summarized, and no extra Ground effect at the bottom. Summon defeat/expiry must prune its turn-trigger record atomically while preserving other combatants’ counters; AI commands retain shared legality and finish when no legal action remains.

Owner Poison revision: new encounters pin dotTriggerPolicyVersion2. Percentage Poison ticks once per affected completed turn; every five actual traversed tiles, including Push/Pull, refreshes remaining duration to the captured initial duration instead of dealing extra damage. Partial movement carries across turns and repeated thresholds preserve the modulo-five remainder; instantaneous relocation does not count. Reapplication restarts duration and movement progress while retaining independent maxima of authored percentage and initial duration. A greater percentage supplies its associated captured hit basis/provenance; duration-only or weaker application retains the existing stronger power. Movement refresh uses the retained maximum duration. Historical v1/absent encounters retain their recorded extra-tick behavior. Publication, copying, delayed activation and restore must retain the metadata.

Owner Blindside follow-up: formalize positional Skill damage as an Instant one-owner-turn positive buff. Front stays 100%; side/rear default to 160%/220% and are separately editable per Skill in Master, captured per active application, outside the ordinary conditional-modifier budget. New Perfect Opening retains one power-20 hit; Backstab, Exploit Opening, Execution Cut and Flanking Cut also replace hidden facing multipliers with the shared buff and keep their power/cost/cooldown/targeting. Append immutable versions; historical versions keep their original facing coefficients. The buff applies before its granting hit, benefits other Skills during that turn, leaves Basic Attack unchanged and expires at that owner turn end. Master authoring offers Blindside, separate Side damage (%) and Rear damage (%) fields, and Instant timing by default. Inputs use total damage (160% means +60%) with two decimal places; publication validates safe integer basis points of at least100%. Recorded profiles survive reapplication, Copy Buffs, pending activation and restore. Read the active status at actual damage settlement; expired buffs do not amplify delayed damage. Existing application-count stacking and Copy Buffs rules remain authoritative.

## October 8 combat/auth reconstruction — historical reconstruction checkpoint, subsequently released through PR #849

New encounters pin `skillPacketPolicyVersion: 1`. Repeated authored timing tags receive independent applicable accuracy, critical and resistance rolls; distinct tags retain a shared group. Costs, cooldowns and command reactions remain once per command. Ordinary unscaled damage uses a 2,500-basis-point Power coefficient per application, independent of AP or packet count; explicit scaling and Vengeance remain authored. Historical encounters without the pin retain their recorded formula and RNG contract. Queued applications persist committed outcomes and original source ordinals, and percentage DoTs use actual settled direct HP damage from the same command.

Current built-in recovery definitions append immutable versions using `percentage-recovery {resource, percent, ticks?}`: 1–100% of each recipient's maximum HP/MP, 1–4 applications. Compute floor(maximum × percent / 100), with a one-point minimum for a positive maximum and zero for a zero maximum. Capture the maximum and amount at cast, including HP Hex once; future applications use the same amount with current resource caps. Recovery never revives and defeated recipients lose future applications. Historical flat/Power recovery and its per-tick Hex behavior remain pinned. The original missing approval table was not recovered: [the replacement mapping](verification/2026-10-08-percentage-recovery-mapping.md) uses each previous positive recovery Power as the same percentage, explicitly for review.

Master uses one **Normal / Instant / Delayed** selector per tag: activation at cast round +1 / +0 / +2. The protected timing migration appends a policy version, sets Rewind to Delayed and preserves other overrides. Current Rewind captures the successful cast tile before movement; delayed activation uses that immutable anchor. Already at anchor is a successful no-op; occupied, rooted, impassable or elevation-incompatible returns remain blocked with a finite public reason. Older Rewind retains its turn-origin/move-first behavior.

Shared battle tiles place facing indicators in the upper-left corner. Line hover preserves legal cardinal potential reach while commit uses the selected directional footprint. Embers and Arcane Pulse fade to zero at loop boundaries; reduced motion remains static. Repeated identical effects group by complete definition and custom description without changing execution. DoT narration separates outgoing scheduled ticks, Burn backlash and Poison movement while retaining concealed provenance.

Account recovery uses a non-consuming on-site GET and an explicit same-origin POST to verify the recovery token. Recovery-only password updates require the matching verified-session marker. A new-browser captured-email acceptance test is prepared; hosted configuration and delivered-email acceptance remain release gates. Full source evidence and Owner checklist are recorded in [the verification report](verification/2026-10-08-combat-auth-reconstruction.md).

Owner-approved 2026-10-06 healing presentation: armed HP-healing targets use a full-tile green overlay below participant portraits/rings, matching the stronger blue self-target fill. Retain blue for other self-support selections and red for damaging paths; this presentation never changes resource or target legality.

Owner-approved 2026-10-06 Chronicle refinement: authoritative direct-damage receipts retain their Fire, Water or Storm element. Shared displayed and copied logs say `21 fire damage`, for example. Each hit carries its own element, including delayed hits; missing historical metadata remains generic `damage`. Do not infer a damage type from a Skill name or a newer definition, expose private command information, or alter damage arithmetic.

Owner-approved 2026-10-06 Cleanse contract: every current Cleanse removes Burn, Bleed, Poison, Slow, Rooted, Vulnerable, Marked and Taunted (including all active typed DoT applications), using one shared authored status list. Steady Footing, Thaw and Grounding append corrected versions; historical versions retain their narrower lists. Preserve other effects, costs, cooldowns, targets and unrelated statuses. New Master Panel Skill/Essence drafts and publications reject partial Cleanse lists. Dispel retains its authored positive-status removal contract.

## Battle effect vocabulary and legacy cleanup — Owner-approved 2026-10-05

Current player-facing effect tags use compact bracketed authored values. `Dmg [x]`, `Water Dmg [x]`, `Storm Dmg [x]`, `Fire Dmg [x]`, `Heal [x]`, `MP Recovery [x]` and `MP Drain [x]` display the authored Skill value; current authored effect strength is on the 1–20 scale where applicable, before stat/level/defense/critical modifiers. `Push [x]` and `Pull [x]` use tile distance. Area shapes display `Circle [x]` and `Line [x]`.

Current presentation names are **Rewind**, **Reveal**, **HP Leech**, **MP Leech**, **Copy Buffs**, **Copy Debuffs**, **Vulnerable**, **Defenseless**, **Chilled**, **Damage Up**, **Healing Down**, **Invisible**, **Burn**, **Bleed**, **Poison**, **Rooted**, **Taunted**, **Burn Ward**, **Blind** and **Chilled Ground**. Current MP Recovery also names retained flat MP recovery; saved amounts retain their original basis. Freeze Ground remains historical only. Unlisted combat terms retain their existing names.

Generic Skill **Copy** and **Copy beneficial effects** are removed from current combat, including temporary copied-Skill grants, Copy policy state, dedicated execution/preview/AI authority and generic beneficial-copy compatibility. The surviving copy mechanics are **Copy Buffs** (internal Amplify) and **Copy Debuffs** (internal Curse), which retain their explicit eligible-status/typed-effect rules and K3 lineage.

The obsolete **Regeneration**, **Hastened**, **Delayed**, **Borrowed Hour status**, historical **Summoned protection status**, and historical **Marked damage-vulnerability status** are removed from current engine/content compatibility. Current Skills author healing/Haste/Slow/current Mark directly. The **Borrowed Hour** Skill name remains valid, and the modern Summon mechanic still creates real allied summon combatants. This Owner decision supersedes earlier generic-Copy and legacy-status compatibility language below wherever it conflicts.

## Resource pools, twelve-round duel benchmark and Items placeholder — Owner-approved 2026-10-05

Current derived ruleset5 preserves all non-resource V4 curves and mathematical bases80HP/16MP. Maximum HP is500 at Vitality40 and650 at60; Maximum MP is400 at Intellect40 and500 at60. Through40 the HP/MP slopes are10.5/9.6 per Core; above40 they are7.5/5. Integer numerators round down once. Effective Primary Core bases and focus60/non-focus40 caps remain. Explicit rulesets1–4 and saved encounters retain their recorded values.

New encounters additionally pin `duelBalancePolicyVersion: 1` alongside stat policy1 and bridge4. Hostile direct damage multiplies post-defense damage by140% (round down), before Critical, relative-Level, authored facing/status/elemental/conditional modifiers and Barrier. This applies once to Basic Attack, Skills, Essence, Resonance, summon strikes and Vengeance direct packets. Periodic ticks, self/friendly damage, healing and resource formulas remain on their own paths. Reflect derives from committed damage without another duel multiplier. Authored1–20/ordinary-Mystic16 potencies remain pre-modifier values.

Hostile Basic Attack and per-target Skill hit chance adds front−5, side+5 or rear+10 percentage points to Accuracy minus Evasion and existing authored/status modifiers, then clamps once to0–100%. Classify from the target's committed facing and source position using the existing directional relation. Evasion itself does not change. Preview, AI and commit share this arithmetic; automatic/self/friendly effects do not gain a hostile roll. Historical encounters without the policy retain their old chance and damage.

The balance standard is approximately12 rounds for equally built Level100, Vitality40/offensive-Core40 direct-pressure mirrors using four selected Skills, normal AP/cooldowns and Basic Attack filler on flat adjacent front-facing tiles. Both reference allocations spend135 effective Core points. Before the 2026-10-06 automatic Basic Attack family change, across100 seeds per reference Vanguard averaged11.52 rounds and Aetherist12.68, pooled12.10. With the approved stronger-stat Basic Attack and matching Defense, the same pooled benchmark averages11.425 rounds; the natural target remains approximately12 rounds. Build specialization, HP investment, healing, terrain and tactics can change duration; no turn limit or scripted kill enforces12. Exact fixtures and limitations: `superpowers/plans/2026-10-05-duel-resources-facing-items-spec.md`.

Historical October 5 cockpit direction is superseded by the November 3 Item implementation above: Inspect, Move, Basic Attack, Item, Support. The singular Item control now selects an equipped usable hand Item and then a legal target through the shared command pipeline. Existing internal `items` custom bindings survive. New captures use weapon Basic Attacks and selected Support; historical captures remain pinned.

## Owner stat and battle reader continuation — 2026-10-05

Derived ruleset5 replaces current resource curves; explicit rulesets1–4 remain historical. New encounters pin `statBalancePolicyVersion: 1` independently of bridge4, so saved battles retain their original damage/movement/RNG. Primary Core bases and focus/non-focus caps60/40 remain; legacy Primary Adventure-stat offsets/caps no longer shift the new endpoints. Internal `armor`/`ward` identifiers remain, presented as **Physical Defense/Mystic Defense**.

| Adventure Stat                             | Mathematical base | Core40 | Core60 |
| ------------------------------------------ | ----------------: | -----: | -----: |
| Physical/Mystic Power and matching Defense |                40 |    120 |    160 |
| Maximum HP                                 |                80 |    500 |    650 |
| Maximum MP                                 |                16 |    400 |    500 |
| Accuracy                                   |               85% |   110% |   140% |
| Evasion                                    |                0% |    25% |    55% |
| Critical Chance                            |                0% |    15% |    20% |
| Initiative                                 |                10 |    100 |    120 |
| Movement                                   |                 2 |      4 |      4 |
| Jump                                       |                 0 |      3 |      3 |
| Status Resistance                          |                0% |    10% |    15% |

The relevant effective Core determines each baseline; Level does not add to these curves, while relative-Level combat damage scaling remains. Accuracy is a rating: subtract Evasion before clamping final probability to0–100%. Existing authored/status Accuracy modifiers remain. Piecewise formulas, provenance and delegated Power/Defense/HP/MP reasoning are recorded in `superpowers/plans/2026-10-05-stat-balance-spec.md`.

New-policy movement requires Jump at least equal to destination absolute height for raised entry; descending remains possible. Raised height1/2/3 grants15/20/25 percentage points Evasion and reduces both Defense ratings20% before mitigation. Skill Target Elevation at least equal to target absolute height bypasses only terrain Evasion. Existing delta-based targeting legality remains. Rail icons are viewer-relative position-derived effects, never persisted, copied or cleansed, and end on leaving.

Status Resistance draws once per successfully hit living hostile recipient with eligible ordinary Skill debuffs, filters resisted effect ordinals before scheduling, retains damage/costs/cooldowns and never rerolls on activation. Negative ordinary statuses/Poison/Burn/Bleed/hostile Curse qualify; beneficial effects, damage, MP drain, cleanses, terrain, displacement, rewind and self-costs do not. Per-effect Essence/Resonance/Ascension/Severance origins bypass. AI previews use the same conditional probability. Chronicle records an explicit resisted-tags line without exposing RNG.

Physical authored damage generally ranges1–20 per packet; ordinary Mystic generally caps16 in exchange for stronger tempo. These are authored values, not final HP damage caps. Preserve published immutable exceptions, including Judgmentv4(18) and Verdant Rupture Essencev5(19), rather than rejecting historical versions. MP recovery/drain retain authored Power/AP scaling, AP/cooldown/Requirement limits and real resource caps; a finite starting pool does not promise a finite number of total casts.

Parameter readers show `Attack [Physical]` in red or `Attack [Mystic]` in green. Resonance type is exactly Resonance and headings use the bare canonical name, with the Discipline white/gold/teal effect palette. Shared playable/spectator map focus no longer paints unrelated unselected rectangles. Open result logs fit the window with complete internally readable summary/log, visible controls/footer and unchanged artwork. Short mobile landscape is included in validation. Release/verification remains tracked in `../TASKS.md`.

## Battle review and unlimited effect applications — Owner-approved 2026-10-04

New PvE and PvP encounters pin `effectStackingPolicyVersion: 1`. All effect applications accumulate without authored stack-count caps or a shared aggregate modifier ceiling. This supersedes older cap/replacement wording below for encounters with this policy. Snapshots without it retain recorded historical resolution; do not retrofit ongoing historical battles or rewrite immutable authored content.

Ordinary named statuses retain every application's source and magnitude in grouped modifiers, while keeping their existing shared refresh/expiry contract. Each Poison, Bleed, Burn, Barrier pool and ongoing recovery schedule remains independent, preserving its own power, counters, remaining lifetime and K3 lineage. Copy Buffs/Copy Debuffs preserve each eligible cloned application under their authored eligibility and lineage rules; donors remain unchanged. Absorb and Reflect aggregate every qualifying application's rate, including totals above 100%. Each active Burn contributes its attack backlash. Wet/Conductive, Damage Up, Healing Down, accuracy and movement consumers apply the recorded count and per-application magnitude. Per-application authoring constraints, real HP/MP resource maxima, nonnegative movement AP, round/lifetime rules, safe integer validation and reaction-chain safety remain authoritative. Neutral modifiers do not iterate over the stack count; unsupported exact arithmetic fails closed rather than stalling a command.

Only authoritative `hp === 0` frees an occupied tile. Living, unknown or malformed combatants still block movement, displacement and spawning. A corpse-only tile retains its icon without facing; a living co-occupant owns the visible token and facing. Shared playable and spectator maps follow the same rule.

Shared UI uses the same 40px desktop footer as other game pages. VS flames intensify and extend sideways without changing lettering, artwork, card, cockpit or map dimensions; reduced motion stays static. Terrain retains its leading icon without the trailing chevron. Ally map inspection temporarily previews that ally in the upper rail, without granting command authority; selecting/executing an action or advancing live state restores the local character. Enemy inspection remains independent.

All server-legal in-range enemy forecasts are automatic and informational. Target portraits span both compact forecast lines. Selected area casts retain their actual affected recipients; alternative cast readers retain complete independent forecasts. Preview completion never gates execution. Successful summons omit meaningless fallback receipts. Pending effects name their complete affected-round range. Resonance uses a compact named action, one narration and the actual recovery result. Delayed DoT entries use the permitted pinned Skill name and actual thematic damage; ambiguous concealed origins remain generic. Lowered Guard uses actor-named queue and exposure narration. Evidence: `superpowers/verification/2026-10-04-battle-review-unlimited-effects.md` and `../TASKS.md`.

## Battle presentation follow-up — Owner-approved 2026-10-04

A provably completed turn without a chosen action says the character stands around and does nothing in the shared Chronicle and Recruit preview. Real actions, misses and incomplete history must not receive that sentence. The approved compact metallic VS sits across the existing seam between the left cards, with restrained animated flames and a static reduced-motion form. Keep all existing card, portrait, cockpit and map dimensions and server-owned combat/history authority. Verification and release: `superpowers/verification/2026-10-04-profile-idle-versus.md` and `../TASKS.md`.

Wide desktop stages may give unused horizontal map gutter to the Chronicle. Preserve the board's existing fitted dimensions, the shared 15-column footprint for standard arena tile scale, all left-card and cockpit artwork, and smaller-screen layouts. Apply the same bounded sizing rule to playable PvE/PvP and spectation.

## Standard map and readability continuation — Owner-approved 2026-10-03

New standard encounters randomize terrain from server-owned encounter seeds without consuming combat RNG. Default maps favor neutral ground; elevation forms joined groups with legal ground approaches. Explicit PvP size and terrain/elevation biases retain their configured meaning. Authored micro, Guided, Mastery and content-preview scenarios remain authored; stored battle/replay tiles are never regenerated. Shared round counters read the recorded battle round. Chronicle consequence colors use canonical effect identity, with beneficial/recovery green, harmful red and ambiguous effects neutral. Second-hotkey-press self casting submits deliberate intent directly to canonical versioned server commit and preserves ordinary targeting, focus/repeat, pending-command and stale-context guards. Informational forecasts remain available without becoming a required matching-preview receipt. Earlier map/readability release evidence: `superpowers/verification/2026-10-03-battle-map-preview-readability.md`; current-batch verification: `superpowers/verification/2026-10-03-approved-battle-layout-direct-input.md`, with integrated verification and release tracked in `../TASKS.md`.

## Guard timing — Owner-approved 2026-10-02

Guard has an independent **two-owner-turn cooldown**, beginning when it is successfully used. HP/MP Recovery retain their separate shared two-turn cooldown. The cooldown applies through the canonical inherent-action rule to new and resumed battles; an old battle begins it on its next Guard use, without retroactive state or changes to pinned authored Skills. AP costs, Guarded potency/stacking/duration and recovery legality remain unchanged. Implementation/release evidence: `superpowers/verification/2026-10-02-roster-discipline-live-fixes.md`.

## Support Action and Hall map sizes — 2026-10-01

Battle slot 3 uses the character build's separately saved Support Action: Guard, HP Recovery or MP Recovery, with Guard as the legacy default. New battles and named loadouts retain the committed choice; existing battles do not change when a character edits Techniques. Existing costs, recovery cooldown and resource legality remain unchanged. Guided Fundamentals is pinned to its 9×7 Duel Yard and provides an exercise-only Practice Guard control when Recovery occupies slot 3. PvP Direct offers Small (9×7), Medium (12×7), Large (15×7), sharing authored AI geometry; historic sessions retain their recorded boards. Release evidence is tracked in `superpowers/verification/2026-10-01-techniques-support-action.md`.

## Accepted battle cockpit and interaction — 2026-09-30

New standard sessions use 9×7, 12×7, or 15×7 arenas. Historical battle snapshots retain their recorded dimensions. All three widths share the same seven-row tile scale within a viewport; movement legality and authored training maps remain authoritative.

The shared playable cockpit is Inspect, Move [1], Basic Attack [2], Guard [3], four committed Discipline Skill slots [4–7], Essence/Resonance [8], the future Severance/Ascension information placeholder [9], and End Turn [Space]. Unfilled Skill slots remain visible. Recover remains available under Recovery and [R]. Customized account bindings are preserved; inherited legacy defaults are migrated without occupying customized chords.

Selecting an action only arms it and fetches a deterministic informational target forecast. A subsequent single target click or WASD direction requests a current legal server preview and submits the intent once. Self actions also require that deliberate second input. Enter retains the explicit execute binding for keyboard accessibility. Key repeats, open dialogs, stale previews, nonlocal or completed turns, pending execution, and component exit cannot dispatch a new action. First Space enters final-facing selection; a second distinct Space keeps the current facing and ends the turn. A facing direction ends with that facing.

The local card remains left; the selected/inspected card swaps on the right. Status icons, full Skill parameters, per-target projections and expandable committed history remain accessible. Playable PvE/PvP and live spectators reuse the battlefield presentation bundle. The client never decides combat outcomes, costs, rewards or legality.

## P4.K4 player-facing Amplify/Curse forecast boundary — 2026-09-16

The shared battle forecast now presents the authoritative `copy-statuses` projections already produced by the staged Amplify/Curse kernel. Ordinary status rows are humanized from their pinned before/after state, Poison shows its current movement-counter state, Burn shows its current stage transition and Bleed projections remain in the authoritative stable order. These clone projections stay alongside any later authored damage, healing or resource projections in a composed command.

A composed command whose clone block explicitly permits an empty eligible donor produces no clone forecast for that block while retaining independently meaningful later outcomes. Malformed or unsupported copy projection strings fail closed instead of exposing machine projection text. Existing blocked-target and hit-chance behavior is preserved; the presentation does not mutate preview state, consume RNG or replace server legality/commit authority.

Historical note: the 2026-10-03 generic Copy policy and temporary-Skill Copy compatibility described in earlier revisions are superseded by the 2026-10-05 removal above. Do not restore generic Copy from historical snapshots or documentation.

Historical pre-v5 ruling on 2026-09-18 classified `copy-statuses` clone transfer as a **discrete** consecutive-use effect. That behavior remains relevant only to battles pinned to those historical Skill/rules versions. Current combat-v5 authored Skills use cooldown/Requirement authority instead of consecutive-use falloff. Mature Skill publication no longer applies the former `effects.status-copy-staged` guard; canonical combat-action validation, typed copy policy, target legality, preview and server commit remain authoritative.

## P4.K4 Skill accuracy kernel boundary — 2026-09-15

Skills may explicitly opt into `accuracyMode: per-target`; `automatic` or omitted mode retains historical automatic resolution. The existing signed `accuracyModifierBasisPoints` field is validated at authoring, preview and commit within -3000 to +3000. Mature Skill conversion preserves supplied fields. Historical pre-v5 consecutive-use reduction changed potency, not hit chance or AP/MP costs; current combat-v5 authored Skills do not use that reduction. The historical Basic Attack adapter keeps its existing single-roll behavior and rejects an explicit Skill accuracy mode to prevent double rolling.

The current slice calculates `clamp(actor Accuracy - target Evasion + Skill modifier, 0, 10000)` from committed profiles. It requires exactly one valid relevant profile and integer ratings within 0–10000. Only living hostile recipients of actual unit effect blocks are rolled, once each in stable ID order, including 0% and 100% endpoints. Repeated packets share their target's result. Geometry alone, allies, self effects and terrain do not introduce extra unit rolls. Mark/Blind's versioned state and modifiers are the next slice, not inferred from existing names or tags.

A miss skips every unit effect for that hostile recipient in the existing ordered effect resolver, including damage, status, cleansing, displacement, DoTs, recovery and Barrier. Costs, action-use records, cooldown rules, caster effects, attack reveal and Burn backlash retain their ordinary behavior. Tile operations keep their independent existing sequence; this is not a terrain accuracy system. Misses do not consume defender Barrier, write damage history, trigger Absorb/Reflect or reattribute an existing persistent effect. Successful effects retain existing damage math, reaction ordering and K3 provenance.

Legal opted-in kernel previews expose `targetHitChances` and `projectionsAssumeHits: true`; their ordinary projections are conditional on successful hits, not guaranteed or probability-weighted outcomes. Preview never advances RNG or reveals future rolls. Commit recomputes chances from its snapshot and emits versioned `combat_accuracy_resolved` receipts before ordinary command events. Missed target IDs are an engine-owned transient argument, never an authored or persisted hit override.

No published Skill catalog opts into rolled accuracy in this ticket. Mark/Blind, full reactive/conditional player forecasts, AI expected-value scoring, presentation tags and controlled content migration remain publication gates. This is not a player-interface release or a completed accuracy/Mark/Blind group. No schema, dependency or deployment change is included.

## P4.K4 Vengeance kernel boundary — 2026-09-15

Vengeance is an optional typed `vengeance` profile on an ordinary damage block, not a reactive status or a second damage resolver. Author `conversionBasisPoints` as a positive safe integer, optional nonnegative `minimumDamage`, and required positive finite safe-integer `maximumDamage`. The minimum cannot exceed the maximum. Conversion may exceed 100%, but the explicit maximum always bounds the derived raw potency. The block uses `amount: 0` and cannot also author offensive-stat scaling; ordinary extra damage belongs in a separate block. Unknown profile fields, invalid values and Vengeance on non-damage operations are rejected. The historical Basic Attack adapter does not accept this metadata.

The user’s authoritative current-round plus previous-two-round Damage History is read once from the command-start snapshot. Old unpruned rows, future rows and other combatants do not contribute. Each actor/round row is unique and contains a nonnegative safe integer; invalid relevant values or duplicates fail closed. The engine sums and converts using exact integer arithmetic, floors once, applies the authored minimum and maximum, and only then converts back to a safe numeric raw-damage value. There is no implicit Absorb minimum-one rule. Missing historical effect state means zero qualifying history. Casting and healing do not consume or erase the history.

The ordinary pipeline then applies targeting, Armor/Ward, tactical and damage modifiers, Barrier, actual-HP/overkill clamping, Damage History and bounded reactions. `maximumDamage` caps the history-derived raw potency, not the subsequent ordinary modifier stage. Pierce retains its existing mitigation-only meaning. Vengeance is direct command damage and may trigger eligible defender Absorb/Reflect; reflected output does not feed the user’s history. Existing hostile direct/periodic history recording and self/backlash/system exclusions are unchanged.

Kernel evaluation and commit share the same materializer. A legal Vengeance evaluation includes `vengeanceBasis` with the source, effect ordinal, window bounds, at most three per-round amounts and derived raw potency; illegal evaluations do not expose that basis. Evaluation does not advance RNG or mutate the snapshot. Commit recomputes from its current snapshot; existing expected-battle-version protection remains authoritative. Historical pre-v5 Mature Skills materialize before their pinned consecutive-use reduction, so the capped potency is halved at unchanged AP/MP cost. Current combat-v5 authored Skills instead use their versioned cooldown/Requirement rules.

This ticket supplies kernel calculation, validation and forecast data, not published Vengeance Skills or a player-interface release. Generalized Skill accuracy, complete reactive forecasts, AI policy, compact-tag/presentation wiring and content publication remain their separate migration/acceptance gates. Published catalogs, historical direct-damage behavior, schemas and deployment configuration are unchanged. No deployment is authorized by this checkpoint.

## P4.K4 Reflect kernel boundary — 2026-09-15

**November 2 Owner correction (source implementation, not live):** new encounters pin `reflectBarrierPolicyVersion: 1`. Eligible Reflect packets count actual HP loss plus actual damage absorbed by Barrier, using the packet's captured matching-family rate. Overkill, missed packets, shattered Barrier and unrelated absorption do not add to that basis. Existing rounding, hostile-source eligibility, supported periodic Full Reflect, attacker-Barrier protection and reaction-loop rules remain intact. Encounters without the flag retain their recorded HP-only basis. Reversal remains distinct: fully absorbed hits leave it armed; a qualifying HP-reaching interception retains its existing nonconsuming Barrier probe. The original kernel boundary below documents its historical implementation rather than superseding these later policies.

The current-kernel `reflectBasisPoints` status field is optional for historical compatibility and requires positive/reactive metadata and an integer from 1 to 10000. Active stacks and definitions combine up to 100% per defender. Reflect aggregates actual hostile direct-command HP loss after incoming mitigation, Barrier and overkill, floors the percentage once per defender, and does not inherit Absorb's minimum-1 recovery rule. Zero results emit no damage event.

Original command receipts are shared with Absorb HP/MP without recycling reaction output. Reflect deals fixed damage to the source attacker without an accuracy roll or another Armor/Ward/modifier pass. The existing first Barrier slice remains direct-command-only: attacker Barrier does not intercept reactive Reflect output in this version. Reflect is excluded from Damage History, Absorb and further Reflect triggers. Periodic damage, Burn backlash, friendly fire, self-cost and system output do not qualify. Unsupported generic self-damage remains rejected.

A defeated defender can return its qualifying damage, allowing mutual KO. The engine-owned post-command reaction boundary runs before the final terminal verdict. Attacker defeat reuses the established defeat/turn transition, removes ongoing recovery and records only the final winner or draw. Positive reflected HP loss breaks Invisible. Each positive defender return consumes one K3 trigger budget at depth 1 with a deterministic relationship identity; an exhausted or previously consumed guard suppresses the reaction, not the ordinary command. No-context public calls retain their four-argument contract and omit resolution metadata.

When Reflect defeats the current actor but the battle continues, the successor receives normal owner-turn-start status expiration. A crossed round applies and consumes scheduled tempo and advances temporary terrain exactly once, using the same upkeep as normal turn endings. The defeated actor's ordinary periodic damage/recovery is not replayed.

This is a kernel primitive, not a published roster or balance change. No published Skill/status catalog, player UI, AI policy, schema or deployment is activated by this slice. Current player forecasts do not yet display reactive returns; forecast/AI integration must be completed before authored Reflect content is published through the later migration and acceptance gates. Existing AP, targeting, direct-damage calculations and historical definitions remain protected.

## Phase 4 roster and effect implementation — 2026-09-12

The published seventeen-Discipline roster contains 136 regular Skills, 17 pure Essences and all 136 unordered Resonance pairs. Eight learned Skills per mature library remain distinct from four battle selections. Full mixed builds use 1+3, 2+2 or 3+1; Essence and Resonance are exclusive. The gameplay-tag continuation below adds versions of existing Skills without adding selectable slots or rewriting frozen battles. See `PHASE_4_COMPLETENESS_AUDIT.md` and `PHASE_4_TICKETS.md` for candidate verification and live release status.

Existing named statuses include Burn, Bleed, Poison, Regeneration, Slow, Root, Reckless, Fortified, Challenged, Marked and Warded. Conditioned outgoing/incoming damage evaluates each attacker/recipient pair, using a 50–200% combined budget for the new modifiers. Guarded/Exposed/Lowered Guard remain separate historical multipliers. New percentage statuses are single-stack; Reckless and Fortified keep their benefit and drawback together.

Periodic HP effects tick at affected turn end, before completion; they cannot revive a defeated unit. Root blocks movement while leaving actions/facing available. Slow adds 10 AP per tile within the normal Movement allowance. Cleanse removes only named statuses. Mature Skill damage resolves each hit against each actual recipient's Armor (physical) or Ward (mystic). New mystic attacks have bounded authored MP costs. For historical pre-v5 pinned Skills, repeated quantitative effects halve, discrete one-stack/cleanse repeats are omitted, and AP/MP costs remain unchanged. Current combat-v5 authored Skills use cooldown/Requirement authority instead.

Normal advanced acquisition uses listed Foundation Mastery prerequisites and 4/2/2 learned milestones at Initiate/Practiced/Adept. Mastery Trials on Standard/High award up to 50 XP for an eligible victory using two different Primary regular Skills across at least three Primary Skill commands and no player timeout. The database checks immutable origin/build and committed events; claims are atomic and idempotent. Stages are 100/300/600/1,000 XP, with all eight regular Skills demonstrated for normal Master. Owner-authorized testing access permits immediate published-roster testing independently of earned XP, stage and release eligibility. Ordinary sparring grants no Mastery XP. The 36-identity Discipline Atlas is inside Profile → Discipline Management; unpublished nodes and later authored Mastery Rites remain planned.

World acquisition, full equipment catalogs and supernatural systems retain their later roadmap boundaries. Illustrated masters, recorded SFX and independent human balance/media acceptance remain explicitly tracked; automated authored coverage is not that acceptance.

### A03 current roster balance rules — combat rules v4

The 2026-09-22 A03 roster pass moves new current battles onto stat-bridge/combat-rules **v4** while preserving v1-v3 snapshots.

Current regular Discipline Skills and pure Essence Skills use one AP-weighted offensive-Power budget for ordinary direct damage:

```text
CommandPowerCoefficientBasisPoints = resolved AP cost × 50
PerDamageBlockCoefficient = floor(CommandPowerCoefficientBasisPoints / eligible direct-damage blocks)
RawDamage = AuthoredBasePower + floor(SelectedOffensivePower × PerDamageBlockCoefficient / 10000)
```

A 50 AP single-hit Skill therefore keeps the former 25% Power coefficient, while 30 AP uses 15%, 40 AP uses 20%, 60 AP uses 30% and 65 AP uses 32.5%. Multi-hit Skills split one command-level budget across their direct-damage blocks; hit count never multiplies the total Power budget. Mystic-tagged damage uses Mystic Power; other ordinary mature-Skill damage uses Physical Power. Explicit authored scaling and Vengeance retain their own typed rules.

Historical combat-rules v3 keeps the prior fixed **25% command Power budget** split across direct-damage blocks. Older snapshots are never reinterpreted as v4.

The current static roster normalizes ordinary mystic Skill and Essence MP costs to:

```text
MP cost = max(2, floor(AP cost / 15))
```

Historical Skill/Essence versions retain their authored resource costs. A future explicit versioned exception may intentionally differ; the A03 migration does not rewrite old references.

Current v4 character-derived combat profiles also carry the Finesse-derived **Critical Chance** rating. For eligible hostile direct damage:

- the attacker gets at most one Critical result per successfully hit target per command;
- every eligible direct-damage packet to that target shares the result;
- a Critical multiplies post-Armor/Ward direct damage by **150%**;
- 0% and 100% endpoints resolve without an unnecessary Critical RNG draw;
- preview exposes Critical probability only and never samples future RNG;
- Burn, Bleed, Poison, Vengeance-derived reactive output, Reflect and other periodic/reactive/fixed/system damage do not Critical unless a future typed rule explicitly opts them in.

The v4 direct-damage ordering is: Power materialization → Armor/Ward mitigation → Critical multiplier → relative Character Level → facing/status/elemental/conditional modifiers → Barrier/HP application. Accuracy is resolved before Critical eligibility, so a missed hostile target does not consume a Critical roll.

New battle construction resolves current regular Skill references through the server combat-content resolver and resolves the current pure Essence reference before freezing the battle authority snapshot. Existing/frozen battle snapshots keep their exact pinned historical Skill and Essence versions.

The deterministic A03 Balance Harness evaluates all 17 published Disciplines at Levels 25/50/100 under balanced and offensive allocations. It reports separate damage, setup/payoff, positional, attrition, healing, protection, control, range/area, resource, Essence and Resonance dimensions; it intentionally has no aggregate class power score. The only class-specific authored potency change justified after the systemic pass is **Edgedancer Sevenfold Cut v3**, which advances its seven direct packets from 3 to 4 base damage while retaining immutable v2 history.

### P4.K2 Stat-Scaled Potency v2 boundary — historical foundation

K2 introduced the typed offensive-rating formula used by the current system:

```text
RawDamage = AuthoredBasePower + floor(SelectedOffensivePower * ScalingCoefficientBasisPoints / 10000)
```

At K2 introduction, broad coefficient assignment had not yet occurred and the then-current roster remained authored-base-only. That statement is historical: the A03 v4 rules above now govern new current battles. Historical stat-bridge v1 encounters remain valid for unscaled content; v2/v3/v4 preserve their versioned semantics and fail closed when a rule requires a committed rating that the pinned bridge does not contain.

### Gameplay tags and temporary terrain continuation

Current typed gameplay tags include Scorched, Frozen, Conductive, Wet, Bleeding, Marked, Guarded, Inspired, Hexed, Invisible, Exposed, Poisoned, Fortified and Airborne. Summoned and Displaced remain only as historical compatibility identities. Existing Burn, Bleed and Poison map to Scorched, Bleeding and Poisoned without changing their historical status IDs. Authored requirements and conditional damage consume these tags explicitly.

- Water Skills apply Wet only when authored to do so. The first positive storm hit per recipient per command receives a 20% bonus from Wet or Conductive, within the existing combined modifier budget. The conditions do not double the bonus. Conductive is consumed; Wet remains.
- Positive fire damage removes Wet and Frozen statuses. Independently, fire on an affected Frozen tile converts that overlay to Steam, including empty tiles and either team's tiles.
- Inspired adds 10% outgoing damage within the same combined budget. Hexed (Healing Down) reduces incoming HP and MP recovery by its recorded potency (25% default), including periodic recovery, in new encounters pinned with `healingDownPolicyVersion:1`. Percentage recovery captures the reduction once at cast; delayed activation and later captured ticks do not apply it twice. Flat positive recovery applies the current modifier to each application. HP/MP Leech recovery also shares the reduction before resource caps. MP costs/drains and ordinary revive effects are unchanged. Absent historical policy retains the former HP-only reduction. Historical pinned content may still use the legacy Summoned protection status. Current v5.1 summoning Skills instead create a real allied summon combatant on legal empty ground.
- Invisible blocks hostile direct unit selection. It does not prevent a ground or area effect from hitting the unit. Taking positive damage or committing the holder's damaging command breaks concealment, including a missed basic attack.
- New encounters pin `frozenGroundPolicyVersion: 1`: Frozen Ground adds 10 AP per tile entered only to enemies of the overlay’s source team, on top of base terrain and Slow costs. The caster and allies pay no Frozen surcharge; source defeat does not change ownership. Reapplication uses the replacement caster’s team. Historical encounters without this policy retain the both-team surcharge. Airborne ignores only this temporary Frozen surcharge; it does not bypass Root, occupancy, elevation, base terrain or the separate Movement allowance.
- Steam blocks line of sight through intermediate tiles, following the existing endpoint convention. Steam affects both teams. Frozen Ground follows the pinned enemy-only policy above. Both overlays preserve base terrain and expire after two round boundaries. Reapplication refreshes duration without stacking; at most one overlay occupies a tile.
- A one-tile push moves directly away from the caster along the dominant axis, with a horizontal tie-break. Bounds, passability, vacancy, elevation and Root still apply. Failure does not move the unit or refund costs. Success preserves facing/resources and records Displaced for one owner turn start; it grants no extra turn.

The newly introduced status instances last two owner turn starts unless specified otherwise; refreshing a single-stack status does not stack its modifier. Preview and commit share effect resolution. Ground casts submit tile intent. Current persistent Ground Skills can place their area on empty tiles; historical actions retain their recorded empty-cast eligibility. Current summons join the summoner's team, enter initiative at the next round boundary, use one of up to two authored abilities per summon turn, and expire after their profile's authored number of completed summon turns; five turns is the standard rather than a global hard limit. Resonance v2 presents Setup → Trigger → Result for sequence Resonances and Trigger → Result for weaker immediate Resonances with no stale armed Setup. Historical pre-v5 pinned Skills retain their consecutive-repeat rules; current combat-v5 authored Skills use cooldown/Requirement authority.

Authored Skill facing multipliers accept up to 22,000 basis points so the existing Perfect Opening Essence's 2.2× rear payoff can execute. Basic attack facing and combined conditional modifier caps remain 20,000; these are separate limits.

## Current selected-Technique and combat-v5 cooldown authority — 2026-09-27 synchronization

Current selection remains up to **four Techniques** in either build; full mixed splits are **1+3, 2+2 or 3+1**, with partial selections permitted. Pure Essence remains outside those four slots; mixed builds retain Resonance and no pure Essence. A mature library may still teach eight Skills.

Current combat-v5 authored Techniques and Essence Skills use **1–3 owner-turn cooldowns** based on total Skill value. A Skill with an explicit use Requirement has **no cooldown**; the Requirement is its limiter instead. The September 6 consecutive-use falloff addendum remains authoritative only for historical battles/content pinned to pre-v5 Skill versions and must not be reintroduced into current v5 content.

Current v5 persistent effects use explicit authored duration where applicable: duration 0 is immediate; a positive status duration in newly queued non-instant effects counts complete global rounds; instant and historical effects retain their recorded owner-turn timing. Bounded non-percentage effect Power is authored on the 1–20 scale, while percentage statuses may carry per-Skill potency. Historical content versions remain immutable and resolve by their pinned contracts.

**Status:** Canonical combat source of truth for implementation and content work.

**Initial direction approved:** 2026-08-15.  
**PV-1F rules revision approved:** 2026-08-18.  
**Terminology/current implementation synchronization:** 2026-09-11.

The approved September attribute/progression addendum supersedes the original PV-1F movement costs: 20 AP per terrain-cost point, with a separately enforced character Movement allowance.

This document defines the current AUREVANE combat baseline. When older tickets, tests, prose, screenshots, or historical documents conflict with this file, **this file wins unless the Owner explicitly approves a later change**.

The full pre-PV-1F combat bible is preserved at [`COMBAT_PRE_PV1F_REFERENCE.md`](./COMBAT_PRE_PV1F_REFERENCE.md). That snapshot is intentionally historical. Its former Movement Budget + one Action model is superseded.

Current build terminology follows the Master Plan:

- Primary Discipline;
- optional mastered Secondary Discipline;
- Skills as the player-facing ability umbrella;
- Resonance for the passive mixed-Discipline interaction;
- Essence for the pure-Discipline special Skill;
- Ascension or Severence supernatural path;
- Equipment Skills where equipment grants an active ability.

The former player-facing terms Current Discipline, Legacy Discipline, Art, Confluence, and separate Trait / Reaction / Movement Art / Ultimate slot systems are retired from current design instructions.

---

## 1. North Star

AUREVANE combat is a **persistent multiplayer tactical RPG combat system**, not a disposable minigame.

The intended experience combines:

- readable grid tactics;
- meaningful positioning, terrain, elevation and facing;
- stat-driven buildcraft;
- Primary/Secondary Discipline choices, Skills, Resonance or Essence, supernatural identity and equipment;
- typed passive/triggered responses without requiring a separate player-facing Reaction slot system;
- server-authoritative multiplayer outcomes;
- deterministic or server-owned resolution where required;
- strong audiovisual feedback;
- enough tactical choice that players remember why a decision mattered;
- a baseline interaction model that is understandable before advanced systems arrive.

---

## 2. Core Authority Boundary

The browser sends **intent**, never authoritative outcomes.

The server owns and validates at minimum:

- battle lifecycle and version;
- active combatant and turn order;
- Action Economy remaining;
- movement paths and terrain traversal cost;
- elevation and jump legality;
- target and range legality;
- accuracy/evasion and defense rules;
- damage, healing, mitigation, statuses and durations;
- Skill costs, cooldowns and requirements;
- passive/triggered response resolution;
- Resonance/Essence legality and effects when implemented;
- final facing and turn completion;
- Recruit/AI decisions;
- RNG and deterministic seeds where applicable;
- idempotency and duplicate-request handling;
- rewards, progression and battle terminal state.

Client previews are informational. A preview never spends resources or proves that a later stale command may commit. Owner-approved 2026-10-03 continuation: deliberate command gestures submit the selected intent and expected battle version directly to canonical commit; a matching completed or in-flight forecast is not required. One-click movement covers the full legal destination range within remaining Movement and AP, using the same server-owned path, terrain, elevation, occupancy and active-status validation. This changes client interaction timing, not combat legality, costs, RNG, duplicate handling or outcomes.

---

## 3. Standard Turn Economy

**PV-1F supersedes the earlier `MOVE + one ACTION` validation model.**

A normal actor turn begins with **100 Action Economy**, displayed to players as **100 AP**, unless an authoritative rule modifies the starting value.

Current implemented costs are:

```text
Inspect                         0 AP
Move, normal traversal point   20 AP
Move, terrain cost 2           40 AP
Basic Attack                   30 AP
Guard                          30 AP
Recover                        50 AP
Final Facing                    0 AP and ends the turn
```

These values are confirmed by the current server-authoritative `pv1f-action-economy` implementation and current Battle Hall UI. They are versioned balance values, but they are the current rules until deliberately changed.

Movement and actions draw from the **same** 0–100 Action Economy. Movement additionally obeys the committed character Movement allowance (baseline 2, maximum 4 for new-policy battles; historical maximum 5). Enough AP does not authorize movement beyond that allowance. Jump starts at 0 and caps at 3. The retired binary `Action Ready / Action Spent` model remains retired.

Multiple legal commands may occur during one turn while enough AP remains. For example:

- Basic Attack → Basic Attack if both attacks are legal and affordable;
- Basic Attack → movement if sufficient AP remains;
- Guard → movement where affordable;
- Recover → movement where affordable;
- movement through a mixture of normal and rough terrain.

### Economy invariants

- Normal turns start at 100 AP unless an explicit authoritative effect changes the start value.
- AP cannot be spent below zero.
- A command cannot commit when its cost exceeds remaining AP.
- Failed or illegal commands do not silently spend AP.
- Previews never spend AP.
- Successful commits spend their authoritative cost exactly once.
- A repeated idempotent request replays the committed result rather than charging twice.
- Double-clicks cannot create duplicate authoritative outcomes.
- Refunds, bonus AP, free actions and extra turns must be explicitly authored, bounded, tested and logged.
- Recursive action/turn generation is forbidden unless specifically approved and protected by hard limits.

---

## 4. Movement & Terrain

Movement spends AP according to **authoritative traversal cost**.

Current baseline:

```text
Open / normal ground    traversal cost 1  => 20 AP per tile entered
Rough ground            traversal cost 2  => 40 AP per tile entered
Blocked terrain          illegal unless a movement rule permits it
```

The client may display reachable tiles, legality, a path trail, terrain cost and projected remaining AP before confirmation. The server revalidates the entire path.

### Split movement

Movement may occur around other legal actions if both AP and Movement allowance remain and no status/effect prohibits it.

### Movement identity still matters

Character/build properties such as Movement, Jump, statuses, elevation rules, movement profiles, equipment, Skills and special traversal effects still influence which routes are legal.

Future movement profiles may include heavy/agile ground movement, flying, burrowing, teleport/blink, jump/vault behavior, summon movement and terrain affinity/penalties. All remain server-authoritative.

---

## 5. Baseline Actions

### Inspect — 0 AP

Inspect is optional utility. It can reveal contextual information such as tile position, terrain/traversal cost, elevation, reachability, combatant Initiative/Movement/Jump/Physical Defense/Mystic Defense/Evasion, facing and statuses.

Inspect does not commit battle state and does not spend AP.

Crown-enabled encounter captures use the [Starless Crown](superpowers/specs/2026-11-28-starless-crown.md) action rules for paid Inspect, Appraisal, Anticipation and equipped Eyes.

### Basic Attack — 30 AP

Basic Attack is the low-complexity default offensive command. It uses the authoritative target, facing, accuracy/evasion, defense and effect pipeline.

For current combat rules v4, unarmed Basic Attack raw damage is:

```text
RawDamage = 6 + floor(PhysicalPower × 1500 / 10000)
```

That is a **15% Physical Power coefficient** at the fixed 30 AP cost. Physical Power is derived from Might by the current Level-100 stat rules; Basic Attack does not read Core Attributes directly. Relative Character Level remains a separate matchup modifier rather than being folded into Physical Power.

After the Basic Attack hit roll, current direct damage follows the shared deterministic pipeline: Armor mitigation, an eligible v4 Critical result, relative-Level damage, facing and status/conditional modifiers, then Barrier/HP application. Basic Attack remains repeatable as universal filler, but its current coefficient is deliberately below the previous 25% value so it does not out-efficiency authored class pressure.

### Guard — 30 AP

Guard applies one stack of **15% incoming-damage reduction for 2 authoritative turns** in the
current validation rules. Guarded may be reapplied up to three stacks; each application spends AP,
adds a stack until the cap, and refreshes the shared authoritative duration.

The duration follows authoritative turn progression, not client animation timing. Guard itself has
a two-owner-turn cooldown independent of Recovery. Both effects and cooldowns advance on the server.

Released buffs and debuffs use their authored stack cap rather than a universal one-stack block.
Historical encounters retain their recorded Lowered Guard stacking and owner-turn-start duration.

### AFK Lowered Guard — Owner clarification 2026-10-06

In current AI and PvP battles with a pinned effect-timing policy, an expired participant turn timer applies Lowered Guard only if that character performed no successful move or action during that turn, including the first fully idle timeout. A committed command clears the missed-turn streak and exempts that turn, even if the attack misses or AP is restored afterward. Previewing, inspection, rejected commands and passive resource changes do not count as activity. Manually ending a turn, even without acting, does not apply it. The default timing queues the debuff for the following global round for one complete global round: a timeout in round 3 takes effect in round 4 and expires at the end of round 4. Existing pinned Master tag-timing overrides remain authoritative. Lowered Guard increases incoming damage to 250% and uses the encounter's existing stacking policy. Historical AI snapshots without a timing policy keep their two-consecutive-timeout rule.

### Recover — 50 AP

Recover immediately restores **10% of maximum HP**, capped at max HP.

Recover is a bounded universal recovery command; it does not replace healing Disciplines, Skills, items, equipment or supernatural systems.

---

## 6. Facing

Facing is four-directional:

```text
NORTH
EAST
SOUTH
WEST
```

Every combatant should have a readable battlefield orientation indicator.

In the current flow, choosing final facing is the **final command**. A legal direction selection:

1. commits the selected facing;
2. costs 0 AP;
3. performs authoritative end-turn processing;
4. advances authority to the next actor.

There is no second mandatory End Turn confirmation after a valid final-facing choice.

Current Basic Attack positional damage:

```text
Front   100%
Side    110%
Rear    125%
```

Later systems may interact with facing through explicit/versioned accuracy, critical, shield, passive, cone/arc, Skill, boss, equipment, Resonance or supernatural rules.

---

## 7. Turn Lifecycle

A normal PV-1F turn conceptually follows:

```text
TURN START
  ↓
Start-turn statuses / hooks / typed triggers
  ↓
Refresh Action Economy (normally 100 AP)
  ↓
PLAYER DECISION LOOP
  ├── Inspect (0 AP)
  ├── Move (spend AP by traversal cost)
  ├── Basic Attack / Guard / Recover / future Skills or actions
  ├── continue while legal and affordable
  └── choose final facing
  ↓
FACING COMMIT = END TURN
  ↓
End-turn statuses / durations / zones / objective checks
  ↓
Schedule next actor
```

Reaction-like behavior may occur only at deterministic/authored trigger points. It is implemented as typed passive/triggered behavior rather than a separate universal player-facing Reaction slot.

---

### Owner-approved activation and expiry — 2026-10-03

New encounters pin an immutable effect-timing policy version and overrides. The default is **next global round**, with **direct damage and HP/MP recovery instant**. Master Panel lets the protected Owner publish tag-specific Instant/Next global round modes with a reason, stale-version protection and immutable provenance. Existing encounters retain their pinned policy; pre-policy snapshots retain legacy timing.

A pending effect is shown immediately on its recipient’s rail but cannot influence damage, movement, initiative, resource costs or periodic ticks before activation. At the following round boundary queued effects activate before that round’s initiative calculation. Owner-approved 2026-10-06: newly queued non-instant status durations cover complete global rounds, independent of initiative. A two-turn effect activated in round 3 remains active through every turn in rounds 3–4 and expires at the boundary into round 5. Rail counters advance at the same boundary. Instant overrides retain owner-turn timing; existing stored statuses and pending effects without round-duration metadata retain their recorded lifetime. Manual final-facing/end-turn, timeout and AI paths share this lifecycle. Periodic ticks occur at the affected turn end and before expiry. Dead/skipped characters and terminal encounters cannot create phantom turns or rewards. Cooldowns remain independent.

Owner-approved 2026-10-04 corrections: policy-bearing encounters resolve inherent Guard v2 with explicit `durationTurns: 2`, protecting two complete affected turns after activation. Pre-policy Guard v1 and already queued/active status lifetimes remain unchanged. Hit-dependent Resonance bonuses and activation require a confirmed living hostile recipient hit from the triggering command; a miss retains earned sequence priming and grants no Resonance benefits. Ordinary Skill effects, AP/MP costs and cooldowns still resolve normally. A successful hit absorbed entirely by Barrier counts as a hit. Forecasts remain conditional and do not draw RNG.

The text Battle Chronicle uses Round dividers and actor-identity groups, pinned editable short narration and compact actual results. Names/story use charcoal, harm muted crimson, HP/MP recovery moss green, and special-family headings restrained gold. The first ordinary movement per character per round remains visible; repeated movement, facing, end-turn and effect expiry are omitted from this view only. Current and previous rounds expand by default, earlier rounds reveal through chevrons, and the current round cannot collapse. Deliberately opened history and a round being read remain expanded across live updates unless explicitly collapsed. The Chronicle header carries the gold recorded-round counter. Persisted history/export/privacy authority remains complete. Hover/focus/click explains effect identities using the same canonical meanings as rail icons.

## 8. HP, MP, Statuses & Combatant Presentation

HP and MP are represented visually on combatant rails/cards rather than redundantly repeated everywhere.

Compact combatant summaries may surface Initiative, Movement, Jump, Physical Defense, Mystic Defense, Evasion, facing and status icons.

Statuses use compact readable icons. Positive/negative state must not rely on color alone; color may reinforce meaning but accessibility requires text/icon context.

Selecting a status may expose name, classification, remaining authoritative duration and concise effect.

---

## 9. Battle UI Baseline

The battle cockpit should prioritize the battlefield and avoid unnecessary page scrolling where the viewport can reasonably fit the encounter.

Baseline goals include:

- responsive/auto-fit board sizing;
- readable unit scale;
- compact combatant rails;
- Action Economy in the battle header;
- clear committed versus proposed AP;
- Combat Log access;
- fixed/clear confirm/cancel/abort controls;
- target and movement legality feedback;
- visible path preview;
- terrain/elevation readability;
- spatial final-facing controls;
- direct result feedback after commit;
- clear Skill source labeling when mature build systems arrive.

The current 9×7 Duel Yard is a validation arena, not a universal maximum battlefield size.

Persistent build configuration belongs in Character Profile/build-management surfaces. Battle displays the committed battle snapshot rather than acting as a persistent respec editor.

---

## 10. Recruit / AI Baseline

Recruit AI is authoritative and receives no hidden client-only advantages.

Current preview exposes three player-selectable practice profiles:

- Easy;
- Standard;
- High.

All profiles obey the same legal movement, AP, facing, targeting, status and battle-version rules as the encounter defines.

AI must complete legal turns and visibly return authority to the player. A silent/non-acting opponent is a validation failure.

The current player-facing destination is **Battle Hall**, with **AI Sparring** as the first explicit full training duel.

---

## 11. Skills, Resonance, Essence & Advanced Build Interaction

The current vertical slice does not require the full mature build system, but combat architecture must anticipate it without restoring retired slot clutter.

### Discipline Skills

Every mature Discipline targets eight learnable Discipline Skills.

- Pure Primary builds may equip up to eight learned Primary Discipline Skills.
- Mixed Primary + mastered Secondary builds may equip six total Discipline Skills across the active libraries.
- The exact Primary/Secondary split inside the mixed six may be tuned; do not hard-code a permanent 4/2 rule without a later approved rule.

### Resonance

Resonance is the passive mixed-Discipline interaction created by an eligible Primary + Secondary pair.

It should use typed triggers/conditions/effects and bounded caps where needed. It is not a default extra active button and should not be reduced to generic percentage bonuses.

### Essence

A Primary-only build with no Secondary is eligible for one special Essence Skill outside the normal eight Discipline Skill capacity.

Essence uses the same authoritative AP, targeting, effect, cooldown, forecast, AI-legality and content-version systems as other usable Skills.

### Extra Skill sources

Equipment Skills, Ascension Skills, Severence Skills and other approved bounded source systems sit outside the 6/8 Discipline Skill capacity, but each source remains explicitly bounded.

### Typed triggered behavior

Useful design space formerly described as Traits/Reactions remains available through Resonance passives, supernatural passives, equipment passives, status/effect triggers, combo/sequence passives and bounded prestige rules.

---

## 12. Advanced Content & Historical Reference

The preserved pre-PV-1F combat reference contains older design work for targeting, damage architecture, tags, objectives, multiplayer timing, movement, authoring and other later systems.

Those concepts remain useful only where they do not conflict with the current combat rules or build terminology.

Specifically:

- Movement Budget + one Action is historical and must not be restored;
- separate player-facing Reaction/Movement Art/Ultimate slot assumptions are superseded;
- Confluence means Resonance only where the underlying mechanic remains approved;
- Current/Legacy must be reconciled to Primary/Secondary only where the underlying mechanic remains approved;
- older fixed Art-slot counts do not override approved pure/mixed Discipline Skill capacities;
- numerical combat constants must be checked against the current server-authoritative implementation before being copied into canonical docs.

---

## 13. Current Validation Standard

PV-1F is not product-validated merely because code exists or automated tests pass.

Automated gates prove authority, persistence, browser responsiveness and regression safety. Human testing determines whether the system is understandable, responsive, tactically legible and worth replaying.

A successful validation session should let a tester explain:

- where they can move and what it costs;
- how much AP remains;
- what Attack, Guard, Recover or another available action costs;
- what happened after committing;
- how terrain/elevation/facing influenced a decision;
- what the Recruit did;
- why the battle outcome occurred;
- at least one tactical decision they remember making.

The strongest product signal remains voluntary desire to play another battle.

**Automated green gates do not constitute a human PV PASS.**

## Phase-4 Chronist scheduling and positional return

Chronist implements next-round Initiative scheduling: Hastened +20, Delayed -20, Borrowed Hour +40, capped at ±40 per unit. Tempo is consumed at the round boundary and supplies that round’s offset. Historical encounters freeze order for that round; dynamic Initiative policy1 keeps the active actor and completed prefix fixed while reordering future actors using active status changes. Base attributes remain unchanged. New battles choose a seeded random tie priority once at battle start and persist it across reloads and round boundaries. Higher effective initiative always takes priority. Historical snapshots without this metadata retain stable-identity ties; mid-battle summons follow the original participants on equal initiative. Each living unit receives one turn; lethal turn-end ticks cannot grant a defeated unit a new turn. The next boundary restores base order unless another tempo effect was prepared. These effects do not add AP or grant extra turns.

Rewind Step returns the caster to its authoritative current-turn origin, provided it moved, is not Rooted and the origin is still passable and unoccupied. It restores only position, without restoring HP, MP, AP, movement allowance, facing or commands. Consecutive-repeat rules omit this discrete effect. Existing cleanse lists remain explicitly authored; they are not silently broadened to remove Delayed.

### Approved effect-rework implementation checkpoint (feature branch)

The Owner-approved specifications under `docs/superpowers/specs/2026-09-12-*` supersede older design values as their new immutable content versions are introduced. This checkpoint does not claim that all new content is published.

The feature branch currently supports explicit `displace.direction` (`push` or `pull`) and a positive safe-integer `distance`. It resolves one legal tile at a time, recomputing the dominant axis after each step and breaking ties horizontally. Pull stops before the caster; blocked movement retains prior legal steps. Successful displacement applies Displaced. Historical directionless displacement remains Push 1.

Haste and Slow change entered-tile AP by their saved amounts. Terrain modifiers apply before the final nonnegative floor: Haste can make Move cost0 AP, including at AP0. Movement allowance, authored base-cost bounds and flat-cost Move actions remain unchanged. Historical Frozen terrain keeps its captured rules; current Chilled Ground has no AP surcharge. Board reachability, AI, previews and authoritative execution share the entered-tile cost helper.

Healing and positive MP recovery accept `ticks` from 1 to 100 (one immediate application plus up to 99 future turns). One application is immediate; the rest occur at the recipient's end of turn. Amounts are per application, caps apply each time, and Hex affects HP recovery at each tick, not MP. Reapplication replaces the same recipient/resource/action schedule; distinct actions coexist. Defeat clears future recovery and cannot be reversed by a scheduled tick. Current ordinary Cleanse/Dispel does not erase these schedules. Future amounts retain cast-time repeat-use scaling. Omitted duration preserves a single immediate application, and historical Regeneration remains unchanged.

New persistent Poison, independent Bleed stacks, decaying Burn/backlash, the remaining new effects, roster version migration, Covert viewer security, and Master Panel publishing are still pending. Do not infer their availability from this intermediate runtime checkpoint.

## P4.K3 Combat Kernel provenance boundary — 2026-09-15

P4.K3 defines the behavior-preserving deterministic resolution/provenance substrate used by later advanced combat mechanics. `COMBAT_RESOLUTION_PIPELINE_VERSION = 1` fixes the following stage order: `command-validation`, `legality`, `target-context`, `accuracy`, `pre-hit-reactions`, `raw-potency`, `defense`, `tactical-modifiers`, `damage-modifiers`, `barrier-redirect`, `commit-mutation`, `after-damage-triggers`, `bounded-reactions`, `consequences`, `battle-state-checks`, `metadata`. Changing the semantic order requires a versioned contract change rather than silently reinterpreting V1.

Trigger chains are bounded and deterministic. Current infrastructure defaults are maximum depth 8, reaction budget 32, and triggered damage policy `non-reactive`; an effect instance may execute at most once per chain under the duplicate-instance guard. These are kernel safety ceilings, not a claim that every future reactive mechanic is implemented.

An optional `CombatResolutionContext` carries immutable command provenance and the trigger guard through authoritative execution. The historical four-argument `executeCombatAction(...)` shape remains valid and does not add provenance fields to historical state. When a K3 context is supplied, newly committed persistent status, ongoing recovery, Poison, Bleed, and Burn rows receive deterministic `CombatEffectInstanceProvenance` after the existing authoritative resolver completes. Provenance identifies the originating command/ruleset/controller/trigger chain, target, zero-based effect ordinal, and pre-command round/turn, with reserved copied/inherited lineage links for later typed Copy/Mirror work.

Historical snapshots may omit K3 provenance. Omitted provenance remains valid; if provenance is present, it is validated fail-closed. K3 does not alter damage values, AP/MP costs, targeting, accuracy, DoT values, durations, published content, or battle UX, and it does not by itself implement Barrier, Reflect, Absorb, lifesteal, redirect/interception, or other K4 mechanics. Those mechanics must consume this shared versioned pipeline and provenance model rather than create competing resolver or provenance paths.

## Current Mark and Blind accuracy kernel (staged; not published)

Following the approved September 12 reactive-effects design, new status definitions may opt into
`markAccuracyBonusBasisPoints` or `blindAccuracyPenaltyBasisPoints`. The baseline is 1500 basis
points (15 percentage points); this first authoring policy accepts integer magnitudes from 1 to 3000. They are separate, single-stack, negative, ordinary accuracy statuses. Other status behaviors
must remain separate definitions so source-specific Mark instances cannot multiply unrelated effects.

Current Mark instances use optional `sourceScopedMark: true` in the existing status-state rows.
A source/target/definition relationship refreshes independently. Different sources coexist in stable
status-ID/source-ID order; ordinary historical status IDs remain unique. Catalog-bound validation
checks the marker, pinned version, stack count and remaining duration. Explicit removal by status ID
cleanses every matching source. Current Mark expiry receipts include the expiring source; historical
expiry event shapes are unchanged. K3 provenance refreshes only the applying source's Mark.

Skill and Basic Attack hit chance share the same additive adjustment: actor Accuracy minus target
Evasion, plus the Skill modifier and the actor's eligible Mark, minus the actor's Blind, then clamp
to 0–100%. Alternate definitions cannot stack magnitudes: use the strongest applicable Mark for
that source/target and the strongest Blind on the actor. Their independent remaining durations
are preserved; weaker effects may contribute after a stronger definition expires or is removed.
Mark does not benefit allies. A target being Blind does not reduce its attacker's accuracy.

Forecast and commit read the pre-command state. A Mark inflicted by a strike does not improve that
same strike's roll. Per-target hostile packages retain their single coherent hit/miss decision,
stable RNG ordering and ordinary costs. Automatic Hit remains automatic, and previews never sample
RNG. Basic Attack keeps its existing resolution path and consumes no second accuracy roll.

The published `marked` definition still uses historical source-only damage vulnerability. No live
catalog, battle schema, player-facing UI, AI policy, database or deployment is changed here. This is
kernel support only: full player forecasts, AI expected-value integration and controlled versioned
content publication remain separate gates. K4 and the wider overhaul remain unfinished.

## Copy-instance provenance foundation (staged; no copying command yet)

A command effect can eventually copy several active effects onto one recipient. Its K3
provenance therefore accepts optional `copyOrdinal`, a non-negative safe integer identifying
the copy within that authored effect/recipient. `effectOrdinal` remains the original authored
operation index. Copy callers must allocate distinct ordinals in deterministic source order.

Omitting `copyOrdinal` preserves the exact existing `effect:<chain>:<action>:<effect>:<target>`
identity and object shape. Supplying it uses the separate `effect-copy:` namespace followed by
the JSON tuple `[triggerChainId, actionDefinitionId, effectOrdinal, targetCombatantId,
copyOrdinal]`. Tuple encoding avoids ambiguity when identifiers contain delimiter characters.
The constructor and persisted-provenance validator share this identity calculation; malformed
ordinals and mismatched IDs fail closed. Existing copied/inherited lineage remains explicit.
Missing historical source provenance is not replaced with an invented source ID.

This prerequisite extends identity construction, saved-state validation and trigger-guard
compatibility only. It does not implement or publish Amplify/Curse commands, choose copyable
effects, transfer durations/stacks/counters, or change any live combat resolution. Those
mechanics and their legality/forecast/AI support remain separate implementation gates.

## Amplify/Curse active-status copying (staged single-unit kernel slice)

The `copy-statuses` operation now supports pure, single-unit Amplify and Curse commands.
Amplify copies eligible positive status rows from the selected unit to the caster. Curse copies
eligible negative status rows from the caster to the selected unit. Originals are not removed.
Eligibility requires explicit copy permission and matching polarity; system/self-cost states and
unclassified or excluded effects cannot become copy targets merely through names or display tags.
Existing range, team, visibility, living-target, resource and per-target accuracy checks still apply.
Self-copy and an empty eligible donor are illegal before spending anything. A missed hostile copy
still spends its ordinary costs but neither copies nor reattributes a status. Automatic Hit and
preview RNG purity are unchanged.

The receiving status uses the pinned definition, copied remaining duration, and bounded stacks.
An existing receiver status combines stacks up to its cap and retains the longer of its current
and incoming remaining duration; no copy refills the definition's full timer. Source-scoped Marks
rebind to the Curse caster and preserve other receiver sources. Donor Marks that become one
relationship after rebinding are deduplicated, taking the longest remaining duration and stable
source order for ties. Copied/inherited K3 lineage identifies the selected donor and prior receiver
instance. Missing historical lineage remains absent. Distinct copies reuse the merged tuple-based
`copyOrdinal` identity; no alternate identity format is introduced.

This original Amplify/Curse slice enumerates ordinary status rows only. Typed Poison/Burn/Bleed
counters, ongoing recovery, Barrier pools, terrain, resources, build state and temporary Skills
are not copied by this original slice. Mixed
operation packages, area copies and the old Basic Attack path are rejected rather than partially
executed. The mature-Skill boundary blocks this staged operation from publication/repeat adapters
with `effects.status-copy-staged` until the remaining mechanics, repeat-use, player forecasts and
AI gates are implemented. No live catalog or published Skill is changed. K4 remains incomplete.

## Curse Poison copy state (staged typed-effect extension)

Current Poison authoring may explicitly set `curseCopyable: true | false`. The flag is copied into
its persistent Poison row so later Curse legality does not infer eligibility from the display name.
Historical Poison rows which omit this optional field remain valid and are not Curse-copyable.
Malformed authored or persisted values fail closed.

A pure single-unit Curse can copy an explicitly eligible Poison from the caster to its selected
recipient while leaving the original Poison unchanged. A new recipient Poison preserves the donor's
current movement remainder. If the recipient already has Poison, the normal single-instance rule
wins and the recipient's own movement remainder is retained rather than reset to donor progress.
The copied instance rebinds source combatant/action to the Curse command and becomes explicitly
copyable. No Poison damage fires merely because it was copied; existing movement/end-turn Poison
processing continues afterward.

With K3 context the copy uses the shared `copyOrdinal` sequence after any copied ordinary statuses,
records the immediate donor in `copiedFromInstanceId`, and records a replaced recipient instance in
`inheritedFromInstanceId`. Without K3 context no donor provenance is silently reused. Amplify never
copies Poison in this slice. Burn/Bleed typed state, repeat-use/publication, AI and broader copying
remain separate gates; no published Skill is activated here.

## Curse Burn copy state (historical fixed-DoT staged extension)

Current Burn authoring may explicitly set `curseCopyable: true | false`. The optional policy is
persisted with the Burn instance; omitted historical Burn remains valid and non-copyable, and
malformed authoring or saved values fail closed. Normal Burn reapplication continues to replace the
single current Burn and restart at stage 0, including replacing an earlier copy-policy value.

A pure single-unit Curse can copy an explicitly eligible Burn from caster to target while leaving the
donor unchanged. When the target is not already burning, the copied Burn preserves the donor's exact
current stage in the 4→3→2 sequence. If the target already has Burn, normal pinned reapplication rules
win: the target Burn is replaced and restarts at stage 0. The new instance rebinds source combatant
and source action to Curse and remains explicitly copyable. Copying Burn causes no immediate damage
or backlash; normal end-turn Burn ticks, cleanse and damaging-command backlash apply afterward.

K3 assigns Burn after ordinary status copies and Poison in the shared deterministic copy ordinal
sequence. `copiedFromInstanceId` names the immediate donor Burn; replacing an existing target Burn
uses `inheritedFromInstanceId` when that instance had provenance. No-context execution does not reuse
or invent donor provenance. Amplify never copies Burn in this slice. Bleed typed-state copying,
repeat-use/publication, AI and broader copying remain separate gates; no published Skill is activated.

## Curse Bleed copy state (historical fixed-DoT staged extension)

Current Bleed authoring may explicitly set `curseCopyable: true | false` per independent stack.
The optional policy persists with that stack; omitted historical Bleed remains valid and non-copyable,
and malformed authoring or saved values fail closed.

A pure single-unit Curse copies every explicitly eligible donor Bleed stack in stable donor
application order while leaving the donor unchanged. Each copy preserves the donor's current damage
per tick and remaining ticks, rebinds source combatant/action to Curse, and is explicitly copyable.
Each receiver insertion uses the existing canonical maximum-three-stack rule: when full, replace the
fewest-remaining stack and break ties by oldest application order. Because copies are inserted
sequentially, a later donor may replace an earlier same-command copy. Copying itself causes no damage;
normal independent end-turn ticks, expiry and Cleanse continue afterward.

K3 reserves Bleed copy ordinals after ordinary statuses, Poison and Burn, one ordinal for every
eligible donor attempt in donor order even when an attempted copy is later replaced. Final surviving
rows link to their immediate donor through `copiedFromInstanceId`; `inheritedFromInstanceId` is used
only when the replaced receiver row actually carried provenance at insertion time, never for an
unpersisted same-command transient copy. Amplify does not copy Bleed in this slice. Repeat-use,
publication and AI remain separate gates; no published Skill is activated.

## Amplify / Curse copy-first composition boundary

One `copy-statuses` block may now be the first effect in an otherwise ordinary single-unit command.
The copy block keeps its existing Amplify/Curse donor direction, current-state clone rules, hit gating
and K3 copy ordinals. Later authored effects resolve in their normal order after the clone block and
retain their own authored effect ordinals for K3 provenance. Multiple copy blocks, copy blocks placed
later in the effect list, Basic Attack cloning and area/multi-source cloning remain rejected.

Pure copy commands still fail fast when their donor has no eligible effect. A composed command may
explicitly author `allowNoEligibleEffects: true` on its first copy block when later effects are
independently meaningful; in that case the empty clone step is a no-op and later effects still resolve.
The opt-in is boolean-only and invalid on a pure copy command. Clone transfer is now classified as a
discrete repeat-use effect: on a consecutive use the `copy-statuses` block is omitted entirely, while
later quantitative effects continue through the ordinary 50% repeat scaler. A pure clone repeat is a
legal full-cost no-op for clone transfer. No fractional copied state or provenance is invented.

## Amplify/Curse Recruit AI forecast utility (staged K4 acceptance)

Build-aware Recruit AI scores cloning only from the same legal authoritative preview projections
used by player forecast/commit. Each changed `copy-statuses` projection uses the existing ordinary
status utility magnitude: Amplify is beneficial when the projected recipient is allied with the
actor, while Curse is beneficial when the projected recipient is hostile. An unchanged projection
or an explicitly allowed empty clone block contributes no cloning utility; independently meaningful
later effects retain their existing utility. The mode is read from the typed authored clone block,
never inferred from status names, projection text, or hidden state. Preview scoring consumes no RNG
and does not bypass target legality, copy eligibility, or the existing committed-build boundary.

Recruit AI remains projection-driven: when repeat scaling omits the clone block, there is no clone
projection or clone utility, while any independently meaningful later effects retain their normal
utility. Area/multi-source copying remains unsupported. Removing the former publication guard does
not itself publish or deploy any specific Amplify/Curse Skill.

## Versioned Skill publication authority (Master Panel)

The current Master Panel Combat Content slice adds a server-only versioned publication layer for
mature Skill definitions without replacing the static combat catalog.

Resolution rules are explicit:

1. a current database publication, when present, is loaded and validated with canonical game-core
   authoring validation;
2. if no database publication exists, the static current definition is the fallback;
3. invalid stored database content fails closed and must not silently fall back to different static
   semantics;
4. exact historical database versions remain addressable, while existing static historical versions
   retain their original meaning.

Database versions continue the static content lineage. Static v2 publishes first as v3, not database
v1. Publication always advances beyond both the expected current base and the highest immutable
database history. Therefore a rollback that clears the publication pointer back to static v2 after
database v3/v4 history still produces v5 on the next publish.

New battle construction resolves the current Skill definitions server-side and pins those exact
versions into the battle build-authority snapshot. Published-definition snapshots use the versioned
catalog authority path; old snapshots retain their historical catalog interpretation. Publication
or rollback never retargets an already-created battle. Current character Skill-detail reads also
resolve through the publication layer without rewriting the character's persisted Skill references.

Rollback is pointer movement, not history mutation. A database historical version can become current
again by repointing the publication row. A valid static fallback can become current again by clearing
the database publication pointer. Immutable database version rows are never updated or deleted.

Master authoring preview is deterministic and isolated from real battles. It uses canonical combat
evaluation but does not consume production RNG or reveal hidden Covert truth through Sensory;
Sensory is presented as a conditional authored rule.

The `copy-statuses` operation is a supported typed Amplify/Curse authoring block. Master Panel
validation still routes the resulting PvE/PvP definitions through canonical combat-action validation,
so invalid self/area/non-first/multi-copy configurations fail closed. Current status-copy policy is explicit rather than inferred from names: Guard/Haste/Damage Up/Invisible are Copy Buffs-eligible, while Vulnerable/Healing Down/Slow/Rooted/current Mark are Copy Debuffs-eligible; mixed and system states remain excluded unless a versioned definition explicitly opts in. The former `effects.status-copy-staged` publication guard
has been retired after the discrete repeat-use ruling.

Generic temporary-Skill Copy is retired; only the Copy Buffs/Copy Debuffs status-copy path remains current.

## Minimum Skill reporting

Owner-approved 2026-10-02: every full Skill detail, including inherent commands, Support Actions, Essence and Resonance/passives, follows `docs/SKILL_INFORMATION_CONTRACT.md`. Preserve all ten ordered fields; use N/A only for inapplicable rules, None for absent applicable prerequisites/cooldowns and Unavailable for missing immutable metadata. Shared reports derive from canonical definitions and committed battle snapshots; this requirement changes presentation, not combat resolution.

Owner-approved 2026-10-06 battle follow-up: Basic Attack uses the higher committed Physical or Mystic Attack stat; ties use Physical. The selected family supplies both raw damage scaling and Physical/Mystic Defense in canonical preview and commit. New seeded standard battlefield raised tiles each independently draw height 1/2/3 with 60%/30%/10% probabilities, using the independent map RNG. Neighboring raised tiles may have different heights; spawn footprints remain flat and ground routes remain connected. Authored teaching maps retain their geometry and terrain and draw each raised tile height independently at creation using the same probabilities. Stored tiles remain authoritative.

Owner clarification 2026-10-06: Lowered Guard applies on a timer expiry only if the outgoing character performed no successful command during that turn. A committed move or action (including a miss or an action whose AP is later restored) exempts that turn and clears the missed-turn streak. Previewing, inspection, failed commands and passive resource changes do not count. AI and PvP use the same authoritative per-turn activity marker; manual End Turn remains exempt. Existing active turns without the new marker retain an AP-spend fallback.

Owner-approved 2026-10-06 rail readability follow-up: each participant uses one consistent identity accent on portrait borders and facing arrows in the rail and grid, including spectator rendering. Pending effects appear yellow; activation restores green Buff/red Debuff tones using recorded effect timing. Skill, Essence and Resonance popup explanations identify their effect tags explicitly.

Owner-approved 2026-10-06 damage explanation follow-up: compact Skill and Essence damage explanations include the same existing Fire/Storm interactions as expanded reports, using one shared presentation helper. Retain the 1–20 power scale explanation and the bracketed authored magnitude; remove the redundant per-effect power sentence. Water damage does not implicitly apply Wet. Focused presentation regressions cover interactions, unchanged magnitudes and untyped/Water exclusions.

Owner clarification 2026-10-06 targeting follow-up supersedes the earlier recipient-only rule: armed damaging moves show their potential hit tiles even without a detected target or an informational forecast. Basic Attack shows its four cardinal neighbors. Pinned Skills/Essences use their authored range and the shared combat shape resolver; aimed line/circle moves retain their complete footprint, including empty tiles, like Phoenix Wake. Direct damage and Burn/Bleed/Poison qualify; non-damaging moves do not paint red. This is informational reach, not a promise of legality: server requirements, resources, elevation, line of sight and target policy still govern commits. Self-target tiles use a filled blue overlay beneath the portrait and participant identity border. Real mounted Basic Attack/Guard and missing-forecast regressions verify footprint and paint ordering without injecting targeting attributes.

#### Recorded critical outcomes in the Chronicle

The Chronicle and copied transcript identify confirmed critical hits beneath the recorded attack. Compact battle-log narration identifies a critical only for its matching source, action and recipient. The label comes from the immutable critical receipt; it never guesses from the amount or exposes RNG draws. Damage Up remains a 10% outgoing increase per active application; normal integer rounding and the separate critical multiplier can produce different recorded damage amounts while the buff remains active.

Current Resonances that previously used partial Cleanse append corrected content v4 definitions with the same eight removals as Skills and Essences; pinned Resonance v1–v3 remains unchanged. New Master Panel Resonance publication enforces this list as well. Result explanations name their effect before explaining it. Compact logs retain additional hits' recorded elemental types and display a confirmed target-level critical as a separate outcome, avoiding false attribution to a critical-ineligible packet in the same command.

## Current targeting methods — Owner-approved 2026-10-06

New current area definitions append immutable geometry-version-2 revisions: 28 regular Skills and 8 Essences. All 36 preserve AP, MP, Power, effect payloads, timing, cooldown, media and authored elevation. No built-in All Skill is invented; Master Panel authoring supports it. The 117 Single definitions retain their targeting identity; the current catalog contains 23 Circles and 13 Lines. Existing snapshots and historical definitions without the marker retain their old geometry.

Single selects exactly one legal primary unit or tile. Line [X] selects north/east/south/west and covers X caster-origin tiles, clipped to the board; all eligible occupants can be resolved independently and units never block propagation. Circle [X] activates a caster-centered Chebyshev footprint with distances 1..X, excluding the caster tile while preserving separate actor effects. X=1 covers 8 external tiles and X=2 covers 24 including inner rings. All activates the global board footprint, ignoring positional range and line of sight, while honoring explicit elevation and recipient restrictions. Team policy and friendly-fire policy intersect; actor effects are separately authored. Current area definitions cannot name primary-unit effects/requirements or multi-tile summons. Single Empty Tile summoning is unchanged.

Strict commands submit a cardinal direction for Line or activation for Circle/All, never a client list of victims or tiles. Preview and commit share geometry and spatial checks. Delayed effects keep their captured recipients and pinned definitions. A historical primary-unit Resonance payoff stays armed when an area activation has no primary target. AI evaluates four Line lanes or one Circle/All activation and does not spend AP on an ineffective cast.

Potential previews remain informational: automatic recipient detection, missing/error/stale forecasts and empty footprint tiles do not collapse Line/Circle coverage. Explicit player direction aim may focus one complete lane. Single keeps potential reach plus selectable-candidate cues; All Unit highlights eligible units and All Ground the complete eligible board. Ground-targeted previews use orange for their exact authored footprint, including damage or healing payloads. Unit-targeted buffs/debuffs use blue; any Heal/Recovery uses green; unit damage has red priority. Circle leaves its excluded caster tile clear, and off-footprint units receive no red outline. Fills remain beneath portraits and identity rings. Arming/hovering consumes no AP, MP, RNG, statuses or counters. Same-turn reloads may retain armed geometry but always clear old command/forecast authority; source defeat, turn changes and terminal states clear planning.

## Current attack-percentage DoTs — Owner approved 2026-10-06

New encounters pin `percentageDotPolicyVersion: 1`; saved encounters without it retain their historical fixed damage, stacking and Copy behavior. The current contract below supersedes the historical staged Burn/Bleed Copy sections for percentage applications. New immutable definitions and publications do not rewrite in-progress battles.

Burn, Poison and Bleed capture each recipient's actual hostile HP loss from direct damage in the same persisted command, after defense, modifiers, criticals, Barrier and remaining-HP clamping. Multi-hit damage is summed per recipient; friendly/self damage, periodic ticks, backlash, reflection and absorbed recovery are excluded. Delayed damage settles by original command identity before its dependent DoT activates; no accuracy/resistance reroll occurs. A miss, resisted DoT, defeated recipient or zero captured damage does not apply or replace an application. Each tick is `floor(capturedDamage * percentageBasisPoints / 10000)` with checked arithmetic. A zero result consumes the scheduled lifetime without an implicit one-HP minimum.

Burn and Poison each allow one active application across sources; valid reapplication replaces its basis/profile and restarts duration. Pending replacements wait for their configured activation while the old active application continues. New encounters additionally pin `dotTriggerPolicyVersion: 1`. Burn backlash is the authored percentage, default 10%, of actual hostile HP damage dealt by the burning unit’s own damaging command, rounded down and limited to once per character’s turn cycle. Multi-hit damage is summed; misses, zero hostile HP loss, friendly/self damage and reactive output do not trigger it. Positive eligible damage consumes the allowance even when rounding yields zero. Poison applies at most one extra authored percentage tick after five traversed tiles per character’s turn cycle, including Push/Pull. Partial progress carries modulo five; excess thresholds do not bank future ticks, and relocation contributes no distance. Scheduled ticks remain independent. Reapplication, removal/reapply, Copy and reload cannot renew either allowance. Saved encounters without the trigger policy retain their recorded two-HP Burn backlash and uncapped five-tile Poison behavior. Bleed applications remain independent, with no three-stack or fixed-total-HP cap under the percentage policy.

Copy Debuffs transfers an eligible application with its captured basis, exact profile, remaining lifetime, Burn stage and lineage; the donor remains unchanged. Single Burn/Poison replacement is enforced at the recipient without restarting a copied Burn's stage. Copy itself causes no tick/backlash and does not require a Damage tag on the copying Skill. Existing immunity, resistance, Cleanse, defeat and terminal cleanup remain authoritative.

Current authoring requires a direct Damage or Pierce packet in the same behavior/action. The effect targets are independent: Enemy Damage may accompany Self Poison. A deliberate edit assigns the optional captured `damageProfile.damageBasis: 'command-hostile-total'` only when direct damage does not cover the DoT's authored recipients; that profile captures the command's total actual hostile HP loss across its original direct hits and victims, after defense, modifiers, criticals, Barrier and remaining-HP clamping. Zero total damage cannot seed a DoT. Matching-recipient effects omit the marker and retain the existing per-recipient calculation; historical captures without it are unchanged. Pending settlement waits for every original damage packet regardless of authored order and preserves this policy through serialization, Copy and restore. Authoring reuses any existing Damage/Pierce instead of adding a packet per target; deleting the final packet removes its unchanged dependent DoTs, and removing the last dependent removes only explicitly generated damage. A deliberate edit removes surplus generated companions while preserving independently authored hits and row notes.

Current Poison optionally authors `movementRefreshTiles` from 1–99 tiles (default 5), captured on its application. Under trigger policy 2, actual traversed tiles refresh the captured duration at that threshold and carry progress modulo it. Greater incoming percentage potency supplies its associated captured HP basis, provenance and movement threshold; equal or weaker percentage retains the incumbent values, while original duration remains the independent maximum. Copy retains the donor's captured threshold and partial progress. Pending and active readers display the saved threshold. Historical absent thresholds remain five; trigger policy 1/absent retains its existing five-tile extra-tick behavior. Master Panel percentage inputs preserve 0.01% precision in integer basis points, append immutable versions and retain stale-version/audit checks. Burn's entire one-to-99-tick sequence must remain positive; Poison and Bleed expose their per-tick percentage and lifetime. Rails show authored pending profiles or active captured HP and next-tick HP through shared readers, without private command/dependency or RNG metadata. The initial nine approved profiles and bounded automated measurements are recorded in `docs/verification/2026-10-06-percentage-dot-balance.md`; this is not human balance acceptance.

## Owner-controlled elevation chances — 2026-10-07

New Battle Hall, PvP and world encounters pin an elevation policy before generating tiles. Each raised tile independently draws height 1/2/3 with default chances 60%/30%/10%; adjacent heights may differ. Master → Combat Settings lets the Game Owner publish percentages to two decimal places (including 0 and 100), totaling exactly 100%, with a reason and expected version. Changing this policy affects only future battles. Flat tiles, terrain placement, spawn clearance and connected ground remain unchanged; saved maps never reroll on reads, previews, moves or reloads. These are per-tile chances, not a guaranteed quota on each board.

## Persistent Ground and combat correction policy — 2026-10-07

New encounters pin `groundEffectPolicyVersion: 1`. Eligible Ground Skills place an area on their exact resolved tiles, including empty ground, for an authored 1–4 global rounds. The area defaults to next-round activation unless explicitly authored/pinned Instant. Current repeated lifetimes are Flame Burst 3 rounds, Venom Shot 4 rounds and Chilling Mist 2 rounds; other eligible damaging Ground Skills default to 2. Pure Frozen/Steam terrain and summons retain their existing contracts.

Current eligible occupants receive ordinary cast effects. Entry into an active area applies its supported unit payload once per character’s turn cycle per cast. Re-entry and repeated moves share that allowance; distinct casts remain independent. An Instant cast’s eligible initial recipients consume that area’s allowance. Push/Pull checks each traversed tile; relocation checks only the landing tile. Root, defeat or terminal state can stop movement at the actual entered tile, with AP charged only for traversed steps. Entry does not repeat command costs, cooldowns, caster buffs, summons, Copy, displacement, reactions or Resonance. Scheduled unit statuses retain their own lifetimes after an area expires.

Areas keep fixed tiles and immutable source version, prepared caster values and selected unit effects through source movement, defeat and persistence/reload. Damage uses frozen caster values and current recipient defenses; ordinary entry does not reroll hit/critical accuracy. Under the new Airborne policy an immune recipient instead receives a guaranteed zero-chance miss receipt. Ordinary status resistance is drawn only on committed application. Percentage DoTs bind only to the same entry pulse’s positive hostile HP damage; zero, friendly or unrelated damage cannot provide a basis.

Shared desktop/mobile PvE, PvP and spectator maps show a static pending marker, then registered Embers, Frost or Arcane pulse animation beneath portraits and identity borders. Reduced motion stays static. Areas disappear at expiry and every terminal transition, including surrender. Viewer responses expose only area ID, fixed tiles, activation/expiry and preset, never frozen caster/catalog/payload or concealed provenance. Master Skill/Essence drafts edit enablement, duration, activation and the finite preset registry through existing validation, reason, expected-version, immutable publication and rollback authority. No arbitrary executable VFX is accepted.

Canonical participant projections preserve typed Burn/Poison/other active rows across Recruit and Final Turn responses. Pending yellow tags transition directly to active beneficial green/harmful red rows without an empty intermediate snapshot. Escape/cancel restores neutral battle focus for the next hotkey. The completed-battle reader gives the full Chronicle the dominant viewport area while preserving summary and reward actions.

Current Resonance descriptions use explicit Setup, Trigger and Result eligibility. “Chronist Skills” Setup accepts any Chronist Skill, including attacks; other displayed tag requirements remain narrower, and Trigger remains tagged. These tags do not mean the Utility Skill family. Historical definitions retain their original matchers. Unit Skill reports include Self when canonical geometry permits the caster alongside Ally; Circle remains caster-excluded unless a separate actor effect is authored. Historical elemental policy1/absent encounters retain recipient Fire cleansing. Current policy2 Fire only clears the caster's Chilled and converts eligible Frozen tiles to Steam; Enemy / Ground intent uses canonical target/team legality.

## Owner live-review refinements — 2026-10-08

New PvE/PvP encounters and Master previews pin `airbornePolicyVersion: 1` and `displacementPolicyVersion: 1`, separately from Frozen Ground policy. Historical encounters without each policy retain their recorded mechanics.

- While Airborne is active, every Ground-targeted Skill has exactly 0% hit chance against its holder, including automatic and beneficial Ground effects. This is a forced miss, independent of Accuracy modifiers; casts can still place terrain/areas and spend their normal costs. Delayed activations and persistent area entry check the recipient’s current active Airborne status. Existing unrelated unit statuses/DoTs are not removed.
- Only the Airborne holder’s **Attack** Skills use Target Elevation **3** for the active status duration. Utility, Heal and Basic Attack retain their authored limit. Skill definitions/loadouts are not rewritten; expiry restores the authored limit.
- Push and Pull are separate player-facing effect choices, directions and Master timing rows. Their shared historical payload `displace` remains an internal compatibility detail. Current independent timings inherit an existing shared `displace` override until explicitly changed. Timing history and publication grants remain immutable and Owner-protected.
- Successful Push/Pull in current encounters adds no Displaced marker; current authoring rejects that retired marker and requirements. Old encounter receipts/statuses remain readable. Forced movement still checks every traversed tile, stops at blockers/Rooted, and refunds no resources.
- Single-unit Attack potential range glows include every legal in-range tile, including empty tiles. Recipient-specific outlines apply only to eligible occupied tiles and clear when the unit moves away. Forced movement leaves no stale red targeting border on the vacated tile. Area and Line potential reach remain intact across desktop/mobile PvE/PvP.
- Ground is a target/area rule, outside authored effect explanations. Ground forecasts and Chronicle summarize actual changed tile counts, transitions, timing and remaining duration; per-unit outcomes stay explicit. Copy Full Log shares the same viewer-safe model. Never aggregate across hidden gaps, distinct casts/sources, commits or pinned content.
- Player-facing Skill annotations remain Attack, Utility and Heal. Resonance reports replace the internal Control matcher label with exact qualifying Skill names from the actual pinned loadout; they explain setup, next qualifying trigger, result and consumption without broadening matcher semantics. Shatter reads Target: Chilled while the historical Frozen tag ID remains unchanged.

These refinements do not change Rewind targeting or behavior. Release/testing evidence: `verification/2026-10-08-ground-airborne-readers.md`.

Owner-requested Master refinement candidate — October 26, 2026 (pending release): new independent-highest elevation policies roll each level independently; totals need not be 100%. Highest successful level wins, and no success is flat. Historical policies without this explicit model retain weighted draws and exact stored-map behavior. Standard-map placement admits only complete raised pairs after independent per-cell height rolls, preserving safe spawn footprints and connected flat routes; failed candidates are skipped, never normalized or rerolled after admission. Zero chances yield flat maps. Authored-map height randomization remains per-tile. Current/Previous is an editor presentation rule; referenced immutable captures remain authoritative. Unchanged validated timing/elevation saves retain their existing policy version.
