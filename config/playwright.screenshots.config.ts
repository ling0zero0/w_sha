import path from "node:path";
import { defineConfig, devices } from "@playwright/test";

const projectRoot = path.resolve(__dirname, "..");
const apiPort = process.env.SCREENSHOT_API_PORT ?? "3101";
const webPort = process.env.SCREENSHOT_WEB_PORT ?? "5274";

export default defineConfig({
  testDir: path.join(projectRoot, "tests", "screenshots"),
  outputDir: path.join(projectRoot, ".runtime", "test-results", "readme-screenshots"),
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: "line",
  use: {
    baseURL: `http://127.0.0.1:${webPort}`,
    trace: "off"
  },
  webServer: {
    command: "corepack pnpm dev",
    cwd: projectRoot,
    env: {
      NODE_ENV: "test",
      PUBLIC_ADDRESS: "192.168.1.20",
      DEMO_ROOM_CODE: "000000",
      DEMO_JOIN_TOKEN: "00000000000000000000000000000000",
      PORT: apiPort,
      WEB_PORT: webPort,
      DATABASE_PATH: ":memory:"
    },
    url: `http://127.0.0.1:${webPort}`,
    reuseExistingServer: false,
    timeout: 120_000
  },
  projects: [
    {
      name: "readme-chromium",
      use: { ...devices["Desktop Chrome"] }
    }
  ]
});
