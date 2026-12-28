#!/usr/bin/env python3
"""Export Antigravity conversation transcripts to redacted Markdown and push to Git."""

import datetime
import glob
import json
import os
import re
import shutil
import subprocess
import sys
import urllib.request

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

BRAIN_DIR = os.path.expanduser(os.path.join("~", ".gemini", "antigravity", "brain"))
REPO_DIR = os.path.dirname(os.path.abspath(__file__))
CONV_OUT_DIR = os.path.join(REPO_DIR, "conversations")
TITLES_CACHE_PATH = os.path.join(CONV_OUT_DIR, "titles.json")
CLASSIFIED_SRC_DIR = os.path.expanduser(os.path.join("~", "对话分类归档"))
CLASSIFIED_OUT_DIR = os.path.join(REPO_DIR, "classified_archives")

REDACT_PATTERNS = [
    (re.compile(r"monid_live_[A-Za-z0-9]+"), "monid_live_[REDACTED]"),
    (re.compile(r"gh[pousr]_[A-Za-z0-9_]{20,}"), "[REDACTED_GITHUB_TOKEN]"),
    (re.compile(r"IR[A-Za-z0-9]{20,}"), "IR[REDACTED_SID]"),
    (re.compile(r"CdAFJE~[A-Za-z0-9~._-]+"), "[REDACTED_IMPACT_TOKEN]"),
    (re.compile(r"4107131647Spzlzc001！?"), "[REDACTED_WB_PASSWORD]"),
    (re.compile(r"fDRjSXRbKwUQ"), "[REDACTED_VPS_PASSWORD]"),
    (
        re.compile(r"f262826bcd9db90f095b603582caa589bf1289d2c6de88b1cbb67c7592d25d55"),
        "[REDACTED_EMAIL_API_TOKEN]",
    ),
    (re.compile(r"\b[0-9a-fA-F]{40,}\b"), "[REDACTED_HEX_TOKEN]"),
    (
        re.compile(
            r"(?i)((?:路由\s*(?:ABA|号|号码)?|ABA|Routing(?:\s*(?:Number|#))?|账号|账户号码|Account(?:\s*(?:Number|#))?|Beneficiary\s*Account)\s*[:：]?\s*`?)\d[\d\s-]{6,}\d"
        ),
        r"\1[REDACTED_BANK_INFO]",
    ),
]


def redact(text: str) -> str:
    for pat, repl in REDACT_PATTERNS:
        text = pat.sub(repl, text)
    return text


def sync_classified_archives() -> int:
    if not os.path.isdir(CLASSIFIED_SRC_DIR):
        return 0
    os.makedirs(CLASSIFIED_OUT_DIR, exist_ok=True)
    copied = 0
    for fn in sorted(os.listdir(CLASSIFIED_SRC_DIR)):
        if fn.lower().endswith(".md"):
            src = os.path.join(CLASSIFIED_SRC_DIR, fn)
            dst = os.path.join(CLASSIFIED_OUT_DIR, fn)
            if os.path.isfile(src):
                shutil.copy2(src, dst)
                copied += 1
    print(f"Synced {copied} classified archive file(s) to {CLASSIFIED_OUT_DIR}.")
    return copied


def load_and_refresh_titles() -> dict[str, str]:
    os.makedirs(CONV_OUT_DIR, exist_ok=True)
    titles: dict[str, str] = {}
    if os.path.exists(TITLES_CACHE_PATH):
        try:
            with open(TITLES_CACHE_PATH, "r", encoding="utf-8", errors="replace") as f:
                data = json.load(f)
            if isinstance(data, dict):
                titles = {str(k): str(v) for k, v in data.items() if v}
        except Exception as e:
            print("Titles cache read skipped:", e)

    addr = os.environ.get("ANTIGRAVITY_LS_ADDRESS", "").strip()
    csrf = os.environ.get("ANTIGRAVITY_CSRF_TOKEN", "").strip()
    if addr and csrf:
        try:
            url = f"http://{addr}/product.v1.ConversationService/ListConversations"
            page_token = ""
            refreshed = 0
            while True:
                body = {"pageSize": 100, "includeArchived": True}
                if page_token:
                    body["pageToken"] = page_token
                req = urllib.request.Request(
                    url,
                    data=json.dumps(body).encode("utf-8"),
                    headers={
                        "Content-Type": "application/json",
                        "Connect-Protocol-Version": "1",
                        "x-antigravity-csrf-token": csrf,
                    },
                    method="POST",
                )
                with urllib.request.urlopen(req, timeout=5) as resp:
                    payload = json.loads(resp.read().decode("utf-8"))
                for conv in payload.get("conversations", []):
                    cid = str(conv.get("id", ""))
                    ann_title = str((conv.get("annotations") or {}).get("title") or "").strip()
                    if cid and ann_title:
                        titles[cid[:8]] = ann_title
                        refreshed += 1
                page_token = str(payload.get("nextPageToken") or "")
                if not page_token:
                    break
            print(f"Refreshed {refreshed} conversation title(s) from ConversationService.")
        except Exception as e:
            print("Live title refresh skipped (using cache):", e)

    try:
        with open(TITLES_CACHE_PATH, "w", encoding="utf-8") as f:
            json.dump(dict(sorted(titles.items())), f, ensure_ascii=False, indent=2)
    except Exception as e:
        print("Titles cache write skipped:", e)
    return titles


