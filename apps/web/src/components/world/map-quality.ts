export const mapQualityBudgets = {
  high: { idleFps: 45, water: 72, wildlife: 12, weather: 1, surf: 3, clouds: true, foliage: 1.2 },
  balanced: { idleFps: 30, water: 60, wildlife: 12, weather: 1, surf: 3, clouds: true, foliage: 1 },
  low: { idleFps: 20, water: 20, wildlife: 5, weather: 0.35, surf: 1, clouds: false, foliage: 0 },
} as const

export type MapQuality = keyof typeof mapQualityBudgets
export const DEFAULT_MAP_QUALITY: MapQuality = 'balanced'
