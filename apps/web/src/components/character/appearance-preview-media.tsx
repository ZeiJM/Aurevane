import type { CSSProperties } from 'react'
import {
  APPEARANCE_FACINGS,
  APPEARANCE_FRAME,
  APPEARANCE_MOTION_FRAME,
  APPEARANCE_READY_CYCLE_MS,
  APPEARANCE_WALK_CYCLE_MS,
  appearanceMotionFrameIndex,
  type AppearanceExpression,
  type AppearanceFacing,
  type AppearanceManifest,
  type AppearancePose,
} from '@/appearance/appearance-manifest'
import { AUTHORED_WORLD_MOTION } from '@/appearance/appearance-world-motion-layout'
import { appearancePreviewAsset } from './appearance-preview-assets'
import readyStyles from './appearance-ready-stance.module.css'
import styles from './appearance-builder.module.css'

export function AppearancePortraitPreview({
  manifest,
  expression = 'neutral',
}: {
  manifest: AppearanceManifest
  expression?: AppearanceExpression
}) {
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      className={styles.portrait}
      src={appearancePreviewAsset(manifest, expression)}
      alt={expression.charAt(0).toUpperCase() + expression.slice(1) + ' appearance portrait'}
      width={120}
      height={120}
    />
  )
}

export function PosePreview({
  manifest,
  size,
  facing,
  pose,
  label,
  animateIdle = false,
  worldWalk = false,
}: {
  manifest: AppearanceManifest
  size: number
  facing: AppearanceFacing
  pose: AppearancePose
  label: string
  animateIdle?: boolean
  worldWalk?: boolean
}) {
  const worldAtlas = worldWalk && pose === 'walk' && manifest.blueprint.v === 7
  const { columns, rows, frames } = worldAtlas
    ? {
        columns: AUTHORED_WORLD_MOTION.frames + 1,
        rows: AUTHORED_WORLD_MOTION.facings,
        frames: AUTHORED_WORLD_MOTION.frames,
      }
    : APPEARANCE_MOTION_FRAME
  const { column, row } = worldAtlas
    ? { column: 1, row: APPEARANCE_FACINGS.indexOf(facing) }
    : appearanceMotionFrameIndex(facing, pose, 0)
  const src = worldAtlas ? manifest.worldMotionAtlas : manifest.motionAtlas
  const continuous = pose === 'idle' || pose === 'walk'
  const frameCount = continuous ? frames : APPEARANCE_FRAME.frames
  const animate = pose !== 'idle' || animateIdle
  return (
    <figure>
      <span
        aria-hidden="true"
        className={
          animate && pose === 'idle' ? `${styles.sprite} ${readyStyles.ready}` : styles.sprite
        }
        data-appearance-facing={facing}
        data-preview-motion={animate ? pose : undefined}
        style={
          {
            backgroundImage: `url("${src}")`,
            backgroundSize: columns * 100 + '% ' + rows * 100 + '%',
            '--sprite-width': size + 'px',
            '--first-frame': (100 * column) / (columns - 1) + '%',
            '--middle-frame': (100 * (column + 1)) / (columns - 1) + '%',
            '--last-frame': (100 * (column + frameCount - 1)) / (columns - 1) + '%',
            '--sprite-row': (100 * row) / (rows - 1) + '%',
            '--preview-frames': frameCount,
            '--preview-cycle': `${pose === 'walk' ? APPEARANCE_WALK_CYCLE_MS : 900}ms`,
            '--ready-duration': `${APPEARANCE_READY_CYCLE_MS}ms`,
          } as CSSProperties
        }
      />
      <figcaption>{label}</figcaption>
    </figure>
  )
}
