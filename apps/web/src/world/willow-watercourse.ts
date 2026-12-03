// The same watershed follows Willow Cascades when its sector is placed on either chart.
// Rows are north to south. The stream crosses the authored avenue under its footbridge.
const willowWater = [
  [[], [], [], [], [], [7, 8, 9], [6, 7, 8, 9, 10], [7, 8, 9, 10], [9]],
  [[9], [8, 9, 10], [8, 9, 10], [9, 10], [9, 10], [9, 10], [10, 11], [10, 11, 12], [10, 11]],
  [[10, 11], [10, 11], [10, 11], [10, 11], [10, 11], [10, 11], [9, 10, 11], [9, 10, 11], [10]],
] as const

export function willowWaterColumns(relativeSectorRow: number, y: number): readonly number[] {
  return willowWater[relativeSectorRow + 1]?.[y] ?? []
}
