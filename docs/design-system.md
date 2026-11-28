# 设计系统：月夜铭文（Moonlit Inscription）

本文件是这个游戏 **唯一的前端视觉规范**。新增或修改任何样式前先读它；具体数值只在 `apps/web/src/styles/tokens.css` 定义，业务样式引用变量或使用工具类，由 `scripts/verify-design-tokens.cjs` 强制校验。

## 1. 定位与原则

游戏是朋友聚会的局域网狼人杀：一台 Windows 主机作为公共屏幕，其余人用手机浏览器。素材是月光下的中世纪村庄、哥特银藤卡背、烛火与月相。UI 要像**"从这副牌里长出来的"**，而不是一个后台管理页面。

1. **同源**：形状、色彩、纹样都从已有插画/卡背反推，不引入第二套风格，不套用通用组件库。
2. **离线自足**：不加载远程字体、CDN 或图标服务；所有资源在 `apps/web/public/assets/`。
3. **可用优先于华丽**：44px 触控目标、对比度、`prefers-reduced-motion`、私密身份即时卸载不可让步。
4. **约束可执行**：规范写在 token 和校验脚本里，而不是只写在文档里。

风格名 **月夜铭文**：深蓝夜幕、月银文字、烛金主操作、血珀危险、切角金属牌、衬线铭文。

## 2. 文件分工

| 文件 | 职责 | 允许写死数值 |
| --- | --- | --- |
| `styles/tokens.css` | **唯一真源**：色板、字体族、字号层级、形状、间距、层级、动效 | ✅ 只允许这里 |
| `styles/base.css` | 全局重置与焦点样式 | ❌ |
| `styles/host.css` / `player.css` / `ai.css` | 各端布局与结构 | ❌（遗留写法已记入基线） |
| `styles/motion.css` | 交互反馈与减少动画降级 | ❌ |
| `styles/visuals.css` | 主题覆盖、形状工具类、排版工具类、仪式动效 | ❌ |
| `styles/immersion.css` | 村庄主舞台、公共篇章、席位卡与玩家邀请函；最后引入 | ❌ |
| `styles/responsive.css` | 断点与安全区 | ❌ |

## 3. 字体

### v1（当前，零资产零授权风险）

| 用途 | 栈 | 说明 |
| --- | --- | --- |
| 展示/标题/铭牌 | `Georgia, "Songti SC", "STSong", "Noto Serif CJK SC", "Source Han Serif SC", "SimSun", serif` | 西文 Georgia，中文依次回退到宋体系；Windows 落到 SimSun |
| 正文/控件 | `"Segoe UI", "PingFang SC", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif` | 系统无衬线，保证小字可读 |
| 数字（房间号、倒计时、编号） | `Georgia, "Times New Roman", serif` + `font-variant-numeric: tabular-nums` | 等宽数字避免倒计时跳动 |
| 代码/密钥 | `Consolas, "Courier New", monospace` | 仅 AI 密钥等场景 |

**识别度来自排版规则而非字体文件**：展示字用 `0.02em–0.2em` 字距、眉标用 `0.18em` 大写小字、数字用等宽、标题与正文严格分族。禁止用系统 UI 字体做标题，禁止 `font-family` 裸栈出现在非 token 文件。

### v2（待决策，需用户确认）

自带**子集化**衬线字体 woff2（Noto Serif SC / Source Han Serif SC，OFL 授权），只保留 UI 实际用到的汉字与西文，约 30–80KB，放 `public/assets/fonts/`，`@font-face` + `font-display: swap`。收益是 Windows / iOS / Android 上标题完全一致；代价是新增二进制资产、授权声明与打包体积。未经确认不实施。

## 4. 字号层级

业务样式 **禁止裸写 `font-size`**，用 `.type-*` 工具类或 `var(--type-<level>-*)`。

| 级别 | 工具类 | 字号 | 行高 | 字重 | 字距 | 用途 |
| --- | --- | --- | --- | --- | --- | --- |
| display | `.type-display` | `clamp(36px, 4.2vw, 58px)` | 1.05 | 700 | 0.02em | 大厅主标题 |
| title | `.type-title` | `clamp(30px, 3vw, 44px)` | 1.12 | 700 | 0.04em | 页面标题 |
| role | `.type-role` | `clamp(48px, 14vw, 78px)` | 1 | 800 | 0.12em | 身份名 |
| section | `.type-section` | 20px | 1.3 | 700 | 0.08em | 区块标题 |
| body | `.type-body` | 15px | 1.65 | 400 | 0 | 正文 |
| label | `.type-label` | 13px | 1.4 | 700 | 0.06em | 字段/按钮文字 |
| caption | `.type-caption` | 11px | 1.4 | 800 | 0.18em | 眉标、辅助说明 |
| number | `.type-number` | `clamp(28px, 3vw, 43px)` | 1 | 700 | 0.06em | 房间号、倒计时 |
| plate | `.type-plate` | `clamp(15px, 4.6vw, 20px)` | 1.2 | 700 | 0.2em | 卡牌铭牌 |

