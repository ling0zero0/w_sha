import { spawn, type ChildProcess } from "node:child_process";
import { fileURLToPath } from "node:url";
import type { FixtureCrashMode, FixtureFatalMessage, FixtureReadyMessage } from "./persistence-contract.js";

const fixturePath = fileURLToPath(new URL("./persistence-child.ts", import.meta.url));
const serverRoot = fileURLToPath(new URL("../../", import.meta.url));

export interface FixtureExit {
  code: number | null;
  signal: NodeJS.Signals | null;
}

export interface RunningPersistenceFixture {
  child: ChildProcess;
  url: string;
  roomCode: string;
  joinToken: string;
  hostSession: string;
  waitForExit(timeoutMs?: number): Promise<FixtureExit>;
  stop(): Promise<void>;
  output(): string;
}

interface StartOptions {
  databasePath: string;
  crashMode?: FixtureCrashMode;
}

function appendOutput(current: string, chunk: Buffer | string): string {
  const next = current + chunk.toString();
  return next.length > 20_000 ? next.slice(-20_000) : next;
}

function isReadyMessage(value: unknown): value is FixtureReadyMessage {
  return typeof value === "object" && value !== null && (value as { type?: unknown }).type === "ready";
}

function isFatalMessage(value: unknown): value is FixtureFatalMessage {
  return typeof value === "object" && value !== null && (value as { type?: unknown }).type === "fatal";
}

export async function startPersistentFixture(options: StartOptions): Promise<RunningPersistenceFixture> {
  const child = spawn(process.execPath, ["--import", "tsx", fixturePath], {
    cwd: serverRoot,
    env: {
      ...process.env,
      FIXTURE_DATABASE_PATH: options.databasePath,
      FIXTURE_CRASH_MODE: options.crashMode ?? "none",
      NODE_NO_WARNINGS: "1"
    },
    stdio: ["ignore", "pipe", "pipe", "ipc"],
    windowsHide: true
  });

  let output = "";
  child.stdout?.on("data", (chunk: Buffer) => {
    output = appendOutput(output, chunk);
  });
  child.stderr?.on("data", (chunk: Buffer) => {
    output = appendOutput(output, chunk);
  });

  const exit = new Promise<FixtureExit>((resolve) => {
    child.once("exit", (code, signal) => resolve({ code, signal }));
  });

  const ready = await new Promise<FixtureReadyMessage>((resolve, reject) => {
    let settled = false;
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      child.kill("SIGKILL");
      reject(new Error(`fixture did not become ready\n${output}`));
    }, 20_000);

    const settle = (callback: () => void): void => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      child.off("message", onMessage);
      child.off("exit", onExit);
      callback();
    };
    const onMessage = (message: unknown): void => {
      if (isReadyMessage(message)) {
        settle(() => resolve(message));
      } else if (isFatalMessage(message)) {
        settle(() => reject(new Error(`fixture failed to start: ${message.message}`)));
      }
    };
    const onExit = (code: number | null, signal: NodeJS.Signals | null): void => {
      settle(() => reject(new Error(`fixture exited before ready (code=${code}, signal=${signal})\n${output}`)));
    };

    child.on("message", onMessage);
    child.once("exit", onExit);
  });

  return {
    child,
    url: `http://127.0.0.1:${ready.port}`,
    roomCode: ready.roomCode,
    joinToken: ready.joinToken,
    hostSession: ready.hostSession,
    output: () => output,
    waitForExit: async (timeoutMs = 15_000) => {
      let timer: NodeJS.Timeout | undefined;
      try {
        return await Promise.race([
          exit,
          new Promise<never>((_, reject) => {
            timer = setTimeout(
              () =>
                reject(
                  new Error(
                    `fixture ${child.pid} did not exit within ${timeoutMs}ms ` +
                      `(exitCode=${child.exitCode}, signalCode=${child.signalCode}, connected=${child.connected})\n${output}`
                  )
                ),
              timeoutMs
            );
          })
        ]);
      } finally {
        if (timer) clearTimeout(timer);
      }
    },
    stop: async () => {
      if (child.exitCode !== null || child.signalCode !== null) return;
      child.kill("SIGKILL");
      await Promise.race([
        exit,
        new Promise<void>((resolve) => {
          const timer = setTimeout(resolve, 5_000);
          timer.unref();
        })
      ]);
    }
  };
}
