import { defineConfig, devices } from '@playwright/test'
import { WORLD_HOLD_PROXY_HEALTH } from './e2e/world-hold-proxy'

const worldContinuity = process.env.AUREVANE_WORLD_LONG_HOLD === '1'
const serverCpus = worldContinuity ? process.env.AUREVANE_WORLD_CONTINUITY_SERVER_CPUS : undefined
if (serverCpus && !/^\d+(,\d+)*$/.test(serverCpus)) {
  throw new Error('Invalid World continuity server CPU list.')
}
const serverPrefix = serverCpus ? `taskset --cpu-list ${serverCpus} ` : ''
const appPort = worldContinuity ? 3101 : 3100
const nextServer = {
  command: `${serverPrefix}pnpm exec next start -H 127.0.0.1 -p ${appPort}`,
  url: `http://127.0.0.1:${appPort}`,
  reuseExistingServer: !process.env.CI,
  timeout: 120_000,
}

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.pw.ts',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 30_000,
  expect: {
    timeout: 5_000,
  },
  reporter: process.env.CI ? [['line'], ['github']] : 'line',
  use: {
    baseURL: 'http://127.0.0.1:3100',
    trace: 'retain-on-failure',
    ...(process.env.AUREVANE_WORLD_MESH_TEST === '1'
      ? { launchOptions: { args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader'] } }
      : {}),
  },
  projects: [
    {
      name: 'desktop-chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1440, height: 900 },
      },
    },
    {
      name: 'laptop-chromium',
      use: {
        ...devices['Desktop Chrome'],
        viewport: { width: 1366, height: 768 },
      },
    },
    {
      name: 'mobile-chromium',
      use: {
        ...devices['Pixel 7'],
      },
    },
  ],
  webServer: worldContinuity
    ? [
        nextServer,
        {
          command: `${serverPrefix}node e2e/world-hold-proxy.ts --serve-world-hold-proxy`,
          url: `http://127.0.0.1:3100${WORLD_HOLD_PROXY_HEALTH}`,
          reuseExistingServer: false,
          timeout: 10000,
        },
      ]
    : nextServer,
})
