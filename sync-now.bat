@echo off
chcp 65001 >nul
cd /d "C:\Users\Lenovo\.gemini\antigravity\scratch\creator-workbench-sync"
python sync_conversations.py
echo.
echo 同步完成！
timeout /t 3 >nul
