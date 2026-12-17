# A股板块权重看板

同花顺概念板块涨幅前 10 板块 × 各板块涨幅前 10 只个股，按权重得分排序的实时看板。

## 数据源

同花顺金融数据服务（[Hithink-Tech-Org/Financial-API](https://github.com/Hithink-Tech-Org/Financial-API)），REST 接口 `https://fuyao.aicubes.cn`。

需要 API Key（在 <https://fuyao.aicubes.cn/admin/> 用同花顺 APP 扫码登录后签发），二选一：

- 环境变量 `HITHINK_FINANCE_API_KEY`（优先）
- 用户级凭据文件，内容一行 `HITHINK_FINANCE_API_KEY=<Key>`：
  - Windows：`%APPDATA%\hithink-finance\credentials.env`
  - macOS：`~/Library/Application Support/hithink-finance/credentials.env`
  - Linux：`${XDG_CONFIG_HOME:-~/.config}/hithink-finance/credentials.env`

Key 只在服务端读取，不要写进代码、仓库或前端页面。

## 规则

- 板块分：第 1 名 2.0，逐名递减 0.1，第 10 名 1.1
- 次数得分：个股在 10 个板块的「涨幅前 10」名单中每出现一次计 1 分
- 板块得分：个股出现的每一个板块的板块分累加
- 权重得分 = 次数得分 + 板块得分
- 并列排序：权重得分 → 出现板块数 → 最靠前板块名次 → 个股涨幅 → 代码
- 股票池：剔除 ST / \*ST 与停牌；板块成分不足 10 只时如实显示
- 板块口径：同花顺概念板块（`886xxx.TI`），与腾讯、申万、新浪的概念划分不是同一套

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
node standalone/gen-data.mjs   # 生成板块与成分股名单（需 API Key，约 1 分钟）
npm test                       # 单元测试
npm run once                   # 单轮采集，打印结果
npm start                      # 启动服务 http://localhost:3000
```

开发时前端可单独运行：`npm --prefix web run dev`（5173 端口，已代理 /api 到 3000）。

## 接口

- `GET /api/snapshot`：完整快照（板块、成分股、权重榜单、时段、下次更新时间、滞后原因）
- `GET /api/health`：服务状态、连续失败次数、当前数据源

## 配置

集中在 `server/config.js`：

- `source.provider`：数据源适配器，默认 `hithink`（同花顺）；`tencent`（腾讯财经，需旧版名单文件）仅作备选保留
- `hithink`：接口地址、快照批量大小（默认每批 100 个代码）、板块名单文件 `standalone/board-data.json`（可用环境变量 `BOARD_LIST_FILE` 覆盖）
- `board.scores`：板块分表
- `board.blacklist`：板块名称黑名单，如 `['昨日首板']`
- `filter.excludeST` / `filter.excludeSuspended`：筛选开关
- `schedule`：各时段起止与更新间隔
- `http.rateLimitWaits`：同花顺 4001 限流时的退避等待

交易日历在 `server/calendar.json`，每年更新一次。2027 年数据依据国务院放假安排推导，交易所公告后需核对。

每轮刷新只发 3 次批量请求：板块快照 1 次（390 个概念板块一次取完）、个股快照约 2 次（前 10 板块成分股去重后约 550–600 只，按每批 300 只分批），远低于接口限流阈值。

## 部署

### systemd + Nginx

```bash
sudo mkdir -p /opt/board-dashboard
sudo cp -r . /opt/board-dashboard
cd /opt/board-dashboard
npm ci --omit=dev
npm --prefix web ci && npm --prefix web run build
node standalone/gen-data.mjs          # 需 API Key；也可本机生成后拷贝 board-data.json
sudo cp deploy/board-dashboard.service /etc/systemd/system/
sudo systemctl daemon-reload && sudo systemctl enable --now board-dashboard
sudo cp deploy/nginx.conf /etc/nginx/conf.d/board-dashboard.conf
sudo nginx -t && sudo systemctl reload nginx
```

### Docker

```bash
npm --prefix web run build             # 先产出 web/dist
export HITHINK_FINANCE_API_KEY=...     # 或挂载凭据目录
docker compose -f deploy/docker-compose.yml up -d --build
```

镜像需要 `standalone/board-data.json`（构建镜像前先生成好）。

## 目录

```
server/          后端：适配器（hithink / tencent）、计分、调度、存储、API
web/             前端：Vue 3 + Vite + Tailwind
standalone/      独立版单文件页面（模板 + 抓取/构建脚本，成品本地构建）
tests/           单元测试
verify/          页面验证脚本（puppeteer-core，需自行 npm install）
deploy/          nginx / systemd / docker
data/            快照与每日归档（运行时生成，不入库）
```

## 说明

数据来自同花顺金融数据服务，按接口授权与频率限制使用；数据为快照行情，可能有秒级延迟。数据仅供参考，不构成投资建议。
