# 独立版（单文件页面）

构建后得到的 `A股板块权重看板.html` 是一个不依赖任何后端与安装环境的单文件页面，双击即可在浏览器打开。

> 仓库只收纳源码，不包含两份生成物：`board-data.json` 和 `A股板块权重看板.html`。请按下方「生成成品」在本地构建一次。

## 生成成品

需要本机装有 Node.js 18 及以上，在 `standalone/` 目录下：

```bash
node gen-data.mjs   # 抓取同花顺概念板块 / 行业板块 / 细分行业三套目录及成分股（约 1.5–2 分钟）
node build.mjs      # 把数据与交易日历注入 template.html，生成单文件页面
```

Windows 下也可以直接双击 `更新板块数据.bat`，效果相同。

`gen-data.mjs` 需要同花顺 API Key（在 <https://fuyao.aicubes.cn/admin/> 扫码登录后签发）：设置环境变量 `HITHINK_FINANCE_API_KEY`，或写入用户级凭据文件（Windows：`%APPDATA%\hithink-finance\credentials.env`，内容一行 `HITHINK_FINANCE_API_KEY=<Key>`）。

## 怎么用

1. 用 Chrome / Edge / Safari 打开生成的 `A股板块权重看板.html`；
2. 页面顶部点「API Key」，填入你自己的同花顺 API Key（存在本机浏览器 localStorage，不会写入页面文件），保存后刷新；
3. 手机上把这个文件发过去同样能打开（需要联网）。

## 原理

- **三个视图**：概念板块（390 个，`885xxx/886xxx.TI`）、行业板块（90 个，`881xxx.TI`）、细分行业（230 个，`884xxx.TI`），页面顶部切换，各自独立取 Top10 板块并独立计分。
- **行情**：浏览器直连通花顺 REST 接口 `https://fuyao.aicubes.cn`（接口允许跨域并支持 `X-api-key` 头）。每轮把三个视图的板块指数快照合并成 2 批请求（共 710 个），各视图排序取涨幅前 10 后，把成分股并集合并成 4 批请求（每批 300 只）。
- **板块与成分股名单**：内置在页面里，由 `gen-data.mjs` 从同花顺指数目录（`tag=cn_concept`、`tag=industry`）与成分股接口抓取生成；`board-data.json` 为 v2 多视图结构：`{ source, generatedAt, stockNames, sets: { concept|industry|subindustry: { label, boardCount, stockRefs, boards: [{ c, n, s }] } } }`，旧单视图文件会被明确报错提示重新生成。
- **计分与调度**：与后端版本完全一致——板块分 2.0 起逐名递减 0.1，次数每出现一次 1 分，板块分累加；剔除 ST/*ST 与无有效报价（原因显示「无报价」），只保留沪深京 A 股；集合竞价与连续交易时段（09:30–11:30、13:00–15:00）均每分钟自动刷新并对齐整分钟，其余时段展示最近一次数据。

## 局限

- **需要自备 API Key**：页面本身不带任何密钥；Key 失效或无权调用时页面会提示错误并保留上一次数据。
- **成分股名单是静态的**：页面构建时写入。板块成分调整后，需要重新运行「生成成品」。
- **板块口径**：同花顺概念与行业划分（行业视图下个股通常只属于一个行业，出现次数为 1，权重得分普遍低于概念视图属正常），与腾讯、申万行业、新浪概念都不相同。

## 文件

| 文件 | 说明 |
| --- | --- |
| `template.html` | 页面模板（结构、样式、脚本） |
| `gen-data.mjs` / `build.mjs` | 数据抓取与页面生成脚本 |
| `更新板块数据.bat` | Windows 一键更新 |
| `board-data.json` | 生成物：抓取到的板块与成分股数据（不入库） |
| `A股板块权重看板.html` | 生成物：成品，双击即可打开（不入库） |
