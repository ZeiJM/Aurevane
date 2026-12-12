# Nations and campaigns in Aurevane

December 11, 2026. Implementation in draft PR #1082. Nation identities, territories, narrative outcomes and any competitive warfare require their own approved content and playtest acceptance.

## What players can do in the pilot

Characters can open **Nations** from the game, inspect published values and obligations, see a named representative, and open that representative’s public location on the World Atlas. The map shows the selected destination for inspection. Travel still starts through the existing review and confirmation flow.

A player can remain unaffiliated, save **Decide later**, or review and confirm a pledge. The pledge is individual to the selected character. It captures the exact introduction version that the character accepted. An update to the introduction takes effect for future pledges and is available to read separately from the committed version. A member can explicitly end allegiance and become unaffiliated. The pilot has no mechanical respec, PvP rating effect, combat bonus, currency, equipment, or reward for selecting or changing a nation. Accounts can participate in the underlying World Event regardless of pledge.

The Owner publishes entries in **Master Panel → Events → Nation publications**. Each version needs approved values, obligations, and a public World NPC who actually occupies the selected charted sector. The representative’s name and publication revision are captured. A subsequent publication can close recruitment. It preserves existing membership and its recorded terms. There is no inferred nation roster. The Lore regions are cultural and geographic, and the political borders still require approval. The migration creates no public identities on its own.

| Authority | Governs |
| --- | --- |
| [Master Plan](../../GAME_MASTER_PLAN.md) and [detailed roadmap](../../ROADMAP_DETAILED_2026-10-13.md) | Allegiance, reputation, nation quests, campaigns, political rankings and population-dependent warfare |
| [World experience roadmap](../../ROADMAP_WORLD_EXPERIENCE.md) | Values, obligations, authored representatives, map-linked places and a deferrable introduction |
| [Regions and civilizations](../../LORE_REGIONS_CIVILIZATIONS.md), [Lore Bible](../../LORE_BIBLE.md) and [Frontier continuity](../../LORE_FRONTIER_CONTINUITY.md) | Political geography, local cultures and what the player can know at each stage |
| [Economy and social roadmap](../../ROADMAP_LIVING_ECONOMY_SOCIAL_IDENTITY.md), [Tavern](../../TAVERN_SOCIAL_WORLD.md) and [Homestead](../../HOMESTEAD_WORLD_NAVIGATION.md) | Fair acquisition, membership-derived social access and future nation-linked housing |

## Campaign loop

A campaign is published against a scheduled production World Event run with a known end and a World arrival objective or a verified World NPC victory objective. The campaign pins the participating nation publication versions and a common contribution goal. World event authoring, scheduling, pause, emergency stop, objective progress and arrival or victory eligibility continue to use their existing authorities. Player campaign boards show live, paused and closed runs only after they have started. The board shows each collective goal and its progress, along with today's own credit and the account's represented nation when applicable. It does not report individual contributions publicly.

Both qualifying routes are worth one contribution. The first eligible activity fixes the account’s represented nation for that run. The account may earn at most one point each UTC day and only for that nation through a character holding its pledge. Switching characters, leaving, or pledging elsewhere does not move prior credit or create a second side. The character must already hold the credited pledge when an eligible arrival occurs or when the winning battle was admitted, and up to its completion. A delayed PvE result uses the original activity times. An accepted World Event receipt drives the campaign update in the same database transaction. A late result cannot backfill an activity before the campaign was published. The campaign grants recognition through its visible progress. The World Event can still issue its own pre-existing rewards through its regular rules.

The pilot gives each nation a cooperative objective with a success threshold independent of other nations. A larger community can fill its own progress faster, but cannot suppress another nation’s goal or take territory through that count. Use attainable goals for the smallest expected cohort and leave exploration routes active long enough for different time zones. Where an event uses a finite global objective threshold, provide later qualifying objectives or make the threshold large enough to keep an entry path open across the event window. Neutral participation can still advance the underlying World Event. There is no penalty for skipping a day and no catch-up purchase.

### Persistence and privacy

- Publication is an Owner-only, service-side action with explicit confirmation and expected version. The API checks the World Atlas for publicly charted sectors and the database checks the representative's actual published placement.
- Player writes resolve the signed-in account and selected playable character on the server. The browser's character ID is checked against that selection so a stale tab cannot pledge a different character. The database rechecks ownership and deletion status, locks the character, checks the choice version and appends the new choice.
- Campaigns consume only the existing reserved World Event sources. Arrival receives the saved route's actual arrival time. Victory resolves the pinned World NPC battle admission and terminal receipt. Generic sources, preview activity, losses, surrender, training and matches outside the pinned Event routes generate no campaign contribution.
- A unique account enrollment and unique campaign, account and UTC date prevent double credit. The evidence reference links to the World Event receipt. Deleting a character clears its allegiance history and preserves credited account progress. Account deletion removes its enrollment and credits. The public board projects aggregate counts, approved publication text and the viewing account's participation status.
- Campaign state has no access to inventory, gear, combat builds, Ranked PvP or Guild permission gates. The World Atlas selection consumes the existing authenticated chart and cannot reveal an uncharted target.

