import { defineConfig, devices } from '@playwright/test';

// Locally the Playwright browser CDN may be unreachable; set LOCAL_CHROME to a Chrome binary.
const local = process.env.LOCAL_CHROME ? { launchOptions: { executablePath: process.env.LOCAL_CHROME } } : {};
const gl = { launchOptions: { ...(local.launchOptions || {}), args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] } };

export default defineConfig({
  testDir: 'tests',
  testIgnore: 'unit/**', // Node unit tests: npm run test:unit
  timeout: 45_000,
  fullyParallel: true,
  retries: process.env.CI ? 1 : 0,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: { baseURL: 'http://localhost:4173', trace: 'retain-on-failure', reducedMotion: 'no-preference' },
  webServer: { command: 'node scripts/serve.mjs', url: 'http://localhost:4173', reuseExistingServer: !process.env.CI },
  projects: [
    { name: 'desktop-chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 }, ...gl } },
    { name: 'mobile-chromium', use: { ...devices['Pixel 7'], ...gl } },
    ...(process.env.LOCAL_CHROME ? [] : [{ name: 'mobile-webkit', use: { ...devices['iPhone 14'] } }]),
  ],
});
