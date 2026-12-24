#!/usr/bin/env python3
"""Export Taoist trends and knowledge base items for Home Mac's Taoist media pipeline."""

import datetime
import json
import os
import re
import sqlite3

REPO_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB_PATH = os.path.join(REPO_DIR, "creator-workbench", "data", "workbench.db")
OUT_DIR = os.path.join(REPO_DIR, "exports", "taoist_materials")

NOISE_PATTERN = re.compile(r"伤物语|Life Is A Damn Game", re.IGNORECASE)


def is_noise(row: sqlite3.Row) -> bool:
    title = (row["title"] or "").strip()
    if not title:
        return True
    if NOISE_PATTERN.search(title):
        return True
    return False


def fmt_item(idx: int, item: dict) -> list[str]:
    views = item["views"] or 0
    likes = item["likes"] or 0
    platform = item["platform"] or "-"
    author = item["author"] or "-"
    title = (item["title"] or "").strip()
    hook = (item["opening_hook"] or "").strip()
    summary = (item["summary"] or "").strip()
    url = (item["url"] or "").strip()

    lines = [
        f"### {idx}. [{platform}] {title[:120]}",
        f"- **数据**: 播放 {views:,} | 点赞 {likes:,} | 作者: `{author}`",
    ]
    if hook:
        lines.append(f"- **前 3 秒钩子**: {hook}")
    if summary:
        lines.append(f"- **内容摘要**: {summary}")
    if url:
        lines.append(f"- **原帖链接**: {url}")
    lines.append("")
    return lines


def main() -> None:
    os.makedirs(OUT_DIR, exist_ok=True)
    now_str = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row

    rows = conn.execute(
        """
        SELECT id, track, market, platform, author, title, summary, opening_hook,
               url, views, likes, comments_count, fetched_at
        FROM trends
        WHERE track IN ('taoist_meditation_en', 'taoism_cn')
        ORDER BY COALESCE(views, 0) DESC, COALESCE(likes, 0) DESC, id DESC
        """
    ).fetchall()

    trends = []
    skipped = 0
    for r in rows:
        if is_noise(r):
            skipped += 1
            continue
        trends.append({
            "id": r["id"],
            "track": r["track"],
            "market": r["market"],
            "platform": r["platform"],
            "author": r["author"] or "",
            "title": (r["title"] or "").strip(),
            "summary": (r["summary"] or "").strip(),
            "opening_hook": (r["opening_hook"] or "").strip(),
            "url": (r["url"] or "").strip(),
            "views": r["views"] or 0,
            "likes": r["likes"] or 0,
            "comments_count": r["comments_count"] or 0,
            "fetched_at": r["fetched_at"] or "",
        })

    json_path = os.path.join(OUT_DIR, "taoist_trends.json")
    with open(json_path, "w", encoding="utf-8") as f:
        json.dump(
            {
                "exported_at": now_str,
                "total": len(trends),
                "skipped_noise": skipped,
                "items": trends,
            },
            f,
            ensure_ascii=False,
            indent=2,
        )

    overseas = [x for x in trends if x["track"] == "taoist_meditation_en"][:20]
    domestic = [x for x in trends if x["track"] == "taoism_cn"][:10]

    md_lines = [
        "# 道家冥想爆款选题包 Top 30（可直接放入 Mac `inbox/` 加工）",
        "",
        f"> 导出时间：{now_str} | 总收录：{len(trends)} 条（已过滤无关杂项 {skipped} 条）",
        "> 包含：海外道家冥想 Top 20 + 国内修道/道家文化 Top 10",
        "",
        "---",
        "",
        "## 一、海外道家冥想爆款 Top 20（`taoist_meditation_en`）",
        "",
    ]
    for i, item in enumerate(overseas, 1):
        md_lines.extend(fmt_item(i, item))

    md_lines.extend([
        "---",
        "",
        "## 二、国内修道 / 道家文化爆款 Top 10（`taoism_cn`）",
        "",
    ])
    for i, item in enumerate(domestic, 1):
        md_lines.extend(fmt_item(i, item))

    top30_path = os.path.join(OUT_DIR, "inbox_ready_top30.md")
    with open(top30_path, "w", encoding="utf-8") as f:
        f.write("\n".join(md_lines))

    kb_rows = conn.execute(
        """
        SELECT id, title, category, tags, content, updated_at
        FROM knowledge_items
        WHERE id IN (1, 2)
           OR category = 'taoism_material'
           OR title LIKE '%道家%'
           OR title LIKE '%修道%'
        ORDER BY id ASC
        """
    ).fetchall()

    kb_lines = [
        "# 道家知识库沉淀（拆解与爆款钩子）",
        "",
        f"> 导出时间：{now_str} | 共 {len(kb_rows)} 篇",
        "",
    ]
    for k in kb_rows:
        kb_lines.extend([
            "---",
            "",
            f"## [{k['id']}] {k['title']}",
            f"- **分类**: `{k['category']}` | **标签**: `{k['tags'] or ''}` | **更新时间**: `{k['updated_at'] or ''}`",
            "",
            (k["content"] or "").strip(),
            "",
        ])

    kb_path = os.path.join(OUT_DIR, "taoist_knowledge.md")
    with open(kb_path, "w", encoding="utf-8") as f:
        f.write("\n".join(kb_lines))

    print(
        f"Exported {len(trends)} trends (skipped {skipped} noise), "
        f"top30 ({len(overseas)} EN + {len(domestic)} CN), "
        f"and {len(kb_rows)} knowledge items -> {OUT_DIR}"
    )


if __name__ == "__main__":
    main()
