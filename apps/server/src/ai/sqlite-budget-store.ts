import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { runAiConfigMigrations } from "./migrations.js";

export type PersistentBudgetScope = "game" | "model" | "seat";

export interface PersistentBudgetUsage {
  gameId: string;
  scope: PersistentBudgetScope;
  scopeId: string;
  settledTokens: number;
  reservedTokens: number;
}

export interface PersistentBudgetReservation {
  id: string;
  gameId: string;
  modelId: string;
  seatId: string;
  reservedTokens: number;
  createdAt: string;
}

export interface PersistentReservationLimits {
  gameTokens: number;
  modelTokens: number;
  seatTokens: number;
}

export class PersistentBudgetExhaustedError extends Error {
  readonly scope: PersistentBudgetScope;

  constructor(scope: PersistentBudgetScope) {
    super(`${scope} token budget is exhausted`);
    this.name = "PersistentBudgetExhaustedError";
    this.scope = scope;
  }
}

interface UsageScopeRow {
  settled_tokens: number;
  reserved_tokens: number;
}

interface ReservationRow {
  id: string;
  game_id: string;
  model_id: string;
  seat_id: string;
  reserved_tokens: number;
}

const legacyImportKey = "legacy-audit-import-v1";

export class SqliteBudgetStore {
  private readonly database: DatabaseSync;
  private closed = false;

  constructor(path: string) {
    if (path !== ":memory:") mkdirSync(dirname(path), { recursive: true });
    this.database = new DatabaseSync(path);
    try {
      this.database.exec("PRAGMA busy_timeout = 5000;");
      runAiConfigMigrations(this.database);
      this.importLegacyUsage();
      this.recoverUnsettledReservations();
    } catch (error) {
      this.database.close();
      throw error;
    }
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    this.database.close();
  }

  loadUsage(): PersistentBudgetUsage[] {
    const rows = this.database
      .prepare(`
        SELECT game_id, scope, scope_id, settled_tokens, reserved_tokens
        FROM ai_budget_usage_scopes
        ORDER BY game_id, scope, scope_id
      `)
      .all() as unknown as Array<{
      game_id: string;
      scope: PersistentBudgetScope;
      scope_id: string;
      settled_tokens: number;
      reserved_tokens: number;
    }>;

    return rows.map((row) => ({
      gameId: row.game_id,
      scope: row.scope,
      scopeId: row.scope_id,
      settledTokens: row.settled_tokens,
      reservedTokens: row.reserved_tokens
    }));
  }

  reserve(reservation: PersistentBudgetReservation, limits: PersistentReservationLimits): void {
    const checks: Array<{
      scope: PersistentBudgetScope;
      scopeId: string;
      limit: number;
    }> = [
      { scope: "game", scopeId: reservation.gameId, limit: limits.gameTokens },
      { scope: "model", scopeId: reservation.modelId, limit: limits.modelTokens },
      { scope: "seat", scopeId: reservation.seatId, limit: limits.seatTokens }
    ];

    this.transaction(() => {
      for (const check of checks) {
        const row = this.database
          .prepare(`
            SELECT settled_tokens, reserved_tokens
            FROM ai_budget_usage_scopes
            WHERE game_id = ? AND scope = ? AND scope_id = ?
          `)
          .get(reservation.gameId, check.scope, check.scopeId) as unknown as UsageScopeRow | undefined;
        const usedTokens = (row?.settled_tokens ?? 0) + (row?.reserved_tokens ?? 0);
        if (usedTokens + reservation.reservedTokens > check.limit) {
          throw new PersistentBudgetExhaustedError(check.scope);
        }
      }

      this.database
        .prepare(`
          INSERT INTO ai_budget_reservations (
            id, game_id, model_id, seat_id, reserved_tokens, state, created_at, completed_at
          ) VALUES (?, ?, ?, ?, ?, 'active', ?, NULL)
        `)
        .run(
          reservation.id,
          reservation.gameId,
          reservation.modelId,
          reservation.seatId,
          reservation.reservedTokens,
          reservation.createdAt
        );

      const updatedAt = new Date().toISOString();
      for (const check of checks) {
        this.database
          .prepare(`
            INSERT INTO ai_budget_usage_scopes (
              game_id, scope, scope_id, settled_tokens, reserved_tokens, updated_at
            ) VALUES (?, ?, ?, 0, ?, ?)
            ON CONFLICT(game_id, scope, scope_id) DO UPDATE SET
              reserved_tokens = reserved_tokens + excluded.reserved_tokens,
              updated_at = excluded.updated_at
          `)
          .run(
            reservation.gameId,
            check.scope,
            check.scopeId,
            reservation.reservedTokens,
            updatedAt
          );
      }
    });
  }

  settle(reservationId: string, actualTokens: number): void {
    this.completeReservation(reservationId, actualTokens, "settled");
  }

  release(reservationId: string): void {
    this.completeReservation(reservationId, 0, "released");
  }

  clearGame(gameId: string): void {
    this.transaction(() => {
      this.database
        .prepare(`
          DELETE FROM ai_budget_reservations
          WHERE game_id = ?
        `)
        .run(gameId);
      this.database
        .prepare(`
          DELETE FROM ai_budget_usage_scopes
          WHERE game_id = ?
        `)
        .run(gameId);
    });
  }

