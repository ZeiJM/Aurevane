# Balance Content

This directory holds non-authoritative balance inputs, review fixtures and playtest evidence. Authoritative combat values remain in versioned server/game-rule content; client presentation must never become the sole source of tuning.

## Discipline balance baseline

Give every Technique a job in its kit. Compare it with the other ways that kit can do the job and with peers that pay a similar price in range, risk, setup and resources. Preserve each school's deliberate weak spots. A healer's reach and timing matter as much as their damage, and a skirmisher's chance to get back out matters as much as the opening hit.

| Role | Compare | Playtest question |
| --- | --- | --- |
| Direct damage | Expected damage after defense per 100 AP, hit reliability, safe range, MP and cooldown | When do players choose the cheaper opener, the expensive finisher, or a basic attack? |
| Setup and payoff | Both commands' AP and MP, earliest legal follow-up, and uncapped versus actual payoff | Can a pure build produce the setup? Can the other school reach the target before it expires? |
| Displacement and control | Affected tiles, direction, duration, turn order, repeat exposure, and counterplay | Can the opponent recover position or act between applications? |
| Healing and shielding | Effective HP per AP, overheal, turns until recovery, recipient, reach, and protection actually absorbed | Is immediate aid worth using alongside the larger delayed heal? |
| Mobility and utility | Movement and attack opportunity saved, legal targeting, and the value of the effect under pressure | Does the action create a viable decision when the player could simply move or attack? |
| Essence and Resonance | Extra value over the same base kit, setup reliability, round cap, and opposing choices | Does it pay off on a plausible turn, and can the opponent deny it? |

For an extended effect, compare its first-turn value and its realized value over a full cooldown cycle. A two-turn condition should remain usable across native owner-turn and round boundaries. Measure an area against one target and a realistic multi-target example. Use the combat engine's actual durations, caps, cooldowns, proc limits and percentage bases. A higher percentage, a longer duration and a lower cost all increase the same opportunity, so reassess the whole action when changing more than one.

Use the 100 AP turn as a common reference. The reviewed roster typically spends 45–60 AP on attacks. Two 45 AP actions leave 10 AP, while two 55 AP actions take separate turns at the standard budget. For recovery, report both the percentage base and the turns until the HP is available. For example, a 6% immediate heal and three 4% ticks serve different situations even before accounting for overheal. The new Resonances generally spend their one reaction per round on one short effect, a 2–3% resource return or a 3–4% Barrier. These examples are comparison points for the current content. Longer, stronger or cheaper effects can serve a specific kit when their setup, reach, risk or counterplay accounts for the added value.

Start with modest changes to cost, cooldown or payoff and replay the same legal sequence with the same stats, target, and input. Keep the skill's identity, mastery and target rules unless the evidence identifies the rule itself as the problem. Ordinary Disciplines use the standard skill-engine vocabulary. Starless Eyes effects and tags are reserved for Starless Eyes. Super Saiyan is outside the roster balance pass.

The December Discipline review inspected 232 eligible Techniques, one complete kit per Discipline, and proposed 29 focused budget changes. Existing artwork and immutable published versions are the reference. The exact read-only inventory and publication preparation are described in the [Discipline roster review](../../docs/verification/2026-12-09-discipline-roster-review.md). The existing deterministic harness below covers its original 17-Discipline scenario set. Matched PvE and PvP playtesting is a separate check on the new values and rotations.

## A03 Phase 4 balance harness

The deterministic A03 harness lives in `packages/game-core/src/combat/phase4-balance-harness.ts`. It is an analysis surface, not a second combat engine: it consumes the current Discipline policies, derived-stat calculator, mature Skill/Essence/Resonance registries, AP-aware damage-scaling helpers, mitigation rules and current combat content.

The harness covers all **17 published Disciplines** at Levels **25, 50 and 100**, with both balanced and offensive representative allocations. Its fixed comparison fixture currently uses Armor/Ward 100, Evasion 500, a 20 AP normal movement tile and an explicit four-target area assumption. These constants make comparisons repeatable; they are not claims about a universal opponent or encounter.

Reported dimensions remain separate:

- Basic, direct, positional and attrition damage per 100 AP;
- setup → payoff damage over the **combined** setup and payoff AP budget;
- healing/recovery, protection and control/AP swing;
- maximum range and explicit area-target assumption;
- MP spend and recovery;
- consecutive-repeat efficiency;
- pure Essence dimensions;
- the sixteen mixed Resonance pairs available to each Discipline.

There is deliberately **no aggregate class power score**. Raw damage cannot fairly substitute for range, control, healing, mitigation, conditions, risk or positional requirements.

A setup Skill counted by the setup/payoff metric must itself be immediately usable; the harness does not hide a second prerequisite behind the advertised two-command sequence.

## A03 class-specific outcome

After the systemic v4 changes—AP-weighted Power scaling, 15% Basic Attack scaling, authoritative Critical Chance and normalized mystic MP costs—the regular 17-Discipline kits remain role-differentiated without a blanket numerical rewrite.

The evidence-backed class-specific potency correction is **Edgedancer Sevenfold Cut v3**: seven direct packets advance from base 3 to base 4. Historical v2 remains seven base-3 packets. This brings the pure Essence back into the intended competitive range while leaving Edgedancer's stronger positional ceiling intact.

The existing `phase4-playtest-results-template.csv` remains the human test ledger. Automated harness output supports A03 engineering balance review; it does not close A04 human build/pair differentiation or replace actual playtesting.
