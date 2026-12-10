# Incarnations and the Starless Crown

The December 10 implementation replaces [PR #373](https://github.com/ZeiJM/Aurevane/pull/373). Its independent [creative identity guidance](CREATIVE_IDENTITY.md) remains relevant.

## Ability authority

An Incarnation is a character's bound identity. Ascension and Severence are battle-local Soul States. An Incarnation begins dormant. Activating costs 100 AP and requires current HP strictly below 90% of effective maximum HP. Soul Reversal costs 10 AP and commits to Severence immediately. Activation can occur on a later owner turn. A successful Ascension activation commits to Ascension for that battle.

| Tag family | Eligible source |
| --- | --- |
| Starless | The designated Eye for each registered effect |
| Invoked | The designated Incarnation for each registered effect |

The shared definition parser checks the source identity independently of the editor. A Starless tag requires the matching Eye. The Item publication boundary also checks the Eye and the registered tag. Equipment slot, ownership and the admitted Item version determine the actual battle command. The Inspect slot remains the entry point for Eyes.

New battles capture exact Eye definitions from the admitted Off Hand relics. The existing relic versions derive their initial definitions from the reviewed catalogue. An authored successor Item version carries its own Crown ability. Battles with a recorded legacy Eye and no canonical capture retain their legacy execution. Technique Echo keeps a battle-local record of the eligible command at cast time.

## Implementation status

Timevault's shared engine tests exercise both Soul States. Salvaged Time banks unused base AP. Borrowed Time sets AP to 180, then the next owner turn begins with 20 AP. Soul State selection and the repayment schedule persist through a battle reload. The core accepts Timevault from a captured source and bars unadmitted sources and summons. Character binding, Owner grants, the dedicated slot and public resource indicators are pending.

The eight Eyes have structured effect implementations and typed controls in the Item editor. Their ordinary Inspect, Appraisal and Anticipation path remains in use. The initial Eye effect packets resolve immediately. Their owner-turn and round clocks are governed by the authored parameters.

The other seven Incarnations, complete source-aware Steady State handling, the Incarnations Master Panel, the Character and Nexus experiences, Crown and Incarnation AI, artwork, and integrated browser gameplay and multiplayer verification remain open. This draft requires the coordinated release gate in the implementation brief.