规则：同一屏最多出现 3 个级别；`caption` 只做眉标/脚注，不承载正文；`role`/`number` 不换行；移动端不缩小到 12px 以下。

## 5. 形状系统

| token | 值 | 用途 |
| --- | --- | --- |
| `--shape-cut` | 10px | 切角尺寸 |
| `--shape-panel-radius` | 3px | 面板外框 |
| `--shape-card-radius` | 7px | 身份卡、卡面 |
| `--shape-control-radius` | 2px | 按钮、输入框 |
| `--shape-pill-radius` | 999px | 状态圆点 |

- **面板**：`--edge-silver` 外边 + `--edge-inner` 内描边 + 顶部内高光 + `--elevation-1`；四角用纯 CSS 多重渐变画 L 形包角（上两角烛金、下两角月银），呼应卡背金属件。不新增图片。
- **切角**：`.shape-chamfer` 用 `clip-path: polygon(...)`。注意 `clip-path` 会裁掉外部 `box-shadow`，需要外层 wrapper 用 `filter: drop-shadow()`；有焦点轮廓的交互控件不要加切角。
- **控件**：2px 微圆角 + 内高光（按钮）/ 内凹（输入框），保留 44px 触控与既有 hover 反馈。
- **身份卡**：复用 `card-back-640.webp` 做卡框纹理，银边、内外阴影、烛金铭牌，正反面共用同一套框。

禁止：把所有元素统一改成大圆角（会变成 SaaS/App 风）、用纯色块 + 1px 边框做所有容器。

## 6. 色彩

业务样式引用**语义层**，不直接引用世界色：

- 文字：`--text-primary`（月白）、`--text-secondary`（月银灰）、`--text-on-paper`
- 表面：`--surface-night`、`--surface-paper`
- 描边：`--edge-silver`、`--edge-inner`、`--edge-gold`
- 强调：`--accent`（烛金）、`--danger`（血珀）；语义色只表达状态，不表达阵营装饰

世界色 `--night-*`、`--moon-*`、`--silver-*`、`--candle-*`、`--blood-*` 只在 tokens.css 与视觉层内部使用。

昼夜差异靠**色温**切换：夜晚深蓝夜幕，白天暖化月光纸，身份屏最深；不是换两套组件。

### 阶段场景：游戏的世界底色

UI 的"底色"不是色值，而是**画面里那座村庄**。素材是同一座广场/钟楼/水井在月夜、深夜、破晓、白天与两种结局下的不同光线（`apps/web/public/assets/scenes/`，由 `scripts/optimize-scene-assets.py` 从 `incoming-assets/` 生成 640/1280 两档 WebP）。生产代码只引用 `/assets/scenes/`，不引用 `incoming-assets/`。

| 阶段 | 场景 | 画面 |
| --- | --- | --- |
| `lobby` | `waiting-hall` | 蓝月夜、暖窗灯 |
| `role-reveal` / `first-night` | `deep-night` | 乌云遮月、村庄沉入黑暗 |
| `dawn` | `dawn-village` | 冷蓝破晓 |
| `last-words` / `day-speech` / `day-vote` / `exile-result` | `day-square` | 晴日广场 |
| `game-over` 好人胜 / 狼人胜 / 终止 / 平局 | `good-victory` / `wolf-victory` / `deep-night` / `dawn-village` | 黎明解脱 / 永夜降临 |

- `apps/web/src/game/scene-map.ts` 是纯函数映射，`scene-map.test.ts` 覆盖所有阶段与结局。
- `apps/web/src/shared/useScene.ts` 把当前场景写到 `<html data-scene>`，CSS 用 `--scene-image` 消费；用根节点属性而非额外 DOM 层，避免层叠、命中与溢出问题。
- 主机 `.lobby-scene` 是固定的环境背景；`.lobby-heading` 是独立的村庄主舞台，通过 `--scene-panorama` 使用 1280px 场景，避免全页拉伸。背景每次场景变化重挂载并淡入（620ms），另有极轻的月光呼吸层。
- 玩家加入、候场与身份页使用月夜深色表面，白天保留暖纸色；`--scene-scrim` 保证画面上的文字对比度。主机和玩家共用 `SceneAtmosphere.tsx` 的公共篇章；当前篇章用 `aria-current="step"` 表达，不展示夜间角色顺序，也不把昼夜循环标为单向完成进度。
- 结算面板把当阶段的胜利图作为背景层，不再只是名单表格。
- 所有新增动画只改 `opacity`，由 `motion.css` 的 `prefers-reduced-motion` 规则统一禁用；玩家背景通过 `image-set` 按 DPR 选档，主机独立舞台使用本地 1280px 全景图，不采样大面积背景模糊。

