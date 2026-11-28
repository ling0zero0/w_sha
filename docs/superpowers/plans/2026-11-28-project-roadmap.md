# 狼人杀项目持续推进路线图

> 面向 agentic workers：按阶段执行；每项工作先由主代理切出独立任务，再委派 DeepSeek 子代理或由主代理实现。禁止并行编辑同一文件集合。

**Goal:** 把现有局域网狼人杀从自动化可运行推进到真实聚会场景下可验证、易主持、可恢复、可维护。

**Architecture:** 保持 Windows 主机 + 手机浏览器 + 单房间局域网的产品边界。服务端继续作为对局权威状态源，shared 维护前后端协议，Web 负责主持与玩家体验；优先验证和收尾现有链路，再基于实际使用反馈增加玩法或做架构优化。

**Tech Stack:** Node.js 22.13+、pnpm workspace、TypeScript、React/Vite、Fastify、Socket.IO、Zod、SQLite、Vitest、Playwright。

**Spec:** `docs/roadmap.md`、`docs/product.md`、`docs/game-rules.md`、`docs/architecture.md`、`docs/release-acceptance.md`、`docs/archive/session-recovery-upgrade.md`。

## Global Constraints

- 产品目标是朋友聚会中的局域网对局，不默认扩展为在线服务。
- `docs/game-rules.md` 是玩法依据；规则歧义先确认，不由实现者自行发明。
- 身份、夜间行动及投票隐私由服务端授权视图保障，不能只靠前端隐藏。
- 每项行为变化补 Vitest 或 Playwright 覆盖，并保留现有跨版本数据迁移能力。
- 不引入云账号、多房间、语音或新运行时依赖，除非产品方向明确改变。
- 实机验收必须记录发行版本、SHA256、设备/浏览器及结果；浏览器仿真不能代替实机。
- 保留当前工作区已有的未提交改动；主代理和子代理不得使用 reset、checkout 或清理命令丢弃它们。

## Review Focus

- 重启或 SQLite 写入失败时，已确认的游戏动作、聊天和房间快照是否一致；由阶段 0 的故障注入和恢复测试覆盖。
- 玩家断线、切后台或接管后，是否能回到原席位且不能读取其他玩家秘密；由阶段 1 的真实手机流程与隐私回归覆盖。
- 暂停、超时、平票、同时死亡和再来一局边界是否符合书面规则；由阶段 2 的玩法场景矩阵覆盖。
- 320px 窄屏、横屏、软键盘与 reduced-motion 下，主要操作是否可见可达；由阶段 3 的 Playwright 视口和键盘检查覆盖。
- 真实低端设备及长局负载是否证明性能瓶颈；由阶段 4 的实测记录覆盖，测量前不进行猜测式重构。

---

## Intent And Product Boundary

核心用户是在同一现场聚会的一位主持人和多名手机玩家。项目已覆盖大厅、身份分配、夜间行动、白天讨论与投票、胜负结算、机器人补位、AI 管理、SQLite 恢复和 Windows 发布链。当前最大风险不是缺少更多功能，而是仍有真实设备和实际安装环境未验收。

目标是让主持人能快速开局和控制流程，让玩家能通过扫码稳定入局、准确完成自己的操作，并在断线或服务重启后恢复；主持人不接触身份秘密。暂不追求账号体系、云端联机、多房间或竞技化功能。

## Approaches

- **功能优先：** 立即增加新角色、模式或联网能力。可见功能增长快，但会扩大尚未实机验收的玩法与兼容面。
- **架构优先：** 先做更大规模重构。若没有真实负载数据，容易增加改动风险且无法证明用户体验变好。
- **发布优先（推荐）：** 先审查并验证当前工作区，再完成真实 Windows/手机发布验收；随后用实战反馈排定玩法、UI 和性能工作。该路线优先降低现有产品风险，且保留后续玩法扩展空间。

采用发布优先作为项目默认顺序。需要新增角色或改变规则时，先补充玩法设计并得到产品确认。

## Execution Plan

### Stage 0: Integrate Current Work

**Outcome:** 当前未提交的恢复、AI 预算、开局及 UI 改动经过独立审查和完整自动化门禁。

- [x] DeepSeek 分别审查服务端持久化/AI 预算与客户端/端到端风险，保持审查只读。
- [x] 主代理核对审查结论，只修复可复现且有证据的问题，不重写无关的用户改动。
- [x] 运行 `corepack pnpm check:all`、`corepack pnpm test:e2e:cross` 和 `corepack pnpm quality`。
- [x] 记录通过项、未解决项及仍需实机验证的边界。

#### Stage 0 Verification Record (2026-11-28)

