import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { afterEach, describe, expect, it } from "vitest";
import { BudgetExhaustedError, BudgetLedger } from "./budget-ledger.js";

const limits = {
  gameTokens: 1_000,
  modelTokens: 700,
  seatTokens: 500
};

const temporaryDirectories: string[] = [];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("AI budget ledger", () => {
  it("atomically reserves against game, model and seat budgets", () => {
    const ledger = new BudgetLedger();
    const first = ledger.reserve({
      gameId: "game-1",
      modelId: "model-1",
      seatId: "seat-1",
      tokens: 400,
      limits
    });

    expect(first).toMatchObject({
      gameId: "game-1",
      modelId: "model-1",
      seatId: "seat-1",
      reservedTokens: 400
    });
    expect(ledger.getGameUsage("game-1")).toEqual({
      settledTokens: 0,
      reservedTokens: 400
    });

    expect(() =>
      ledger.reserve({
        gameId: "game-1",
        modelId: "model-1",
        seatId: "seat-1",
        tokens: 101,
        limits
      })
    ).toThrow(BudgetExhaustedError);
    expect(ledger.getGameUsage("game-1").reservedTokens).toBe(400);
    expect(ledger.getModelUsage("game-1", "model-1").reservedTokens).toBe(400);
    expect(ledger.getSeatUsage("game-1", "seat-1").reservedTokens).toBe(400);
  });

  it("settles actual usage and releases unused reservations", () => {
    const ledger = new BudgetLedger();
    const settled = ledger.reserve({
      gameId: "game-1",
      modelId: "model-1",
      seatId: "seat-1",
      tokens: 400,
      limits
    });
    const released = ledger.reserve({
      gameId: "game-1",
      modelId: "model-1",
      seatId: "seat-2",
      tokens: 200,
      limits
    });

    ledger.settle(settled.id, 275);
    ledger.release(released.id);

    expect(ledger.getGameUsage("game-1")).toEqual({
      settledTokens: 275,
      reservedTokens: 0
    });
    expect(ledger.getModelUsage("game-1", "model-1")).toEqual({
      settledTokens: 275,
      reservedTokens: 0
    });
    expect(ledger.getSeatUsage("game-1", "seat-1")).toEqual({
      settledTokens: 275,
      reservedTokens: 0
    });
  });

  it("rejects exhausted independent scopes without partial mutation", () => {
    const ledger = new BudgetLedger();
    ledger.reserve({
      gameId: "game-1",
      modelId: "model-1",
      seatId: "seat-1",
      tokens: 450,
      limits
    });

    expect(() =>
      ledger.reserve({
        gameId: "game-1",
        modelId: "model-2",
        seatId: "seat-1",
        tokens: 51,
        limits
      })
    ).toThrowError(expect.objectContaining({ scope: "seat" }));
    expect(ledger.getModelUsage("game-1", "model-2")).toEqual({
      settledTokens: 0,
      reservedTokens: 0
    });

    ledger.reserve({
      gameId: "game-1",
      modelId: "model-1",
      seatId: "seat-2",
      tokens: 250,
      limits
    });
    expect(() =>
      ledger.reserve({
        gameId: "game-1",
        modelId: "model-1",
        seatId: "seat-3",
        tokens: 1,
        limits
      })
    ).toThrowError(expect.objectContaining({ scope: "model" }));
  });

  it("settles usage beyond the reservation and rejects duplicate completion", () => {
    const ledger = new BudgetLedger();
    const reservation = ledger.reserve({
      gameId: "game-1",
      modelId: "model-1",
      seatId: "seat-1",
      tokens: 100,
      limits
    });

    ledger.settle(reservation.id, 1_100);
    expect(ledger.getGameUsage("game-1")).toEqual({ settledTokens: 1_100, reservedTokens: 0 });
    expect(ledger.getModelUsage("game-1", "model-1")).toEqual({ settledTokens: 1_100, reservedTokens: 0 });
    expect(ledger.getSeatUsage("game-1", "seat-1")).toEqual({ settledTokens: 1_100, reservedTokens: 0 });
    expect(() => ledger.reserve({
      gameId: "game-1", modelId: "model-2", seatId: "seat-2", tokens: 1, limits
    })).toThrowError(expect.objectContaining({ scope: "game" }));
    expect(() => ledger.settle(reservation.id, 1)).toThrow("budget reservation is not active");
    expect(() => ledger.release(reservation.id)).toThrow("budget reservation is not active");
  });

  it("clears all scopes and reservations for a completed game", () => {
    const ledger = new BudgetLedger();
    const reservation = ledger.reserve({
      gameId: "game-old",
      modelId: "model-1",
      seatId: "seat-1",
      tokens: 100,
      limits
    });
    ledger.clearGame("game-old");

    expect(ledger.getGameUsage("game-old")).toEqual({ settledTokens: 0, reservedTokens: 0 });
    expect(ledger.settleIfActive(reservation.id, 1)).toBe(false);
    expect(ledger.releaseIfActive(reservation.id)).toBe(false);
    expect(() => ledger.settle(reservation.id, 1)).toThrow("budget reservation is not active");
  });

  it("persists settled usage and limits across close and reopen", () => {
    const databasePath = createDatabasePath();
    const first = new BudgetLedger({ databasePath });
    const reservation = first.reserve({
      gameId: "game-persistent",
      modelId: "model-1",
      seatId: "seat-1",
      tokens: 400,
      limits
    });
    first.settle(reservation.id, 250);
    first.close();

    const second = new BudgetLedger({ databasePath });
    expect(second.getGameUsage("game-persistent")).toEqual({ settledTokens: 250, reservedTokens: 0 });
    expect(second.getModelUsage("game-persistent", "model-1")).toEqual({ settledTokens: 250, reservedTokens: 0 });
    expect(second.getSeatUsage("game-persistent", "seat-1")).toEqual({ settledTokens: 250, reservedTokens: 0 });
    expect(() =>
      second.reserve({
        gameId: "game-persistent",
        modelId: "model-1",
        seatId: "seat-1",
        tokens: 251,
        limits
      })
    ).toThrowError(expect.objectContaining({ scope: "seat" }));
    expect(second.getGameUsage("game-persistent").reservedTokens).toBe(0);
    second.close();
  });

  it("conservatively settles reservations left active by a crashed process", () => {
    const databasePath = createDatabasePath();
    const first = new BudgetLedger({ databasePath });
    first.reserve({
      gameId: "game-crash",
      modelId: "model-1",
      seatId: "seat-1",
      tokens: 450,
      limits
    });
    first.close();

    const recovered = new BudgetLedger({ databasePath });
    expect(recovered.getGameUsage("game-crash")).toEqual({ settledTokens: 450, reservedTokens: 0 });
    expect(recovered.getModelUsage("game-crash", "model-1")).toEqual({ settledTokens: 450, reservedTokens: 0 });
    expect(recovered.getSeatUsage("game-crash", "seat-1")).toEqual({ settledTokens: 450, reservedTokens: 0 });
    expect(() =>
      recovered.reserve({
        gameId: "game-crash",
        modelId: "model-1",
        seatId: "seat-2",
        tokens: 251,
        limits
      })
    ).toThrowError(expect.objectContaining({ scope: "model" }));
    recovered.close();
  });

  it("recovers a crashed reservation only once across repeated starts", () => {
    const databasePath = createDatabasePath();
    const first = new BudgetLedger({ databasePath });
    first.reserve({
      gameId: "game-crash-once",
      modelId: "model-1",
      seatId: "seat-1",
      tokens: 300,
      limits
    });
    first.close();

    const second = new BudgetLedger({ databasePath });
    expect(second.getGameUsage("game-crash-once")).toEqual({ settledTokens: 300, reservedTokens: 0 });
    second.close();

    const third = new BudgetLedger({ databasePath });
    expect(third.getGameUsage("game-crash-once")).toEqual({ settledTokens: 300, reservedTokens: 0 });
    third.close();
  });

  it("does not double-account a reservation after completion or reopen", () => {
    const databasePath = createDatabasePath();
    const first = new BudgetLedger({ databasePath });
    const reservation = first.reserve({
      gameId: "game-duplicate",
      modelId: "model-1",
      seatId: "seat-1",
      tokens: 300,
      limits
    });
    first.settle(reservation.id, 275);
    expect(() => first.settle(reservation.id, 275)).toThrow("budget reservation is not active");
    expect(first.getGameUsage("game-duplicate")).toEqual({ settledTokens: 275, reservedTokens: 0 });
    first.close();

    const second = new BudgetLedger({ databasePath });
    expect(second.getGameUsage("game-duplicate")).toEqual({ settledTokens: 275, reservedTokens: 0 });
    expect(() => second.settle(reservation.id, 275)).toThrow("budget reservation is not active");
    expect(second.getGameUsage("game-duplicate")).toEqual({ settledTokens: 275, reservedTokens: 0 });
    second.close();
  });

  it("clears persistent usage for a completed game without resurrecting old audit rows", () => {
    const databasePath = createDatabasePath();
    createLegacyAuditDatabase(databasePath);

    const first = new BudgetLedger({ databasePath });
    expect(first.getGameUsage("game-legacy")).toEqual({ settledTokens: 90, reservedTokens: 0 });
    first.clearGame("game-legacy");
    first.close();

    const database = new DatabaseSync(databasePath);
    database.exec(`
      INSERT INTO ai_usage_events (
        id, game_session_id, player_id, model_profile_id, input_tokens, output_tokens, total_tokens, created_at
      ) VALUES (
        'usage-4', 'game-legacy', 'seat-a', 'model-x', 1, 1, 2, '2026-08-01T08:00:03.000Z'
      );
    `);
    database.close();

    const second = new BudgetLedger({ databasePath });
    expect(second.getGameUsage("game-legacy")).toEqual({ settledTokens: 0, reservedTokens: 0 });
    second.close();
  });

  it("imports existing audit billing records once and applies conservative token fallback", () => {
    const databasePath = createDatabasePath();
    createLegacyAuditDatabase(databasePath);

    const first = new BudgetLedger({ databasePath });
    expect(first.getGameUsage("game-legacy")).toEqual({ settledTokens: 90, reservedTokens: 0 });
    expect(first.getModelUsage("game-legacy", "model-x")).toEqual({ settledTokens: 40, reservedTokens: 0 });
    expect(first.getModelUsage("game-legacy", "model-y")).toEqual({ settledTokens: 50, reservedTokens: 0 });
    expect(first.getSeatUsage("game-legacy", "seat-a")).toEqual({ settledTokens: 40, reservedTokens: 0 });
    expect(first.getSeatUsage("game-legacy", "seat-b")).toEqual({ settledTokens: 50, reservedTokens: 0 });
    first.close();

    const second = new BudgetLedger({ databasePath });
    expect(second.getGameUsage("game-legacy")).toEqual({ settledTokens: 90, reservedTokens: 0 });
    const database = new DatabaseSync(databasePath);
    const migration = database
      .prepare("SELECT version FROM schema_migrations WHERE version = 3")
      .get() as unknown as { version: number };
    const legacyImports = database
      .prepare("SELECT COUNT(*) AS count FROM ai_budget_meta")
      .get() as unknown as { count: number };
    database.close();
    expect(migration.version).toBe(3);
    expect(legacyImports.count).toBe(1);
    second.close();
  });
});

