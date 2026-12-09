# Discipline roster review

The read-only catalogue baseline resolved all 29 eligible pure Essences and 148 of 406 unordered mixed pairs. Both slots read the versioned Discipline definition. A mixed build uses the pair's Resonance, and a pure build uses its Discipline's Essence. Severance is the separate character-wide transformation path and still has no release-ready authoring runtime.

The candidate adds 258 pair selections with 258 playable definitions, including six previously authored but unselected expansion entries. It retains the effective identities and versions of the 148 existing pair definitions. The planner also updates 29 lore blurbs and 28 display names. The Crownless name is retained. Every Discipline ID, earned Technique, Essence selection, interaction prerequisite, and existing artwork is preserved.

The 252 new designs have distinct native reaction requirements or payoffs. The sequence audit found a setup and follow-up that fit 100 AP for 246 of them. The other six have a setup lasting at least two turns. One-turn setup windows are kept within the standard turn budget. Cleanses, dispels, recovery and status payoffs check that they can matter before spending the round's reaction.

The Technique inventory review covered 232 current IDs, using canonical effects, AP, MP, HP, target footprints, cooldowns, and setup requirements. It included the current legacy-format Briar Snare definition. There are 29 proposed changes to existing Techniques. The declaration in `discipline-roster-technique-balance.ts` records each exact predecessor and the role comparison that motivated the adjustment. Crippling Cut uses one-turn, one-tile Range Down to help the skirmisher disengage from ranged retaliation. Feint remains the damage opener with Vulnerability, and Broken Line still uses Covert. Other Techniques retain their current values. The [balance baseline](../../content/balance/README.md#discipline-balance-baseline) applies to later reviews.

Uncrowned Firmament's proposed new version costs 60 AP, returns 50% of stored HP damage within three tiles, and expires at the end of the next owner turn. With 20 HP damage stored, the native fixture hits the nearby enemies for 10 one full turn earlier, including the enemy three tiles away. It retains the five-turn cooldown, enemies-only settlement, and empty release when the opponent denies the setup.

## Master Panel review

From the repository root, generate the 317-record review package using the checked-in [catalogue baseline](release-assets/2026-12-09-discipline-roster-baseline.json).

```sh
node scripts/prepare-discipline-roster-review.mjs \
  docs/verification/release-assets/2026-12-09-discipline-roster-baseline.json \
  > /tmp/aurevane-discipline-roster-review.json
```

The snapshot and generator have no project credentials or database writes. Use the existing Master Panel save and publish path for an authorized catalogue rollout. Refresh current versions, revisions, locks, and draft state before applying the plan. Resolve any divergence before saving. Publish the new Resonance definitions before publishing Discipline drafts that select them. Use ordinary publication validation and catalogue concurrency checks. Verify both slot orders for each eligible mixed pair and each pure Essence after publication.

The review covers canonical native validation, native command settlement from a legal fixture for all 252 new reactions, negative cases for missing setup and wrong source, the existing 17-Discipline benchmark harness, Firmament's actual Endure settlement, stable relationships and rendered Arsenal lock messaging. Full PvE and PvP playtest acceptance for the new roster remains open.
