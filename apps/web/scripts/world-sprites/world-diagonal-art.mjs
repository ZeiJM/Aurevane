// Reproject the painted front/back and profile through a three-quarter view.
// The two source paintings are sampled on a shared surface, so seams in a
// coat, horns and facial details turn together without double silhouettes.
const angle = Math.SQRT1_2

function rowContour(image, y, width) {
  const offset = y * width * 4
  let left = 0
  let right = width - 1
  while (left < width && image[offset + left * 4 + 3] < 48) left++
  if (left === width) return null
  while (right > left && image[offset + right * 4 + 3] < 48) right--
  return { centre: (left + right) / 2, radius: Math.max(0.5, (right - left) / 2) }
}

function sampleRow(image, y, x, width, sample) {
  const left = Math.max(0, Math.min(width - 2, Math.floor(x)))
  const fraction = Math.max(0, Math.min(1, x - left))
  const index = (y * width + left) * 4
  const a = image[index + 3] * (1 - fraction)
  const b = image[index + 7] * fraction
  const alpha = a + b
  sample[3] = alpha
  for (let channel = 0; channel < 3; channel++)
    sample[channel] = alpha
      ? (image[index + channel] * a + image[index + 4 + channel] * b) / alpha
      : 0
}

export function turnPaintedSprite(axial, profile, width, height, sign, axialPivot, profilePivot) {
  const turned = Buffer.alloc(width * height * 4)
  const front = [0, 0, 0, 0]
  const side = [0, 0, 0, 0]
  for (let y = 0; y < height; y++) {
    const frontRow = rowContour(axial, y, width)
    const sideRow = rowContour(profile, y, width)
    if (!frontRow && !sideRow) continue
    if (!frontRow || !sideRow) {
      const row = frontRow ?? sideRow
      const source = frontRow ? axial : profile
      const pivot = frontRow ? axialPivot : profilePivot
      const shift = axialPivot + (row.centre - pivot) * angle - row.centre
      for (let x = 0; x < width; x++) {
        const sourceX = x - shift
        if (sourceX < 0 || sourceX >= width) continue
        sampleRow(source, y, sourceX, width, front)
        const index = (y * width + x) * 4
        for (let channel = 0; channel < 4; channel++) turned[index + channel] = front[channel]
      }
      continue
    }
    const centre =
      axialPivot + (frontRow.centre - axialPivot + (sideRow.centre - profilePivot)) * angle
    const radius = Math.hypot(frontRow.radius, sideRow.radius) * angle
    const lateral = (frontRow.radius * angle) / radius
    const depth = (sideRow.radius * angle) / radius
    const left = Math.max(0, Math.floor(centre - radius - 0.5))
    const right = Math.min(width - 1, Math.ceil(centre + radius + 0.5))
    for (let x = left; x <= right; x++) {
      const across = ((x - centre) * sign) / radius
      const edge = Math.max(0, Math.min(1, radius + 0.65 - Math.abs(x - centre)))
      if (!edge) continue
      const surface = Math.sqrt(Math.max(0, 1 - across * across))
      const u = lateral * across - depth * surface
      const v = depth * across + lateral * surface
      sampleRow(axial, y, frontRow.centre + sign * frontRow.radius * u, width, front)
      sampleRow(profile, y, sideRow.centre + sign * sideRow.radius * v, width, side)
      const frontWeight = Math.max(0, v) ** 2
      const sideWeight = Math.max(0, -u) ** 2
      const weight = frontWeight + sideWeight
      const frontAlpha = frontWeight * front[3]
      const sideAlpha = sideWeight * side[3]
      const alpha = frontAlpha + sideAlpha
      if (!alpha || !weight) continue
      const index = (y * width + x) * 4
      for (let channel = 0; channel < 3; channel++)
        turned[index + channel] = (front[channel] * frontAlpha + side[channel] * sideAlpha) / alpha
      turned[index + 3] = (alpha * edge) / weight
    }
  }
  // The boots are two separate painted objects, not a single cross section.
  // Restore their gap and solid toe contacts using the axial registration.
  const boot = [0, 0, 0, 0]
  for (let y = 96; y < height; y++) {
    const amount = Math.min(1, (y - 96) / 8)
    for (let x = 0; x < width; x++) {
      const sourceX = axialPivot + (x - axialPivot - sign) / 0.88
      sampleRow(axial, y, sourceX, width, boot)
      const index = (y * width + x) * 4
      const original = turned[index + 3] * (1 - amount)
      const contact = boot[3] * amount
      const alpha = original + contact
      if (!alpha) {
        turned[index + 3] = 0
        continue
      }
      for (let channel = 0; channel < 3; channel++)
        turned[index + channel] =
          (turned[index + channel] * original + boot[channel] * contact) / alpha
      turned[index + 3] = alpha
    }
  }
  return turned
}
