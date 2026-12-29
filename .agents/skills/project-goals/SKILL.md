---
name: project-goals
description: >-
  Use before planning, building, or evaluating changes in creator-workbench-sync
  to check the North Star target, subsystem numeric scorecards, and run the live
  baseline measurement script so every iteration is verified with hard numbers.
---

# Project Goals (`/project-goals`)

> **状态：`LOCKED`（2026-12-29 经用户确认锁定）** — 所有迭代必须对照下方北极星与子系统硬指标验收，并用基线脚本核对结果。

回答的核心问题：**“做到什么程度才算够好？”**

绝不接受“更快”“更干净”“SEO 更好”等模糊目标。每个子系统必须有一个可度量的硬数字和一条可直接运行的校验命令；每次改动后重跑基线脚本，只有数字朝目标推进且硬不变量全绿才算完成。

---

## 一、项目计分卡（2026-12-29 实测基线）

### 北极星指标（Whole Project North Star）

| 指标 | 今日基线 | 建议目标 | 校验方式 |
| --- | --- | --- | --- |
| **可完整变现的五语评测页**（同时具备 5 语 + 专属封面 + 640×360 缩略图 + 联盟链接 + 0 占位符标签） | **10 / 41**（24.4%） | **41 / 41**（100%） | `measure_baseline.py --subsystem testedriglab` |
| **外部验收清单进度**（`SWARM_STATE.md` 中基础设施 1 项 + 四格外部验收 4 项） | **1 / 5**（基础设施 ✓，四格 0/4） | **5 / 5**（四格 4/4 全绿） | `measure_baseline.py --subsystem testedriglab` |

### 子系统指标

| 子系统 | 指标 | 今日基线（2026-12-29） | 建议目标 | 级别 |
| --- | --- | --- | --- | --- |
| **`testedriglab/`** | `audit_site.py` issues | **0**（Article LD 205 / FAQPage LD 126 / 267 HTML） | **0** | 硬不变量 |
| **`testedriglab/`** | 占位符标签（`yourtag-20` / `PLACEHOLDER`） | **0** | **0** | 硬不变量 |
| **`testedriglab/`** | 五语完整对齐（EN + ZH/FR/ES/JA） | **35 / 41**（zh/fr/es/ja 各缺 2 篇） | **41 / 41** | 冲刺目标 |
| **`testedriglab/`** | 专属封面 + `640×360` 缩略图 | **16 / 41** | **41 / 41** | 冲刺目标 |
| **`testedriglab/`** | EN 评测含识别联盟链接 | **21 / 41** | **≥ 39 / 41**（≥ 95%） | 冲刺目标 |
| **`testedriglab/`** | GA4 真实衡量 ID 上线 | **False** | **True** | 第 3 格前置 |
| **`creator-workbench/`** | TypeScript 校验（`--noEmit --incremental false`） | **PASS（0 errors）** | **PASS（0 errors）** | 硬不变量 |
| **`creator-workbench/`** | 联盟商品干净 HTTP URL | **42 / 42**（0 畸形，2026-12-29 已清洗修复） | **42 / 42**（0 畸形） | 硬不变量 |
| **`creator-workbench/`** | 商品对应 EN 评测覆盖率 | **37 / 42** | **42 / 42** | 冲刺目标 |
| **`swarm/`** | Python 脚本 AST 校验 | **3 / 3** | **3 / 3** | 硬不变量 |
| **`swarm/`** | 道家发布前合规报告（`BLOCK` 发出数） | **1 份报告（PASS/EDITS=1, BLOCK=0）** | **0 条 BLOCK 发布** | 硬不变量 |
| **`sync_conversations.py`** | 同步对话与归档明文凭据泄露 | **0**（扫描 410 对话 + 9 归档） | **0** | 硬不变量 |

> **基线暴露出的立即可修项（2026-12-29）**：
> 1. ✅ ~~`workbench.db` 中 6 条 Markdown 格式污染链接~~（`#37–#42`）：已于 2026-12-29 清洗修复，`clean HTTP URLs` 已达 `42 / 42`（0 畸形）。
> 2. **五语各缺 2 篇译稿**：
>    - `zh`：`bandwagonhost-cn2-gia-kvm-vps-review-video-kit`, `bose-quietcomfort-ultra-headphones-2nd-gen-review-video-kit`
>    - `fr`：`apple-airtag-2nd-gen-review-video-kit`, `bambu-lab-a1-mini-review-video-kit`
>    - `es`：`bandwagonhost-cn2-gia-kvm-vps-review-video-kit`, `nintendo-switch-2-review-video-kit`
>    - `ja`：`apple-airtag-2nd-gen-review-video-kit`, `keychron-q1-max-review-video-kit`
> 3. **封面/缩略图缺口 25 篇**（16/41），**GA4 尚未配置真实衡量 ID**。

---

## 二、可执行基线校验命令

所有指标均由只读脚本 [measure_baseline.py](./scripts/measure_baseline.py) 实时采集（不写数据库 WAL、不产生 `tsconfig.tsbuildinfo`、不修改 `dist/`、不生成 `__pycache__`）：

```powershell
# 全量巡检 + 硬不变量严格门禁（推荐上线/提交前运行）
python .agents/skills/project-goals/scripts/measure_baseline.py --strict

# 仅检查单个子系统
python .agents/skills/project-goals/scripts/measure_baseline.py --subsystem testedriglab
python .agents/skills/project-goals/scripts/measure_baseline.py --subsystem workbench
python .agents/skills/project-goals/scripts/measure_baseline.py --subsystem swarm
python .agents/skills/project-goals/scripts/measure_baseline.py --subsystem sync
```

*(macOS/Linux 将 `python` 替换为 `python3` 即可；脚本通过 `Path(__file__).resolve()` 自动定位仓库根目录。)*

---

## 三、硬规则与迭代闭环（Eval Loop）

1. **禁止模糊目标**：遇到“优化一下首页”“让工作台更好用”这类需求，先映射到本表具体指标和目标数字再动手。
2. **改完必重跑**：每次代码、内容或数据库修改后重新运行 `measure_baseline.py --strict`，对比改动前后数字。
3. **只放行绿灯改动**：硬不变量（`audit_site.py`、`tsc`、Python AST、明文凭据扫描）任一失败（exit code 1）时禁止上线或宣称完成。
4. **注意 Windows 路径细节**：`testedriglab/audit_site.py` 原脚本用 `"/guides/" in str(p)` 在 Windows 上会打印 `(0 guide pages)`，以 `measure_baseline.py` 的跨平台 `Path.parts` 计数（当前 `205`）为准。
