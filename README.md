# Creator Workbench & Antigravity Conversation Sync

用于将办公室 Windows 电脑上的每日 Antigravity 对话记录自动导出为干净、脱敏的 Markdown（按日期归档），同步到 GitHub 供家里 Mac 拉取查阅。

## 目录结构
- `conversations/YYYY-MM-DD/<conversation-id>.md`：按日期归档的完整对话记录（仅保留用户提问与 AI 最终回复，已自动脱敏密钥/密码）
- `INDEX.md`：全部对话索引目录
- `sync_conversations.py`：导出并执行 `git add / commit / push` 的同步脚本
- `sync-now.bat`：Windows 双击一键同步脚本

## 在家里 Mac 上查看
```bash
git clone https://github.com/peizhensheng-ux/creator-workbench-sync.git
# 以后每天回家拉取最新对话：
git pull
```