  private importLegacyUsage(): void {
    this.transaction(() => {
      const marker = this.database.prepare("SELECT 1 FROM ai_budget_meta WHERE key = ?").get(legacyImportKey);
      if (marker) return;

      const importedAt = new Date().toISOString();
      const auditTable = this.database.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'ai_usage_events'").get();
      if (auditTable) {
        this.importLegacyScope("game", importedAt);
        this.importLegacyScope("model", importedAt);
        this.importLegacyScope("seat", importedAt);
      }

      this.database
        .prepare("INSERT INTO ai_budget_meta (key, value, updated_at) VALUES (?, 'complete', ?)")
        .run(legacyImportKey, importedAt);
    });
  }

  recoverUnsettledReservations(): number {
    const recoveredAt = new Date().toISOString();
    let recovered = 0;
    this.transaction(() => {
      const rows = this.database
        .prepare(`
          SELECT id, game_id, model_id, seat_id, reserved_tokens
          FROM ai_budget_reservations
          WHERE state = 'active'
          ORDER BY created_at, id
        `)
        .all() as unknown as ReservationRow[];

      for (const row of rows) {
        const result = this.database
          .prepare(`
            UPDATE ai_budget_reservations
            SET state = 'recovered', completed_at = ?
            WHERE id = ? AND state = 'active'
          `)
          .run(recoveredAt, row.id);
        if (Number(result.changes) !== 1) continue;
        this.adjustScopes(row, -row.reserved_tokens, row.reserved_tokens, recoveredAt);
        recovered += 1;
      }
    });
    return recovered;
  }

  private completeReservation(reservationId: string, actualTokens: number, state: "settled" | "released"): void {
    const completedAt = new Date().toISOString();
    this.transaction(() => {
      const reservation = this.database
        .prepare(`
          SELECT id, game_id, model_id, seat_id, reserved_tokens
          FROM ai_budget_reservations
          WHERE id = ? AND state = 'active'
        `)
        .get(reservationId) as unknown as ReservationRow | undefined;
      if (!reservation) {
        throw new Error(`budget reservation is not active: ${reservationId}`);
      }

      this.adjustScopes(
        reservation,
        -reservation.reserved_tokens,
        actualTokens,
        completedAt
      );
      this.database
        .prepare(`
          UPDATE ai_budget_reservations
          SET state = ?, completed_at = ?
          WHERE id = ? AND state = 'active'
        `)
        .run(state, completedAt, reservationId);
    });
  }

  private adjustScopes(
    reservation: Pick<ReservationRow, "game_id" | "model_id" | "seat_id" | "reserved_tokens">,
    reservedDelta: number,
    settledDelta: number,
    updatedAt: string
  ): void {
    const scopes: Array<{ scope: PersistentBudgetScope; scopeId: string }> = [
      { scope: "game", scopeId: reservation.game_id },
      { scope: "model", scopeId: reservation.model_id },
      { scope: "seat", scopeId: reservation.seat_id }
    ];
    for (const entry of scopes) {
      const result = this.database
        .prepare(`
          UPDATE ai_budget_usage_scopes
          SET
            settled_tokens = settled_tokens + ?,
            reserved_tokens = reserved_tokens + ?,
            updated_at = ?
          WHERE game_id = ? AND scope = ? AND scope_id = ?
        `)
        .run(
          settledDelta,
          reservedDelta,
          updatedAt,
          reservation.game_id,
          entry.scope,
          entry.scopeId
        );
      if (Number(result.changes) !== 1) {
        throw new Error("budget usage scope is missing");
      }
    }
  }

  private importLegacyScope(scope: PersistentBudgetScope, importedAt: string): void {
    const scopeIdColumn = scope === "game" ? "game_session_id" : scope === "model" ? "model_profile_id" : "player_id";
    this.database
      .prepare(`
        INSERT INTO ai_budget_usage_scopes (
          game_id, scope, scope_id, settled_tokens, reserved_tokens, updated_at
        )
        SELECT
          game_session_id,
          ?,
          ${scopeIdColumn},
          SUM(MAX(COALESCE(total_tokens, 0), COALESCE(input_tokens, 0) + COALESCE(output_tokens, 0))),
          0,
          ?
        FROM ai_usage_events
        WHERE
          game_session_id IS NOT NULL
          AND ${scopeIdColumn} IS NOT NULL
        GROUP BY game_session_id, ${scopeIdColumn}
        HAVING SUM(MAX(COALESCE(total_tokens, 0), COALESCE(input_tokens, 0) + COALESCE(output_tokens, 0))) > 0
        ON CONFLICT(game_id, scope, scope_id) DO UPDATE SET
          settled_tokens = settled_tokens + excluded.settled_tokens,
          updated_at = excluded.updated_at
      `)
      .run(scope, importedAt);
  }

  private transaction<T>(operation: () => T): T {
    this.database.exec("BEGIN IMMEDIATE");
    try {
      const result = operation();
      this.database.exec("COMMIT");
      return result;
    } catch (error) {
      this.database.exec("ROLLBACK");
      throw error;
    }
  }
}
