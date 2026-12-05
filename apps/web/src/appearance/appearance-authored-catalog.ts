import type { AppearanceGender } from './appearance-gender'

export const APPEARANCE_RACES = {
  human: 'Human',
  elf: 'Elf',
  fae: 'Fae',
  'mountain-orc': 'Mountain Orc',
  vesperkin: 'Vesperkin',
  pelagari: 'Pelagari',
  myrrel: 'Myrrel',
  kithren: 'Kithren',
} as const

export type AppearanceRace = keyof typeof APPEARANCE_RACES
export type AuthoredAppearanceVariant = 1 | 2

export type AuthoredAppearanceBlueprint = Readonly<{
  v: 7
  character: string
  variant: AuthoredAppearanceVariant
}>

type AuthoredCharacter = Readonly<{
  key: string
  race: AppearanceRace
  gender: AppearanceGender
  label: string
}>

// Only characters with both complete portrait and motion sets belong in the playable catalogue.
export const AUTHORED_CHARACTERS = [
  { key: 'human-m-0001', race: 'human', gender: 'masculine', label: 'Northern Pass Highlander' },
  { key: 'human-f-0001', race: 'human', gender: 'feminine', label: 'Citadel Knight' },
  { key: 'elf-m-0001', race: 'elf', gender: 'masculine', label: 'Aqueduct Scout' },
  { key: 'elf-f-0001', race: 'elf', gender: 'feminine', label: 'Cedarwood Archer' },
  { key: 'fae-m-0001', race: 'fae', gender: 'masculine', label: 'Harbor Cartographer' },
  { key: 'fae-f-0001', race: 'fae', gender: 'feminine', label: 'Garden Lanternkeeper' },
  {
    key: 'mountain-orc-m-0001',
    race: 'mountain-orc',
    gender: 'masculine',
    label: 'Basalt Ridge Pathfinder',
  },
  {
    key: 'mountain-orc-f-0001',
    race: 'mountain-orc',
    gender: 'feminine',
    label: 'Basalt Citadel Vanguard',
  },
  { key: 'human-m-0002', race: 'human', gender: 'masculine', label: 'Canal Bellkeeper' },
  { key: 'human-f-0002', race: 'human', gender: 'feminine', label: 'Salt Road Courier' },
  { key: 'elf-m-0002', race: 'elf', gender: 'masculine', label: 'Sunken Orchard Keeper' },
  { key: 'elf-f-0002', race: 'elf', gender: 'feminine', label: 'Glassbridge Lamplighter' },
  { key: 'fae-m-0002', race: 'fae', gender: 'masculine', label: 'Wisteria Archivist' },
  { key: 'fae-f-0002', race: 'fae', gender: 'feminine', label: 'Mistfen Piper' },
  {
    key: 'mountain-orc-m-0002',
    race: 'mountain-orc',
    gender: 'masculine',
    label: 'Ember Kiln Smith',
  },
  {
    key: 'mountain-orc-f-0002',
    race: 'mountain-orc',
    gender: 'feminine',
    label: 'Glacier Relay Warden',
  },
  { key: 'elf-f-0003', race: 'elf', gender: 'feminine', label: 'Bluefall Harpist' },
  { key: 'elf-f-0004', race: 'elf', gender: 'feminine', label: 'Copperwood Bowyer' },
  { key: 'elf-m-0003', race: 'elf', gender: 'masculine', label: 'Ivory Fen Physician' },
  { key: 'elf-m-0004', race: 'elf', gender: 'masculine', label: 'Winter Pear Astronomer' },
  { key: 'fae-f-0003', race: 'fae', gender: 'feminine', label: 'Pollen Court Scribe' },
  { key: 'fae-m-0003', race: 'fae', gender: 'masculine', label: 'Hawthorn Wind Reader' },
  { key: 'fae-m-0004', race: 'fae', gender: 'masculine', label: 'Moonpool Apiarist' },
  { key: 'human-f-0003', race: 'human', gender: 'feminine', label: 'Ashbank Surveyor' },
  { key: 'human-m-0003', race: 'human', gender: 'masculine', label: 'Rainmarket Cook' },
  { key: 'human-m-0004', race: 'human', gender: 'masculine', label: 'Juniper Road Peddler' },
  {
    key: 'mountain-orc-f-0004',
    race: 'mountain-orc',
    gender: 'feminine',
    label: 'Basalt Stair Warden',
  },
  {
    key: 'mountain-orc-m-0003',
    race: 'mountain-orc',
    gender: 'masculine',
    label: 'Garnet Quarry Foreman',
  },
  {
    key: 'mountain-orc-m-0004',
    race: 'mountain-orc',
    gender: 'masculine',
    label: 'Thunder Gate Mason',
  },
  { key: 'fae-f-0004', race: 'fae', gender: 'feminine', label: 'Cairnlight Shepherd' },
  { key: 'human-f-0004', race: 'human', gender: 'feminine', label: 'Tideglass Diver' },
  {
    key: 'mountain-orc-f-0003',
    race: 'mountain-orc',
    gender: 'feminine',
    label: 'Iron Pass Scout',
  },
  { key: 'elf-f-0005', race: 'elf', gender: 'feminine', label: 'Sunsill Roof Gardener' },
  { key: 'elf-f-0006', race: 'elf', gender: 'feminine', label: 'Glass Dune Reclaimer' },
  { key: 'elf-m-0005', race: 'elf', gender: 'masculine', label: 'Riverstone Map Binder' },
  { key: 'elf-m-0006', race: 'elf', gender: 'masculine', label: 'Black Creek Apiarist' },
  { key: 'fae-f-0005', race: 'fae', gender: 'feminine', label: 'Honeyglass Weaver' },
  { key: 'fae-f-0006', race: 'fae', gender: 'feminine', label: 'Seaflower Lantern Dancer' },
  { key: 'fae-m-0005', race: 'fae', gender: 'masculine', label: 'Rainlily Ferry Clerk' },
  { key: 'fae-m-0006', race: 'fae', gender: 'masculine', label: 'Cedar Stair Bellkeeper' },
  { key: 'human-f-0005', race: 'human', gender: 'feminine', label: 'Copper Quay Mechanic' },
  { key: 'human-f-0006', race: 'human', gender: 'feminine', label: 'Lanternwake Search Pilot' },
  { key: 'human-m-0005', race: 'human', gender: 'masculine', label: 'Brinewatch Signalman' },
  { key: 'human-m-0006', race: 'human', gender: 'masculine', label: 'Plum Orchard Gatekeeper' },
  {
    key: 'mountain-orc-f-0005',
    race: 'mountain-orc',
    gender: 'feminine',
    label: 'Red Basin Cartwright',
  },
  {
    key: 'mountain-orc-f-0006',
    race: 'mountain-orc',
    gender: 'feminine',
    label: 'Sleetwood Caravaner',
  },
  {
    key: 'mountain-orc-m-0005',
    race: 'mountain-orc',
    gender: 'masculine',
    label: 'Slategrove Trail Warden',
  },
  {
    key: 'mountain-orc-m-0006',
    race: 'mountain-orc',
    gender: 'masculine',
    label: 'Copper Hollow Diver',
  },
  { key: 'elf-f-0007', race: 'elf', gender: 'feminine', label: 'Cloudmere Netmaker' },
  { key: 'elf-f-0008', race: 'elf', gender: 'feminine', label: 'Nightbell Orchard Scout' },
  { key: 'elf-m-0007', race: 'elf', gender: 'masculine', label: 'Raincrag Bridge Surveyor' },
  { key: 'elf-m-0008', race: 'elf', gender: 'masculine', label: 'Rimehollow Glassworker' },
  { key: 'fae-f-0007', race: 'fae', gender: 'feminine', label: 'Silkfen Lantern Binder' },
  { key: 'fae-f-0008', race: 'fae', gender: 'feminine', label: 'Miststep Orchard Tender' },
  { key: 'fae-m-0007', race: 'fae', gender: 'masculine', label: 'Juniper Pollen Cartographer' },
  { key: 'fae-m-0008', race: 'fae', gender: 'masculine', label: 'Hollowglass Herb Broker' },
  { key: 'human-f-0007', race: 'human', gender: 'feminine', label: 'Marshglass Ferrier' },
  { key: 'human-f-0008', race: 'human', gender: 'feminine', label: 'Frostquill Courier' },
  { key: 'human-m-0007', race: 'human', gender: 'masculine', label: 'Coldstar Millwright' },
  { key: 'human-m-0008', race: 'human', gender: 'masculine', label: 'Stormjaw Quarry Scribe' },
  {
    key: 'mountain-orc-f-0007',
    race: 'mountain-orc',
    gender: 'feminine',
    label: 'Ironspine Gatekeeper',
  },
  {
    key: 'mountain-orc-f-0008',
    race: 'mountain-orc',
    gender: 'feminine',
    label: 'Slate Pearl Locksmith',
  },
  {
    key: 'mountain-orc-m-0007',
    race: 'mountain-orc',
    gender: 'masculine',
    label: 'Cinder Reed Armorer',
  },
  {
    key: 'mountain-orc-m-0008',
    race: 'mountain-orc',
    gender: 'masculine',
    label: 'Greywater Ridge Potter',
  },
  { key: 'elf-f-0009', race: 'elf', gender: 'feminine', label: 'Ambergrove Arrowmaker' },
  { key: 'elf-f-0010', race: 'elf', gender: 'feminine', label: 'Frostmoor Envoy' },
  { key: 'elf-m-0009', race: 'elf', gender: 'masculine', label: 'Moonweir Musician' },
  { key: 'elf-m-0010', race: 'elf', gender: 'masculine', label: 'Clearbrook Tinker' },
  { key: 'fae-f-0009', race: 'fae', gender: 'feminine', label: 'Thistlewind Apothecary' },
  { key: 'fae-f-0010', race: 'fae', gender: 'feminine', label: 'Dewveil Violinist' },
  { key: 'fae-m-0009', race: 'fae', gender: 'masculine', label: 'Sunfen Reedwright' },
  { key: 'fae-m-0010', race: 'fae', gender: 'masculine', label: 'Hollowbriar Messenger' },
  { key: 'human-f-0009', race: 'human', gender: 'feminine', label: 'Saltglass Navigator' },
  { key: 'human-f-0010', race: 'human', gender: 'feminine', label: 'Juneshore Mapbinder' },
  { key: 'human-m-0009', race: 'human', gender: 'masculine', label: 'Saffron Dune Herald' },
  { key: 'human-m-0010', race: 'human', gender: 'masculine', label: 'Westgate Ropekeeper' },
  {
    key: 'mountain-orc-f-0009',
    race: 'mountain-orc',
    gender: 'feminine',
    label: 'Thunderglass Watcher',
  },
  {
    key: 'mountain-orc-f-0010',
    race: 'mountain-orc',
    gender: 'feminine',
    label: 'Redcairn Bellsinger',
  },
  {
    key: 'mountain-orc-m-0009',
    race: 'mountain-orc',
    gender: 'masculine',
    label: 'Snowbell Mason',
  },
  {
    key: 'mountain-orc-m-0010',
    race: 'mountain-orc',
    gender: 'masculine',
    label: 'Graymere Bridgewright',
  },
  { key: 'vesperkin-f-0001', race: 'vesperkin', gender: 'feminine', label: 'Onyx Court Marshal' },
  {
    key: 'vesperkin-f-0002',
    race: 'vesperkin',
    gender: 'feminine',
    label: 'Verdigris Mirrorwright',
  },
  {
    key: 'vesperkin-f-0003',
    race: 'vesperkin',
    gender: 'feminine',
    label: 'Velvet Masquerade Envoy',
  },
  { key: 'vesperkin-f-0004', race: 'vesperkin', gender: 'feminine', label: 'Dusk Hour Keeper' },
  { key: 'vesperkin-m-0001', race: 'vesperkin', gender: 'masculine', label: 'Giltmark Broker' },
  { key: 'vesperkin-m-0002', race: 'vesperkin', gender: 'masculine', label: 'Cinder Vow Warden' },
  { key: 'vesperkin-m-0003', race: 'vesperkin', gender: 'masculine', label: 'Black Fig Host' },
  { key: 'vesperkin-m-0004', race: 'vesperkin', gender: 'masculine', label: 'Ash Oath Witness' },
  {
    key: 'pelagari-f-0001',
    race: 'pelagari',
    gender: 'feminine',
    label: 'Pearlshell Remembrancer',
  },
  { key: 'pelagari-f-0002', race: 'pelagari', gender: 'feminine', label: 'Glassray Courier' },
  { key: 'pelagari-f-0003', race: 'pelagari', gender: 'feminine', label: 'Brinecliff Salvager' },
  {
    key: 'pelagari-f-0004',
    race: 'pelagari',
    gender: 'feminine',
    label: 'Cuttlelight Lanternwright',
  },
  { key: 'pelagari-m-0001', race: 'pelagari', gender: 'masculine', label: 'Reefgate Pilot' },
  { key: 'pelagari-m-0002', race: 'pelagari', gender: 'masculine', label: 'Abyssal Oathguard' },
  { key: 'pelagari-m-0003', race: 'pelagari', gender: 'masculine', label: 'Tidechart Reef-Scribe' },
  { key: 'pelagari-m-0004', race: 'pelagari', gender: 'masculine', label: 'Kelpglass Breaker' },
  { key: 'myrrel-f-0001', race: 'myrrel', gender: 'feminine', label: 'Saffron Canopy Medic' },
  { key: 'myrrel-f-0002', race: 'myrrel', gender: 'feminine', label: 'Inkcap Duelist' },
  { key: 'myrrel-f-0003', race: 'myrrel', gender: 'feminine', label: 'Redcord Loomkeeper' },
  { key: 'myrrel-f-0004', race: 'myrrel', gender: 'feminine', label: 'Ivory Spore Cantor' },
  { key: 'myrrel-m-0001', race: 'myrrel', gender: 'masculine', label: 'Bronzebole Pathfinder' },
  { key: 'myrrel-m-0002', race: 'myrrel', gender: 'masculine', label: 'White Shelf Magistrate' },
  { key: 'myrrel-m-0003', race: 'myrrel', gender: 'masculine', label: 'Sulfur Spire Kilnwarden' },
  { key: 'myrrel-m-0004', race: 'myrrel', gender: 'masculine', label: 'Moonthread Surveyor' },
  { key: 'kithren-f-0001', race: 'kithren', gender: 'feminine', label: 'Dewstep Letterrunner' },
  { key: 'kithren-f-0002', race: 'kithren', gender: 'feminine', label: 'Briarburrow Cupsmith' },
  { key: 'kithren-f-0003', race: 'kithren', gender: 'feminine', label: 'Hazelbridge Ropewright' },
  {
    key: 'kithren-f-0004',
    race: 'kithren',
    gender: 'feminine',
    label: 'Pinecone Observatory Keeper',
  },
  { key: 'kithren-m-0001', race: 'kithren', gender: 'masculine', label: 'Copperleaf Innkeeper' },
  { key: 'kithren-m-0002', race: 'kithren', gender: 'masculine', label: 'Snowcap Bellfounder' },
  { key: 'kithren-m-0003', race: 'kithren', gender: 'masculine', label: 'Fulmar Fen Ferrier' },
  { key: 'kithren-m-0004', race: 'kithren', gender: 'masculine', label: 'Walnut Lantern Scout' },
  { key: 'human-f-0011', race: 'human', gender: 'feminine', label: 'Silverpine Swordwright' },
  { key: 'human-f-0012', race: 'human', gender: 'feminine', label: 'Winterwake Corsair' },
  { key: 'human-m-0011', race: 'human', gender: 'masculine', label: 'Pale Reed Night Scout' },
  { key: 'human-m-0012', race: 'human', gender: 'masculine', label: 'Frostglass Glassworker' },
  { key: 'human-f-0013', race: 'human', gender: 'feminine', label: 'Pearlstep Sunwarden' },
  { key: 'human-f-0014', race: 'human', gender: 'feminine', label: 'Granitehall Falconer' },
  { key: 'human-m-0013', race: 'human', gender: 'masculine', label: 'Lantern Gate Adjudicator' },
  { key: 'human-m-0014', race: 'human', gender: 'masculine', label: 'Stormwake Privateer' },
] as const satisfies readonly AuthoredCharacter[]

const byKey = new Map<string, AuthoredCharacter>(
  AUTHORED_CHARACTERS.map((character) => [character.key, character]),
)

export function authoredCharacter(key: string): AuthoredCharacter | undefined {
  return byKey.get(key)
}

export function authoredAppearance(
  character: unknown,
  variant: unknown,
): AuthoredAppearanceBlueprint | null {
  if (typeof character !== 'string' || !byKey.has(character) || (variant !== 1 && variant !== 2))
    return null
  return Object.freeze({ v: 7, character, variant })
}

export function authoredAppearanceSource(blueprint: AuthoredAppearanceBlueprint) {
  return `/media/art/character-catalogue/${blueprint.character}/variant-${blueprint.variant}`
}

export function defaultAuthoredAppearance(gender: AppearanceGender = 'feminine') {
  const presentation = gender === 'masculine' ? 'm' : 'f'
  return authoredAppearance(`human-${presentation}-0001`, 1)!
}