def resolve_display_title(short_id: str, first_user_raw: str, first_user_title: str, titles: dict[str, str]) -> str:
    cached = titles.get(short_id, "").strip()
    if cached:
        return redact(cached)
    if first_user_title.startswith("这是本专属对话的初始背景交接"):
        m_scope = re.search(r"专注([^\n。]+)", first_user_raw)
        if m_scope:
            return redact(re.sub(r"\s+", " ", m_scope.group(1)).strip()[:50])
        m_bold = re.search(r"\*\*([^*]{2,40})\*\*", first_user_raw)
        if m_bold:
            return redact(m_bold.group(1).strip())
    return redact(first_user_title) or short_id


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


def export_all(titles: dict[str, str]) -> list[dict]:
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
        first_user_raw = ""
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
                            first_user_raw = txt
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
        display_title = resolve_display_title(short_id, first_user_raw, first_user_title, titles)

        md_lines = [
            f"# {display_title} (`{short_id}`)",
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
            "title": display_title,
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
                    sid = m_row.group(2)
                    existing_title = titles.get(sid, "").strip() or m_row.group(3)
                    merged[sid] = {
                        "date": m_row.group(1),
                        "last_time": f"{m_row.group(1)} 00:00:00",
                        "short_id": sid,
                        "title": redact(existing_title),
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
        "| 日期 | 对话 ID | 对话标题 / 摘要 | 消息数 | 链接 |",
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


def git_pull_rebase():
    checkpoint_workbench_db()
    subprocess.run(["git", "-C", REPO_DIR, "fetch", "origin"], check=True)
    res = subprocess.run(
        ["git", "-C", REPO_DIR, "pull", "--rebase", "--autostash", "origin", "main"],
        capture_output=True, text=True, encoding="utf-8", errors="replace",
    )
    if res.returncode != 0:
        subprocess.run(
            ["git", "-C", REPO_DIR, "rebase", "--abort"],
            capture_output=True, text=True,
        )
        raise RuntimeError(
            "git pull --rebase origin main failed; aborted rebase safely. "
            "Please resolve conflicts manually.\n"
            f"STDOUT:\n{res.stdout}\nSTDERR:\n{res.stderr}"
        )
    out = (res.stdout or "").strip()
    if out:
        print("Pull --rebase:", out.splitlines()[-1])


def git_push():
    checkpoint_workbench_db()
    subprocess.run(["git", "-C", REPO_DIR, "add", "-A"], check=True)
    status = subprocess.run(
        ["git", "-C", REPO_DIR, "status", "--porcelain"],
        capture_output=True, text=True, encoding="utf-8", errors="replace", check=True,
    )
    if not status.stdout.strip():
        print("No changes to commit.")
        return
    msg = f"sync workbench, site & conversations {datetime.datetime.now().strftime('%Y-%m-%d %H:%M')}"
    subprocess.run(["git", "-C", REPO_DIR, "commit", "-m", msg], check=True)
    push = subprocess.run(
        ["git", "-C", REPO_DIR, "push", "-u", "origin", "main"],
        capture_output=True, text=True, encoding="utf-8", errors="replace",
    )
    if push.returncode != 0:
        print("Initial push failed, retrying after pull --rebase:", push.stderr.strip())
        rb = subprocess.run(
            ["git", "-C", REPO_DIR, "pull", "--rebase", "origin", "main"],
            capture_output=True, text=True, encoding="utf-8", errors="replace",
        )
        if rb.returncode != 0:
            subprocess.run(["git", "-C", REPO_DIR, "rebase", "--abort"], capture_output=True, text=True)
            raise RuntimeError(f"Rebase during push retry failed; aborted safely.\n{rb.stderr}")
        subprocess.run(["git", "-C", REPO_DIR, "push", "-u", "origin", "main"], check=True)
    print("Pushed:", msg)


if __name__ == "__main__":
    git_pull_rebase()
    sync_classified_archives()
    titles_map = load_and_refresh_titles()
    items = export_all(titles_map)
    print(f"Exported {len(items)} conversation(s).")
    git_push()
