#!/usr/bin/env python3
"""Export Antigravity conversation transcripts to redacted Markdown and push to Git."""

import datetime
import glob
import json
import os
import re
import subprocess

BRAIN_DIR = os.path.expanduser(os.path.join("~", ".gemini", "antigravity", "brain"))
REPO_DIR = os.path.dirname(os.path.abspath(__file__))
CONV_OUT_DIR = os.path.join(REPO_DIR, "conversations")

REDACT_PATTERNS = [
    (re.compile(r"monid_live_[A-Za-z0-9]+"), "monid_live_[REDACTED]"),
    (re.compile(r"ghp_[A-Za-z0-9]+"), "ghp_[REDACTED]"),
    (re.compile(r"IR[A-Za-z0-9]{20,}"), "IR[REDACTED_SID]"),
    (re.compile(r"CdAFJE~[A-Za-z0-9~._-]+"), "[REDACTED_IMPACT_TOKEN]"),
    (re.compile(r"4107131647Spzlzc001！?"), "[REDACTED_WB_PASSWORD]"),
    (re.compile(r"fDRjSXRbKwUQ"), "[REDACTED_VPS_PASSWORD]"),
]


def redact(text: str) -> str:
    for pat, repl in REDACT_PATTERNS:
        text = pat.sub(repl, text)
    return text


def utc_to_local_date_and_time(iso_str: str) -> tuple[str, str]:
    try:
        dt = datetime.datetime.fromisoformat(iso_str.replace("Z", "+00:00"))
        local_dt = dt.astimezone(datetime.timezone(datetime.timedelta(hours=8)))
        return local_dt.strftime("%Y-%m-%d"), local_dt.strftime("%Y-%m-%d %H:%M:%S")
    except Exception:
        today = datetime.datetime.now().strftime("%Y-%m-%d")
        return today, iso_str


def extract_user_text(raw: str) -> str:
    m = re.search(r"<USER_REQUEST>\s*([\s\S]*?)\s*</USER_REQUEST>", raw)
    if m:
        return m.group(1).strip()
    return raw.strip()


