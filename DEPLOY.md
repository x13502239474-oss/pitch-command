# 绿茵统帅 · PitchCommand 线上部署指南（国内手机直连）

本项目包含 **React PWA 前端 + Node.js/WebSocket 比赛权威服务端 + PostgreSQL 16 数据库**，因此不能仅托管在静态 GitHub Pages 上，已内置**前后端一体化 Docker 镜像**，一个容器同时提供 PWA 网页、REST API 与 WebSocket 2D 实时比赛流。

---

## 方案 A（推荐）：国内 / 香港云服务器一键部署（国内手机直连最稳、延迟最低）

适用于阿里云、腾讯云、华为云轻量应用服务器（香港节点免备案，国内直连流畅）。

1. 登录服务器并安装 Docker 与 Docker Compose。
2. 拉取仓库并配置 `.env`：
   ```bash
   git clone https://github.com/x13502239474-oss/pitch-command.git
   cd pitch-command
   cp .env.example .env
   # 编辑 .env，填入强密码 JWT_SECRET 与 FOOTBALL_DATA_ORG_KEY
   ```
3. 一键构建并启动 PostgreSQL + 一体化服务（默认监听 80 端口）：
   ```bash
   docker compose -f docker-compose.prod.yml up -d --build
   ```
4. 首次初始化同步英超 20 队真实数据：
   ```bash
   docker compose -f docker-compose.prod.yml exec app node -e "fetch('http://127.0.0.1:4000/api/real/sync', {method:'POST', headers:{'content-type':'application/json'}, body: JSON.stringify({providerCode:'football-data'})}).then(r=>r.text()).then(console.log)"
   ```
5. 建议绑定独立域名并配合 Caddy / Nginx 开启 HTTPS，iPhone Safari 即可完整安装为独立 PWA App。

---

## 方案 B：零成本云端 PaaS（Render Blueprint 一键托管）

1. 打开 `https://dashboard.render.com/`，选择 **New → Blueprint**。
2. 连接 GitHub 仓库 `x13502239474-oss/pitch-command`（项目根目录已内置 `render.yaml`）。
3. 在环境变量中填入 `FOOTBALL_DATA_ORG_KEY`，等待构建完成即可获得 HTTPS 域名。
4. 部署完成后调用一次 `POST https://<你的域名>/api/real/sync` 即可导入英超 20 队 Live 真实数据。
