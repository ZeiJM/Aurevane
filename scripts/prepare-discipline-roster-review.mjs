import { readFile } from 'node:fs/promises'
import { createRequire } from 'node:module'
import { dirname, resolve } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const snapshotPath = process.argv[2]
if (!snapshotPath || process.argv.length !== 3) {
  throw new Error(
    'Usage: node scripts/prepare-discipline-roster-review.mjs <read-only-snapshot.json>',
  )
}

const root = fileURLToPath(new URL('../', import.meta.url))
const requireFromGameCore = createRequire(resolve(root, 'packages/game-core/package.json'))
const vitestPackage = requireFromGameCore.resolve('vitest/package.json')
const requireFromVitest = createRequire(vitestPackage)
const vitePackage = requireFromVitest.resolve('vite/package.json')
const viteModule = pathToFileURL(resolve(dirname(vitePackage), 'dist/node/index.js'))
const { createServer } = await import(viteModule.href)
const server = await createServer({
  root,
  configFile: false,
  server: { middlewareMode: true, ws: false },
})

try {
  const snapshot = JSON.parse(await readFile(snapshotPath, 'utf8'))
  const [
    { prepareDisciplineRosterPublication },
    { combatDamageForAuthoring, automaticDamageDefinitionIssues },
    { combatCategoryForAuthoring, combatCategoryIssues },
    { combatAllForAuthoring },
  ] = await Promise.all([
    server.ssrLoadModule('/packages/game-core/src/content/discipline-roster-publication.ts'),
    server.ssrLoadModule('/apps/web/src/lib/combat-damage-authoring.ts'),
    server.ssrLoadModule('/apps/web/src/lib/combat-category-authoring.ts'),
    server.ssrLoadModule('/apps/web/src/lib/combat-all-for-authoring.ts'),
  ])
  const plan = prepareDisciplineRosterPublication(snapshot)
  function masterDraft(row) {
    const { contentKind, contentKey, definition } = row
    const draft = combatCategoryForAuthoring(
      contentKind,
      combatAllForAuthoring(combatDamageForAuthoring(contentKind, definition)),
    )
    const issues = [
      ...automaticDamageDefinitionIssues(contentKind, draft),
      ...combatCategoryIssues(contentKind, draft),
    ]
    if (issues.length) throw new Error(`${contentKey}: ${issues[0].message}`)
    return { ...row, definition: draft }
  }
  process.stdout.write(
    JSON.stringify(
      {
        techniques: plan.techniques.map(masterDraft),
        resonances: plan.resonances.map(masterDraft),
        disciplines: plan.disciplines,
        firmament: masterDraft(plan.firmament),
      },
      null,
      2,
    ) + '\n',
  )
} finally {
  await server.close()
}