def export_all() -> list[dict]:
    os.makedirs(CONV_OUT_DIR, exist_ok=True)
    summaries = []

    transcript_files = glob.glob(
        os.path.join(BRAIN_DIR, "*", ".system_generated", "logs", "transcript.jsonl")
    )

    for tf in sorted(transcript_files):
        conv_id = os.path.basename(os.path.dirname(os.path.dirname(os.path.dirname(tf))))
        turns = []
        first_date = ""
        last_time = ""
        first_user_title = ""

        with open(tf, "r", encoding="utf-8", errors="replace") as f:
            for line in f:
                line = line.strip()
                if not line:
                    continue
                try:
                    obj = json.loads(line)
                except Exception:
                    continue

                src = obj.get("source")
                typ = obj.get("type")
                ts = obj.get("created_at", "")
                d_str, t_str = utc_to_local_date_and_time(ts)

                if src == "USER_EXPLICIT" and typ == "USER_INPUT":
                    txt = extract_user_text(str(obj.get("content", "")))
                    if txt:
                        if not first_date:
                            first_date = d_str
                        last_time = t_str
                        if not first_user_title:
                            first_user_title = re.sub(r"\s+", " ", txt)[:50]
                        turns.append(("User", t_str, redact(txt)))
                elif src == "MODEL" and typ == "PLANNER_RESPONSE" and obj.get("content"):
                    txt = str(obj["content"]).strip()
                    if txt:
                        last_time = t_str
                        turns.append(("Assistant", t_str, redact(txt)))

        if not turns:
            continue

        date_folder = first_date or datetime.datetime.now().strftime("%Y-%m-%d")
        out_day_dir = os.path.join(CONV_OUT_DIR, date_folder)
        os.makedirs(out_day_dir, exist_ok=True)
        short_id = conv_id[:8]
        out_md = os.path.join(out_day_dir, f"{short_id}.md")

        md_lines = [
            f"# 对话记录 `{short_id}`",
            "",
            f"- **Conversation ID**: `{conv_id}`",
            f"- **日期**: {date_folder}",
            f"- **最近更新**: {last_time}",
            f"- **轮次**: {len(turns)} 条消息",
            "",
            "---",
            "",
        ]
        for role, t_str, msg in turns:
            badge = "🧑 **User**" if role == "User" else "🤖 **Assistant**"
            md_lines.append(f"### {badge} ({t_str})")
            md_lines.append("")
            md_lines.append(msg)
            md_lines.append("")
            md_lines.append("---")
            md_lines.append("")

        with open(out_md, "w", encoding="utf-8") as f:
            f.write("\n".join(md_lines))

        summaries.append({
            "date": date_folder,
            "last_time": last_time,
            "short_id": short_id,
            "title": redact(first_user_title) or short_id,
            "turns": len(turns),
            "rel_path": f"conversations/{date_folder}/{short_id}.md",
        })

    # Merge existing INDEX.md entries (from other machines) with freshly exported ones
    merged: dict[str, dict] = {}
    index_path = os.path.join(REPO_DIR, "INDEX.md")
    if os.path.exists(index_path):
        with open(index_path, "r", encoding="utf-8", errors="replace") as f:
            for ln in f:
                m_row = re.match(
                    r"^\|\s*(\d{4}-\d{2}-\d{2})\s*\|\s*`([^`]+)`\s*\|\s*(.*?)\s*\|\s*(\d+)\s*\|\s*\[[^\]]+\]\(([^)]+)\)\s*\|$",
                    ln.strip(),
                )
                if m_row:
                    merged[m_row.group(2)] = {
                        "date": m_row.group(1),
                        "last_time": f"{m_row.group(1)} 00:00:00",
                        "short_id": m_row.group(2),
                        "title": m_row.group(3),
                        "turns": int(m_row.group(4)),
                        "rel_path": m_row.group(5),
                    }
    for s in summaries:
        merged[s["short_id"]] = s

    all_summaries = sorted(merged.values(), key=lambda x: x["last_time"], reverse=True)
    idx_lines = [
        "# 对话同步索引（Office Windows ↔ GitHub ↔ Home Mac）",
        "",
        f"最后同步时间：{datetime.datetime.now().strftime('%Y-%m-%d %H:%M:%S')}",
        "",
        "| 日期 | 对话 ID | 首句摘要 | 消息数 | 链接 |",
        "| --- | --- | --- | --- | --- |",
    ]
    for s in all_summaries:
        safe_title = s["title"].replace("|", "\\|")
        idx_lines.append(
            f"| {s['date']} | `{s['short_id']}` | {safe_title} | {s['turns']} | [{s['short_id']}.md]({s['rel_path']}) |"
        )

    with open(index_path, "w", encoding="utf-8") as f:
        f.write("\n".join(idx_lines) + "\n")

    return all_summaries


def checkpoint_workbench_db():
    db_path = os.path.join(REPO_DIR, "creator-workbench", "data", "workbench.db")
    if os.path.exists(db_path):
        try:
            import sqlite3
            conn = sqlite3.connect(db_path, timeout=5)
            conn.execute("PRAGMA wal_checkpoint(TRUNCATE);")
            conn.close()
        except Exception as e:
            print("DB checkpoint skipped:", e)


def git_push():
    checkpoint_workbench_db()
    subprocess.run(["git", "-C", REPO_DIR, "add", "-A"], check=True)
    status = subprocess.run(
        ["git", "-C", REPO_DIR, "status", "--porcelain"],
        capture_output=True, text=True, check=True
    )
    if not status.stdout.strip():
        print("No changes to commit.")
        return
    msg = f"sync workbench, site & conversations {datetime.datetime.now().strftime('%Y-%m-%d %H:%M')}"
    subprocess.run(["git", "-C", REPO_DIR, "commit", "-m", msg], check=True)
    subprocess.run(["git", "-C", REPO_DIR, "push", "-u", "origin", "main"], check=True)
    print("Pushed:", msg)


if __name__ == "__main__":
    items = export_all()
    print(f"Exported {len(items)} conversation(s).")
    git_push()
