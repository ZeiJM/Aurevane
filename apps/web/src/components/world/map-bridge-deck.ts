import { wrappedMapX } from '@/world/topology'
import type { MapPoint } from './world-motion'

type DeckProfile = 'footbridge' | 'timber' | 'stone' | 'causeway' | 'crystal'
export interface BridgeDeck {
  point: MapPoint
  along: 'x' | 'y'
  span: number
  profile: DeckProfile
  left: number
  right: number
}

/** The deck and its legal lanes use the same north-up ground coordinates. */
export function bridgeDeckContains(deck: BridgeDeck, point: MapPoint) {
  const dx = wrappedMapX(point.x, deck.point.x) - deck.point.x
  const dy = point.y - deck.point.y
  const along = deck.along === 'x' ? dx : dy
  const across = deck.along === 'x' ? dy : dx
  return Math.abs(along) <= deck.span / 2 && across >= -deck.left && across <= deck.right
}

/** Paint thickness and rails around a deck whose walkable tread stays on the ground plane. */
export function paintNorthUpBridge(
  ctx: CanvasRenderingContext2D,
  start: MapPoint,
  end: MapPoint,
  left: number,
  right: number,
  tile: number,
  profile: DeckProfile,
  paintTread?: (length: number, top: number, width: number) => void,
) {
  const vertical = start.x === end.x
  const length = vertical ? end.y - start.y : end.x - start.x
  if (length <= 0) return
  const wooden = profile === 'footbridge' || profile === 'timber'
  const crystal = profile === 'crystal'
  const cross = left + right
  const face = tile * (wooden ? 0.16 : 0.25)
  ctx.save()
  ctx.translate(start.x, start.y)
  if (vertical) ctx.transform(0, 1, 1, 0, 0, 0)

  ctx.fillStyle = wooden ? '#493527' : crystal ? '#49405c' : '#4a4941'
  if (wooden) ctx.fillRect(0, right, length, face)
  else {
    ctx.beginPath()
    ctx.moveTo(0, right)
    ctx.lineTo(length, right)
    ctx.lineTo(length, right + face)
    ctx.lineTo(length * 0.72, right + face)
    ctx.quadraticCurveTo(length / 2, right - face * 0.24, length * 0.28, right + face)
    ctx.lineTo(0, right + face)
    ctx.closePath()
    ctx.fill()
  }
  const tread = ctx.createLinearGradient(0, -left, 0, right)
  tread.addColorStop(0, wooden ? '#917052' : crystal ? '#746680' : '#9d9a87')
  tread.addColorStop(0.48, wooden ? '#b28e64' : crystal ? '#aca0c5' : '#b5af98')
  tread.addColorStop(1, wooden ? '#7c5c43' : crystal ? '#665d80' : '#858576')
  ctx.fillStyle = tread
  if (crystal) {
    ctx.beginPath()
    ctx.roundRect(0, -left, length, cross, Math.min(cross * 0.13, tile * 0.32))
    ctx.fill()
    ctx.clip()
  } else ctx.fillRect(0, -left, length, cross)
  if (paintTread) {
    ctx.globalAlpha = crystal ? 0.9 : 0.28
    paintTread(length, -left, cross)
    ctx.globalAlpha = 1
  }

  const seam = Math.max(tile * (wooden ? 0.14 : 0.23), length / 96)
  ctx.fillStyle = wooden ? 'rgba(59,36,24,.32)' : 'rgba(57,57,49,.23)'
  for (let at = seam; !crystal && at < length; at += seam) {
    ctx.fillRect(at, -left, Math.max(1, tile * 0.014), cross)
    if (!wooden) ctx.fillRect(at - seam, (at / seam) % 2 < 1 ? 0 : cross * 0.22, seam, 1)
  }

  const rail = tile * (wooden ? 0.06 : 0.1)
  ctx.fillStyle = wooden ? '#5f4431' : crystal ? '#4f4363' : '#666655'
  ctx.fillRect(tile * 0.1, -left, Math.max(0, length - tile * 0.2), rail)
  ctx.fillRect(tile * 0.1, right - rail, Math.max(0, length - tile * 0.2), rail)
  ctx.fillStyle = wooden ? '#a48260' : crystal ? '#d3c6e4' : '#aaa38a'
  const interval = Math.max(tile * 0.65, length / 96)
  for (let at = tile * 0.15; at < length; at += interval) {
    ctx.fillRect(at, -left - rail / 3, rail * 1.5, rail * 1.7)
    ctx.fillRect(at, right - rail, rail * 1.5, rail * 1.7)
  }
  ctx.restore()
}
