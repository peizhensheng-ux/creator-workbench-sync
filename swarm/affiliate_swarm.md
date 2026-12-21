# 联盟赚钱蜂群剧本（Affiliate Swarm · 单位 Windows）

适用环境：**单位 Windows + Pro 账号 A + `http://localhost:3100` + `testedriglab.com`**

## 1. 情报与选品 Agent（Scout）
- **输入**：`swarm/today_pack.md`、`workbench.db` 的 `trends` 与 `affiliate_products`、Awin/Impact 已过审商家。
- **目标**：每天选出 **3–5 个高佣/高意向候选品牌**，以及 **2–3 个 BOFU（购买决策末端）选题**（优先 `A vs B` 对比、`Best X for Y` 场景指南、或高客单价刚需单品）。
- **硬指标**：
  - 优先选分佣 >= 15%（SaaS/AI）或 30 天 Cookie（Awin/Impact 品牌直推）；
  - 必须能查到真实用户痛点（Reddit / X 近 30 天吐槽）。

## 2. 品牌注册助手 Agent（Applicant）
- **输入**：TestedRigLab 固定档案（`https://testedriglab.com/`、`editorcontact@testedriglab.com`、5 国语言覆盖 US/UK/FR/ES/JP、SEO + X/YouTube 导流）。
- **动作**：为每个待申请品牌生成 2–3 句定制英文申请说明（点出你站里已有相关品类评测和 5 语曝光），由你人工点提交/过验证码。

## 3. 深度测评写手 Agent（Reviewer）
- **核心原则（注入 AI 编不出来的信息增量）**：
  1. 必须列出 **真实硬伤 / 谁不该买（Who Should Skip）**；
  2. 给出明确的 **二选一决策路径**（例如“重度便携选 A，桌面多设备选 B”）；
  3. 参数表必须核对官方规格与真实用户反馈，禁止空洞套话（如 *"In today's fast-paced world"*）。
- **产出**：调用 `/studio` 生成 `article_md` + `video_script` + `social_snippets`。

## 4. 发布与 SEO 追踪 Agent（Publisher）
- **上线检查**：
  - 确认专属 `coverImage` 与正文 `md-figure` 配图完整；
  - 确认所有联盟链接带有 `rel="sponsored"` 与正确追踪参数（如 `testedriglab-20` 或 Awin Link Builder 链接）；
  - 执行 `build.py` + 部署上线，并把新链接提交到 GSC 请求编入索引；
  - 将配套短帖发往合规引流渠道测试第 3 格出站点击。
