// The whole web app in a real browser. Build both sites first, see web/README.md. The server and its stand-ins start by themselves.
import { existsSync } from 'node:fs';
import { defineConfig } from '@playwright/test';

const port = 8765;
const chromium = '/opt/pw-browsers/chromium';
export default defineConfig({
  testDir: '.',
  outputDir: '../../test-results/web',
  testMatch: '*.browser.js',
  timeout: 45_000,
  expect: { timeout: 10_000 },
  // Each test has its own account, so they can share the server.
  fullyParallel: true,
  workers: 2,
  forbidOnly: Boolean(process.env.CI),
  reporter: 'list',
  use: {
    baseURL: `http://127.0.0.1:${port}`,
    viewport: { width: 1280, height: 800 },
    screenshot: 'only-on-failure',
    launchOptions: {
      args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'],
      ...(existsSync(chromium) && { executablePath: chromium }),
    },
  },
  webServer: {
    command: `${process.env.PYTHON ?? 'python'} -m web.tests.browser_server ${port}`,
    cwd: '../../..',
    url: `http://127.0.0.1:${port}/healthz`,
    reuseExistingServer: false,
  },
});
