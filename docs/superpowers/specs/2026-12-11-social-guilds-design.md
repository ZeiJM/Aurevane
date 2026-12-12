# Guild membership and the social roadmap

Guilds give characters a durable home for the people they return to play with. The first slice in this draft opens Guilds at `/game/guilds` and supports founding, invitations, a roster, removal, leaving, leadership transfer, and succession. It follows the [Master Plan](../../GAME_MASTER_PLAN.md), [social consent and attention rules](../../SOCIAL_RELATIONSHIPS_NOTIFICATIONS.md), [Tavern world](../../TAVERN_SOCIAL_WORLD.md), and [social identity and economy rules](../../LIVING_ECONOMY_SOCIAL_IDENTITY.md).

## Playable guild membership

A character can found one active guild without a fee. Names contain at least three letters or numbers and may include spaces and hyphens. Case, spaces, and hyphens do not create separate names. Each character belongs to at most one guild, and a guild holds up to 24 characters for the pilot. Membership follows the character across sessions. Switching characters opens that character's guild state.

| Action | Authority and effect |
| --- | --- |
| Found | The selected character becomes the owner. The guild and owner membership commit together. |
| Invite | The owner enters a character name. The server checks both characters, the recipient's existing Chat Settings for group invitations, both directions of blocking, occupancy, and invitation limits. |
| Respond | Only the intended character can accept or decline a live invitation. Invitations expire after seven days. Acceptance rechecks privacy, blocks, owner authority, and capacity before creating membership. Other invitations close on joining or founding. |
| Remove or leave | The owner can remove a member. Members can leave independently. The roster action targets the selected membership record so a stale page cannot remove a later membership. |
| Transfer or close | An owner can transfer to an eligible existing member and stay in the guild. The last remaining owner can close the guild. Transfer and closure withdraw outstanding invitations. |
| Final character deletion | The longest-serving playable member succeeds a deleted owner. If every remaining member is temporarily unavailable, the longest-serving remaining member can recover the guild on return. An empty guild is archived and releases its name. |

Guilds is the authority for invitation state. Its member roster only uses character display names, role, and membership dates. Its counters include every occupied slot. Blocked peers are hidden from ordinary member rosters. The owner can still see and remove an existing member, and an invitation between the pair closes when either blocks the other. The server verifies the current selected character and checks account bans and pending character deletion. Guild roles grant no Master Panel permissions.

The service records a receiving character's explicit decision in a transaction and serializes changes to the same guild. Invitation and block commands share the existing character-pair locks. Database grants restrict guild reads and mutations to server RPCs. Player-facing success only follows a committed response.

## Recruitment, chat, and identity

The next surface is an opt-in recruitment notice in the appropriate Common Rooms. A short charter covers the group's focus, usual play windows, and communication expectations. An application and a direct invitation represent different initiators in the same consent lifecycle. Approval joins an applicant only while the original application remains live and the recruitment policy is current. An application can be withdrawn before approval. A closed or full guild remains visible to its existing members. Interest filters and a capped list support discovery without publishing the member roster or real-time whereabouts.

Guild Hall should be a channel in the existing chat system. Reading recent history, posting, and subscribing all resolve the current guild membership server-side. Removing or leaving revokes further access immediately, including on reconnect. Keep the existing block, report, mute, retention, and affected-account controls. Public badges use allowed shapes and palettes, and a character can choose whether to show a guild mark on a public profile. Personal titles and official authority badges keep their own sources.

The shared attention view should count live guild invitations and applications that the player can act on. Selecting a notification opens the authoritative record in Guilds. Withdrawn, expired, blocked, or completed requests stop counting. Ordinary roster churn stays in a capped guild activity history.

## Projects, contracts, and progression

A guild should have a concrete reason to assemble. Pilot one rotating project with multiple legitimate ways to contribute. For example, a waypoint repair could accept a mapped approach from exploration, a valid delivery of crafted tackle, and an escort completion. Each contribution points to an existing game receipt. Project terms, thresholds, eligible region, and expiry follow the version published when the project opened. Players see what helped, what is still needed, and what completion will change.

Start with shared recognition, guild Chronicle entries, emblem options, and organizing conveniences. Reward contributions from distinct eligible participants and keep the workload reasonable for small guilds. A project can have a personal participation receipt and one shared settlement. Temporary roles, guild hopping, and invalidated or duplicate source receipts cannot multiply rewards. Keep normal progression, equipment eligibility, and independent resource routes available outside guilds.

Guild ranks should be explicit permissions such as recruitment, projects, treasury, and activity review. The owner assigns roles from the guild roster. The server checks current rank on each command and the audit entry identifies the acting member and affected permission. Treasury follows after the auditable economy ledger exists. Pilot caps for deposits and withdrawals, visible receipts, and a separate approval for unusually large disbursements. Personal items and funds remain with the player at departure. Guild halls, Expeditions, competition, and territory work depend on their owning systems having authoritative receipts and participation rules.

## Vowbond and support

Vowbond uses a separate two-person proposal with explicit acceptance, one active bond per character, and independent confirmation of a public profile link. It begins with the shared conversation shortcut and optional cosmetic history. Settlement Rendezvous is eligible only after the traveler unlocks the destination and both characters satisfy existing world and battle rules. Either character can dissolve the bond. Blocking immediately restricts contact and convenience while ordinary personal items remain in existing inventory ownership.

Guild and Vowbond support actions use existing protected Master Panel principals. Give operators the relevant relationship and permission history, a case reason, and a narrow correction action. Players should be able to report a guild name or charter without contacting its owner. Account bans, role removal, and block effects require test coverage in both permission reads and writes.

## Acceptance

The source gate covers founding/name uniqueness, recipient-only consent, invitation replay, scope and privacy changes, blocks, expiry, banned players, stale membership, ownership transfer, deletion, and roster limits. A signed-in multiplayer check should additionally verify the route on phone and desktop, keyboard roster actions, the two-player invite and join, session reconnection, and succession after a member leaves. Larger groups should verify coordination without constant notifications before the design opens treasury, competition, or territory mechanics.

The new engine's clan request review and role-specific management show the value of a clear activity queue and explicit responsibility. Aurevane's guild roster, recruitment, projects, and authority follow its own social-hearth, world, and moderation rules.
