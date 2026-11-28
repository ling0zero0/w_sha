import type { AddressInfo } from "node:net";
import { DatabaseSync } from "node:sqlite";
import { buildServer } from "../app.js";
import { ChatStore } from "../chat-store.js";
import type { ServerConfig } from "../config.js";
import { GameRuntime } from "../runtime.js";
import { attachSocketServer } from "../socket.js";
import { SnapshotStore } from "../snapshot-store.js";
import { loadOrCreateSecretBox } from "../ai/master-key.js";
import { ActionLedger } from "../socket/action-ledger.js";
import {
  fixtureHostSession,
  fixtureJoinToken,
  fixtureRoomCode,
  type FixtureCrashMode,
  type FixtureFatalMessage,
  type FixtureReadyMessage
} from "./persistence-contract.js";

function requiredEnvironment(name: string): string {
  const value = process.env[name];
  if (!value) throw new Error(`${name} is required`);
  return value;
}

function trace(message: string): void {
  if (process.env.FIXTURE_TRACE === "1") console.error(`[fixture ${process.pid}] ${message}`);
}

const longStageTiming = {
  "role-reveal": { minimumMs: 50, maximumMs: 600_000 },
  wolf: { minimumMs: 50, maximumMs: 600_000 },
  seer: { minimumMs: 50, maximumMs: 600_000 },
  guard: { minimumMs: 50, maximumMs: 600_000 },
  witch: { minimumMs: 50, maximumMs: 600_000 },
  hunter: { minimumMs: 50, maximumMs: 600_000 },
  dawn: { minimumMs: 50, maximumMs: 600_000 },
  "last-words": { minimumMs: 50, maximumMs: 600_000 },
  "day-speech": { minimumMs: 50, maximumMs: 600_000 },
  "day-vote": { minimumMs: 50, maximumMs: 600_000 },
  "exile-result": { minimumMs: 50, maximumMs: 600_000 }
} as const;

function crashMode(): FixtureCrashMode {
  const value = process.env.FIXTURE_CRASH_MODE ?? "none";
  if (value !== "none" && value !== "before-commit" && value !== "after-commit") {
    throw new Error(`unsupported FIXTURE_CRASH_MODE: ${value}`);
  }
  return value;
}

function isCommitStatement(sql: string): boolean {
  return sql.trim().replace(/;$/, "").toUpperCase() === "COMMIT";
}

function installCommitCrashHook(database: DatabaseSync, mode: FixtureCrashMode): void {
  if (mode === "none") return;

  const originalExec = database.exec.bind(database);
  let fired = false;
  database.exec = ((sql: string) => {
    trace(`exec ${sql.replace(/\s+/g, " ").trim()}`);
    if (fired || !isCommitStatement(sql)) return originalExec(sql);
    fired = true;

    if (mode === "before-commit") {
      process.kill(process.pid, "SIGKILL");
      throw new Error("fixture process survived the before-commit kill");
    }

    originalExec(sql);
    process.exit(99);
  }) as DatabaseSync["exec"];
}

async function main(): Promise<void> {
  const databasePath = requiredEnvironment("FIXTURE_DATABASE_PATH");
  const mode = crashMode();
  const database = new DatabaseSync(databasePath);
  const chatStore = new ChatStore(database);
  const snapshotStore = new SnapshotStore(database);
  const secretBox = loadOrCreateSecretBox(databasePath);
  const actionLedger = new ActionLedger({ database, secretBox });

  if (!snapshotStore.checkIntegrity()) throw new Error("fixture database integrity check failed");
  const snapshot = snapshotStore.load();
  const runtime = new GameRuntime({
    localAddress: "127.0.0.1",
    webPort: 5173,
    roomCode: fixtureRoomCode,
    joinToken: fixtureJoinToken,
    hostSession: fixtureHostSession,
    ...(snapshot ? { snapshot } : {}),
    chatPersistence: chatStore
  });
  const config: ServerConfig = {
    HOST: "127.0.0.1",
    PORT: 3000,
    WEB_PORT: 5173,
    OPEN_BROWSER: false,
    DATABASE_PATH: databasePath,
    LOG_LEVEL: "silent",
    NODE_ENV: "test"
  };
  const app = buildServer(config, runtime);
  const io = attachSocketServer({
    server: app.server,
    logger: app.log,
    runtime,
    gameDatabase: database,
    persistSnapshot: () => snapshotStore.save(runtime.createSnapshot()),
    actionLedger,
    automaticPhaseProgression: true,
    stageTimingOverrides: longStageTiming
  });
  io.on("connection", (socket) => {
    trace(`socket connected ${socket.id}`);
    socket.onAny((event) => trace(`socket event ${event}`));
  });

  await app.listen({ host: "127.0.0.1", port: 0 });
  const address = app.server.address() as AddressInfo;
  installCommitCrashHook(database, mode);

  let closing = false;
  async function shutdown(code: number): Promise<void> {
    if (closing) return;
    closing = true;
    await io.close();
    await app.close();
    database.close();
    process.exit(code);
  }

  process.once("SIGINT", () => {
    void shutdown(0);
  });
  process.once("SIGTERM", () => {
    void shutdown(0);
  });

  process.send?.({
    type: "ready",
    port: address.port,
    roomCode: fixtureRoomCode,
    joinToken: fixtureJoinToken,
    hostSession: fixtureHostSession
  } satisfies FixtureReadyMessage);
}

void main().catch((error: unknown) => {
  const message = error instanceof Error ? (error.stack ?? error.message) : String(error);
  process.send?.({ type: "fatal", message } satisfies FixtureFatalMessage);
  console.error(message);
  process.exit(1);
});
