# 架构文档清理设计（第一批）

## 意图

用户要求“开始进行优化升级”。根据上一轮盘点，先处理低风险、纯文档的架构资料清理，不触碰运行时代码。目标是让当前有效规范容易找到、历史记录可追溯但不再干扰阅读、架构文档与实际代码一致。

## 目标

- 把已完成的历史升级记录归档，保留一份简短索引。
- 清理无引用或根目录杂项文档。
- 更新 `AGENTS.md` 中与现实不符的工具链说明。
- 把 `docs/architecture.md` 的事件表和数据库拓扑对齐当前实现。
- 更新所有被移动文件的链接。

## 非目标

- 不改任何 `apps/`、`packages/` 运行时代码。
- 不统一 SQLite 多连接、不合并预算层、不拆分高复杂度组件；这些属于后续重构，需单独测试和评审。
- 不删除 `docs/release-acceptance.md`、`docs/screenshots/*`、`docs/superpowers/plans/*` 等仍被规范或校验脚本依赖的文件。

## 约束

- `scripts/verify-repository.cjs` 强制要求 `docs/release-acceptance.md` 存在。
- `docs/release-acceptance.md`、`docs/roadmap.md`、`docs/superpowers/plans/...` 中存在对历史文档的链接，移动后必须同步修改。
- 当前工作区已有大量未提交的功能改动；不得使用 `reset`、`checkout` 或宽泛清理命令。
- 文档改动仍需通过 `corepack pnpm check:all` 中的仓库校验。

## 方案取舍

1. **只删旧文档**：最快，但会丢失升级决策背景，并破坏现有链接。放弃。
2. **全部原地保留，只加目录说明**：零风险，但根目录和 `docs/` 仍混乱，架构文档继续误导。放弃。
3. **归档历史 + 新建简短索引 + 更新现行文档（推荐）**：保留可追溯性，降低当前阅读噪音，并修正事实错误。采用本方案。

## 设计

### 文件移动

- 新建 `docs/archive/`，移入：
  - `docs/optimization-plan.md`
  - `docs/platform-experience-upgrade.md`
  - `docs/visual-upgrade.md`
  - `docs/session-recovery-upgrade.md`
  - `docs/multi-model-ai-roadmap.md`
  - `docs/upgrade-validation.txt`
- 新建 `docs/upgrade-history.md`，用一张表记录每份归档文档的日期、主题和结论，并链接到原文。
- `release-notes-0.2.0.md` 移到 `docs/releases/release-notes-0.2.0.md`。

### 链接更新

- `README.md`：增加发布说明入口；保留现行文档入口。
- `docs/roadmap.md`：历史升级链接改指向 `docs/upgrade-history.md`；明确活跃计划仍是 `docs/superpowers/plans/2026-11-28-project-roadmap.md`。
- `docs/superpowers/plans/2026-11-28-project-roadmap.md`：`Spec` 中的 `session-recovery-upgrade.md` 改为归档路径。
- 归档文档内部互相引用的链接改为归档目录内的相对路径。

### 现行文档更新

- `AGENTS.md`：修正 Node 要求为 `>=22.13.0`；修正“无 formatter/linter”为“Biome 仅覆盖增量文件，全量格式化尚未启用”。
- `docs/architecture.md`：
  - 标题去掉 MVP 口径；
  - “初期通过开发命令启动/MVP 后打包”改为当前已支持开发启动与 Windows 发布；
  - 第 9 节事件表改为引用 `packages/shared/src/events.ts` 的实际事件名；
  - 第 7 节补充当前数据库连接拓扑：游戏快照/聊天/动作账本共享 `gameDatabase`，AI 配置、审计和预算仍各自打开同一数据库路径，属于后续重构候选；
  - 增加“相关规范”链接指向 `docs/design-system.md`、`docs/release-acceptance.md` 和活跃路线图。

### 本地产物

- 不把生成目录纳入 Git 变更；如需释放本地空间，可单独删除 `.runtime/`、`.ruff_cache/`、`playwright-report/`、`test-results/`，并保留仍需引用的 `.runtime/upgrade-screenshots/player-role-hidden-320.jpg` 或先复制到 `docs/screenshots/`。

## 验证

- `git diff --check`
- `corepack pnpm check:all`
- 人工检查所有 Markdown 链接目标存在，且 `verify:repo` 仍通过。
