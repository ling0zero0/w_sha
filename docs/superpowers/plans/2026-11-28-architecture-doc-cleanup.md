# Architecture Doc Cleanup Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 归档过期架构与升级记录，修正现行架构/协作文档中的事实错误，让当前有效规范可发现且链接完整。

**Architecture:** 纯文档整理。历史记录移到 `docs/archive/`，新增一份索引和一份相对链接校验脚本；`docs/architecture.md` 对齐当前事件协议和 SQLite 连接拓扑；运行时代码不变。

**Tech Stack:** Markdown, Node.js 内置 `node:fs` / `node:path`。

**Spec:** `docs/superpowers/specs/2026-11-28-architecture-doc-cleanup-design.md`

## Global Constraints

- 不改 `apps/`、`packages/` 下的任何运行时代码。
- 保留当前工作区已有的未提交改动；禁止 `reset`、`checkout` 或 `git add -A`。
- `docs/release-acceptance.md` 是 `scripts/verify-repository.cjs` 的必需路径，不得移动或删除。
- `docs/screenshots/*` 全部仍被 README、设计系统或截图测试引用，不得删除。
- Node.js 引擎要求精确写作 `>=22.13.0`。
- 提交信息使用 Conventional Commit 风格。
- 每批只 `git add` 本任务列出的文件。

## Review Focus

- 历史文档移动后仍有指向旧路径的相对链接 —— `scripts/verify-doc-links.cjs` 必须扫过 `README.md` 与 `docs/**/*.md` 并全部通过。
- `docs/release-acceptance.md` 被 `verify:repo` 强制要求 —— `corepack pnpm check:all` 必须通过。
- `docs/architecture.md` 的事件表与真实协议漂移 —— 事件名必须逐字取自 `packages/shared/src/events.ts`。
- `AGENTS.md` 仍声称没有 formatter/linter —— 必须改为 Biome 增量覆盖的准确描述。
- 误提交大量既有未提交改动 —— 每个提交步骤只能显式 `git add` 本任务文件，并在提交前运行 `git diff --cached --name-only` 核对。

---

### Task 1: 归档历史文档并建立索引

**Files:**
- Create: `docs/archive/` directory
- Create: `docs/releases/` directory
- Create: `docs/upgrade-history.md`
- Move: `docs/optimization-plan.md` → `docs/archive/optimization-plan.md`
- Move: `docs/platform-experience-upgrade.md` → `docs/archive/platform-experience-upgrade.md`
- Move: `docs/visual-upgrade.md` → `docs/archive/visual-upgrade.md`
- Move: `docs/session-recovery-upgrade.md` → `docs/archive/session-recovery-upgrade.md`
- Move: `docs/multi-model-ai-roadmap.md` → `docs/archive/multi-model-ai-roadmap.md`
- Move: `docs/upgrade-validation.txt` → `docs/archive/upgrade-validation.txt`
- Move: `release-notes-0.2.0.md` → `docs/releases/release-notes-0.2.0.md`

**Interfaces:**
- Consumes: existing archived document contents.
- Produces: stable archive paths that later tasks link to.

- [ ] **Step 1: Create archive directories and move files**

Use `mkdir -p docs/archive docs/releases`, then `git mv` each tracked file listed above. Do not use filesystem `mv` for tracked files.

- [ ] **Step 2: Write `docs/upgrade-history.md`**

Write a Chinese index with one table. Columns: `文档`, `日期/阶段`, `主题`, `当前结论`. Rows:

- `optimization-plan.md` / `2026-11-12，阶段 0-7A` / 发布级优化计划 / 自动化发布验收完成，阶段 7B 真实设备验收仍待执行。
- `platform-experience-upgrade.md` / `2026-11-12` / 多平台稳定性与体验 / 动效、触控、减少动画、原子提交与依赖升级已记录；实机性能未测。
- `visual-upgrade.md` / `2026-11-13` / 月夜哥特视觉层 / 视觉规范后续已收敛到 `docs/design-system.md`。
- `session-recovery-upgrade.md` / `2026-11-23` / 对局恢复与开局体验 / 原子提交、快速补位、隐私遮挡、AI 预算恢复与故障测试已记录。
- `multi-model-ai-roadmap.md` / `历史设计参考` / 多模型 AI 平台 / 当前仅 OpenAI-compatible 已实现；外部模型扩展须重新评估。
- `upgrade-validation.txt` / `2026-11-12` / 原始验证日志 / 仅作历史证据，结论以上方摘要为准。

Every row links to its archived file. Add a note that these are historical records, not the active roadmap, and point the active plan to `docs/superpowers/plans/2026-11-28-project-roadmap.md`.

- [ ] **Step 3: Stage and commit**

```bash
git add docs/archive docs/releases docs/upgrade-history.md
git diff --cached --name-only
git commit -m "docs: archive historical upgrade records"
```

