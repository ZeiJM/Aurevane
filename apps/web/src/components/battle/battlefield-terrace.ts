const TERRACE_DEPTH = 0.25

export function fitBattlefieldTerrace(
  columns: number,
  rows: number,
  viewportWidth: number,
  viewportHeight: number,
  compact = false,
) {
  // The footprint is registered to the clear stone deck in the terrace painting.
  const width = viewportWidth * (compact ? 0.94 : 0.86)
  const height = viewportHeight * 0.7
  const depth = TERRACE_DEPTH
  const minimumWidth = compact ? 16 : 32
  const minimumHeight = compact ? 18 : 24
  if (
    rows < 7 ||
    width / (columns * (1 + depth)) < minimumWidth ||
    height / (rows * (1 + depth)) < minimumHeight
  )
    return null

  // A projective transform keeps the near edge full width and the far edge narrower.
  // The tile buttons themselves are projected, so their hit areas follow the drawn grid.
  const projection = `matrix3d(1, 0, 0, 0, 0, ${1 + depth}, 0, ${-depth / height}, 0, 0, 1, 0, 0, 0, 0, 1)`
  return { width, height, projection }
}

export function battlefieldTerraceBillboard(x: number, y: number, height: number) {
  // Counter the local shear and vertical stretch at the token's ground position.
  const shear = (-x * TERRACE_DEPTH) / (height * (1 + TERRACE_DEPTH))
  const scaleY = (1 - (y * TERRACE_DEPTH) / height) / (1 + TERRACE_DEPTH)
  return `matrix(1, 0, ${shear}, ${scaleY}, 0, 0)`
}

const summitHeights = [0, 0.26, 0.62, 1.24] as const

export function battlefieldTerraceLift(elevation: number, cellHeight: number) {
  return (summitHeights[Math.max(0, Math.min(3, elevation))] ?? 0) * cellHeight
}

export function projectBattlefieldTerracePoint(x: number, y: number, height: number) {
  const scale = 1 / (1 - (y * TERRACE_DEPTH) / height)
  return { x: x * scale, y: y * (1 + TERRACE_DEPTH) * scale, scale }
}

export function battlefieldTerraceOcclusion(
  footY: number,
  spriteHeight: number,
  cliffTopY: number,
  cliffFootY: number,
) {
  if (cliffFootY <= footY || cliffTopY >= footY) return 0
  return Math.min(1, (footY - cliffTopY) / spriteHeight)
}