function createDatabasePath(): string {
  const directory = mkdtempSync(join(tmpdir(), "werewolf-ai-budget-"));
  temporaryDirectories.push(directory);
  return join(directory, "runtime.sqlite");
}

function createLegacyAuditDatabase(path: string): void {
  const database = new DatabaseSync(path);
  database.exec(`
    CREATE TABLE ai_usage_events (
      id TEXT PRIMARY KEY,
      game_session_id TEXT,
      player_id TEXT NOT NULL,
      model_profile_id TEXT NOT NULL,
      input_tokens INTEGER,
      output_tokens INTEGER,
      total_tokens INTEGER,
      created_at TEXT NOT NULL
    );

    INSERT INTO ai_usage_events (
      id, game_session_id, player_id, model_profile_id, input_tokens, output_tokens, total_tokens, created_at
    ) VALUES
      ('usage-1', 'game-legacy', 'seat-a', 'model-x', 20, 5, 25, '2026-08-01T08:00:00.000Z'),
      ('usage-2', 'game-legacy', 'seat-a', 'model-x', 10, 5, NULL, '2026-08-01T08:00:01.000Z'),
      ('usage-3', 'game-legacy', 'seat-b', 'model-y', 40, 10, 10, '2026-08-01T08:00:02.000Z');
  `);
  database.close();
}
