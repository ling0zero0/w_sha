import type { DatabaseSync } from "node:sqlite";

interface Migration {
  version: number;
  sql: string;
  disableForeignKeys?: boolean;
}

const migrations: readonly Migration[] = [
  {
    version: 1,
    sql: `
      CREATE TABLE ai_providers (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        protocol TEXT NOT NULL CHECK (protocol = 'openai-compatible-chat'),
        base_url TEXT NOT NULL,
        enabled INTEGER NOT NULL CHECK (enabled IN (0, 1)),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE ai_provider_secrets (
        provider_id TEXT PRIMARY KEY
          REFERENCES ai_providers(id) ON DELETE CASCADE,
        key_version INTEGER NOT NULL CHECK (key_version > 0),
        ciphertext BLOB NOT NULL,
        nonce BLOB NOT NULL,
        auth_tag BLOB NOT NULL,
        credential_hint TEXT,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE ai_model_profiles (
        id TEXT PRIMARY KEY,
        provider_id TEXT NOT NULL REFERENCES ai_providers(id),
        name TEXT NOT NULL UNIQUE,
        model TEXT NOT NULL,
        enabled INTEGER NOT NULL CHECK (enabled IN (0, 1)),
        temperature REAL,
        max_output_tokens INTEGER NOT NULL,
        request_timeout_ms INTEGER NOT NULL,
        max_attempts_per_turn INTEGER NOT NULL,
        game_token_budget INTEGER NOT NULL,
        fallback_model_profile_id TEXT REFERENCES ai_model_profiles(id),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE TABLE ai_bot_profiles (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        default_nickname TEXT NOT NULL,
        description TEXT NOT NULL,
        personality_prompt TEXT NOT NULL,
        speaking_style TEXT NOT NULL,
        strategy TEXT NOT NULL CHECK (strategy IN ('cautious', 'balanced', 'aggressive')),
        model_profile_id TEXT NOT NULL REFERENCES ai_model_profiles(id),
        enabled INTEGER NOT NULL CHECK (enabled IN (0, 1)),
        revision INTEGER NOT NULL,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );
    `
  },
  {
    version: 2,
    sql: `
      ALTER TABLE ai_model_profiles
      ADD COLUMN revision INTEGER NOT NULL DEFAULT 1;
    `
  },
  {
    version: 3,
    sql: `
      CREATE TABLE IF NOT EXISTS ai_budget_usage_scopes (
        game_id TEXT NOT NULL,
        scope TEXT NOT NULL CHECK (scope IN ('game', 'model', 'seat')),
        scope_id TEXT NOT NULL,
        settled_tokens INTEGER NOT NULL CHECK (settled_tokens >= 0),
        reserved_tokens INTEGER NOT NULL CHECK (reserved_tokens >= 0),
        updated_at TEXT NOT NULL,
        PRIMARY KEY (game_id, scope, scope_id)
      );

      CREATE TABLE IF NOT EXISTS ai_budget_reservations (
        id TEXT PRIMARY KEY,
        game_id TEXT NOT NULL,
        model_id TEXT NOT NULL,
        seat_id TEXT NOT NULL,
        reserved_tokens INTEGER NOT NULL CHECK (reserved_tokens > 0),
        state TEXT NOT NULL CHECK (state IN ('active', 'settled', 'released', 'recovered')),
        created_at TEXT NOT NULL,
        completed_at TEXT
      );

      CREATE TABLE IF NOT EXISTS ai_budget_meta (
        key TEXT PRIMARY KEY,
        value TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      CREATE INDEX IF NOT EXISTS idx_ai_budget_reservations_active
        ON ai_budget_reservations(state, game_id);

      CREATE INDEX IF NOT EXISTS idx_ai_budget_reservations_game
        ON ai_budget_reservations(game_id, created_at);
    `
  },
  {
    version: 4,
    disableForeignKeys: true,
    sql: `
      CREATE TABLE ai_providers_next (
        id TEXT PRIMARY KEY,
        name TEXT NOT NULL UNIQUE,
        protocol TEXT NOT NULL CHECK (protocol IN ('openai-compatible-chat', 'openai-responses')),
        base_url TEXT NOT NULL,
        enabled INTEGER NOT NULL CHECK (enabled IN (0, 1)),
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      );

      INSERT INTO ai_providers_next (id, name, protocol, base_url, enabled, created_at, updated_at)
      SELECT id, name, protocol, base_url, enabled, created_at, updated_at
      FROM ai_providers;

      DROP TABLE ai_providers;
      ALTER TABLE ai_providers_next RENAME TO ai_providers;
    `
  }
];

export function runAiConfigMigrations(database: DatabaseSync): void {
  database.exec(`
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS schema_migrations (
      version INTEGER PRIMARY KEY,
      applied_at TEXT NOT NULL
    );
  `);

  const appliedRows = database
    .prepare(`
    SELECT version
    FROM schema_migrations
  `)
    .all() as unknown as Array<{ version: number }>;
  const appliedVersions = new Set(appliedRows.map((row) => row.version));

  for (const migration of migrations) {
    if (appliedVersions.has(migration.version)) continue;
    if (migration.disableForeignKeys) database.exec("PRAGMA foreign_keys = OFF");
    let transactionStarted = false;
    try {
      database.exec("BEGIN IMMEDIATE");
      transactionStarted = true;
      database.exec(migration.sql);
      database
        .prepare(`
        INSERT INTO schema_migrations (version, applied_at)
        VALUES (?, ?)
      `)
        .run(migration.version, new Date().toISOString());
      database.exec("COMMIT");
      transactionStarted = false;
    } catch (error) {
      if (transactionStarted) database.exec("ROLLBACK");
      throw error;
    } finally {
      if (migration.disableForeignKeys) database.exec("PRAGMA foreign_keys = ON");
    }
  }
}
