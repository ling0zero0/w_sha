import type { DatabaseSync } from "node:sqlite";
import type { GameRuntime } from "./runtime.js";

interface PendingWrite {
  dirty: boolean;
  effects: Array<() => void>;
  rollbacks: Array<() => void>;
}

export class GameWrites {
  private pending: PendingWrite | null = null;

  constructor(
    private readonly database: DatabaseSync | undefined,
    private readonly runtime: GameRuntime,
    private readonly persist: () => void,
    private readonly reportError: (error: unknown) => void
  ) {}

  run<T>(work: () => T): T {
    if (this.pending) return work();
    const pending: PendingWrite = { dirty: false, effects: [], rollbacks: [] };
    if (this.database) pending.rollbacks.push(this.runtime.createRollbackPoint());
    this.database?.exec("BEGIN IMMEDIATE");
    this.pending = pending;
    let result: T;
    try {
      result = work();
      if (pending.dirty) this.persist();
      this.database?.exec("COMMIT");
    } catch (error) {
      try {
        this.database?.exec("ROLLBACK");
      } catch (rollbackError) {
        this.reportError(rollbackError);
      }
      for (const rollback of pending.rollbacks.reverse()) rollback();
      this.reportError(error);
      throw error;
    } finally {
      this.pending = null;
    }
    for (const effect of pending.effects) {
      try {
        effect();
      } catch (error) {
        this.reportError(error);
      }
    }
    return result;
  }

  save(): void {
    if (this.pending) this.pending.dirty = true;
    else this.persist();
  }

  afterCommit(effect: () => void): void {
    if (this.pending) this.pending.effects.push(effect);
    else effect();
  }

  onRollback(restore: () => void): void {
    this.pending?.rollbacks.push(restore);
  }
}
