import Link from 'next/link'

import { requireRoamingCharacter } from '@/server/character/require-roaming-character'
import { isRankedDuelPilotEnabled } from '@/server/battle/ranked-duel-service'
import styles from './page.module.css'

export const dynamic = 'force-dynamic'

const activities = [
  {
    href: '/game/crafting',
    title: 'Workshop',
    detail: 'Check your materials and craft a batch of supplies.',
  },
  {
    href: '/game/professions',
    title: 'Professions',
    detail: 'Choose one craft and one gathering specialty and review your progress.',
  },
  { href: '/game/guilds', title: 'Guilds', detail: 'Invite players and manage your guild roster.' },
  {
    href: '/game/vowbond',
    title: 'Vowbond',
    detail: 'Manage a mutual bond, profile visibility, and Shared Hearth.',
  },
  {
    href: '/game/nations',
    title: 'Nations',
    detail: 'Meet available factions and review allegiance and campaigns.',
  },
  {
    href: '/game/party',
    title: 'Party',
    detail: 'Gather your companions and confirm who is ready.',
  },
  {
    href: '/game/expeditions',
    title: 'Expeditions',
    detail: 'Complete the Eastern Watch Survey with your party.',
  },
  {
    href: '/game/world',
    title: 'Living World',
    detail: 'Travel the Atlas and follow regional missions and discoveries.',
  },
  {
    href: '/game/nexus',
    title: 'Nexus',
    detail: 'Review your Disciplines, Techniques, and Incarnation.',
  },
] as const

export default async function ActivitiesPage() {
  await requireRoamingCharacter()
  const destinations = [
    {
      href: '/game/battle',
      title: 'Battle Hall',
      detail: isRankedDuelPilotEnabled()
        ? 'Open Arena Queue to enter ranked 1v1, or spar in the Hall.'
        : 'Practice in the Sparring Yard or open a direct PvP lobby.',
    },
    ...activities,
  ] as const

  return (
    <section className={styles.page} aria-labelledby="activities-title">
      <header className={styles.heading}>
        <Link href="/game/haven">← Haven</Link>
        <h1 id="activities-title">Activities</h1>
      </header>
      <ul className={styles.routes}>
        {destinations.map((destination) => (
          <li key={destination.href}>
            <Link href={destination.href} prefetch={false}>
              <h2>{destination.title}</h2>
              <p>{destination.detail}</p>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  )
}
