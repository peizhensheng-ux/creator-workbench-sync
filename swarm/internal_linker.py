#!/usr/bin/env python3
"""
Automated Internal Linking Tool for TestedRigLab (inspired by @asaio87 SEO workflow).
Rules:
1. Max 3-5 new internal links per post, spread through body paragraphs.
2. Never add links inside headings (#), intro/first body paragraph, tables, URLs, or existing links.
3. Never link a post to itself; link each target at most once per post.
4. Anchor text must match natural existing mentions (never rewrite sentences).
5. Supports optional --gsc-csv (Google Search Console Queries/Pages export) to prioritize rank 4-15 targets.
6. Dry-run by default: outputs a preview table and changelog before applying with --apply.
"""

import argparse
import csv
import glob
import os
import re

REPO_DIR = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
POSTS_DIR = os.path.join(REPO_DIR, "testedriglab", "content", "posts")
OUT_TABLE = os.path.join(REPO_DIR, "swarm", "internal_links_preview.md")
CHANGELOG_PATH = os.path.join(REPO_DIR, "swarm", "internal_links_changelog.md")

# High-value canonical target anchors per slug (used even before GSC data arrives)
KNOWN_ANCHORS = {
    "dji-osmo-pocket-3-review-video-kit": ["DJI Osmo Pocket 3", "Osmo Pocket 3"],
    "sony-wh-1000xm5-review-video-kit": ["Sony WH-1000XM5", "WH-1000XM5"],
    "bose-quietcomfort-ultra-headphones-2nd-gen-review-video-kit": ["Bose QuietComfort Ultra", "QuietComfort Ultra"],
    "logitech-mx-master-3s-review-video-kit": ["Logitech MX Master 3S", "MX Master 3S"],
    "fujifilm-instax-mini-evo-review-video-kit": ["Fujifilm Instax Mini Evo", "Instax Mini Evo"],
    "ember-mug-2-review-video-kit": ["Ember Mug 2"],
    "keychron-q1-max-review-video-kit": ["Keychron Q1 Max"],
    "shokz-openrun-pro-2-review-video-kit": ["Shokz OpenRun Pro 2", "OpenRun Pro 2"],
    "oura-ring-4-review-video-kit": ["Oura Ring 4"],
    "ringconn-gen-3-review-video-kit": ["RingConn Gen 3"],
    "elevenlabs-ai-voice-review-video-kit": ["ElevenLabs"],
    "heygen-ai-video-review-video-kit": ["HeyGen"],
    "perplexity-pro-review-video-kit": ["Perplexity Pro"],
    "notion-ai-review-video-kit": ["Notion AI"],
    "neuronwriter-review-video-kit": ["NeuronWriter"],
    "capcut-pro-review-video-kit": ["CapCut Pro", "CapCut"],
    "bandwagonhost-cn2-gia-kvm-vps-review-video-kit": ["BandwagonHost"],
    "best-vps-hosting-for-creators-and-indie-builders-2026": ["VPS hosting", "Vultr", "DigitalOcean", "Hetzner"],
    "best-ai-tools-for-creators-2026": ["AI tools for creators", "lifetime SEO deals"],
    "anker-prime-power-bank-20k-220w-black-myth-review-video-kit": ["Anker Prime 20K", "Anker Prime 220W"],
    "anker-prime-charger-250w-6-ports-ganprime-review-video-kit": ["Anker Prime 250W"],
    "anker-magstand-charging-station-review-video-kit": ["Anker MagStand"],
    "anker-3-in-1-charging-station-qi2-review-video-kit": ["Anker 3-in-1"],
    "ugreen-nexode-100w-gan-charger-review-video-kit": ["UGREEN Nexode 100W", "Nexode 100W"],
    "jbl-go-4-review-video-kit": ["JBL Go 4"],
    "insta360-go-3s-review-video-kit": ["Insta360 Go 3S"],
    "apple-airtag-2nd-gen-review-video-kit": ["Apple AirTag", "AirTag 2"],
    "bambu-lab-a1-mini-review-video-kit": ["Bambu Lab A1 Mini", "A1 Mini"],
    "theragun-sense-review-video-kit": ["Theragun Sense"],
    "loop-switch-2-review-video-kit": ["Loop Switch 2"],
    "nintendo-switch-2-review-video-kit": ["Nintendo Switch 2"],
    "hatch-restore-3-review-video-kit": ["Hatch Restore 3"],
    "flextail-max-blast-300-review-video-kit": ["Flextail Max Blast 300"],
    "rayneo-air-3s-review-video-kit": ["RayNeo Air 3S"],
}


