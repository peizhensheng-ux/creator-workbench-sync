#!/usr/bin/env python3
"""Zero-cost daily task pack generator for the 2X Dual-Core Agent Swarm."""

import datetime
import glob
import os
import sqlite3

REPO_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DB_PATH = os.path.join(REPO_DIR, "creator-workbench", "data", "workbench.db")
POSTS_DIR = os.path.join(REPO_DIR, "testedriglab", "content", "posts")
OUT_PATH = os.path.join(REPO_DIR, "swarm", "today_pack.md")


def main() -> None:
    today = datetime.datetime.now().strftime("%Y-%m-%d")
    now_str = datetime.datetime.now().strftime("%Y-%m-%d %H:%M:%S")

    published_files = sorted(glob.glob(os.path.join(POSTS_DIR, "*.md")))
    published_slugs = [os.path.splitext(os.path.basename(p))[0].lower() for p in published_files]

    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row

    products = conn.execute(
        """
        SELECT id, name_cn, name_en, category, brand, price_usd, affiliate_network,
               commission_rate, priority, affiliate_url
        FROM affiliate_products
        ORDER BY priority DESC, id DESC
        """
    ).fetchall()

    uncovered = []
    for p in products:
        en_words = [w for w in (p["name_en"] or "").lower().replace("-", " ").split() if len(w) > 2]
        is_covered = any(
            all(w in slug for w in en_words[:2]) for slug in published_slugs
        ) if en_words else False
        if not is_covered:
            uncovered.append(p)

    trends = conn.execute(
        """
        SELECT id, platform, market, track, title, keyword, views, likes, url
        FROM trends
        ORDER BY COALESCE(views, 0) DESC, COALESCE(likes, 0) DESC, id DESC
        LIMIT 12
        """
    ).fetchall()

    lines = [
        f"# 📦 今日双核蜂群任务包（{today}）",
        "",
        f"> 生成时间：{now_str} | 算力消耗：`$0.0000`（纯本地数据库与文件扫描）",
        f"> 当前 `testedriglab/content/posts/` 已上线英文母稿：**{len(published_files)} 篇**",
        "",
        "---",
        "",
        "## 🏢 一、单位 Windows（账号 A：联盟赚钱 + 独立站 SEO）",
        "",
        f"### 1. 待补充深度测评的库存商品（共 {len(uncovered)} 款未覆盖，优先前 5 款）",
        "",
        "| ID | 英文名 | 中文名 | 联盟/佣金 | 售价 | 优先级 |",
        "| --- | --- | --- | --- | --- | --- |",
    ]

    for p in uncovered[:10]:
        lines.append(
            f"| {p['id']} | {p['name_en']} | {p['name_cn']} | {p['affiliate_network'] or '-'} ({p['commission_rate'] or '-'}) | ${p['price_usd'] or '-'} | {p['priority']} |"
        )

    lines.extend([
        "",
        "### 2. 今日高热度趋势参考（Top 12 · 可用于选题与痛点提炼）",
        "",
        "| 平台 | 赛道 | 标题 / 关键词 | 播放/点赞 |",
        "| --- | --- | --- | --- |",
    ])

    for t in trends:
        title = (t["title"] or t["keyword"] or "").replace("|", "/").strip()[:70]
        lines.append(
            f"| {t['platform']} ({t['market']}) | {t['track'] or '-'} | {title} | {t['views'] or 0} / {t['likes'] or 0} |"
        )

    lines.extend([
        "",
        "### 3. 今日 SEO 与四格验收动作",
        "- [ ] 打开 GSC 确认 `sitemap.xml` 状态，并挑选 3–5 篇重点 BOFU 文章点击「请求编入索引」",
        "- [ ] 在 Awin (`3192410`) 筛选并申请 3–5 个欧美高匹配品牌",
        "- [ ] 从上方待测清单挑 2–3 款（或 `A vs B` 对比），在 `/studio` 生成五语评测并上线",
        "",
        "---",
        "",
        "## 🏠 二、家里 Mac（账号 B：修道自媒体与卖课 · 固定 IP 安全发布）",
        "",
        "### 今日「一鱼四吃 + 3 钩子赛马」执行清单",
        "- [ ] 定 1 个核心母题（推荐：*为什么越想控制情绪，反而越容易内耗？* / 《道德经》柔弱胜刚强现代心法）",
        "- [ ] 生成：1 篇长文 + 1 份长视频逐字稿 + 3 版 30–60 秒短视频钩子 + 6 平台差异化短文",
        "- [ ] 过一遍 `swarm/taoist_media_swarm.md` 防封合规红线（去迷信、去医疗疗效词）",
        "- [ ] 仅在家里 Mac 固定住宅 IP + 干净浏览器 Profile 内发布，每号 1–2 条精品",
        "",
    ])

    os.makedirs(os.path.dirname(OUT_PATH), exist_ok=True)
    with open(OUT_PATH, "w", encoding="utf-8") as f:
        f.write("\n".join(lines))

    print(f"Generated {OUT_PATH}: {len(published_files)} published, {len(uncovered)} uncovered products, {len(trends)} top trends.")


if __name__ == "__main__":
    main()
