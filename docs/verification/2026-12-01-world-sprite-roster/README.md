# Painterly World sprite reference

PR #1068 contains a reference scout and the shared World walk-phase change. The authored catalog contains 80 identities and 160 variant sheets. World also accepts earlier composable wardrobe recipes. Those appearances still need their own reviewed sprite artwork.

![The reference scout among eight existing characters in the local World scene](scout-in-world.webp)

[World movement recording](scout-walk.webm) · [Reference WebP atlas](scout-world.webp)

## Render and format

The original procedural Blender model shares the same anatomy, materials, clasp and satchel in every facing. The walk uses two articulated leg joints, constant support-foot travel relative to the rig, reciprocal arm swing, and two deforming cloak panels. The study follows the supplied white-haired scout direction.

```sh
blender --background --factory-startup --threads 5 --python-exit-code 1 \
  --python apps/web/scripts/world-sprites/render_scout.py -- /tmp/aurevane-scout-frames
node apps/web/scripts/world-sprites/pack-atlas.mjs \
  /tmp/aurevane-scout-frames /tmp/aurevane-scout-world.webp
```

The packer verified four idle poses and eight distinct walk frames in each of the four directions. It rejects empty frames, clipped edges, duplicate walk frames and incorrect cell dimensions. The WebP uses 96×128 cells in south, east, north, west order, with the projected ground anchor at 48×113. Its first two rows match the World lookup for idle and walk. The old authored atlases contain six rows, including battle poses.

## Local Chromium comparison

The fixture ran the real World canvas renderer on the same local terrain and route. It used the existing north-up projection, nine visible actors and the same zoom across desktop runs. The browser intercepted the reference character's atlas request for the second run. This exercised the scout in World without changing any saved player appearance or default asset mapping.

| Desktop, 1024×780 at 64 px per tile |  Existing sheet | Reference scout |
| ----------------------------------- | --------------: | --------------: |
| Observed frame samples              |             221 |             214 |
| p95 World draw time                 |         2.30 ms |         2.10 ms |
| Decoded RGBA atlas footprint        | 9,437,184 bytes | 3,145,728 bytes |
| Cold WebP payload                   |   528,072 bytes |    87,282 bytes |

At 390×844 with nine actors and 48 px per tile, the scout run observed 219 draws and a 2.40 ms p95 draw time. Desktop and mobile both accepted all four arrow directions, all four WASD directions and click-to-walk. Facing persisted after each stop. The clip was recorded in a separate run. Decoded bytes are the source dimensions multiplied by four. The memory and payload savings include the move to a two-row World-only sheet. The single paired run measures the reference sprite in a local scene and does not establish whole-roster or production performance.

The existing World renderer, north-up projection, movement and appearance tests passed locally with the new distance-based phase. The final roster and authenticated browser checks are tracked in [the art request](../../../content/art-requests/ART-WORLD-CHARACTER-SPRITES-20261201.md).
