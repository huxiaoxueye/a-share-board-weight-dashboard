# A股板块权重看板

同花顺板块涨幅前 10 板块 × 各板块涨幅前 10 只个股，按权重得分排序的实时看板。页面提供三个并列视图，顶部按钮切换、各自独立计分：

| 视图 | 范围 | 数量 |
| --- | --- | --- |
| 概念板块 | 同花顺概念指数（`885xxx/886xxx.TI`） | 390 |
| 行业板块 | 同花顺行业指数中的主要行业（`881xxx.TI`） | 90 |
| 细分行业 | 同花顺行业指数中的细分行业（`884xxx.TI`） | 230 |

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
- 股票池：剔除 ST / \*ST 与无有效报价（快照无价格或为 0，原因显示为「无报价」；同花顺快照无法区分停牌、未上市、竞价暂无委托）；只保留沪深京 A 股（`^\d{6}\.(SH|SZ|BJ)$`），过滤同花顺成分中混入的新三板；板块成分不足 10 只时如实显示
- 三个视图各自独立取 Top10 板块、独立计分；行业视图下一只个股通常只属于一个行业，出现次数为 1，权重得分低于概念视图属正常
- 板块口径：同花顺概念与行业划分，与腾讯、申万、新浪不是同一套

## 更新节奏

| 时段 | 频率 |
| --- | --- |
| 交易日 09:15–09:25 | 每 60 秒 |
| 交易日 09:30–11:30、13:00–15:00 | 每 60 秒（对齐整分钟） |
| 午休、收盘后、非交易日 | 不抓取，展示最近快照 |

交易日由 `server/calendar.json` 判定，交易时段另用上证指数快照日期兜底校验。

## 本地运行

```bash
npm install
npm --prefix web install
npm --prefix web run build
node standalone/gen-data.mjs   # 生成三视图板块与成分股名单（需 API Key，约 1.5–2 分钟）
npm test                       # 单元测试
npm run once                   # 单轮采集，打印结果
npm start                      # 启动服务 http://localhost:3000
```

开发时前端可单独运行：`npm --prefix web run dev`（5173 端口，已代理 /api 到 3000）。

## 接口

- `GET /api/snapshot`：完整快照。顶层含 `primary`（默认视图 `concept`）与 `views`（键为 `concept` / `industry` / `subindustry`，每个视图含 `label`、`boardTotal`、`boards`、`ranking`、`dropped`），以及 `schedule`、`nextUpdateAt`、`lagReason` 等状态字段
- `GET /api/health`：服务状态、连续失败次数、当前数据源

## 配置

集中在 `server/config.js`：

- `source.provider`：数据源适配器，默认 `hithink`（同花顺）；`tencent`（腾讯财经，需旧版名单文件）仅作备选保留
- `hithink`：接口地址（可用 `HITHINK_BASE_URL` 覆盖）、批量大小（板块快照 `indexBatch: 400`、个股快照 `stockBatch: 300`）、板块名单文件 `standalone/board-data.json`（可用环境变量 `BOARD_LIST_FILE` 覆盖；需为 v2 多视图结构，见 `standalone/README.md`）
- `views`：并列视图定义（`key` + 中文 `label`），默认概念板块 / 行业板块 / 细分行业
- `board.scores`：板块分表
- `board.blacklist`：板块名称黑名单，如 `['昨日首板']`
- `filter.excludeST` / `filter.excludeSuspended`：筛选开关
- `schedule`：各时段起止与更新间隔
- `http.rateLimitWaits`：同花顺 4001 限流时的退避等待

交易日历在 `server/calendar.json`，每年更新一次。2027 年数据依据国务院放假安排推导，交易所公告后需核对。

每轮刷新发 6 次真实请求：三个视图的板块指数快照合并为 2 批（共 710 个），三个视图各自 Top10 板块的成分股去重后合并为 4 批（每批 300 只）。实测接口限流为 `X-RateLimit-Limit: 15`，每分钟一次仍有余量。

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
