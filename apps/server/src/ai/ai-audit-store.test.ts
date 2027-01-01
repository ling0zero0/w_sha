import { mkdtempSync, rmSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import { AiAuditStore } from "./ai-audit-store.js";

const stores: AiAuditStore[] = [];
const temporaryDirectories: string[] = [];

afterEach(() => {
  for (const store of stores.splice(0)) store.close();
  for (const directory of temporaryDirectories.splice(0)) rmSync(directory, { recursive: true, force: true });
});

describe("AI audit store", () => {
  it("indexes recent audit queries by their ordering columns", () => {
    const directory = mkdtempSync(join(tmpdir(), "werewolf-ai-audit-"));
    temporaryDirectories.push(directory);
    const databasePath = join(directory, "audit.sqlite");
    const store = new AiAuditStore(databasePath);
    stores.push(store);
    const database = new DatabaseSync(databasePath, { readOnly: true });
    try {
      const indexes = database.prepare("SELECT name FROM sqlite_master WHERE type = 'index'").all() as Array<{ name: string }>;

      expect(indexes.map((index) => index.name)).toEqual(expect.arrayContaining(["ai_decision_attempts_recent_idx", "ai_usage_events_recent_idx"]));
      const attemptPlan = database
        .prepare("EXPLAIN QUERY PLAN SELECT id FROM ai_decision_attempts ORDER BY started_at DESC, id DESC LIMIT 100")
        .all() as Array<{ detail: string }>;
      const usagePlan = database.prepare("EXPLAIN QUERY PLAN SELECT id FROM ai_usage_events ORDER BY created_at DESC, id DESC LIMIT 100").all() as Array<{
        detail: string;
      }>;

      expect(attemptPlan.map((step) => step.detail).join(" ")).toContain("ai_decision_attempts_recent_idx");
      expect(usagePlan.map((step) => step.detail).join(" ")).toContain("ai_usage_events_recent_idx");
    } finally {
      database.close();
    }
  });

  it("records decision outcomes and token usage without prompt or response fields", () => {
    const store = new AiAuditStore(":memory:");
    stores.push(store);
    const startedAt = "2026-08-01T08:00:00.000Z";
    const completedAt = "2026-08-01T08:00:00.125Z";
    const decisionId = store.recordAttempt({
      gameSessionId: "game-1",
      playerId: "11111111-1111-4111-8111-111111111111",
      decisionKey: "v1|phase=day-vote",
      roomRevision: 12,
      botProfileId: "22222222-2222-4222-8222-222222222222",
      botProfileRevision: 3,
      modelProfileId: "33333333-3333-4333-8333-333333333333",
      modelProfileRevision: 4,
      providerId: "44444444-4444-4444-8444-444444444444",
      model: "local-model",
      status: "success",
      intentType: "day-select-vote",
      latencyMs: 125,
      errorCode: null,
      startedAt,
      completedAt
    });
    store.recordUsage({
      decisionId,
      gameSessionId: "game-1",
      playerId: "11111111-1111-4111-8111-111111111111",
      botProfileId: "22222222-2222-4222-8222-222222222222",
      modelProfileId: "33333333-3333-4333-8333-333333333333",
      modelProfileRevision: 4,
      providerId: "44444444-4444-4444-8444-444444444444",
      model: "local-model",
      inputTokens: 80,
      outputTokens: 12,
      totalTokens: 92,
      createdAt: completedAt
    });

    expect(store.listAttempts()).toMatchObject([
      {
        id: decisionId,
        status: "success",
        latencyMs: 125,
        botProfileRevision: 3,
        modelProfileRevision: 4
      }
    ]);
    expect(store.listUsage()).toMatchObject([
      {
        decisionId,
        inputTokens: 80,
        outputTokens: 12,
        totalTokens: 92
      }
    ]);
    expect(JSON.stringify(store.listAttempts())).not.toContain("prompt");
    expect(JSON.stringify(store.listAttempts())).not.toContain("response");
  });

  it("keeps fallback and budget exhaustion visible as separate statuses", () => {
    const store = new AiAuditStore(":memory:");
    stores.push(store);
    const base = {
      gameSessionId: "game-2",
      playerId: "11111111-1111-4111-8111-111111111111",
      decisionKey: "decision",
      roomRevision: 2,
      botProfileId: null,
      botProfileRevision: null,
      modelProfileId: null,
      modelProfileRevision: null,
      providerId: null,
      model: null,
      intentType: null,
      latencyMs: 0,
      errorCode: null,
      startedAt: "2026-08-01T08:00:00.000Z",
      completedAt: "2026-08-01T08:00:00.000Z"
    } as const;
    store.recordAttempt({ ...base, status: "budget-exhausted", errorCode: "BUDGET_EXHAUSTED" });
    store.recordAttempt({ ...base, status: "fallback", errorCode: "TIMEOUT" });

    expect(store.listAttempts().map((attempt) => attempt.status)).toEqual(expect.arrayContaining(["fallback", "budget-exhausted"]));
  });
});
