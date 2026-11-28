# W_SHA 实机发布验收表

这份清单用于阶段 7 的最终验收。`corepack pnpm check:all`、Playwright 移动设备仿真和 `corepack pnpm verify:lan` 只能作为前置证据，不能替代真实 Windows、Android、iPhone 或微信浏览器测试。

## 0. 自动化前置证据（非实机验收）

- 日期：2026-08-01
- `corepack pnpm check:all`：通过；shared 35、server 223、web 34，Playwright 7/7。
- `corepack pnpm quality`：通过；生产依赖高危审计无已知漏洞，仓库契约检查通过。
- `corepack pnpm verify:lan`（默认固定端口 `35173`）：通过；LAN HTTP、Windows DPAPI 主密钥落盘、主机令牌禁止缓存、来源白名单、跨 Socket 生命周期重放、跨服务重启 action 重放、接管批准凭证、快照重启恢复共 13 项检查。
- `corepack pnpm verify:package:ui`：通过；使用本机 Chrome 验证便携发布包的桌面、Android 尺寸、iPhone 尺寸和微信 User-Agent 页面实际渲染，并确认移动页面无横向溢出。
- `corepack pnpm verify:release`：通过；确认版本化 ZIP 的必需入口、安装 EXE 的 Windows PE 头和最终 SHA256。
- 便携版 SHA256：`F154F7DC88C019790AA2867EDCC3EA11FE0A817DDA3CEB650030587E91634949`
- 安装包 SHA256：`986AB166B394E838A55CDFE5F72AE9F13A9D1D05C84D54E78140488CED4F3AB4`
- 当前 LAN 地址：`192.168.3.70`
- Windows 安装 smoke attempt：未完成；非管理员静默启动返回码 `2`，管理员 UAC 提示被取消，未创建临时安装目录或 `W_SHA 局域网狼人杀` 防火墙规则。

以上记录只证明本机自动化和生产便携版烟测，不代表真实设备验收通过。

2026-11-23 的生产构建已完成原页面恢复控制和原座位回连演练。[对局恢复升级验证记录](archive/session-recovery-upgrade.md)

## 1. 验收信息

- 验收日期：
- Windows 主机：
- Windows 版本：
- 主机 WLAN IPv4：
- 本次实测的安装包版本：
- 本次实测的安装包 SHA256：
- 路由器/局域网名称：

## 2. Windows 安装与防火墙

- [ ] 运行安装器烟测脚本（会自动以管理员权限安装并验证文件与防火墙规则）：

```powershell
corepack pnpm verify:installer
```

  脚本会选取 `release/` 中版本号最新的 `W_SHA-Setup-*.exe`，经 UAC 以管理员身份静默安装（`/VERYSILENT /SUPPRESSMSGBOXES /NORESTART`），等待结束后校验退出码，再确认安装目录（默认 `%ProgramFiles%\W_SHA`）包含 `node.exe`、`app/server/dist/index.js`、`app/public/index.html`，并检查 `W_SHA 局域网狼人杀` 防火墙规则仅放行 TCP/35173、仅限本地子网。UAC 弹窗需手动点击“是”，这是预期行为，脚本无法代点。

- [ ] 安装完成后能从开始菜单或桌面快捷方式启动。
- [ ] 安装目录包含 `node.exe`、`app/server/dist/index.js` 和 `app/public/index.html`。
- [ ] 服务监听 `TCP/35173`，主机页面自动打开。
- [ ] 安装后检查规则只允许本地子网访问：

```powershell
Get-NetFirewallRule -DisplayName "W_SHA 局域网狼人杀" |
  Get-NetFirewallPortFilter
Get-NetFirewallRule -DisplayName "W_SHA 局域网狼人杀" |
  Get-NetFirewallAddressFilter
```

- [ ] 规则覆盖当前网络配置，但没有把端口开放给任意远程地址。
- [ ] 卸载后服务进程停止，`W_SHA 局域网狼人杀` 防火墙规则被删除，游戏数据仍按产品说明保留。卸载冒烟可用 `corepack pnpm verify:installer --uninstall` 自动完成：以管理员运行卸载程序并复验防火墙规则已删除、安装目录下进程已退出。

## 3. 二维码与浏览器加入

| 客户端 | 扫码/打开链接 | 输入昵称加入 | 刷新后恢复 | 断网后重连 | 结果/备注 |
| --- | --- | --- | --- | --- | --- |
| Android Chrome | [ ] | [ ] | [ ] | [ ] | |
| iPhone Safari | [ ] | [ ] | [ ] | [ ] | |
| 微信浏览器 | [ ] | [ ] | [ ] | [ ] | |

验收时确认：

- [ ] 手机和主机处于同一允许设备互访的 WLAN。
- [ ] 二维码公布的是主机 LAN 地址，不是 `localhost` 或 `127.0.0.1`。
- [ ] 主机页面不泄露玩家身份或夜间秘密。
- [ ] 玩家页面只显示该玩家有权查看的信息。

## 4. 异常恢复

- [ ] 手机查看身份后锁屏 10 秒，解锁时只显示牌背，再次点击可查看原身份。
- [ ] 手机切到后台 30 秒后返回，页面恢复且不会重复加入。
- [ ] 手机短暂断开 WLAN 后恢复，玩家能在重连宽限期内回到原座位。
- [ ] 浏览器刷新后恢复原玩家会话。
- [ ] 玩家确认投票后重启主机服务，房主在原页面看见对局暂停，玩家回到原座位，投票数与重启前一致，房主点击“继续”成功推进。
- [ ] 重启过程中不会产生重复玩家或重复聊天消息。

## 5. 完整对局

- [ ] 从创建房间、扫码加入、身份确认开始。
- [ ] 完成至少一轮夜间行动、白天发言和投票。
- [ ] 正确公布胜负并显示对局记录。
- [ ] 返回大厅后玩家座位和新一局配置可正常使用。
- [ ] 记录一张主机公共屏幕和一张玩家页面截图（遮盖房间号、二维码 token 等敏感信息）。

## 6. 结论

- 通过项：
- 失败项：
- 是否需要修复：
- 复测日期：
- 验收人：