## 7. 间距、层级、动效

- 间距：4px 基准，`--space-1` … `--space-8`（4/8/12/16/24/32px）。
- 层级：`--z-scene` 0、`--z-content` 1、`--z-veil` 2、`--z-overlay` 10；投影 `--elevation-1/2/3`。
- 动效：反馈 `--motion-quick` 140ms、入场 `--motion-enter` 240ms、仪式 `--motion-ritual` 620ms、光泽 `--motion-sheen` 720ms；曲线 `--motion-ease` / `--scene-ease`。`motion.css` 的 `prefers-reduced-motion` 用 `!important` 统一禁用，新增动画不得绕过。粗指针/窄屏不引入 `backdrop-filter`。

## 8. 约束机制（可执行）

1. `apps/web/src/styles/tokens.css` 是唯一允许写死 `font-size` / `font-family` / `border-radius` 字面量的文件。
2. `scripts/verify-design-tokens.cjs` 扫描其余 CSS，把遗留写法记在 `scripts/design-token-baseline.json` 中；**只允许减少、不允许新增**。新增违规会直接失败并打印具体位置。
3. 校验挂进 `corepack pnpm check`（因此 `check:all` 与 CI 的 `check` 步骤都会执行），也可单独运行 `corepack pnpm verify:design`。
4. `apps/web/src/styles/tokens.test.ts` 断言每个字号级别五项属性齐全、必需 token 存在、`tokens.css` 内所有 `var()` 引用都能解析。
5. 确实需要新增遗留例外时，必须评审后运行 `corepack pnpm verify:design:update` 重建基线，并在 PR 中说明理由。

### Do / Don't

- ✅ 新样式用 `.type-*` 或 `var(--type-*-size)`；新颜色用语义 token；新圆角用 `--shape-*`。
- ✅ 新面板加 `.ornate-panel` 风格（双层边 + 四角包角），需要异形再加 `.shape-chamfer`。
- ❌ 不要在业务 CSS 里写 `font-size: 13px`、`font-family: Georgia...`、`border-radius: 4px`、`#e3b85f`。
- ❌ 不要引入远程字体、UI 组件库、图标 CDN 或新的动画依赖。
- ❌ 不要为动效破坏 44px 触控、`reduced-motion` 降级、隐藏身份时图片真卸载。

## 9. 迁移与验收

- **已完成**：令牌单一真源、字号层级与工具类、形状系统、语义色、首屏面板包角与切角、卡牌铭牌排版、基线校验与单测；以及**按阶段切换的整屏村庄场景**（含胜负结局图）与月光呼吸层。
- **进行中**：`host.css` / `player.css` 里 52 条遗留裸写值按基线逐步迁移，每次迁移后基线数量应下降。
- **待办**：v2 自带子集字体（需决策）、毒药/解药道具图接入女巫面板、Web Audio 音效层、法官叙事文案、View Transitions 跨阶段共享元素。生成场景资源的 Python/Pillow 脚本仅供开发，不进入运行时。

验收命令：`corepack pnpm check:all`、`corepack pnpm quality`、`corepack pnpm verify:design`、`corepack pnpm screenshots:readme`。任何 UI 改动都要重生成 `docs/screenshots/` 并复核窄屏 320px 与 `reduced-motion`。

## 10. 村庄舞台与入席体验

- 主机先呈现村庄全景、阶段叙事、房间号和公共篇章，再展示扫码区与席位卡。身份配置移至入席区之后，可从主视觉中的“配置并开局”跳转并聚焦配置区域。
- 候场时收起尚不可用的阶段控制按钮，只保留简短状态。游戏开始后恢复暂停、时间调整与主机干预控件。非大厅阶段的席位区铺满可用宽度。
- 名册使用座位编号、昵称、在线状态和操作区组成的席位卡；死亡状态另用虚线边框表达。空大厅有独立候场文案，装饰性空座位不进入辅助技术朗读。
- 手机加入与候场使用月相徽记、本地村庄背景和烛金操作。白天仍保留暖纸色阅读表面，身份卡沿用原有隐私开关与减少动画降级。
- 公共篇章为“入席 / 身份 / 夜幕 / 议事 / 裁决 / 终章”。它只描述公开阶段，每次进入下一夜会重新高亮“夜幕”。不引用具体夜间角色、目标或私密行动结果。

视觉验收入口：

- [主机空大厅](screenshots/host-experience-upgrade.png)
- [主机已入席](screenshots/host-seats-immersion.png)
- [手机邀请函](screenshots/player-experience-upgrade.png)
- [手机候场](screenshots/player-waiting-immersion.png)
- [320px 手机入口](screenshots/player-entry-320.png)

验证包括篇章映射单元测试、真实浏览器邀请与入席截图、完整对局、320px 横向溢出与触控目标检查、键盘操作和减少动画检查。本轮为浏览器自动化验收，未进行真实手机局域网实测。