- `corepack pnpm check:all` passed: type checks, 398 Vitest tests, production builds and 12 Chromium E2E tests.
- `corepack pnpm test:e2e:cross` passed: 36/36 Chromium, WebKit and Firefox tests.
- `corepack pnpm quality` passed: Biome lint/format checks, production dependency audit (no known high-severity vulnerabilities) and repository verification (277 tracked files).
- Vite logged WebSocket proxy `ECONNABORTED` errors as browser sessions closed; all affected E2E runs passed. No runner change was made without a failing test or reproducible user impact.
- Follow-up risks remain: starting a game clears server-side pending takeover requests while a browser may retain its pending session record; an in-flight AI provider response may finish after its game budget scope is cleared; and a failed durable budget settlement after a successful provider response leaves the reservation active and propagates an error. Add focused race/failure tests before changing these policies.
- Real Windows installation and Android/iPhone/WeChat on-device acceptance remain outstanding and are not represented by browser automation.

### Stage 1: Close Real-Device Release Gate

**Outcome:** 在目标家庭/聚会网络环境中证明发行包可安装、扫码可加入、主要浏览器可完成一局并正确恢复。

- [ ] 在 Windows 上验证安装、UAC、防火墙规则仅允许本地子网访问及卸载清理。
- [ ] 使用 Android Chrome、iPhone Safari 和微信内置浏览器，在另一台设备加入同一 WLAN 房间。
- [ ] 验证软键盘、横竖屏、锁屏/切后台、短暂断网、刷新和服务重启后的恢复。
- [ ] 至少完成一局从创建房间到结算、返回大厅和再开一局的实际对局。
- [ ] 将设备、系统、发行版本、SHA256、失败现象和截图填入 `docs/release-acceptance.md`。

### Stage 2: Lock Gameplay Rules And Coverage

**Outcome:** 书面规则与服务端实现、主持人流程和玩家提示一致，边界行为可回归。

- [ ] 建立角色/阶段/目标/超时/暂停/平票/死亡触发的场景矩阵。
- [ ] 对照 `docs/game-rules.md` 和现有 `apps/server/src/game/`、`apps/server/src/room/` 测试，补齐缺失的公开行为断言。
- [ ] 记录实战中主持人容易误操作或玩家不理解的流程，并优先修复可观测的阻塞。
- [ ] 只有在规则文档明确后才实现新角色、变体或改变胜负语义。

### Stage 3: Refine Host And Player UX

**Outcome:** 主持人能快速识别下一项操作和异常状态；玩家在手机上能单手完成主要行动并看懂当前阶段。

- [ ] 依据实机反馈逐阶段检查开局、夜间、白天、投票、结算和重开界面。
- [ ] 优先处理遮挡、误触、状态歧义、恢复提示和长文本溢出；保留身份遮蔽与公开屏幕安全边界。
- [ ] 对桌面主持端和窄屏玩家端分别做截图/键盘/触控验证，不以单张主屏截图作为验收。

### Stage 4: Measure Before Architecture Work

**Outcome:** 性能和复杂度工作由实际瓶颈驱动，并用对照数据证明收益。

- [ ] 在低端 Android 与 iPhone 记录长局渲染、聊天增长、玩家列表更新和主要操作延迟。
- [ ] 检查 SQLite 写入与恢复耗时、广播频率和服务端状态提交耗时。
- [ ] 仅对超过目标或造成可复现卡顿的热点设计局部优化，并为其补负载或回归测试。
- [ ] 暂不引入多房间、云端同步或大规模状态管理框架。

### Stage 5: Reassess Feature Expansion

**Outcome:** 新玩法与平台能力由聚会实测需求推动，而不是预先扩大产品边界。

- [ ] 汇总主持人/玩家反馈，比较新角色、玩法变体、观战/复盘等需求的频率与实现成本。
- [ ] 将外部 LLM 作为可选能力单独评估隐私、预算、网络失败和回退策略。
- [ ] 对新增方向单独写设计说明、验收标准和迁移方案，再启动实现。

## Delegation And Integration

- DeepSeek 子代理负责边界明确、能独立审查或实现的任务；主代理先确定接口、文件所有权和验收命令。
- 并行任务必须拥有不重叠的写入文件集合；涉及共享协议、状态迁移或 UI 跨层联动时由主代理串行集成。
- 所有子代理改动由主代理检查 diff、运行针对性测试并完成最终 `check:all`；不能以子代理报告替代验证。
- 真实硬件、安装 UAC 和现场玩法反馈由用户/现场验收者完成，子代理不得将模拟结果标成实机结果。

## Next Goal

Stage 0 的自动化审查与门禁已完成。下一步进入 Stage 1：由现场验收者验证 Windows 安装/防火墙和 Android、iPhone、微信浏览器上的完整局域网对局及恢复；自动化代理无法代替真实设备。随后优先为 Stage 0 记录的三项 AI 预算/接管竞态补充针对性失败与并发测试，再依据结果排定修复。
