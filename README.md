# Creator Workbench Unified Sync

统一同步工作台代码、数据库、独立站源码与每日对话记录（Office Windows ↔ GitHub ↔ Home Mac）。

## 目录结构
- `creator-workbench/`：工作台 Next.js 源码、知识库（`knowledge/`）及 SQLite 数据库（`data/workbench.db`，已自动排除 `node_modules/`、`.next/`、`.env*`）
- `testedriglab/`：5 语独立测评站源码与 `build.py`（已排除 `dist/`，拉取后运行 `python3 build.py` 即可生成）
- `conversations/YYYY-MM-DD/<id>.md`：按日期归档的脱敏对话记录
- `INDEX.md`：对话总目录
- `sync_conversations.py` / `sync-now.bat`：导出对话 + 刷盘 SQLite + 推送 GitHub

## 在家里 Mac 上使用
```bash
git clone https://github.com/peizhensheng-ux/creator-workbench-sync.git
cd creator-workbench-sync/creator-workbench
npm install
npm run dev   # 打开 http://localhost:3100
```
以后每天切换电脑前跑一次同步，在另一台电脑执行 `git pull` 即可拿到最新代码、最新数据库和最新对话。
