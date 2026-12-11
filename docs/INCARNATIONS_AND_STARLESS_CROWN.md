# Incarnations and the Starless Crown

The December 10 implementation replaces [PR #373](https://github.com/ZeiJM/Aurevane/pull/373). Its independent [creative identity guidance](CREATIVE_IDENTITY.md) remains relevant.

## Ability authority

An Incarnation is a character's bound identity. Ascension and Severence are battle-local Soul States. An Incarnation begins dormant. Activating costs 100 AP and requires current HP strictly below 90% of effective maximum HP. Soul Reversal costs 10 AP and commits to Severence immediately. Activation can occur on a later owner turn. A successful Ascension activation commits to Ascension for that battle.

| Tag family | Eligible source |
| --- | --- |
| Starless | The designated Eye for each registered effect |
| Invoked | The designated Incarnation for each registered effect |

The shared definition parser checks the source identity independently of the editor. A Starless tag requires the matching Eye. The Item publication boundary also checks the Eye and the registered tag. Equipment slot, ownership and the admitted Item version determine the actual battle command. The Inspect slot remains the entry point for Eyes.

New battles capture exact Eye definitions from the admitted Off Hand relics. The existing relic versions derive their initial definitions from the reviewed catalogue. An authored successor Item version carries its own Crown ability. Battles with a recorded legacy Eye and no canonical capture retain their legacy execution. The Inspect-slot information button shows the equipped Eye's battle parameters and effects. If Technique Echo has stored a Skill, the reader shows that Skill at its captured cost and potency.

## Incarnation catalogue

| Incarnation | Ascension | Severence |
| --- | --- | --- |
| Timevault | Salvaged Time | Borrowed Time |
| The Unwritten | Living Script | Forbidden Script |
| Forsaken Boundary | Lifestream | Final Testament |
| Fourfold Soul | Soul Chambers | Fractured Mortality |
| The Interstice | Interpose | Split Moment · Heaven and Earth |
| Sovereign Trial | Sovereign’s Blades | Executioner’s Blade |
| Anima | Titan Form | Hollow Form |
| Endless Horizon | Unending World | Inverted World |

The eight Eyes have structured effect implementations and typed controls in the Item editor. Their ordinary Inspect, Appraisal and Anticipation path remains in use. The initial Eye effect packets resolve immediately. Their owner-turn and round clocks are governed by the authored parameters.

The Owner can save an Incarnation draft, preview its Skill report, publish an immutable revision and bind an enabled revision through the Master Panel. Each revision can include a display name, lore, approved portrait, state-matched artwork and sound cues. Character and Nexus show the bound report. The battle admission service captures the definition, presentation and eligible Skill pool where applicable. Existing battles retain their stored definitions and runtime state.

Ascension illustrations use deep blue backgrounds. Severence illustrations use burgundy, including distinct compositions for both Split Moment variants. The two original Sovereign Trial and Endless Horizon illustrations appear as identity portraits. The battle audio registry supplies a cue for each ability variant and for Soul Reversal.

## Nexus playtest access

Every character in the local and staging environments can pick any of the eight standard Incarnations from the dropdown in the Nexus heading. Ascension and Severence appear as illustrated rows under the selected name. Both rows show Locked until an Incarnation is selected or bound. Hover, focus or tap a power's artwork to read its parameters. The choice is saved per character and new battles capture its standard definition. A trial choice takes precedence during playtesting while Master Panel publications and bindings are retained.

Set the server-only `AUREVANE_INCARNATION_TRIALS` variable to `1` on the production deployment during an authorized public playtest. When the flag is removed, new encounters use the published character binding and existing encounters retain the Incarnation they captured.

On phones, the Discipline library has an expandable lore entry for each candidate. The committed lore also appears in the selected-slot preview. The 23 updated Discipline names and lore use the original catalogue IDs and remain compatible with existing characters and loadouts.

## Playtest decisions

- The Unwritten uses the character’s existing Discipline Skill availability records. A generated Skill keeps its source Discipline and costs. The equipped slots stay intact. Living Script draws immediately, then both Scripts refresh on owner-turn starts. A one-entry pool can leave a turn empty.
- The Horizon boundary lies on the nearest whole-tile midpoint, with one active boundary at a time. A multi-tile combatant uses its anchor for domain membership. Committed walking can trigger crossing effects. Teleportation and initial field placement do not trigger a crossing.
- Executioner’s Blade uses standard physical accuracy and Damage [1]. Execution ignores Barrier and chamber protection. Lifestream and Final Testament handle execution through their existing lethal-outcome rules.
- Titan Form starts at two tiles wide. The Owner can author a three-tile width. The engine selects the first legal square containing the original tile and preserves resource percentages when resizing. Rewind, displacement and Heavenly Exchange validate the full destination footprint. Hollow movement checks the whole path and applies Ground contact at its final landing.
- Steady State covers the longest active effect on each recipient. Its authored minimum can extend coverage. Final Testament, Titan Form, Hollow Form and other linked mechanics follow their controlling effect’s clock.

## Release gate

Keep this implementation in the draft pull request until the integrated acceptance checks and independent review are recorded. The migration and content publications require a separately authorized coordinated rollout.