## How to deepen the system

### Write competing policies people can recognize in the world

Author the first introductions around a shared concrete civic problem. A proposed first campaign could ask who should maintain a public route and set its access rules during a disruption. One approved faction might prioritize stable service and formal obligations, another local discretion and mutual aid. In a campaign where both need an open crossing, give each a different proposal for maintenance and accountability that affects NPC dialogue and public works. These policy tensions are design examples. Names, governments, territory and attributed positions require review against canon.

Require one representative, one member or institution who disagrees with them, one visible obligation, one setting where the obligation matters and one shared route for unaffiliated characters. A representative may speak for a house, council or confederation across geographic regions. The adjacent settlement, climate and regional history can inform that perspective without assigning every resident a single attitude. Early dialogue should describe observable costs and local beliefs. The narrative stages in the frontier authority determine when representatives can name deeper causes.

### Build reputation through actions and consequences

Keep allegiance, reputation and campaign participation distinct in behavior. Allegiance identifies who the player formally represents. Reputation reflects debts and trust earned through particular quests, potentially with nations the character has never joined. Campaign participation opens a time-limited civic role and records that work.

Start reputation with qualitative thresholds that unlock authored dialogue, civic requests, banners, ceremony and home furnishings. Add public profile display as an opt-in choice. Provide cross-nation variations of equally useful blueprint and material access, and keep ranked admission and power independent of all reputation. When a border or public service changes, record the approved Event outcome, start and sunset of the effect, and an alternate route or acquisition source. Use the same item and version authorities for every acquisition route.

Introduce Nation Hearth through a membership-derived chat ACL when the moderation path is ready. Resolve access from the authenticated current character and active pledge on each privileged action, with prompt revocation after leaving. Guild and Party membership remain independent. Homestead should use one eligible active home and the agreed relocation and inventory recovery rules. Keep former allegiance and account history private by default.

### Use the same operation for public work, politics, and later warfare

The new engine’s village and war source shows distinct pre-combat and live windows, objective state, an explicit deadline, and side assignment separate from an avatar’s displayed identity. Those useful structural ideas translate into separately published conduct rules and scheduled, active, settling and archived campaign phases. Aurevane uses its own geography, event receipts, roles and tuning. It can begin with civic collaboration and postpone declared hostilities until attendance, matchmaking and recovery evidence support them.

| Expansion | Player experience | Authority and fairness |
| --- | --- | --- |
| Local public works | Route surveys, protection, relief deliveries or cooperative PvE help a town with an observable problem. | Author tasks against existing World and Economy publishers. Proof comes from arrivals, inventory custody transfers or terminal objective receipts. Show availability across time zones and keep noncombat work viable. |
| Multi-stage campaigns | Learn the problem, commit to relief or reconnaissance, then see which actions shaped the public outcome. | Pin versioned objectives and limits at campaign start. Keep an audit trail of phase transitions and settle once. Track per-account activity and credit distribution per path so fast farming cannot dominate. |
| Political standings | See attainment and the public service work a nation completed in a season. | Publish common scoring rules, denominators and minimum samples before a season. Prefer attainment against frozen goals and contribution breadth to raw population totals. Separate volunteer participation from elected or appointed titles. |
| Opt-in frontier conflict | Pledged cohorts queue for bounded, scheduled objectives with room for different roles and alternate civilian routes. | Use authoritative matchmaking and versioned PvP eligibility. Score team objectives through terminal receipts. Exclude private challenges, arranged repeats, no-contest and verified abuse. Disable full conflict when population or coverage is insufficient. |
| Resolution and Chronicle | Explore what visibly changed, understand why, and see the next available way to help. | Published outcomes govern temporary effects and reversals. Keep durable historical snapshots, support case links and expiry. Outcome choices cannot create permanent gear, craft resource or travel monopolies. |

Political rankings and territory conflicts need independent population thresholds, telemetry and explicit release acceptance. Study participation spread, successful objective attempts across cohorts, proportion of contributors from the largest guild, time to reach each objective, time-zone coverage and abuse reversals. A pilot campaign with no opposition should exercise pause, scheduled end, sanction and attribution replay before a season adds lock-in. Full wars need deliberate declaration and eligibility, defender windows, bounded opt-in combat, and protection against dominant alliances. Avoid map-based spawn trapping, mandatory membership, always-on attacks, cumulative economic superiority and indefinite territorial debuffs.

### Verify before adding competitive consequences

The pilot release requires at least one approved introduction, a real published representative, and an Owner-authored scheduled campaign with enough eligible public activities. A live test should follow the full neutral, deferred, pledged and departed flow with multiple characters and accounts, including late battle settlement and mobile Atlas inspection. Check event navigation, sign-in recovery, incomplete and closed states, cooperative social access after leaving, and absence of any stat or economy difference from allegiance. Future competitive campaigns should first demonstrate intentional side locking, clear deadlines, viable smaller teams, an auditable contribution replay, and recovery from revoked or erroneous rewards on an isolated environment.
