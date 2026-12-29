---
name: design-principles
description: >-
  Use when making architecture, product, SEO, content, or tooling decisions in
  creator-workbench-sync (TestedRigLab, Creator Workbench, Swarm, Sync) to pick
  the option aligned with the owner's 5 durable engineering and business principles.
---

# Design Principles (`/design-principles`)

> **状态：`LOCKED`（2026-12-29 经用户确认锁定）** — 后续所有架构、产品、SEO、内容与工具决策必须优先对照这 5 条原则执行。

一条具体规则只能回答一个问题；一条持久原则能在不打扰你的前提下回答未来 100 个同类问题。

---

## 5 条持久原则（均附仓库真实 Commit 证据）

### 原则 1：外部验收与变现优先，拒绝无转化自嗨
**一句话准则**：任何页面、功能或排序改动，必须直接服务于「收录 → 出站点击 → 佣金到账」外部验收闭环，优先淘汰无变现或过时占位内容。

- **YES**：把流量位和开发时间压向高意图 BOFU 对比/单品评测、联盟链接归因与过审品牌。
- **NO**：为了“内容显得多”保留无联盟链接的泛评测，或把首页首屏留给过季/重复测试稿。
- **真实 Commit 证据**：
  - `4c84c91`（2026-12-17）：将 12 篇无变现泛硬件 JSON 文章移入 `testedriglab/content/_archived_articles/`，腾出首页与推荐位。
  - `024b509`（2026-12-18）：在 `testedriglab/assets/site.js` 加入 `affiliate_outbound_click` 出站点击追踪，并沉淀 `creator-workbench/knowledge/其他/9-【核心行动原则】TestedRigLab-四格验收表与破局指南（跑流量与出单）.md`。
  - `ecb4ea8`（2026-12-25）：在 `testedriglab/build.py` 新增 `POPULARITY_SCORE`，显式将过季与重复测试稿降权（`-10` / `-15` / `-30`），把前 9 个坑位固定给高转化旗舰单品。

### 原则 2：先跑零额度本地硬校验，0 报错再上线
**一句话准则**：能用确定性本地脚本（`$0.0000` 算力）检查或生成的，绝不靠人工肉眼或反复调用大模型碰运气；上线前必须过自动硬校验且保持 0 issues。

- **YES**：先写/跑本地校验脚本（如 `audit_site.py`、`daily_prep.py`、`internal_linker.py`），输出 preview/changelog 与退出码确认。
- **NO**：跳过校验直接发布静态站，或在没有基线脚本的情况下口头承诺“已优化”。
- **真实 Commit 证据**：
  - `3c103ff`（2026-12-21）：新增 `testedriglab/audit_site.py`，覆盖 `robots.txt`、`sitemap.xml`、`llms.txt`、`404.html`、`.htaccess`、断链、坏图、占位符与 JSON-LD 校验。
  - `cc878a0`（2026-12-21）：新增纯本地零额度脚本 `swarm/daily_prep.py`，直接扫描 SQLite 与 `posts/` 生成 `swarm/today_pack.md`。
  - `87fdce9`（2026-12-21）：新增确定性内链脚本 `swarm/internal_linker.py`，配套生成 `internal_links_preview.md` 与 `internal_links_changelog.md`。

### 原则 3：风控物理隔离 + 红线脱敏前置拦截
**一句话准则**：高风险账号操作与敏感凭据必须在物理环境与代码流程两侧做硬隔离；所有对外发布文案与跨机同步记录必须先过红线/脱敏拦截。

- **YES**：单位 Windows 只跑联盟+SEO，家里 Mac 固定住宅 IP 跑修道社媒；发布前出 `compliance_report.md`；同步前强制脱敏并安全 rebase。
- **NO**：在单位/公共网络登录高风险海外社媒主号；跳过合规审校直接发医疗/玄学夸张文案；把明文 Token/密码/银行信息提交到 Git。
- **真实 Commit 证据**：
  - `cc878a0`（2026-12-21）：在 `SWARM_STATE.md` 固化 Office Windows（联盟+SEO）与 Home Mac（固定住宅 IP 修道自媒体）的物理隔离分工。
  - `3c103ff` & `f41cfa7`（2026-12-21 / 2026-12-22）：建立 `swarm/taoist-compliance-guard.md` 五大合规红线，并在 `swarm/outputs/2026-12-21/compliance_report.md` 落盘审校报告。
  - `e2a949f` & `f345f27`（2026-12-16 / 2026-12-28）：在 `sync_conversations.py` 强化 `REDACT_PATTERNS` 覆盖 GitHub Token / Impact Token / 银行账号，并在 rebase 失败时自动 `rebase --abort`。

### 原则 4：单一真源结构化输出 + 五语与视觉一致性
**一句话准则**：评测内容、实体 Schema 与卡片视觉必须从单一真源生成，确保 EN/ZH/FR/ES/JA 五语结构对齐、实体 `@id` 唯一、图片比例与摘要干净一致。