Expected staged list contains only the 9 moved files and `docs/upgrade-history.md`.

---

### Task 2: Add relative Markdown link verification

**Files:**
- Create: `scripts/verify-doc-links.cjs`

**Interfaces:**
- Consumes: Markdown files in repository root and `docs/`.
- Produces: process exit code `0` when every local Markdown link target exists; nonzero with the broken `file:line:target` list otherwise.

- [ ] **Step 1: Write the verifier**

Create a CommonJS script that:

1. Collects `README.md` plus every `docs/**/*.md` file recursively.
2. Matches Markdown inline links with `/\[[^\]]*\]\(([^)\s]+)\)/g`.
3. Skips targets starting with `http://`, `https://`, `mailto:`, or `#`.
4. Strips trailing `#anchor` and `?query` from the target.
5. Resolves the remaining path relative to the containing Markdown file.
6. Collects missing targets as `` `${file}:${lineNumber}:${target}` ``.
7. Prints `Documentation links verified (N files checked).` on success, or `ERROR: broken documentation links:\n...` and calls `process.exit(1)` on failure.

Do not add this script to `package.json`; it is a manual verification tool for this cleanup.

- [ ] **Step 2: Run it before fixing links**

Run: `node scripts/verify-doc-links.cjs`

Expected: FAIL, listing links that still point to pre-archive paths such as `docs/session-recovery-upgrade.md`.

- [ ] **Step 3: Stage and commit the verifier**

```bash
git add scripts/verify-doc-links.cjs
git commit -m "chore: add markdown link verification"
```

---

### Task 3: Update all links affected by the move

**Files:**
- Modify: `README.md`
- Modify: `docs/roadmap.md`
- Modify: `docs/release-acceptance.md`
- Modify: `docs/superpowers/plans/2026-11-28-project-roadmap.md`
- Modify: archived files in `docs/archive/`

**Interfaces:**
- Consumes: archive paths from Task 1.
- Produces: no broken local Markdown links.

- [ ] **Step 1: Update `README.md`**

In the “更详细的说明见” list, add:

```markdown
- 升级历史索引：`docs/upgrade-history.md`
- v0.2.0 发布说明：`docs/releases/release-notes-0.2.0.md`
```

Keep existing product/rules/architecture/roadmap links unchanged.

- [ ] **Step 2: Update `docs/roadmap.md`**

In the opening note after the active-plan link, add a sentence that completed phase reports are archived in `docs/upgrade-history.md`. Do not change the stage narrative.

- [ ] **Step 3: Update `docs/release-acceptance.md`**

Replace the relative link target `session-recovery-upgrade.md` with `archive/session-recovery-upgrade.md`. Keep the link text unchanged.

- [ ] **Step 4: Update the active plan**

In `docs/superpowers/plans/2026-11-28-project-roadmap.md`, replace the `Spec` item `docs/session-recovery-upgrade.md` with `docs/archive/session-recovery-upgrade.md`.

- [ ] **Step 5: Update links inside archived files**

- `docs/archive/optimization-plan.md`: `release-acceptance.md` → `../release-acceptance.md`; links to `platform-experience-upgrade.md` and `session-recovery-upgrade.md` stay in the same directory.
- `docs/archive/platform-experience-upgrade.md`: `release-acceptance.md` → `../release-acceptance.md`; links to `optimization-plan.md`, `visual-upgrade.md`, `session-recovery-upgrade.md`, `upgrade-validation.txt` stay in the same directory.
- `docs/archive/visual-upgrade.md`: `design-system.md` → `../design-system.md`.
- `docs/archive/session-recovery-upgrade.md`: `release-acceptance.md` → `../release-acceptance.md`.

- [ ] **Step 6: Run the verifier**

Run: `node scripts/verify-doc-links.cjs`

Expected: PASS with `Documentation links verified` and no broken links.

- [ ] **Step 7: Stage and commit**

```bash
git add README.md docs/roadmap.md docs/release-acceptance.md docs/superpowers/plans/2026-11-28-project-roadmap.md docs/archive
git diff --cached --name-only
git commit -m "docs: repair links after archiving reports"
```

---

### Task 4: Correct contributor guidance

**Files:**
- Modify: `AGENTS.md:18`, `AGENTS.md:31`

**Interfaces:**
- Consumes: `package.json` scripts and `biome.json`.
- Produces: guidance consistent with the repository.

- [ ] **Step 1: Update Node requirement**

Change `Node.js 22 or newer` to `Node.js 22.13.0 or newer`.

- [ ] **Step 2: Update formatter/linter statement**

Replace the sentence claiming no formatter/linter with:

```markdown
Biome is configured for incremental lint/format checks on selected files via `corepack pnpm quality`; a full-repository format migration is intentionally out of scope.
```

- [ ] **Step 3: Stage and commit**

```bash
git add AGENTS.md
git commit -m "docs: align contributor guide with toolchain"
```

