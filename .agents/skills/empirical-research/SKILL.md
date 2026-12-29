---
name: empirical-research
description: >-
  Use whenever evaluating a new feature idea, refactor, content format, or tooling
  request in creator-workbench-sync to vet whether it should be built using the
  3-gate check (design-principles, project-goals, and minimal empirical spike).
---

# Empirical Research (`/empirical-research`)

回答的核心问题：**“我们到底该不该做这件事？”**

任何新功能、新改版、新工具或新内容形式，在投入正式开发前必须经过 **3 道关口（3-Gate Check）**，用原则、硬指标与最小实验说话，绝不凭感觉拍板。

---

## 3 道关口（3-Gate Check）

### Gate 1：符合设计原则吗？（原则匹配）
- 读取 [design-principles](../design-principles/SKILL.md)。
- 逐条核对原则 #1–#5，明确引用命中的原则编号（如“符合原则 #1/#2”或“违反原则 #3”）。
- **拦截标准**：若直接违背任一原则（例如打破物理风控隔离、跳过硬校验、引入无转化泛流量负担），直接判 **`NO`**。

### Gate 2：能推动项目数字指标吗？（目标增益）
- 读取 [project-goals](../project-goals/SKILL.md) 并运行 [measure_baseline.py](../project-goals/scripts/measure_baseline.py)。
- 指出该想法具体能推动**哪一项北极星指标、子系统指标或外部四格验收项**（例如：把 `clean_urls` 从 `36/42` 拉到 `42/42`，或验证第 3 格出站点击率）。
- **拦截标准**：若说不清能提升哪个硬数字（“No measurable lift” / “只是感觉更好看”），默认判 **`NO`** 或降级为 backlog。

### Gate 3：最小可逆实验验证（Minimal Spike）
- 用**成本最低、可回滚**的方式跑一个真实小实验（例如：先改 1 篇文章看生成与渲染效果、用只读 SQL 查询 `workbench.db` 看受影响行数、限时构建对比耗时、或先查 Reddit/X 近 30 天真实吐槽）。
- 记录可复现的真实数据与命令输出，禁止仅用主观推理代替证据。

---

## 标准结论模板

每次评估必须按以下结构输出明确结论：

```markdown
### 评估对象：<需求 / 想法一句话>

1. **Gate 1（`/design-principles`）**：`PASS` / `FAIL` — 引用原则 #N 与具体理由
2. **Gate 2（`/project-goals`）**：`LIFT` / `NO LIFT` — 影响指标 `<指标名>`（当前基线 → 预期变化）
3. **Gate 3（最小实验 / Spike）**：
   - 实验内容：<具体命令 / 单样本测试 / 数据查询>
   - 实测结果：<真实数字或现象>
4. **最终裁定**：`YES — <附核心证据>` | `NO — <附拦截关口与具体原因>`
```

---

## 反馈回写闭环（Patch Loop）

只要你在审核时推翻、修正或补充了 Agent 的裁定，必须立即把教训写回：
1. 若是**原则边界**不够清楚 → 更新 [design-principles](../design-principles/SKILL.md) 对应原则的 `YES / NO` 边界。
2. 若是**目标权重或阈值**不准确 → 更新 [project-goals](../project-goals/SKILL.md) 计分卡或 [measure_baseline.py](../project-goals/scripts/measure_baseline.py)。
3. 在下方 **校准日志（Calibration Log）** 追加一条带日期的记录。

### 校准日志（Calibration Log）

| 日期 | 评估对象 | Agent 初判 | 你的最终裁定 | 回写更新位置 |
| --- | --- | --- | --- | --- |
| 2026-12-29 | 技能体系初始化 | 已建立 3 关口模板与基线脚本 | 已确认并锁定 5 条原则与北极星/子系统目标（LOCKED） | `design-principles`, `project-goals` |
| 2026-12-29 | 5 道历史决策盲测（Q1 首页降权 / Q2 本地脚本 / Q3 合规拦截 / Q4 数据包导出 / Q5 最小修复） | 独立只读子代理 5/5 命中（Q1=YES, Q2=本地脚本, Q3=NO, Q4=导出包, Q5=NO） | 通过并解锁常规需求自治评估 | `empirical-research` |

---

## 退出循环与自治协议（Exit the Loop）

- **当前状态**：`READY_FOR_AUTONOMY（5/5 盲测通过 · 2026-12-29）`
- **解锁标准**：隐藏 **5 个真实历史决策** 交给一个只加载了这 3 项技能的全新 Agent 会话做判断：
  1. 逐题对比 Agent 选择与你的真实历史选择；
  2. 任意一题答偏，立刻修补 `design-principles/SKILL.md` 与 `project-goals/SKILL.md` 并记录到校准日志；
  3. 仅当盲测达到 **`5/5` 完全一致** 时，将当前状态更新为 `READY_FOR_AUTONOMY`——此后常规需求评估可由 Agent 先行裁定；
  4. **永久保留人工确认**：不可逆的生产部署、账号登录/验证码/凭据变更、广告或资金支出仍必须由你点头。
