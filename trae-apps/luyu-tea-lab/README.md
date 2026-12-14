# 陆羽·茶境 · TRAE 托管项目

应用内容 v4.6，包版本 0.4.6。保留原 `tea-simulator` 的登录、Global 入口、对话面板与龙井文献对照。云端版本号以实际发布记录为准。

## 本地复验

使用 Node.js 20 及以上。在项目根目录执行。使用锁文件安装，先构建再运行结构检查和测试。

```powershell
npm ci
npm run build
npm run check
npm test
```

`dist/index.html` 可直接用桌面浏览器打开，依赖已内联。文件方式仅练习，不会调用 TRAE、保存到云端或返回 AI 回复。已安装 Chrome 时可进一步运行以下无监听端口的浏览器测试。使用 Chromium 或 Edge 时将环境变量 `CHROME_BIN` 设为实际浏览器程序路径。测试会操作完整画布，软件渲染可能较慢。

```powershell
npm run test:web
$env:FULL_HOST = '1'
npm run test:host
```

- `test:web` 使用浏览器路由拦截，将请求交给真实 Kit HTTP 处理器。测试身份和托管库为进程内夹具。检查鼠标/空格投茶、注水、出汤、重复开笺、刷新、切换账号。设置 `CAPTURE_DIR` 可保存测试画面。
- `test:host` 将实际构建的 `dist/mcp-app.html` 放入测试父框架。握手、身份与存储为测试设施，MCP 工具通过 Kit 执行。设置 `FULL_HOST=1` 后还会用实际手势操作子页面。未连接线上 TRAE 或大模型。
- `npm test` 比较三茶三季参考值，并检查存储兼容、重复请求、冲突、HTTP 与 MCP 交叉读写。测试身份只在测试目录和自检脚本内使用。

## 代码入口和行为

| 位置 | 职责 |
|---|---|
| `web/index.html`、`web/scene-v46.js` | 三维场景、交互、声音、品茗笺、资源回收和 WebGL 错误提示 |
| `shared/brew-v46.js` | 三茶三季热力与风味仿真。有效出汤结束后生成一次不可变记录 |
| `web/main.ts`、`web/sync.ts` | 连接真实宿主或同源 Web，展示最近同步结果，同账号重试、冲突保护与会话切换 |
| `shared/tasting.ts`、`shared/schema.ts` | 记录结构与 V7 旧状态兼容。允许旧数据缺少最新品茗记录 |
| `server/main.ts` | 服务端按已认证主体隔离，沿用 `primary` 的 `chajing_read_state`、`chajing_write_state` 事务 |
| `shared/brew.ts` | 独立龙井文献教学对照，不参与三维茶席的六项评分 |
| `skills/tea-simulator/SKILL.md` | 指导 TRAE Agent 查询已同步记录、解释风味、提出一项调整 |

用户手动出汤后，宿主页面通过 `save_tasting` 写入，普通 Web 使用 `POST /api/tastings`。Agent 先读 `get_latest_tasting`，Web 读回走 `GET /api/tastings/latest`。页面可见的写工具不向模型展示。图形和操作只留在本页，云端保留最近的一泡与最多 32 个去重事件 ID。旧实验运行列表仍保留最多 20 条。

处于未登录状态或尚未确认账号时，不会把此前的出汤记录转存到后来登录的账号。已连接后断网时，当前待确认事件及最新待写事件暂存在本页，关闭页面前可在左下角重试。只有服务端确认才显示已同步。远端版本已变化时先读回，避免使用旧结果覆盖。刷新只恢复最近一泡的记录，器具位置和未出汤的过程不会恢复。

## 托管配置

代码对应 v4.6 的 TRAE V12。应用 ID 为本地占位值。托管前请在独立工作副本中填写目标应用的 ID 与图片引用，保留一键登录。数据库连接由平台在运行时提供，仓库不包含线上环境或数据。

服务端使用别名 `primary` 下的 `chajing_read_state(p_subject)` 与 `chajing_write_state(p_subject, p_prev_revision, p_state)`。写入时保留完整 JSON，对比修订号后再更新，存储字段约定见 [server/main.ts](server/main.ts) 与 [RPC 合约测试](tests/rpc-contract.test.mjs)。本项目没有附带原库的建库脚本。测试使用进程内存储，不需要访问线上数据库。