def load_gsc_anchors(gsc_csv_path: str | None) -> dict[str, list[tuple[str, float]]]:
    """Optional: parse GSC export (query, page, impressions, position) and prioritize rank 4-15."""
    out: dict[str, list[tuple[str, float]]] = {}
    if not gsc_csv_path or not os.path.exists(gsc_csv_path):
        return out
    with open(gsc_csv_path, "r", encoding="utf-8-sig") as f:
        reader = csv.DictReader(f)
        for row in reader:
            query = (row.get("Top queries") or row.get("Query") or row.get("query") or "").strip()
            page = (row.get("Page") or row.get("page") or "").strip()
            try:
                pos = float(row.get("Position") or row.get("position") or 99)
            except ValueError:
                pos = 99.0
            if not query or not page or len(query) < 4:
                continue
            m = re.search(r"/guides/([^/]+)/?", page)
            if not m:
                continue
            slug = m.group(1)
            if 1.0 <= pos <= 20.0:
                out.setdefault(slug, []).append((query, pos))
    for slug in out:
        # Prioritize positions 4-15 first, then 1-3, then 16-20
        out[slug].sort(key=lambda x: (0 if 4 <= x[1] <= 15 else 1, x[1]))
    return out


def split_frontmatter(text: str) -> tuple[str, str]:
    m = re.match(r"^(---\r?\n[\s\S]*?\r?\n---\r?\n)([\s\S]*)$", text)
    if m:
        return m.group(1), m.group(2)
    return "", text


def is_protected_line(line: str, seen_first_para: bool) -> bool:
    s = line.strip()
    if not s:
        return True
    if not seen_first_para:
        return True
    if s.startswith("#") or s.startswith(">") or s.startswith("|") or s.startswith("![") or s.startswith("---"):
        return True
    return False


def link_first_natural_occurrence(line: str, anchor: str, target_url: str) -> tuple[str, bool]:
    """Replace first plain-text occurrence of anchor outside existing Markdown links/URLs."""
    # Split line into existing markdown links / URLs vs plain text segments
    token_re = re.compile(r"(\[[^\]]+\]\([^)]+\)|https?://\S+|`[^`]+`)")
    parts = token_re.split(line)
    pat = re.compile(rf"(?<![\w/])({re.escape(anchor)})(?![\w/])", re.IGNORECASE)
    for i in range(0, len(parts), 2):  # even indices are plain text
        m = pat.search(parts[i])
        if m:
            matched_text = m.group(1)
            parts[i] = parts[i][:m.start()] + f"[{matched_text}]({target_url})" + parts[i][m.end():]
            return "".join(parts), True
    return line, False


