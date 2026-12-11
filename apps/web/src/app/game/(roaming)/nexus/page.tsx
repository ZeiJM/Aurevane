import { NexusIncarnation } from '@/components/character/nexus-incarnation'
import {
  incarnationTrialsEnabled,
  readCharacterIncarnation,
} from '@/server/character/incarnation-store'
import { loadCharacterItems } from '@/server/character/character-items-service'
import { createSupabaseCharacterItemsRepository } from '@/server/character/supabase-character-items-repository'
import { AccountBannedError } from '@aurevane/game-core/errors'
import { SkillEffectTimingProvider } from '@/components/character/skill-effect-timing-context'
import { readCombatEffectTimingPolicy } from '@/server/master/combat-effect-timing-policy-store'
import { isAurevaneError } from '@aurevane/game-core/errors'
import { headers } from 'next/headers'
import { redirect } from 'next/navigation'

import { CharacterArsenalShell } from '@/components/character/character-arsenal-shell'
import { AuthenticatedGameRecoveryContent } from '@/components/shell/authenticated-game-shell'
import { getOptionalPublicSupabaseConfig } from '@/lib/supabase/config'
import { getCurrentAccountServicesReadiness } from '@/server/account/account-services-readiness'
import {
  getActiveBattleForUser,
  getActiveSpectatingForUser,
} from '@/server/account/active-game-session'
import { getAuthenticatedActor } from '@/server/auth/actor'
import { loadCharacterBuildContext } from '@/server/character/character-build-service'
import { resolveCurrentCharacterSkillDetails } from '@/server/character/current-skill-detail-loader'
import { resolveCurrentSupportActionPresentation } from '@/server/character/current-support-action-artwork'
import { loadSelectedCharacter } from '@/server/character/selected-character'
import { createSupabaseCharacterBuildRepository } from '@/server/character/supabase-character-build-repository'
import { createServerCombatContentResolver } from '@/server/combat/combat-content-resolver'
import { serverLogger } from '@/server/logging'

export const dynamic = 'force-dynamic'

function isPersistenceUnavailable(error: unknown) {
  return isAurevaneError(error) && error.code === 'PERSISTENCE_UNAVAILABLE'
}

function renderPersistenceRecovery(
  stage: 'selected_character' | 'discipline_build' | 'effect_timing',
) {
  serverLogger.error('character_nexus.persistence_unavailable', {
    route: '/game/nexus',
    stage,
    code: 'PERSISTENCE_UNAVAILABLE',
  })
  return <AuthenticatedGameRecoveryContent />
}

export default async function CharacterNexusPage() {
  const publicConfig = getOptionalPublicSupabaseConfig()
  const requestHost = (await headers()).get('host')
  const readiness = getCurrentAccountServicesReadiness(publicConfig, requestHost)
  if (!readiness.available) redirect('/')

  let actor
  try {
    actor = await getAuthenticatedActor()
  } catch (error) {
    if (error instanceof AccountBannedError) redirect('/account/banned')
    if (isAurevaneError(error) && error.code === 'UNAUTHENTICATED') redirect('/')
    throw error
  }

  const [activeBattleResult, activeSpectatingResult, characterResult] = await Promise.allSettled([
    getActiveBattleForUser(actor.userId),
    getActiveSpectatingForUser(actor.userId),
    loadSelectedCharacter(actor),
  ])

  if (activeBattleResult.status === 'rejected') throw activeBattleResult.reason
  if (activeSpectatingResult.status === 'rejected') throw activeSpectatingResult.reason
  if (activeBattleResult.value) {
    redirect(`/game/battle/${activeBattleResult.value.battleSessionId}`)
  }
  if (activeSpectatingResult.value) {
    redirect(`/game/battle/spectate/${activeSpectatingResult.value.battleKey}`)
  }

  if (characterResult.status === 'rejected') {
    if (isPersistenceUnavailable(characterResult.reason)) {
      return renderPersistenceRecovery('selected_character')
    }
    throw characterResult.reason
  }
  const character = characterResult.value
  if (!character) redirect('/game')

  const disciplineBuildPromise = loadCharacterBuildContext(
    actor.userId,
    character,
    createSupabaseCharacterBuildRepository(),
  )
  const contentResolver = createServerCombatContentResolver()
  const [
    timingPolicyResult,
    incarnationResult,
    disciplineBuildResult,
    skillsResult,
    supportResult,
    itemsResult,
  ] = await Promise.allSettled([
    readCombatEffectTimingPolicy(),
    readCharacterIncarnation(character.id),
    disciplineBuildPromise,
    disciplineBuildPromise.then((build) =>
      resolveCurrentCharacterSkillDetails(build.disciplineSkills, contentResolver),
    ),
    resolveCurrentSupportActionPresentation(contentResolver),
    Promise.resolve().then(() =>
      loadCharacterItems(actor.userId, character.id, createSupabaseCharacterItemsRepository()),
    ),
  ])

  if (timingPolicyResult.status === 'rejected') {
    if (isPersistenceUnavailable(timingPolicyResult.reason))
      return renderPersistenceRecovery('effect_timing')
    throw timingPolicyResult.reason
  }
  if (disciplineBuildResult.status === 'rejected') {
    if (isPersistenceUnavailable(disciplineBuildResult.reason)) {
      return renderPersistenceRecovery('discipline_build')
    }
    throw disciplineBuildResult.reason
  }
  if (skillsResult.status === 'rejected') {
    if (isPersistenceUnavailable(skillsResult.reason))
      return renderPersistenceRecovery('discipline_build')
    throw skillsResult.reason
  }
  if (supportResult.status === 'rejected') {
    if (isPersistenceUnavailable(supportResult.reason))
      return renderPersistenceRecovery('discipline_build')
    throw supportResult.reason
  }
  if (incarnationResult.status === 'rejected') throw incarnationResult.reason
  const disciplineBuild = disciplineBuildResult.value
  const currentDisciplineSkills = skillsResult.value
  const support = supportResult.value
  return (
    <SkillEffectTimingProvider policy={timingPolicyResult.value}>
      <CharacterArsenalShell
        incarnation={
          <NexusIncarnation
            key={character.id}
            characterId={character.id}
            initialIncarnation={incarnationResult.value}
            canChoose={incarnationTrialsEnabled()}
          />
        }
        itemsView={itemsResult.status === 'fulfilled' ? itemsResult.value : null}
        profile={{ characterId: character.id, attributes: character.attributes }}
        disciplineBuild={{
          disciplineNames: disciplineBuild.disciplineNames,
          buildVersion: disciplineBuild.build.buildVersion,
          supportActionId: disciplineBuild.build.supportActionId,
          supportActionArtworkKeys: support.artworkKeys,
          supportActionDescriptions: support.descriptions,
          current: disciplineBuild.current,
          currentSecondary: disciplineBuild.currentSecondary,
          availablePrimaries: disciplineBuild.availablePrimaries,
          availableSecondaries: disciplineBuild.availableSecondaries,
          attunement: disciplineBuild.attunement,
          disciplineSkills: {
            capacity: currentDisciplineSkills.capacity,
            learnedSkills: currentDisciplineSkills.learnedSkills,
            equippedSkills: currentDisciplineSkills.equippedSkills,
            extensions: currentDisciplineSkills.extensions,
          },
        }}
      />
    </SkillEffectTimingProvider>
  )
}
