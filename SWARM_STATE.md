# 🐝 2X 双核智能体蜂群总看板（SWARM_STATE）

> **跨设备物理隔离分工（防风控最优解）**
> - **🏢 单位 Windows（Pro 账号 A）**：专跑 **联盟赚钱线 + 独立站 SEO**（`localhost:3100` + `testedriglab.com` + GSC + Awin/Impact/Amazon）。**不登录高风险海外社媒主号**，专注无封号上限的选品、品牌申请、BOFU 深度测评与 SEO 收录。
> - **🏠 家里 Mac（Pro 账号 B）**：专跑 **修道自媒体与卖课线**（固定住宅 IP + 固定硬件设备指纹 + 干净独立浏览器 Profile）。专注「一鱼四吃 + 3 钩子赛马」、防封合规审校与 6 平台安全发布。
> - **🔄 同步中枢**：两台电脑通过 `creator-workbench-sync` GitHub 仓库互相同步（早 8:40 拉取、晚 17:50 / 睡前推送 `sync-now.bat`）。

---

## 一、 联盟赚钱线（Office Windows · Pro 账号 A）

### 四格验收进度（TestedRigLab）
- [x] **基础设施就绪**：`sitemap.xml` / `robots.txt` / 5 大合规页（`about`、`contact`、`privacy`、`disclosure`、`editorial-policy`）已上线，`JSON-LD` Schema + `robots: max-image-preview:large` + `og:image` + `twitter:card` + 出站点击追踪已部署。
- [ ] **第 1 格：Sitemap 被抓取**：已在 GSC 提交 `sitemap.xml`，等待 1–2 天抓取统计。
- [ ] **第 2 格：页面被收录**：待挑选 5–8 篇高意图 BOFU 文章手动“请求编入索引”。
- [ ] **第 3 格：出站点击归因**：待接入 GA4 `G-XXXXXXXXXX` 衡量 ID，并从 X/社媒导流验证点击。
- [ ] **第 4 格：首单与提现**：Awin (`3192410`) 已完成资料、头像、Tax 与 Payoneer ACH 绑定；Amazon 需 180 天内完成 3 笔合格订单触发人工复审。

### 本周冲刺目标（12-21 ~ 12-27）
- 每天在 Awin / Impact / PartnerBoost 筛选申请 **3–5 个** 高匹配品牌（本周累计 20+）。
- 每天产出 **2–3 篇** 高意图 BOFU 对比/单品评测（5 语同步上线 `testedriglab.com`）。
- 运行 `python swarm/daily_prep.py` 获取今日零成本选品与趋势任务包。

---

## 二、 修道自媒体与卖课线（Home Mac · Pro 账号 B）

### 运营铁律（固定设备与 IP 防风控）
- 仅在 **家里 Mac 固定住宅 IP + 独立干净浏览器 Profile** 登录发布各社媒主号。
- 单号每天发 **1–2 条精品**，把 2X 算力用在 **3 版不同前 5 秒钩子赛马** 与 **合规去敏润色** 上，绝不盲目刷屏。
- 严格过审 **合规红线**：不碰封建迷信、宗教违规、医疗疗效夸大，统一表达为**东方哲学、传统文化、情绪调节与正念生活方式**。

### 本周冲刺目标（12-21 ~ 12-27）
- 每天定 **1 个核心母题**，跑通「一鱼四吃」（1 篇长文 + 1 份长视频逐字稿 + 3 版短视频钩子 + 6 平台短文）。
- 引导评论区关键词互动，打通「免费 7 天冥想入门指南 → 付费课程」转化漏斗。

---

## 三、 交接日志（每次换电脑/换账号必看）
- **2026-12-21 09:45（Office Windows）**：正式建立 `SWARM_STATE.md`、`swarm/` 6 大 Agent 剧本与 `swarm/daily_prep.py`；确定「单位 Windows 专攻联盟+SEO、家里 Mac 固定 IP/设备专发自媒体防风控」的物理隔离架构。
- **2026-12-21 20:47（Home Mac）**：
  - 合并单位端 25 条站内互链，完成 `testedriglab/build.py` 的 SEO/AEO/GEO 升级（新增 `llms.txt`、放行 AI 检索爬虫、126 页自动生成 `FAQPage` JSON-LD、`404.html`、`.htaccess`、动态 `sitemap.xml`、修复 377 项断链/坏图/占位符）并新增零额度巡检脚本 `testedriglab/audit_site.py`（0 issues）。
  - 已通过 Hostinger MCP 部署上线到 `https://testedriglab.com/`。
  - 新增修道线细化剧本 `swarm/taoist-content-script.md` 与 `swarm/taoist-compliance-guard.md`，并重新拉起本机道家工作台 `http://127.0.0.1:8765`。