def process_locale(locale: str, apply_changes: bool, gsc_anchors: dict[str, list[tuple[str, float]]]):
    loc_dir = os.path.join(POSTS_DIR, locale) if locale else POSTS_DIR
    prefix = f"/{locale}" if locale else ""
    files = sorted(glob.glob(os.path.join(loc_dir, "*.md")))
    proposals = []
    modified_files = 0

    existing_slugs = {os.path.splitext(os.path.basename(fp))[0] for fp in files}

    # Build target list: (target_slug, target_url, anchor_list, note)
    targets = []
    for slug in sorted(existing_slugs):
        url = f"{prefix}/guides/{slug}/"
        anchors: list[tuple[str, str]] = []
        if slug in gsc_anchors:
            for q, pos in gsc_anchors[slug][:3]:
                anchors.append((q, f"GSC pos {pos:.1f}"))
        for a in KNOWN_ANCHORS.get(slug, []):
            anchors.append((a, "Product/Topic Match"))
        if anchors:
            targets.append((slug, url, anchors))

    for fp in files:
        src_slug = os.path.splitext(os.path.basename(fp))[0]
        with open(fp, "r", encoding="utf-8") as f:
            raw = f.read()
        fm, body = split_frontmatter(raw)
        lines = body.split("\n")

        added_here = 0
        used_targets = set()
        # Skip targets already linked anywhere in body
        for t_slug, t_url, _ in targets:
            if t_url in body:
                used_targets.add(t_slug)

        seen_h2_or_intro = False
        intro_done = False

        new_lines = []
        for idx, line in enumerate(lines):
            stripped = line.strip()
            if not intro_done:
                if stripped and not stripped.startswith("#") and not stripped.startswith(">") and not stripped.startswith("!["):
                    if seen_h2_or_intro:
                        intro_done = True
                    else:
                        seen_h2_or_intro = True  # skip the first intro paragraph
                new_lines.append(line)
                continue

            if added_here >= 4 or is_protected_line(line, True):
                new_lines.append(line)
                continue

            cur_line = line
            for t_slug, t_url, anchor_list in targets:
                if added_here >= 4:
                    break
                if t_slug == src_slug or t_slug in used_targets:
                    continue
                for anchor, note in anchor_list:
                    updated_line, ok = link_first_natural_occurrence(cur_line, anchor, t_url)
                    if ok:
                        cur_line = updated_line
                        used_targets.add(t_slug)
                        added_here += 1
                        proposals.append({
                            "locale": locale or "en",
                            "source": src_slug,
                            "anchor": anchor,
                            "target_url": t_url,
                            "note": note,
                        })
                        break
            new_lines.append(cur_line)

        if apply_changes and added_here > 0:
            with open(fp, "w", encoding="utf-8") as f:
                f.write(fm + "\n".join(new_lines))
            modified_files += 1

    return proposals, modified_files


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true", help="Apply proposed internal links to markdown files")
    parser.add_argument("--gsc-csv", default="", help="Optional path to GSC export CSV")
    parser.add_argument("--locales", default="en,zh,fr,es,ja", help="Comma-separated locales")
    args = parser.parse_args()

    gsc_anchors = load_gsc_anchors(args.gsc_csv or None)
    all_proposals = []
    total_modified = 0

    for loc in [x.strip() for x in args.locales.split(",") if x.strip()]:
        loc_arg = "" if loc == "en" else loc
        props, mod = process_locale(loc_arg, args.apply, gsc_anchors)
        all_proposals.extend(props)
        total_modified += mod

    lines = [
        f"# 🔗 站内互链优化预览表（共 {len(all_proposals)} 条自然锚文本内链）",
        "",
        f"> 模式：{'已写入文件' if args.apply else '仅预览（Dry-Run）'} | 规则：每篇最多 4 条、跳过标题/首段/表格/已有链接、不自链、不重复链同一目标",
        "",
        "| 语言 | 来源文章 (Source) | 自然锚文本 (Anchor) | 目标内链 (Target URL) | 依据 |",
        "| --- | --- | --- | --- | --- |",
    ]
    for p in all_proposals[:120]:
        lines.append(f"| {p['locale']} | `{p['source']}` | {p['anchor']} | `{p['target_url']}` | {p['note']} |")
    if len(all_proposals) > 120:
        lines.append(f"\n*（共 {len(all_proposals)} 条，此处展示前 120 条）*")

    with open(OUT_TABLE, "w", encoding="utf-8") as f:
        f.write("\n".join(lines) + "\n")

    if args.apply:
        with open(CHANGELOG_PATH, "w", encoding="utf-8") as f:
            f.write("\n".join(lines) + "\n")

    print(f"Proposals: {len(all_proposals)}, Modified files: {total_modified}, Preview saved to: {OUT_TABLE}")


if __name__ == "__main__":
    main()
