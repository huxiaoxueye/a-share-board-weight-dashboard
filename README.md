# A股板块权重看板

腾讯财经概念板块涨幅前 10 板块 × 各板块涨幅前 10 只个股，按权重得分排序的实时看板。

## 规则

- 板块分：第 1 名 2.0，逐名递减 0.1，第 10 名 1.1
- 次数得分：个股在 10 个板块的「涨幅前 10」名单中每出现一次计 1 分
- 板块得分：个股出现的每一个板块的板块分累加
- 权重得分 = 次数得分 + 板块得分
- 并列排序：权重得分 → 出现板块数 → 最靠前板块名次 → 个股涨幅 → 代码
- 股票池：剔除 ST / \*ST 与停牌；板块成分不足 10 只时如实显示

## 更新节奏

| 时段 | 频率 |
| --- | --- |
| 交易日 09:15–09:25 | 每 60 秒 |
| 交易日 09:30–11:30、13:00–15:00 | 每 300 秒（对齐 5 分钟整点） |
| 午休、收盘后、非交易日 | 不抓取，展示最近快照 |

交易日由 `server/calendar.json` 判定，交易时段另用上证指数快照日期兜底校验。

## 本地运行

```bash
npm install
npm --prefix web install
npm --prefix web run build
npm test          # 单元测试
npm run once      # 单轮采集，打印结果
npm start         # 启动服务 http://localhost:3000
```

开发时前端可单独运行：`npm --prefix web run dev`（5173 端口，已代理 /api 到 3000）。

## 接口

- `GET /api/snapshot`：完整快照（板块、成分股、权重榜单、时段、下次更新时间、滞后原因）
- `GET /api/health`：服务状态、连续失败次数、当前数据源

## 配置

集中在 `server/config.js`：

- `board.type`：板块口径，`gn` 概念 / `hy` 行业一级 / `hy2` 行业二级
- `board.scores`：板块分表
- `board.blacklist`：板块名称黑名单，如 `['昨日首板']`
- `filter.excludeST` / `filter.excludeSuspended`：筛选开关
- `schedule`：各时段起止与更新间隔

交易日历在 `server/calendar.json`，每年更新一次。2027 年数据依据国务院放假安排推导，交易所公告后需核对。

## 部署

### systemd + Nginx

```bash
sudo mkdir -p /opt/board-dashboard
sudo cp -r . /opt/board-dashboard
cd /opt/board-dashboard
npm ci --omit=dev
npm --prefix web ci && npm --prefix web run build
sudo cp deploy/board-dashboard.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now board-dashboard
sudo cp deploy/nginx.conf /etc/nginx/conf.d/board-dashboard.conf
sudo nginx -t && sudo systemctl reload nginx
```

### Docker

```bash
npm --prefix web run build     # 先产出 web/dist
docker compose -f deploy/docker-compose.yml up -d --build
```

## 目录

```
server/          后端：适配器、计分、调度、存储、API
web/             前端：Vue 3 + Vite + Tailwind
standalone/      独立版单文件页面（模板 + 抓取/构建脚本，成品本地构建）
tests/           单元测试
verify/          页面验证脚本（puppeteer-core，需自行 npm install）
deploy/          nginx / systemd / docker
data/            快照与每日归档（运行时生成，不入库）
```

## 说明

数据源为腾讯财经公开接口，非官方接口，无 SLA；数据为 Level-1 快照，可能有秒级延迟。数据仅供参考，不构成投资建议。