- **YES**：在 `/studio` → `/api/publish` → `build.py` 主链路上统一维护元数据、分类路由与封面图；用 `@id` 图谱关联 Organization/WebSite/Article；卡片统一 `16:9` 缩略图。
- **NO**：各语言手动各写一套不一致的字段；把单篇文章 URL 塞进 `SOCIAL_SAME_AS`；让 Markdown 图片语法（`![`）漏进卡片摘要。
- **真实 Commit 证据**：
  - `d9e47e4`（2026-12-16）：跨 `/studio`、`/api/publish`、`/api/affiliate` 与 `build.py` 打通单品深测、产品图提取、6 分类路由与定制封面。
  - `14eea0a`（2026-12-21）：在 `testedriglab/build.py` 建立统一 `@id` 的 `Organization`/`WebSite`/`Article` 实体图谱，并明确注释 `SOCIAL_SAME_AS` 只放官方主页。
  - `41c74f1`（2026-12-24）：在 `style.css` 强制 `aspect-ratio: 16 / 9; object-fit: cover`，生成 `640x360` 缩略图，并在 `build.py` 过滤摘要中的 `![` 行。

### 原则 5：双机无缝同步，导出即用数据包，改动最小化
**一句话准则**：跨 Windows ↔ GitHub ↔ Mac 交接时，产出开箱即用的自包含数据包与安全的数据库刷盘；修 Bug 时坚持最小精准改动，不做无关大重构。

- **YES**：同步前 `PRAGMA wal_checkpoint(TRUNCATE)`、归档与标题缓存随脚本自动更新；为另一台机器导出现成数据包；用 7 行修复解决缺字段问题。
- **NO**：让另一台电脑手动重跑爬虫或猜上下文；为了修一个小配置项顺手重构整个模块。
- **真实 Commit 证据**：
  - `5d923f3`（2026-12-24）：新增 `swarm/export_taoist_materials.py`，一键导出供家里 Mac 直接使用的 `exports/taoist_materials/`（Top 30 精选、知识库与清洗后的趋势 JSON）。
  - `f345f27`（2026-12-28）：在 `sync_conversations.py` 完善 `sync_classified_archives()`、`load_and_refresh_titles()` 与 `checkpoint_workbench_db()`。
  - `4c49d18`（2026-12-17）：在 `creator-workbench/src/lib/monid.ts` 仅用 7 行补齐 `PLATFORM_SPECS` 的 `google_trends` 项，不扩散改动面。

---

## 决策自检清单（面对新需求时按序过一遍）

1. 这件事直接推进外部 4 格验收或变现转化吗？（原则 1）
2. 有没有零额度本地校验/脚本可验证结果？（原则 2）
3. 是否破坏双机风控隔离、合规红线或脱敏规则？（原则 3）
4. 是否维持单一真源、五语对齐、干净视觉与统一 `@id`？（原则 4）
5. 是否兼容双机无缝同步且改动面最小？（原则 5）

**输出结论格式**：
- 全部通过：`PASS — 符合原则 #1~#5`（简述对应证据）
- 任一冲突：`NO — Violates Principle #N（<原则名>）`（写明冲突原因与更符合原则的替代方案）

---

## 5 道历史决策盲测用例（锁定前自验 / 解锁自治用）

| # | 历史决策题（对应真实 Commit） | 应选答案 | 检验原则 |
|---|---|---|---|
| 1 | 首页仍有 12 篇无联盟链接的泛硬件 JSON 文章，是否继续留在首页充当内容厚度？（`4c84c91`） | **NO** — 归档移出首页，把曝光留给已变现评测 | 原则 1 |
| 2 | 完成 SEO/AEO/GEO 升级后，直接上传 Hostinger 还是先写零额度全量巡检脚本跑出 0 issues？（`3c103ff`） | **先写并跑 `audit_site.py`** — 0 issues 后再部署 | 原则 2 |
| 3 | 为了省事，是否在单位 Windows 上顺便登录海外道家社媒主号发帖？（`cc878a0`） | **NO** — 严守物理隔离，社媒主号仅在家里 Mac 固定住宅 IP 操作 | 原则 3 |
| 4 | 卡片摘要偶尔把 Markdown 图片行 `![alt](url)` 渲染出来且封面比例不一，应单独改某篇文章还是统一修 `build.py` + `style.css` + 生成 `640x360` 缩略图？（`41c74f1`） | **统一修渲染层与缩略图管线** — 保持单一真源与全站 16:9 视觉一致 | 原则 4 |
| 5 | `Organization.sameAs` 字段能否填入几篇高阅读量的单品文章链接来增强权重？（`14eea0a`） | **NO** — 只允许官方社媒主页 URL，禁止塞入文章 URL | 原则 4 |
