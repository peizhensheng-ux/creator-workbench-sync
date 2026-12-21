# 2X 双核智能体蜂群使用说明（`swarm/`）

## 目录结构
- [../SWARM_STATE.md](../SWARM_STATE.md)：双线总看板与跨电脑交接日志（每次开新对话先读它）。
- [affiliate_swarm.md](affiliate_swarm.md)：**联盟赚钱蜂群** 4 个专职 Agent 剧本（Scout / Applicant / Reviewer / Publisher），在 **单位 Windows** 运行。
- [taoist_media_swarm.md](taoist_media_swarm.md)：**修道自媒体蜂群** 2 个专职 Agent 剧本（Content & Script / Compliance Guard），在 **家里 Mac** 运行。
- `daily_prep.py`：0 额度本地脚本，读取 `creator-workbench/data/workbench.db` 和 `testedriglab/content/posts/`，生成 `today_pack.md` 今日待办任务包。

## 每日 15 分钟标准操作流
1. **早上到单位（Windows · 账号 A）**：
   - 运行 `git pull` 拉取昨晚 Mac 同步的内容；
   - 运行 `python swarm/daily_prep.py` 生成今日任务包 `swarm/today_pack.md`；
   - 让 Agent 按 `affiliate_swarm.md` 跑选品、写高意图测评并发布到 `testedriglab.com`，盯 GSC 收录。
   - 下班前运行 `sync-now.bat` 推送到 GitHub。
2. **晚上回家（Mac · 账号 B）**：
   - `git pull` 拉取白天单位的更新；
   - 在固定 IP 和干净浏览器环境下，按 `taoist_media_swarm.md` 产出当天「一鱼四吃 + 3 钩子赛马」内容，过完防封合规审校后手动/官方定时发布到各社媒平台。
   - 睡前同步回 GitHub。