---

### Task 5: Align architecture documentation with current code

**Files:**
- Modify: `docs/architecture.md`

**Interfaces:**
- Consumes: `packages/shared/src/events.ts`, `apps/server/src/index.ts`.
- Produces: architecture doc that does not describe superseded MVP/event behavior.

- [ ] **Step 1: Remove MVP-era product status**

Change the title from `# 局域网狼人杀 MVP 技术架构` to `# 局域网狼人杀技术架构`.

Replace the two target-platform bullets:

```markdown
- 初期通过开发命令启动。
- MVP 完成后打包为 Windows 可执行程序，最终用户不需要安装 Node.js。
```

with:

```markdown
- 开发期通过 `corepack pnpm dev` 同时启动服务端与 Vite 客户端。
- 发布期提供 Windows 安装版和便携版，最终用户不需要安装 Node.js。
```

- [ ] **Step 2: Document current SQLite connection topology**

After the paragraph beginning `生产入口为快照、聊天和操作账本共享一个 SQLite 连接`, add a paragraph stating:

```markdown
当前入口由 `apps/server/src/index.ts` 创建一个 `gameDatabase`，供 `SnapshotStore`、`ChatStore` 和 `ActionLedger` 共享；AI 配置、AI 审计和预算存储仍按数据库路径分别打开自己的连接。统一这些连接属于后续重构候选，需要独立迁移与故障测试。
```

- [ ] **Step 3: Replace the stale event list**

Replace section 9's two `text` code blocks with these exact client/server event names from `packages/shared/src/events.ts`.

Client-to-server:

```text
system:ping
player:join
player:reconnect
player:request-takeover
host:refresh-join
host:add-bot
host:fill-bots
host:move-player
host:remove-player
host:depart-player
host:correct-player-life
host:resolve-takeover
host:update-role-configuration
host:update-chat-mode
host:start-game
player:confirm-role
wolf:select-target
wolf:confirm-vote
wolf:send-message
chat:send
chat:history
seer:inspect
witch:submit-action
guard:protect
hunter:shoot
host:continue-from-dawn
host:continue-from-exile
host:play-again
host:return-to-lobby
player:finish-speaking
day:select-vote
day:confirm-vote
host:pause-phase
host:resume-phase
host:adjust-phase-time
host:force-end-phase
host:skip-night-phase
host:skip-day-phase
```

Server-to-client:

```text
system:ready
system:pong
host:state
player:state
game:public-state
chat:message
player:removed
player:departed
player:session-replaced
player:takeover-approved
player:takeover-rejected
```

Replace the following sentence with:

```markdown
唯一事件契约保存在 `packages/shared/src/events.ts`，载荷由 Zod Schema 约束；不得在该文件之外新增同义事件名。
```

- [ ] **Step 4: Add related-spec links**

At the end of the document, add:

```markdown
## 15. 相关规范

- 设计系统：`docs/design-system.md`
- 实机发布验收表：`docs/release-acceptance.md`
- 持续推进路线图：`docs/superpowers/plans/2026-11-28-project-roadmap.md`
- 升级历史索引：`docs/upgrade-history.md`
```

- [ ] **Step 5: Verify event names mechanically**

Run:

```bash
diff <(sed -n '/^```text$/,/^```$/p' docs/architecture.md | sed '1d;$d' | sort -u) <(sed -n 's/^  "\([^"]*\)":.*/\1/p' packages/shared/src/events.ts | sort -u) || true
```

Expected: the architecture document's event names are exactly the event keys in `packages/shared/src/events.ts`; no `room:create`, `game:start`, `game:submit-action`, `game:phase-changed`, `game:action-result`, `game:error`, or `player:connection-changed` remains.

- [ ] **Step 6: Stage and commit**

```bash
git add docs/architecture.md
git commit -m "docs: align architecture with current protocol"
```

---

### Task 6: Final verification

**Files:** none beyond those already changed.

**Interfaces:**
- Consumes: all previous task outputs.
- Produces: verified repository state.

- [ ] **Step 1: Check whitespace**

Run: `git diff --check`

Expected: no output.

- [ ] **Step 2: Verify documentation links**

Run: `node scripts/verify-doc-links.cjs`

Expected: PASS.

- [ ] **Step 3: Run full project checks**

Run: `corepack pnpm check:all`

Expected: all type checks, Vitest suites, builds and Chromium E2E pass.

- [ ] **Step 4: Confirm no generated files were committed**

Run:

```bash
git log --name-only --pretty=format: -6 | sort -u | rg '(^|/)(node_modules|dist|coverage|playwright-report|test-results|release|\.runtime)(/|$)' || true
```

Expected: no matching paths.

- [ ] **Step 5: Confirm staged working tree scope**

Run: `git status --short`

Expected: only the pre-existing user changes plus the commits made by this plan; no accidental mass staging of unrelated files.
