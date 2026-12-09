// The baked boot travels at constant speed during support. The other foot
// rolls off the toe, passes beneath the hip and reaches for the next contact.
export function worldBootPose(phase, profile = false) {
  const time = phase % 1
  const support = profile ? 0.63 : 0.58
  if (time <= support) {
    return { reach: 1 - (2 * time) / support, lift: 0, bend: 0, planted: true }
  }
  const swing = (time - support) / (1 - support)
  const advance = swing * swing * (3 - 2 * swing)
  return {
    reach: 2 * advance - 1,
    lift: profile ? 16 * swing ** 2 * (1 - swing) ** 2 : Math.sin(Math.PI * swing ** 0.72) ** 1.35,
    bend: Math.sin(Math.PI * (profile ? swing : swing ** 0.66)),
    planted: false,
  }
}

// Screen-space forward axes, in atlas row order.
export const cardinalGait = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
]
export const diagonalGait = [
  [0.8, 0.6],
  [0.8, -0.6],
  [-0.8, -0.6],
  [-0.8, 0.6],
]
