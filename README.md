# 绿茵统帅 · PitchCommand（真实足球经理 PWA）

基于真实职业足球世界构建的移动端优先 PWA 足球经理模拟系统。

## 架构概览

采用模块化单体 Monorepo（npm workspaces）：

- `packages/shared`：纯 TypeScript 独立领域模型、1–20 球员能力建模（含版本与置信度溯源）、双阶段战术有效性评估，以及**独立于 React 的 22 人规则驱动 2D 比赛模拟引擎**（固定 `0.1s` 步长、`1600×1000` 逻辑球场、环境 xG 模型、固定种子可复现）。
- `apps/server`：Node.js + TypeScript + Fastify + WebSocket + PostgreSQL 16 + Prisma ORM。负责权威比赛模拟、幂等赛果结算、多存档隔离、JWT 认证、双真实足球数据 Provider（`football-data.org` / `API-Football`）及本地开发快照。
- `apps/web`：React 19 + TypeScript + Vite + Tailwind CSS v4 + React Router v7 + TanStack Query + Zustand + High-DPI Canvas 2D 渲染器 + `vite-plugin-pwa`。

## 快速启动

1. **启动 PostgreSQL 16**
   ```bash
   docker compose up -d postgres
   ```
2. **配置环境变量**
   复制 `.env.example` 为 `.env` 与 `apps/server/.env`，按需填入 `FOOTBALL_DATA_ORG_KEY` 或 `API_FOOTBALL_KEY`。
3. **执行数据库迁移与真实数据同步**
   ```bash
   npm run db:migrate
   npm run db:sync
   ```
4. **启动前后端开发服务**
   ```bash
   npm run dev
   ```
   - 桌面端访问：`http://localhost:5173`
   - 同一 Wi-Fi 下手机真机访问：`http://<电脑局域网IP>:5173`（支持 iPhone Safari / PWA 独立模式与 Android Chrome）

## 当前已交付阶段（阶段 0 ～ 阶段 3）

- **阶段 0**：Monorepo 架构、PostgreSQL 三层隔离 Schema 与迁移、JWT 认证、多存档独立克隆、`football-data.org` + `API-Football` 双真实 Provider 适配层与英超 20 队 / 440 球员 / 380 赛程导入。
- **阶段 1**：强制移动端优先 PWA 壳层（Safe Area、`>=44px` 触控目标、深浅主题、离线保护）、6 大核心导航模块（主页、球队、战术、招募、训练、俱乐部）、赛程中心、英超积分榜与球员详情档案。
- **阶段 2**：双阶段战术编辑器（控球/无球独立阵型与站位、5 套经典阵型模板、22 种球员角色与职责、个人指令、球队指令滑块、战术复杂度与阵容执行有效性评估、跨页面未保存草稿保护）。
- **阶段 3**：服务端权威 22 人 2D 比赛引擎、WebSocket 实时帧流、High-DPI Canvas 2D 插值渲染器、暂停/多倍速/临场战术微调/临场换人、幂等比赛结算与全轮次 AI 比赛同步推进。

## 下一阶段依赖（阶段 4 ～ 阶段 7）

- **阶段 4**：完整 38 轮赛季结束结算、射手榜/助攻榜/评分榜、停赛与新赛季初始化。
- **阶段 5**：转会报价/谈判、合同续约、球探任务、训练成长与伤病恢复、青训晋升。
- **阶段 6**：AI 俱乐部自主交易/换帅、结构化数据驱动的新闻/赛后分析/助教建议。
- **阶段 7**：多赛季退役与新生代生成、存档快照备份与真机 PWA 深度打磨。
