import { describe, expect, it } from "vitest";
import { loadConfig } from "./config.js";

const demoJoinToken = "00000000000000000000000000000000";

describe("loadConfig demo room overrides", () => {
  it("accepts valid screenshot room values", () => {
    const config = loadConfig({
      NODE_ENV: "test",
      DEMO_ROOM_CODE: "000000",
      DEMO_JOIN_TOKEN: demoJoinToken
    });

    expect(config.DEMO_ROOM_CODE).toBe("000000");
    expect(config.DEMO_JOIN_TOKEN).toBe(demoJoinToken);
  });

  it("rejects invalid screenshot room values", () => {
    expect(() => loadConfig({ NODE_ENV: "test", DEMO_ROOM_CODE: "00000" })).toThrow();
    expect(() => loadConfig({ NODE_ENV: "test", DEMO_JOIN_TOKEN: "short" })).toThrow();
  });
});
