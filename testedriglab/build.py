#!/usr/bin/env python3
from __future__ import annotations

import html
import json
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
ARTICLES_DIR = ROOT / "content" / "articles"
POSTS_DIR = ROOT / "content" / "posts"
I18N_DIR = ROOT / "content" / "i18n"
PRODUCT_URLS_FILE = ROOT / "content" / "product_urls.json"
ASSETS_DIR = ROOT / "assets"
COVERS_DIR = ASSETS_DIR / "covers"
DIST_DIR = ROOT / "dist"

SITE_NAME = "TestedRigLab"
SITE_URL = "https://testedriglab.com"
ORG_ID = f"{SITE_URL}/#organization"
WEBSITE_ID = f"{SITE_URL}/#website"
CONTACT_EMAIL = "editorcontact@testedriglab.com"

# Official social profile URLs for Organization sameAs (only add official homepages, never article URLs)
SOCIAL_SAME_AS: list[str] = []


def build_org_entity() -> dict:
    org: dict = {
        "@type": "Organization",
        "@id": ORG_ID,
        "name": SITE_NAME,
        "url": SITE_URL,
        "email": CONTACT_EMAIL,
        "logo": {
            "@type": "ImageObject",
            "url": f"{SITE_URL}/assets/favicon.svg",
        },
        "publishingPrinciples": f"{SITE_URL}/editorial-policy/",
        "contactPoint": {
            "@type": "ContactPoint",
            "contactType": "editorial",
            "email": CONTACT_EMAIL,
            "url": f"{SITE_URL}/contact/",
        },
    }
    if SOCIAL_SAME_AS:
        org["sameAs"] = SOCIAL_SAME_AS
    return org

# Optional verification & analytics (set when IDs/tokens are available)
IMPACT_SITE_VERIFICATION = "6d4f8a95-21c2-45a8-addc-d7539ec25cd9"
PARTNERBOOST_VERIFY_CODE = "32dc01246faccb7f5b3cad5016dd5033"
GSC_VERIFICATION_CONTENT = ""
GA4_MEASUREMENT_ID = "G-SG0GX2VXS5"
CLARITY_PROJECT_ID = "zvso3ou8hm"
CF_ANALYTICS_TOKEN = ""

LOCALE_CODES = ["en", "zh", "fr", "es", "ja"]
CATEGORY_SLUGS = [
    "holiday-gifts",
    "ai-tools",
    "pc-components-cooling",
    "monitors-displays",
    "keyboards-mice",
    "studio-audio-mics",
]
CATEGORY_ORDER = {slug: i for i, slug in enumerate(CATEGORY_SLUGS)}

POPULARITY_SCORE: dict[str, int] = {
    # Top 9 flagship picks (rows 1-3)
    "dji-osmo-pocket-3-review-video-kit": 100,
    "sony-wh-1000xm5-review-video-kit": 99,
    "logitech-mx-master-3s-review-video-kit": 98,
    "bose-quietcomfort-ultra-headphones-2nd-gen-review-video-kit": 97,
    "nintendo-switch-2-review-video-kit": 96,
    "bambu-lab-a1-mini-review-video-kit": 95,
    "keychron-q1-max-review-video-kit": 94,
    "ringconn-gen-3-review-video-kit": 93,
    "fujifilm-instax-mini-evo-review-video-kit": 92,
    # High-demand second tier
    "oura-ring-4-review-video-kit": 85,
    "anker-prime-power-bank-20k-220w-black-myth-review-video-kit": 84,
    "anker-prime-charger-250w-6-ports-ganprime-review-video-kit": 83,
    "shokz-openrun-pro-2-review-video-kit": 82,
    "insta360-go-3s-review-video-kit": 81,
    "ember-mug-2-review-video-kit": 80,
    "elevenlabs-ai-voice-review-video-kit": 79,
    "heygen-ai-video-review-video-kit": 78,
    "ugreen-nexode-100w-gan-charger-review-video-kit": 77,
    "theragun-sense-review-video-kit": 76,
    "rayneo-air-3s-review-video-kit": 75,
    "jbl-go-4-review-video-kit": 74,
    "loop-switch-2-review-video-kit": 73,
    "apple-airtag-2nd-gen-review-video-kit": 72,
    "best-ai-tools-for-creators-2026": 71,
    # Demote outdated seasonal posts
    "2026-christmas-tech-gift-guide": -10,
}

HOMEPAGE_HIDDEN_SLUGS: set[str] = {
    "2026-christmas-tech-gift-guide",
}

SORT_LABELS: dict[str, tuple[str, str]] = {
    "en": ("🔥 Most Popular", "🕒 Newest First"),
    "zh": ("🔥 热门推荐", "🕒 最新发布"),
    "fr": ("🔥 Populaires", "🕒 Plus récents"),
    "es": ("🔥 Populares", "🕒 Más recientes"),
    "ja": ("🔥 人気順", "🕒 新着順"),
}


def date_sort_num(d: str) -> int:
    digits = re.sub(r"[^0-9]", "", d or "")
    try:
        return int(digits[:8]) if len(digits) >= 8 else 0
    except ValueError:
        return 0

EXTRA_CATEGORY_META = {
    "holiday-gifts": {
        "en": {"nav": "Holiday Gifts", "name": "Holiday Gift Guides", "description": "Curated seasonal tech and creator gift guides backed by real buyer pros, hidden flaws, and budget tiers."},
        "zh": {"nav": "节日送礼", "name": "海外节日送礼榜单", "description": "结合国内外真实口碑与避坑点的圣诞/节日数码好物精选推荐。"},
        "fr": {"nav": "Cadeaux", "name": "Guides Cadeaux", "description": "Sélections tech et cadeaux vérifiées par les retours réels d'acheteurs."},
        "es": {"nav": "Regalos", "name": "Guías de Regalos", "description": "Selecciones de regalos tecnológicos verificadas con pros y contras reales."},
        "ja": {"nav": "ギフト特集", "name": "ホリデーギフト特集", "description": "実ユーザーの評価と注意点に基づく季節のガジェット・ギフト厳選ガイド。"},
    },
    "ai-tools": {
        "en": {"nav": "AI Tools", "name": "AI Tools & Deals", "description": "Honest, no-hype reviews of AI software, voice/video tools, and lifetime deals compared against monthly SaaS."},
        "zh": {"nav": "AI 工具", "name": "AI 工具与买断评测", "description": "不吹捧的海外 AI 工具与 AppSumo 买断软件真实评测与替代对比。"},
        "fr": {"nav": "Outils IA", "name": "Outils IA & Offres", "description": "Tests honnêtes d'outils IA, voix, vidéo et offres à vie."},
        "es": {"nav": "Herramientas IA", "name": "Herramientas IA", "description": "Reseñas honestas de software de IA y ofertas de pago único."},
        "ja": {"nav": "AIツール", "name": "AIツール＆買い切り比較", "description": "誇張なしのAIツール実測レビューと買い切り・サブスク比較。"},
    },
}


def ensure_extra_categories(loc: dict) -> dict:
    code = loc.get("code", "en")
    for slug, langs in EXTRA_CATEGORY_META.items():
        meta = langs.get(code, langs["en"])
        if slug not in loc["categories"]:
            loc["categories"][slug] = {
                "name": meta["name"],
                "description": meta["description"],
            }
        nav_key = "holidayGifts" if slug == "holiday-gifts" else "aiTools"
        if nav_key not in loc["nav"]:
            loc["nav"][nav_key] = meta["nav"]
    return loc


def to_youtube_embed(url: str) -> str:
    if not url:
        return ""
    u = url.strip()
    if "youtube.com/embed/" in u:
        return u
    m = re.search(r"(?:v=|youtu\.be/|shorts/)([A-Za-z0-9_-]{11})", u)
    if m:
        return f"https://www.youtube.com/embed/{m.group(1)}"
    return ""


def parse_frontmatter(raw: str) -> tuple[dict, str]:
    if not raw.startswith("---"):
        return {}, raw
    parts = raw.split("---", 2)
    if len(parts) < 3:
        return {}, raw
    meta = {}
    for line in parts[1].splitlines():
        if ":" not in line:
            continue
        k, v = line.split(":", 1)
        val = v.strip()
        if (val.startswith('"') and val.endswith('"')) or (val.startswith("'") and val.endswith("'")):
            val = val[1:-1]
        meta[k.strip()] = val
    return meta, parts[2].strip()


ARCHIVED_LINK_FALLBACKS = {
    "best-75-percent-mechanical-keyboards": "/category/keyboards-mice/",
    "best-ergonomic-mice-long-sessions": "/category/keyboards-mice/",
    "best-34-inch-ultrawide-monitors": "/category/monitors-displays/",
    "affiliate-disclosure": "/disclosure/",
}


def resolve_internal_guide_path(raw_path: str, prefix: str, valid_slugs: set[str] | None = None) -> str | None:
    clean = raw_path.strip()
    if clean.startswith("/guides/"):
        slug = clean.strip("/").split("/")[-1]
        if valid_slugs is not None and slug not in valid_slugs:
            fallback = ARCHIVED_LINK_FALLBACKS.get(slug)
            return loc_path(prefix, fallback) if fallback else None
    return loc_path(prefix, clean) if clean.startswith("/") else clean


def md_inline(text: str, prefix: str = "", valid_slugs: set[str] | None = None) -> str:
    s = esc(text)
    s = re.sub(r"\*\*(.+?)\*\*", r"<strong>\1</strong>", s)
    s = re.sub(r"\*(.+?)\*", r"<em>\1</em>", s)
    # External links (affiliate/reference)
    s = re.sub(
        r"\[([^\]]+)\]\((https?://[^)]+)\)",
        r'<a href="\2" target="_blank" rel="sponsored noopener noreferrer">\1</a>',
        s,
    )
    # Internal markdown links
    def _internal_md_link(m: re.Match) -> str:
        label, raw_path = m.group(1), m.group(2)
        target = resolve_internal_guide_path(raw_path, prefix, valid_slugs)
        if not target:
            return label
        return f'<a href="{esc(target)}">{label}</a>'

    s = re.sub(r"\[([^\]]+)\]\((/[^)]+)\)", _internal_md_link, s)

    # Convert backticked internal guide paths like `/guides/slug/` into real internal links
    def _backtick_guide_link(m: re.Match) -> str:
        raw_path = m.group(1)
        slug = raw_path.strip("/").split("/")[-1]
        label = slug.replace("-", " ").title()
        target = resolve_internal_guide_path(raw_path, prefix, valid_slugs)
        if not target:
            return esc(label)
        return f'<a href="{esc(target)}">{esc(label)}</a>'

    s = re.sub(r"`(/guides/[a-z0-9-]+/?)`", _backtick_guide_link, s)
    s = re.sub(r"`([^`]+)`", r"<code>\1</code>", s)
    return s


def extract_faqs_from_markdown(md_text: str) -> list[dict]:
    """Extract Q&A pairs from FAQ sections in Markdown posts for AEO FAQPage JSON-LD."""
    lines = md_text.splitlines()
    in_faq = False
    faqs: list[dict] = []
    cur_q = ""
    cur_a: list[str] = []

    def flush():
        nonlocal cur_q, cur_a
        if cur_q and cur_a:
            ans = " ".join(cur_a).strip()
            ans = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", ans)
            ans = re.sub(r"[*_`]", "", ans).strip()
            if ans:
                faqs.append({"question": cur_q, "answer": ans})
        cur_q = ""
        cur_a = []

    for raw in lines:
        s = raw.strip()
        if s.startswith("## "):
            heading = s[3:].strip()
            if re.search(r"(FAQ|Frequently Asked|常见问题|Questions fréquentes|Preguntas frecuentes|よくある質問)", heading, re.I):
                in_faq = True
                continue
            elif in_faq:
                flush()
                break
        if not in_faq:
            continue
        if not s or s == "---":
            continue
        m_h3 = re.match(r"^###\s+(.+)$", s)
        m_bold_q = re.match(r"^\*\*(?:Q?\d+[\.\):]?\s*)?(.+?[?？])\*\*\s*(.*)$", s)
        if m_h3:
            flush()
            cur_q = re.sub(r"[*_`]", "", m_h3.group(1)).strip()
        elif m_bold_q:
            flush()
            cur_q = m_bold_q.group(1).strip()
            if m_bold_q.group(2).strip():
                cur_a.append(m_bold_q.group(2).strip())
        elif cur_q:
            cur_a.append(s)
    flush()
    return faqs


def render_markdown_with_toc(md_text: str, prefix: str = "", valid_slugs: set[str] | None = None, hero_cover: str = "") -> tuple[str, list[tuple[str, str]]]:
    lines = md_text.splitlines()
    out: list[str] = []
    toc: list[tuple[str, str]] = []
    in_ul = False
    in_table = False
    table_rows: list[list[str]] = []
    sec_idx = 0

    def flush_ul():
        nonlocal in_ul
        if in_ul:
            out.append("</ul>")
            in_ul = False

    def flush_table():
        nonlocal in_table, table_rows
        if not in_table or not table_rows:
            in_table = False
            table_rows = []
            return
        header = table_rows[0]
        body = [r for r in table_rows[1:] if not all(re.match(r"^:?-{2,}:?$", c.strip()) for c in r)]
        th = "".join(f"<th>{md_inline(c.strip(), prefix, valid_slugs)}</th>" for c in header)
        trs = []
        for r in body:
            tds = "".join(f"<td>{md_inline(c.strip(), prefix, valid_slugs)}</td>" for c in r)
            trs.append(f"<tr>{tds}</tr>")
        out.append(f'<div class="table-wrap"><table class="spec-table"><thead><tr>{th}</tr></thead><tbody>{"".join(trs)}</tbody></table></div>')
        in_table = False
        table_rows = []

    for raw in lines:
        line = raw.rstrip()
        if line.strip().startswith("|") and line.strip().endswith("|"):
            flush_ul()
            in_table = True
            cells = [c for c in line.strip().strip("|").split("|")]
            table_rows.append(cells)
            continue
        elif in_table:
            flush_table()

        if re.match(r"^[-*]\s+", line):
            if not in_ul:
                out.append("<ul>")
                in_ul = True
            li_text = re.sub(r"^[-*]\s+", "", line)
            out.append(f"<li>{md_inline(li_text, prefix, valid_slugs)}</li>")
            continue
        else:
            flush_ul()

        if line.startswith("# "):
            # Skip duplicate H1 inside markdown body since header already renders H1
            continue
        elif re.match(r"^!\[([^\]]*)\]\(([^)]+)\)$", line.strip()):
            m_img = re.match(r"^!\[([^\]]*)\]\(([^)]+)\)$", line.strip())
            alt_t = esc(m_img.group(1))
            src_u = m_img.group(2).strip()
            # Skip broken internal agent placeholder tags or missing local files
            if src_u.startswith("image_agent_tag_") or (not src_u.startswith(("http://", "https://", "/"))):
                continue
            if src_u.startswith("/") and not (ROOT / src_u.lstrip("/")).exists():
                continue
            if hero_cover and src_u == hero_cover:
                continue
            src_esc = esc(src_u)
            cap = f"<figcaption>{alt_t}</figcaption>" if alt_t else ""
            out.append(f'<figure class="md-figure" style="margin:24px 0;text-align:center;"><img src="{src_esc}" alt="{alt_t}" width="1280" height="720" loading="lazy" style="max-width:100%;height:auto;border-radius:12px;" />{cap}</figure>')
        elif line.startswith("## "):
            sec_idx += 1
            heading = line[3:].strip()
            anchor = f"sec-{sec_idx}"
            toc.append((anchor, heading))
            out.append(f'<h2 id="{anchor}">{md_inline(heading, prefix, valid_slugs)}</h2>')
        elif line.startswith("### "):
            out.append(f"<h3>{md_inline(line[4:].strip(), prefix, valid_slugs)}</h3>")
        elif line.startswith("#### "):
            out.append(f"<h4>{md_inline(line[5:].strip(), prefix, valid_slugs)}</h4>")
        elif line.startswith("##### "):
            out.append(f"<h5>{md_inline(line[6:].strip(), prefix, valid_slugs)}</h5>")
        elif line.startswith("###### "):
            out.append(f"<h6>{md_inline(line[7:].strip(), prefix, valid_slugs)}</h6>")
        elif line.startswith("> "):
            out.append(f"<blockquote>{md_inline(line[2:].strip(), prefix, valid_slugs)}</blockquote>")
        elif line.strip() == "---":
            out.append("<hr />")
        elif line.strip() == "":
            continue
        else:
            out.append(f"<p>{md_inline(line, prefix, valid_slugs)}</p>")

    flush_ul()
    flush_table()
    return "\n".join(out), toc


UI_I18N = {
    "en": {
        "onThisPage": "On This Page",
        "topPickHeading": "Editor's Top Pick",
        "bestOverall": "Best Overall",
        "checkPrice": "Check Current Price",
        "watchVideo": "🎥 Watch Our Video Breakdown",
        "videoSub": "Hands-On Video Companion",
        "holidayBadge": "🎄 Seasonal Gift Guide",
        "aiBadge": "⚡ AI & Software Deals",
    },
    "zh": {
        "onThisPage": "本页目录",
        "topPickHeading": "编辑首选推荐",
        "bestOverall": "综合首选",
        "checkPrice": "查看最新价格",
        "watchVideo": "🎥 观看配套视频评测",
        "videoSub": "视频实测同步解读",
        "holidayBadge": "🎄 节日送礼专题",
        "aiBadge": "⚡ AI 工具与买断精选",
    },
    "fr": {
        "onThisPage": "Sommaire",
        "topPickHeading": "Notre choix n°1",
        "bestOverall": "Meilleur choix",
        "checkPrice": "Voir le prix actuel",
        "watchVideo": "🎥 Voir notre test vidéo",
        "videoSub": "Analyse vidéo complète",
        "holidayBadge": "🎄 Guide Cadeaux",
        "aiBadge": "⚡ Outils IA & Offres",
    },
    "es": {
        "onThisPage": "En esta página",
        "topPickHeading": "Nuestra elección n.º 1",
        "bestOverall": "Mejor opción",
        "checkPrice": "Ver precio actual",
        "watchVideo": "🎥 Ver análisis en video",
        "videoSub": "Guía en video complementaria",
        "holidayBadge": "🎄 Guía de Regalos",
        "aiBadge": "⚡ Herramientas IA",
    },
    "ja": {
        "onThisPage": "目次",
        "topPickHeading": "編集部イチオシ",
        "bestOverall": "総合ベスト",
        "checkPrice": "最新価格を見る",
        "watchVideo": "🎥 動画レビューを見る",
        "videoSub": "実測レビュー動画",
        "holidayBadge": "🎄 ホリデーギフト特集",
        "aiBadge": "⚡ AIツール＆買い切り",
    },
}


def get_ui(loc: dict) -> dict:
    return UI_I18N.get(loc.get("code", "en"), UI_I18N["en"])


def clean_studio_markdown(md_text: str) -> tuple[str, str, str]:
    """Strip visible SEO Title / Meta Description / duplicate FTC lines from body while extracting metadata."""
    seo_title = ""
    meta_desc = ""
    cleaned_lines = []
    for line in md_text.splitlines():
        s = line.strip()
        m_title = re.match(r"^(?:[-*]\s*)?\*\*(?:SEO Title|SEO\s*标题|Titre SEO|Título SEO|SEOタイトル)[:：]\*\*\s*(.+)$", s, re.I)
        if m_title:
            seo_title = m_title.group(1).strip()
            continue
        m_desc = re.match(r"^(?:[-*]\s*)?\*\*(?:Meta Description|元描述|Description méta|Meta descripción|メタディスクリプション)[:：]\*\*\s*(.+)$", s, re.I)
        if m_desc:
            meta_desc = m_desc.group(1).strip()
            continue
        if re.match(r"^(?:>\s*)?(?:\*\*|\*)?(?:FTC Affiliate Disclosure|FTC\s*联盟披露)[:：]", s, re.I):
            continue
        if "[VIDEO EMBED:" in s or "[VIDEO_EMBED:" in s:
            continue
        if re.match(r"^\*\*Updated\s+[A-Za-z]+\s+\d{4}\*\*$", s, re.I):
            continue
        if re.match(r"^##\s*SEO Title\s*&\s*Meta Description", s, re.I):
            continue
        cleaned_lines.append(line)
    return "\n".join(cleaned_lines).strip(), seo_title, meta_desc


def load_markdown_posts_for_lang(lang_code: str) -> list[dict]:
    if not POSTS_DIR.exists():
        return []
    posts = []
    for path in sorted(POSTS_DIR.glob("*.md"), reverse=True):
        # Prefer localized version content/posts/<lang>/<slug>.md when available
        target_path = path
        if lang_code != "en":
            loc_file = POSTS_DIR / lang_code / path.name
            if loc_file.exists():
                target_path = loc_file

        raw = target_path.read_text(encoding="utf-8")
        meta, raw_body = parse_frontmatter(raw)
        body, seo_title, meta_desc = clean_studio_markdown(raw_body)
        slug = meta.get("slug") or path.stem
        cat = meta.get("category") or "holiday-gifts"
        if cat not in CATEGORY_SLUGS:
            cat = "holiday-gifts"
        title = meta.get("title") or seo_title or slug.replace("-", " ").title()
        subtitle = meta_desc or meta.get("description") or meta.get("subtitle") or ""
        if subtitle == title:
            subtitle = ""
        if not subtitle:
            for ln in body.splitlines():
                t = ln.strip()
                if not t or t.startswith("#") or t.startswith(">") or t.startswith("|") or t.startswith("*") or t.startswith("-") or t.startswith("![") or t == "---":
                    continue
                plain = re.sub(r"\[([^\]]+)\]\([^)]+\)", r"\1", t)
                plain = re.sub(r"[*_`]", "", plain).strip()
                if len(plain) >= 20:
                    subtitle = plain[:125].rstrip() + ("..." if len(plain) > 125 else "")
                    break
        updated = meta.get("updatedAt") or meta.get("date") or "2026-12-13"
        cover_img = meta.get("coverImage") or ""
        if cover_img.startswith("/") and not (ROOT / cover_img.lstrip("/")).exists():
            cover_img = ""
        if not cover_img and not (COVERS_DIR / f"{slug}.jpg").exists():
            m_first_img = re.search(r"!\[[^\]]*\]\((https?://[^)]+)\)", body)
            if m_first_img:
                cover_img = m_first_img.group(1).strip()
        posts.append({
            "isMarkdown": True,
            "slug": slug,
            "category": cat,
            "title": title,
            "subtitle": subtitle,
            "metaDescription": meta_desc or subtitle or title,
            "author": meta.get("author") or "TestedRigLab Editorial Desk",
            "updatedDate": updated,
            "readTime": meta.get("readTime") or "6 min read",
            "coverImage": cover_img,
            "coverAlt": title,
            "videoEmbedUrl": meta.get("videoEmbedUrl") or "",
            "topPickName": meta.get("topPickName") or "",
            "topPickSummary": meta.get("topPickSummary") or "",
            "topPickUrl": meta.get("topPickUrl") or "",
            "featured": meta.get("featured", "false").lower() == "true",
            "markdownBody": body,
        })
    return posts


def esc(text: str) -> str:
    return html.escape(str(text), quote=True)


def count_words(text: str) -> int:
    return len(re.findall(r"[A-Za-z0-9]+(?:['’\-][A-Za-z0-9]+)*", text))


def collect_article_text(article: dict) -> str:
    parts = [
        article.get("title", ""),
        article.get("subtitle", ""),
        article["quickVerdict"].get("summary", ""),
    ]
    for pick in article["quickVerdict"].get("topPicks", []):
        parts.extend([pick.get("label", ""), pick.get("productName", ""), pick.get("oneLiner", "")])
    parts.extend(article.get("introParagraphs", []))
    for sec in article.get("buyingLogicSections", []):
        parts.append(sec.get("heading", ""))
        parts.extend(sec.get("paragraphs", []))
    for prod in article["comparisonTable"].get("products", []):
        parts.append(prod.get("name", ""))
        parts.append(prod.get("bestFor", ""))
        parts.extend(prod.get("specs", []))
        parts.extend(prod.get("pros", []))
        parts.extend(prod.get("cons", []))
    for pit in article.get("pitfalls", []):
        parts.extend([pit.get("title", ""), pit.get("detail", "")])
    mc = article.get("maintenanceAndConsumables", {})
    parts.append(mc.get("intro", ""))
    for item in mc.get("items", []):
        parts.extend([item.get("component", ""), item.get("interval", ""), item.get("estimatedCost", ""), item.get("notes", "")])
    for faq in article.get("faqs", []):
        parts.extend([faq.get("question", ""), faq.get("answer", "")])
    return " ".join(parts)


def validate_article(article: dict, path: Path, lang: str) -> tuple[int, list[str]]:
    errors = []
    slug = article.get("slug", "")
    if not slug:
        errors.append("Missing slug")
    cover_path = COVERS_DIR / f"{slug}.jpg"
    if not cover_path.exists():
        errors.append(f"Missing local cover image: {cover_path}")
    elif cover_path.stat().st_size < 10240:
        errors.append(f"Cover image unexpectedly small: {cover_path}")

    raw_json = path.read_text(encoding="utf-8")
    if re.search(r"https?://", raw_json):
        errors.append("External URL found in article JSON (forbidden before affiliate approval)")

    prods = article.get("comparisonTable", {}).get("products", [])
    if not (3 <= len(prods) <= 5):
        errors.append(f"Comparison table must have 3-5 products, found {len(prods)}")

    faqs = article.get("faqs", [])
    if not (4 <= len(faqs) <= 5):
        errors.append(f"FAQs must have 4-5 items, found {len(faqs)}")

    wc = count_words(collect_article_text(article))
    if lang == "en" and not (1000 <= wc <= 1400):
        errors.append(f"Word count {wc} outside required 1,000-1,400 range")
    elif lang != "en":
        char_len = len(collect_article_text(article).strip())
        if char_len < 1200:
            errors.append(f"Translated content too short ({char_len} chars)")

    return wc, errors


def loc_path(prefix: str, rel_path: str) -> str:
    if not rel_path.startswith("/"):
        rel_path = "/" + rel_path
    if not prefix:
        return rel_path
    if rel_path == "/":
        return f"/{prefix}/"
    return f"/{prefix}{rel_path}"


def render_layout(
    loc: dict,
    all_locales: list[dict],
    rel_path: str,
    title: str,
    description: str,
    body_html: str,
    active_nav: str = "",
    extra_head: str = "",
) -> str:
    prefix = loc["prefix"]
    canonical_path = loc_path(prefix, rel_path)
    canonical = f"{SITE_URL}{canonical_path}"

    hreflang_links = []
    lang_options = []
    for other in all_locales:
        other_url = loc_path(other["prefix"], rel_path)
        hreflang_links.append(
            f'<link rel="alternate" hreflang="{esc(other["hreflang"])}" href="{SITE_URL}{esc(other_url)}" />'
        )
        sel = " selected" if other["code"] == loc["code"] else ""
        lang_options.append(
            f'<option value="{esc(other_url)}" data-lang="{esc(other["code"])}"{sel}>{esc(other["label"])}</option>'
        )
    hreflang_links.append(
        f'<link rel="alternate" hreflang="x-default" href="{SITE_URL}{esc(loc_path("", rel_path))}" />'
    )

    nav = loc["nav"]
    ft = loc["footer"]
    cats_html = "".join(
        f'<li><a href="{esc(loc_path(prefix, f"/category/{slug}/"))}">{esc(loc["categories"][slug]["name"])}</a></li>'
        for slug in CATEGORY_SLUGS
    )

    analytics_parts = []
    if IMPACT_SITE_VERIFICATION:
        analytics_parts.append(f"<meta name='impact-site-verification' value='{esc(IMPACT_SITE_VERIFICATION)}'>")
    if PARTNERBOOST_VERIFY_CODE:
        analytics_parts.append(f'<meta name="partnerboostverifycode" content="{esc(PARTNERBOOST_VERIFY_CODE)}" />')
    if GSC_VERIFICATION_CONTENT:
        analytics_parts.append(f'<meta name="google-site-verification" content="{esc(GSC_VERIFICATION_CONTENT)}" />')
    if GA4_MEASUREMENT_ID:
        analytics_parts.append(
            f'<script async src="https://www.googletagmanager.com/gtag/js?id={esc(GA4_MEASUREMENT_ID)}"></script>'
            f'<script>window.dataLayer=window.dataLayer||[];function gtag(){{dataLayer.push(arguments);}}'
            f'gtag("js",new Date());gtag("config","{esc(GA4_MEASUREMENT_ID)}");</script>'
        )
    if CLARITY_PROJECT_ID:
        analytics_parts.append(
            f'<script>(function(c,l,a,r,i,t,y){{'
            f'c[a]=c[a]||function(){{(c[a].q=c[a].q||[]).push(arguments)}};'
            f't=l.createElement(r);t.async=1;t.src="https://www.clarity.ms/tag/"+i;'
            f'y=l.getElementsByTagName(r)[0];y.parentNode.insertBefore(t,y);'
            f'}})(window,document,"clarity","script","{esc(CLARITY_PROJECT_ID)}");</script>'
        )
    if CF_ANALYTICS_TOKEN:
        analytics_parts.append(
            f'<script defer src="https://static.cloudflareinsights.com/beacon.min.js" '
            f'data-cf-beacon=\'{{"token": "{esc(CF_ANALYTICS_TOKEN)}"}}\'></script>'
        )
    analytics_html = "\n  ".join(analytics_parts)

    return f"""<!DOCTYPE html>
<html lang="{esc(loc['htmlLang'])}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>{esc(title)}</title>
  <meta name="description" content="{esc(description)}" />
  <meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large, max-video-preview:-1" />
  <link rel="canonical" href="{esc(canonical)}" />
  {" ".join(hreflang_links)}
  <link rel="icon" href="/assets/favicon.svg" type="image/svg+xml" />
  <link rel="stylesheet" href="/assets/style.css?v=20261229b" />
  <meta property="og:site_name" content="{SITE_NAME}" />
  <meta property="og:type" content="{'article' if '/guides/' in rel_path else 'website'}" />
  <meta property="og:title" content="{esc(title)}" />
  <meta property="og:description" content="{esc(description)}" />
  <meta property="og:url" content="{esc(canonical)}" />
  {'<meta property="og:image" content="' + SITE_URL + '/assets/covers/dji-osmo-pocket-3-review-video-kit.jpg" />' if 'og:image' not in extra_head else ''}
  <meta name="twitter:card" content="summary_large_image" />
  <meta name="twitter:title" content="{esc(title)}" />
  <meta name="twitter:description" content="{esc(description)}" />
  {'<meta name="twitter:image" content="' + SITE_URL + '/assets/covers/dji-osmo-pocket-3-review-video-kit.jpg" />' if 'twitter:image' not in extra_head else ''}
  {analytics_html}
  {extra_head}
</head>
<body>
  <header class="site-header">
    <div class="container header-inner">
      <a class="brand" href="{esc(loc_path(prefix, '/'))}">
        <span class="brand-mark">TR</span>
        <span>
          {SITE_NAME}
          <span class="brand-sub">{esc(loc['brandSub'])}</span>
        </span>
      </a>
      <nav class="main-nav" aria-label="Primary Navigation">
        <a href="{esc(loc_path(prefix, '/'))}" class="{'active' if active_nav == 'home' else ''}">{esc(nav['guides'])}</a>
        <a href="{esc(loc_path(prefix, '/category/holiday-gifts/'))}" class="{'active' if active_nav == 'holiday-gifts' else ''}">{esc(nav['holidayGifts'])}</a>
        <a href="{esc(loc_path(prefix, '/category/ai-tools/'))}" class="{'active' if active_nav == 'ai-tools' else ''}">{esc(nav['aiTools'])}</a>
        <a href="{esc(loc_path(prefix, '/category/pc-components-cooling/'))}" class="{'active' if active_nav == 'pc-components-cooling' else ''}">{esc(nav['components'])}</a>
        <a href="{esc(loc_path(prefix, '/category/monitors-displays/'))}" class="{'active' if active_nav == 'monitors-displays' else ''}">{esc(nav['monitors'])}</a>
        <a href="{esc(loc_path(prefix, '/category/keyboards-mice/'))}" class="{'active' if active_nav == 'keyboards-mice' else ''}">{esc(nav['peripherals'])}</a>
        <a href="{esc(loc_path(prefix, '/category/studio-audio-mics/'))}" class="{'active' if active_nav == 'studio-audio-mics' else ''}">{esc(nav['audio'])}</a>
        <a href="{esc(loc_path(prefix, '/disclosure/'))}" class="{'active' if active_nav == 'disclosure' else ''}">{esc(nav['disclosure'])}</a>
        <a href="{esc(loc_path(prefix, '/about/'))}" class="{'active' if active_nav == 'about' else ''}">{esc(nav['about'])}</a>
        <div class="lang-switcher">
          <label for="lang-select" class="sr-only" style="position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0,0,0,0);">{esc(nav['languageLabel'])}</label>
          <select id="lang-select" class="lang-select" aria-label="{esc(nav['languageLabel'])}" onchange="if(this.value){{window.location.href=this.value;}}">
            {"".join(lang_options)}
          </select>
        </div>
      </nav>
    </div>
  </header>

  {body_html}

  <footer class="site-footer">
    <div class="container">
      <div class="footer-grid">
        <div>
          <h4>{SITE_NAME}</h4>
          <p>{esc(ft['blurb'])}</p>
          <p style="margin-top: 10px;"><a href="mailto:{CONTACT_EMAIL}">{CONTACT_EMAIL}</a></p>
        </div>
        <div>
          <h4>{esc(ft['categoriesHeading'])}</h4>
          <ul>{cats_html}</ul>
        </div>
        <div>
          <h4>{esc(ft['policiesHeading'])}</h4>
          <ul>
            <li><a href="{esc(loc_path(prefix, '/about/'))}">{esc(ft['aboutLink'])}</a></li>
            <li><a href="{esc(loc_path(prefix, '/editorial-policy/'))}">{esc(ft['editorialPolicyLink'])}</a></li>
            <li><a href="{esc(loc_path(prefix, '/disclosure/'))}">{esc(ft['disclosureLink'])}</a></li>
            <li><a href="{esc(loc_path(prefix, '/privacy/'))}">{esc(ft['privacyLink'])}</a></li>
            <li><a href="{esc(loc_path(prefix, '/contact/'))}">{esc(ft['contactLink'])}</a></li>
          </ul>
        </div>
      </div>
      <div class="footer-bottom">
        <span>{esc(ft['copyright'])}</span>
        <span>{esc(ft['note'])}</span>
      </div>
    </div>
  </footer>

  <script src="/assets/site.js?v=20261225a" defer></script>
</body>
</html>
"""


def clean_card_title(title: str) -> str:
    t = title or ""
    t = re.sub(r"\s*&\s*Video Kit\b", "", t, flags=re.I)
    t = re.sub(r"\s*与视频套件", "", t)
    t = re.sub(r"\s*(?:&|et)\s*kit\s+vid[ée]o\b", "", t, flags=re.I)
    t = re.sub(r"\s*y\s+kit\s+de\s+v[íi]deo\b", "", t, flags=re.I)
    t = re.sub(r"\s*[&＆]\s*(?:ビデオ|動画)キット", "", t)
    t = re.sub(r"\s{2,}", " ", t).strip(" :-–—")
    return t or title


def render_card(loc: dict, article: dict) -> str:
    prefix = loc["prefix"]
    href = loc_path(prefix, f"/guides/{article['slug']}/")
    cat_name = loc["categories"][article["category"]]["name"]
    cover_src = (
        article.get("coverImage")
        if article.get("isMarkdown") and article.get("coverImage") and (not article["coverImage"].startswith("/") or (ROOT / article["coverImage"].lstrip("/")).exists())
        else (
            f"/assets/covers/{article['slug']}.jpg"
            if (COVERS_DIR / f"{article['slug']}.jpg").exists()
            else (
                "/assets/covers/best-vps-hosting-for-creators-and-indie-builders-2026.jpg"
                if article.get("category") == "ai-tools" and re.search(r"vps|hosting|bandwagon|server", article.get("slug", ""), re.I)
                else (
                    "/assets/covers/best-ai-tools-for-creators-2026.jpg"
                    if article.get("category") == "ai-tools"
                    else "/assets/covers/best-75-percent-mechanical-keyboards.jpg"
                )
            )
        )
    )
    card_img_src = cover_src
    card_w, card_h = 1280, 720
    if cover_src.startswith("/assets/covers/") and not cover_src.startswith("/assets/covers/thumbs/"):
        thumb_name = Path(cover_src).name
        if (COVERS_DIR / "thumbs" / thumb_name).exists():
            card_img_src = f"/assets/covers/thumbs/{thumb_name}"
            card_w, card_h = 640, 360
    pop_score = POPULARITY_SCORE.get(article["slug"], 50)
    display_title = clean_card_title(article["title"])
    return f"""
    <article class="guide-card" data-category="{esc(article['category'])}" data-date="{esc(article['updatedDate'])}" data-pop="{pop_score}">
      <a class="guide-card-cover" href="{esc(href)}">
        <img src="{esc(card_img_src)}" alt="{esc(article['coverAlt'])}" width="{card_w}" height="{card_h}" loading="lazy" />
      </a>
      <div class="guide-card-body">
        <div class="guide-card-meta">
          <span>{esc(cat_name)}</span>
          <span class="date">{esc(article['updatedDate'])}</span>
        </div>
        <h3><a href="{esc(href)}">{esc(display_title)}</a></h3>
        <p>{esc(article['subtitle'])}</p>
        <div class="guide-card-footer">
          <span>{esc(article['readTime'])}</span>
          <a href="{esc(href)}">{esc(loc['home']['readGuide'])}</a>
        </div>
      </div>
    </article>
    """


def render_article_page(loc: dict, all_locales: list[dict], article: dict, related: list[dict], product_urls: dict[str, str], valid_slugs: set[str] | None = None) -> str:
    prefix = loc["prefix"]
    art_t = loc["article"]
    cat_name = loc["categories"][article["category"]]["name"]

    if article.get("isMarkdown"):
        return render_markdown_post_page(loc, all_locales, article, related, valid_slugs=valid_slugs)

    verdict = article["quickVerdict"]

    picks_html = []
    for pick in verdict["topPicks"]:
        official_url = product_urls[pick["productId"]]
        picks_html.append(f"""
        <div class="pick-item">
          <div>
            <span class="pick-badge">{esc(pick['label'])}</span>
            <div class="pick-name">{esc(pick['productName'])}</div>
            <p class="pick-oneliner">{esc(pick['oneLiner'])}</p>
          </div>
          <a class="ref-btn" href="{esc(official_url)}" target="_blank" rel="sponsored noopener noreferrer" data-product-id="{esc(pick['productId'])}">
            {esc(art_t['referenceSlot'])}
          </a>
        </div>
        """)

    intro_html = "".join(f"<p>{esc(p)}</p>" for p in article["introParagraphs"])
    toc_items: list[tuple[str, str]] = [("quick-verdict-heading", art_t["quickVerdict"])]
    sections_html = []
    for idx, sec in enumerate(article["buyingLogicSections"], start=1):
        sec_id = f"sec-{idx}"
        toc_items.append((sec_id, sec["heading"]))
        sections_html.append(
            f'<h2 id="{sec_id}">{esc(sec["heading"])}</h2>' + "".join(f"<p>{esc(p)}</p>" for p in sec["paragraphs"])
        )
    toc_items.append(("comparison-heading", art_t["comparisonHeading"]))
    toc_items.append(("pitfalls-heading", art_t["pitfallsHeading"]))
    toc_items.append(("maintenance-heading", art_t["maintenanceHeading"]))
    toc_items.append(("faq-heading", art_t["faqHeading"]))

    ct = article["comparisonTable"]
    spec_headers = "".join(f"<th>{esc(col)}</th>" for col in ct["specColumns"])
    rows_html = []
    for prod in ct["products"]:
        spec_cells = "".join(f"<td>{esc(val)}</td>" for val in prod["specs"])
        pros_li = "".join(f'<li class="pro">+ {esc(p)}</li>' for p in prod["pros"])
        cons_li = "".join(f'<li class="con">&minus; {esc(c)}</li>' for c in prod["cons"])
        rows_html.append(f"""
        <tr>
          <td>
            <span class="prod-title">{esc(prod['name'])}</span>
            <span class="prod-tier">{esc(prod['priceTier'])}</span>
          </td>
          {spec_cells}
          <td>{esc(prod['bestFor'])}</td>
          <td><ul class="pros-cons">{pros_li}{cons_li}</ul></td>
          <td>
            <a class="ref-btn ref-btn-secondary" href="{esc(product_urls[prod['productId']])}" target="_blank" rel="sponsored noopener noreferrer" data-product-id="{esc(prod['productId'])}">
              {esc(art_t['checkRef'])}
            </a>
          </td>
        </tr>
        """)

    pitfalls_html = [
        f'<div class="pitfall-card"><h3>{esc(pit["title"])}</h3><p>{esc(pit["detail"])}</p></div>'
        for pit in article["pitfalls"]
    ]

    mc = article["maintenanceAndConsumables"]
    mc_rows = [
        f"""<tr>
          <td><strong>{esc(item['component'])}</strong></td>
          <td>{esc(item['interval'])}</td>
          <td><span class="prod-tier">{esc(item['estimatedCost'])}</span></td>
          <td>{esc(item['notes'])}</td>
        </tr>"""
        for item in mc["items"]
    ]

    faqs_html = []
    faq_ld = []
    for idx, faq in enumerate(article["faqs"]):
        open_attr = " open" if idx == 0 else ""
        faqs_html.append(f"""
        <details class="faq-item"{open_attr}>
          <summary>{esc(faq['question'])}</summary>
          <p>{esc(faq['answer'])}</p>
        </details>
        """)
        faq_ld.append({
            "@type": "Question",
            "name": faq["question"],
            "acceptedAnswer": {"@type": "Answer", "text": faq["answer"]},
        })

    ld_json = json.dumps({"@context": "https://schema.org", "@type": "FAQPage", "mainEntity": faq_ld}, ensure_ascii=False)
    related_html = "".join(render_card(loc, r) for r in related[:3])

    ui = get_ui(loc)
    embed_src = to_youtube_embed(article.get("videoEmbedUrl", ""))
    video_html = (
        f"""
        <section class="video-review-box" aria-label="Video Review">
          <div class="video-review-header">
            <span>{esc(ui['watchVideo'])}</span>
            <span style="font-weight: 500; color: var(--ink-muted);">{esc(ui['videoSub'])}</span>
          </div>
          <div class="video-embed-wrap">
            <iframe src="{esc(embed_src)}" title="{esc(article['title'])}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy"></iframe>
          </div>
        </section>
        """
        if embed_src
        else ""
    )

    toc_html = "".join(f'<li><a href="#{esc(aid)}">{esc(label)}</a></li>' for aid, label in toc_items)
    top_pick = verdict["topPicks"][0] if verdict.get("topPicks") else None
    sidebar_pick_html = (
        f"""
        <div class="sidebar-card sidebar-pick-card">
          <h3>{esc(ui['topPickHeading'])}</h3>
          <span class="pick-badge">{esc(top_pick['label'])}</span>
          <div class="pick-name">{esc(top_pick['productName'])}</div>
          <p class="pick-oneliner">{esc(top_pick['oneLiner'])}</p>
          <a class="ref-btn" href="{esc(product_urls[top_pick['productId']])}" target="_blank" rel="sponsored noopener noreferrer">
            {esc(art_t['referenceSlot'])} →
          </a>
        </div>
        """
        if top_pick
        else ""
    )

    body = f"""
    <main class="article-container">
      <div class="disclosure-banner" role="note" aria-label="Editorial and Affiliate Disclosure">
        <strong>{esc(art_t['disclosureStrong'])}</strong>
        {esc(art_t['disclosureText'])} <a href="{esc(loc_path(prefix, '/disclosure/'))}">{esc(art_t['disclosureLink'])}</a>.
      </div>

      <nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="{esc(loc_path(prefix, '/'))}">{esc(art_t['home'])}</a> &rsaquo;
        <a href="{esc(loc_path(prefix, f"/category/{article['category']}/"))}">{esc(cat_name)}</a> &rsaquo;
        <span>{esc(article['title'])}</span>
      </nav>

      <div class="article-layout">
        <article class="article-main">
          <header class="article-header">
            <div class="eyebrow">{esc(cat_name)}</div>
            <h1>{esc(article['title'])}</h1>
            <p class="article-subtitle">{esc(article['subtitle'])}</p>
            <div class="article-byline">
              <span>{esc(art_t['by'])} <strong>{esc(article['author'])}</strong></span>
              <span>{esc(art_t['updated'])} {esc(article['updatedDate'])}</span>
              <span>{esc(article['readTime'])}</span>
            </div>
          </header>

          <figure class="article-cover">
            <img src="/assets/covers/{esc(article['slug'])}.jpg" alt="{esc(article['coverAlt'])}" width="1280" height="720" fetchpriority="high" />
            <figcaption>{esc(article['title'])} &mdash; {esc(art_t['coverCaptionSuffix'])}</figcaption>
          </figure>

          <section class="verdict-box" aria-labelledby="quick-verdict-heading">
            <h2 id="quick-verdict-heading">{esc(art_t['quickVerdict'])}</h2>
            <p class="verdict-summary">{esc(verdict['summary'])}</p>
            <div class="picks-list">{"".join(picks_html)}</div>
          </section>

          {video_html}

          <div class="article-body">
            {intro_html}
            {"".join(sections_html)}

            <h2 id="comparison-heading">{esc(art_t['comparisonHeading'])}</h2>
            <p>{esc(art_t['comparisonIntro'])}</p>
            <div class="table-wrap">
              <table class="spec-table">
                <thead>
                  <tr>
                    <th>{esc(art_t['colModel'])}</th>
                    {spec_headers}
                    <th>{esc(art_t['colBestFor'])}</th>
                    <th>{esc(art_t['colProsCons'])}</th>
                    <th>{esc(art_t['colReference'])}</th>
                  </tr>
                </thead>
                <tbody>{"".join(rows_html)}</tbody>
              </table>
            </div>

            <h2 id="pitfalls-heading">{esc(art_t['pitfallsHeading'])}</h2>
            <div class="pitfall-list">{"".join(pitfalls_html)}</div>

            <h2 id="maintenance-heading">{esc(art_t['maintenanceHeading'])}</h2>
            <p>{esc(mc['intro'])}</p>
            <div class="table-wrap">
              <table class="spec-table">
                <thead>
                  <tr>
                    <th>{esc(art_t['colComponent'])}</th>
                    <th>{esc(art_t['colInterval'])}</th>
                    <th>{esc(art_t['colEstCost'])}</th>
                    <th>{esc(art_t['colNotes'])}</th>
                  </tr>
                </thead>
                <tbody>{"".join(mc_rows)}</tbody>
              </table>
            </div>

            <h2 id="faq-heading">{esc(art_t['faqHeading'])}</h2>
            <div class="faq-list">{"".join(faqs_html)}</div>
          </div>
        </article>

        <aside class="article-sidebar" aria-label="Guide Navigation and Top Pick">
          {sidebar_pick_html}
          <details class="sidebar-card sidebar-group" open>
            <summary>{esc(ui['onThisPage'])}</summary>
            <ul class="toc-list">{toc_html}</ul>
          </details>
        </aside>
      </div>

      <section aria-labelledby="related-heading" style="margin-top: 48px;">
        <h2 id="related-heading" style="font-family: var(--font-serif); margin-bottom: 18px;">{esc(art_t['moreIn'])} {esc(cat_name)}</h2>
        <div class="guides-grid">{related_html}</div>
      </section>
    </main>
    """

    return render_layout(
        loc=loc,
        all_locales=all_locales,
        rel_path=f"/guides/{article['slug']}/",
        title=f"{article['title']} | {SITE_NAME}",
        description=article["metaDescription"],
        body_html=body,
        active_nav=article["category"],
        extra_head=f'<script type="application/ld+json">{ld_json}</script>',
    )


def render_markdown_post_page(loc: dict, all_locales: list[dict], post: dict, related: list[dict], valid_slugs: set[str] | None = None) -> str:
    prefix = loc["prefix"]
    art_t = loc["article"]
    ui = get_ui(loc)
    cat_name = loc["categories"][post["category"]]["name"]
    hero_cover = post.get("coverImage") or (
        f"/assets/covers/{post['slug']}.jpg"
        if (COVERS_DIR / f"{post['slug']}.jpg").exists()
        else ""
    )
    body_html_md, toc_items = render_markdown_with_toc(post["markdownBody"], prefix=prefix, valid_slugs=valid_slugs, hero_cover=hero_cover)
    toc_html = "".join(f'<li><a href="#{esc(aid)}">{esc(label)}</a></li>' for aid, label in toc_items)
    extracted_faqs = extract_faqs_from_markdown(post["markdownBody"])

    embed_src = to_youtube_embed(post.get("videoEmbedUrl", ""))
    video_html = (
        f"""
        <section class="video-review-box" aria-label="Video Review">
          <div class="video-review-header">
            <span>{esc(ui['watchVideo'])}</span>
            <span style="font-weight: 500; color: var(--ink-muted);">{esc(ui['videoSub'])}</span>
          </div>
          <div class="video-embed-wrap">
            <iframe src="{esc(embed_src)}" title="{esc(post['title'])}" allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture" allowfullscreen loading="lazy"></iframe>
          </div>
        </section>
        """
        if embed_src
        else ""
    )

    sidebar_pick_html = (
        f"""
        <div class="sidebar-card sidebar-pick-card">
          <h3>{esc(ui['topPickHeading'])}</h3>
          <span class="pick-badge">{esc(ui['bestOverall'])}</span>
          <div class="pick-name">{esc(post['topPickName'])}</div>
          <p class="pick-oneliner">{esc(post.get('topPickSummary', ''))}</p>
          <a class="ref-btn" href="{esc(post['topPickUrl'])}" target="_blank" rel="sponsored noopener noreferrer">
            {esc(ui['checkPrice'])} →
          </a>
        </div>
        """
        if post.get("topPickName") and post.get("topPickUrl")
        else ""
    )

    related_html = "".join(render_card(loc, r) for r in related[:3])
    subtitle_html = f'<p class="article-subtitle">{esc(post["subtitle"])}</p>' if post.get("subtitle") else ""
    body = f"""
    <main class="article-container">
      <div class="disclosure-banner" role="note" aria-label="Editorial and Affiliate Disclosure">
        <strong>{esc(art_t['disclosureStrong'])}</strong>
        {esc(art_t['disclosureText'])} <a href="{esc(loc_path(prefix, '/disclosure/'))}">{esc(art_t['disclosureLink'])}</a>.
      </div>

      <nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="{esc(loc_path(prefix, '/'))}">{esc(art_t['home'])}</a> &rsaquo;
        <a href="{esc(loc_path(prefix, f"/category/{post['category']}/"))}">{esc(cat_name)}</a> &rsaquo;
        <span>{esc(post['title'])}</span>
      </nav>

      <div class="article-layout">
        <article class="article-main">
          <header class="article-header">
            <div class="eyebrow">{esc(cat_name)}</div>
            <h1>{esc(post['title'])}</h1>
            {subtitle_html}
            <div class="article-byline">
              <span>{esc(art_t['by'])} <strong>{esc(post['author'])}</strong></span>
              <span>{esc(art_t['updated'])} {esc(post['updatedDate'])}</span>
              <span>{esc(post['readTime'])}</span>
            </div>
          </header>

          {f'''<figure class="article-cover">
            <img src="{esc(post.get('coverImage') or f'/assets/covers/{post["slug"]}.jpg')}" alt="{esc(post['title'])}" width="1280" height="720" fetchpriority="high" />
            <figcaption>{esc(post['title'])} &mdash; {esc(art_t['coverCaptionSuffix'])}</figcaption>
          </figure>''' if (post.get('coverImage') or (COVERS_DIR / f"{post['slug']}.jpg").exists()) else ''}

          {video_html}

          <div class="article-body md-body">
            {body_html_md}
          </div>
        </article>

        <aside class="article-sidebar" aria-label="Guide Navigation">
          {sidebar_pick_html}
          {f'<details class="sidebar-card sidebar-group" open><summary>{esc(ui["onThisPage"])}</summary><ul class="toc-list">{toc_html}</ul></details>' if toc_html else ''}
        </aside>
      </div>

      {f'<section aria-labelledby="related-heading" style="margin-top: 48px;"><h2 id="related-heading" style="font-family: var(--font-serif); margin-bottom: 18px;">{esc(art_t["moreIn"])} {esc(cat_name)}</h2><div class="guides-grid">{related_html}</div></section>' if related_html else ''}
    </main>
    """

    cover_path = post.get("coverImage") or (
        f"/assets/covers/{post['slug']}.jpg"
        if (COVERS_DIR / f"{post['slug']}.jpg").exists()
        else "/assets/covers/best-75-percent-mechanical-keyboards.jpg"
    )
    cover_abs = cover_path if cover_path.startswith("http") else f"{SITE_URL}{cover_path}"
    slug_val = post["slug"]
    cat_val = post["category"]
    page_url = f"{SITE_URL}{loc_path(prefix, f'/guides/{slug_val}/')}"
    cat_url = f"{SITE_URL}{loc_path(prefix, f'/category/{cat_val}/')}"
    home_url = f"{SITE_URL}{loc_path(prefix, '/')}"
    article_ld = {
        "@context": "https://schema.org",
        "@type": "Article",
        "@id": f"{page_url}#article",
        "headline": post["title"],
        "description": post["metaDescription"],
        "image": [cover_abs],
        "datePublished": post["updatedDate"],
        "dateModified": post["updatedDate"],
        "inLanguage": loc["htmlLang"],
        "author": {"@id": ORG_ID, "@type": "Organization", "name": post["author"], "url": f"{SITE_URL}/about/"},
        "publisher": {"@id": ORG_ID},
        "isPartOf": {"@id": WEBSITE_ID},
        "mainEntityOfPage": {"@type": "WebPage", "@id": page_url},
    }
    breadcrumb_ld = {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": art_t["home"], "item": home_url},
            {"@type": "ListItem", "position": 2, "name": cat_name, "item": cat_url},
            {"@type": "ListItem", "position": 3, "name": post["title"], "item": page_url},
        ],
    }
    faq_script = ""
    if extracted_faqs:
        faq_ld = {
            "@context": "https://schema.org",
            "@type": "FAQPage",
            "mainEntity": [
                {
                    "@type": "Question",
                    "name": f["question"],
                    "acceptedAnswer": {"@type": "Answer", "text": f["answer"]},
                }
                for f in extracted_faqs
            ],
        }
        faq_script = f'\n  <script type="application/ld+json">{json.dumps(faq_ld, ensure_ascii=False)}</script>'
    extra_head = (
        f'<meta property="og:image" content="{esc(cover_abs)}" />\n  '
        f'<meta name="twitter:image" content="{esc(cover_abs)}" />\n  '
        f'<script type="application/ld+json">{json.dumps(article_ld, ensure_ascii=False)}</script>\n  '
        f'<script type="application/ld+json">{json.dumps(breadcrumb_ld, ensure_ascii=False)}</script>'
        f'{faq_script}'
    )

    return render_layout(
        loc=loc,
        all_locales=all_locales,
        rel_path=f"/guides/{post['slug']}/",
        title=f"{post['title']} | {SITE_NAME}",
        description=post["metaDescription"],
        body_html=body,
        active_nav=post["category"],
        extra_head=extra_head,
    )


def render_homepage(loc: dict, all_locales: list[dict], articles: list[dict]) -> str:
    prefix = loc["prefix"]
    hm = loc["home"]
    home_articles = [a for a in articles if a["slug"] not in HOMEPAGE_HIDDEN_SLUGS]
    pills = [f'<button type="button" class="pill active" data-filter-category="all">{esc(hm["allGuides"])} ({len(home_articles)})</button>']
    for slug in CATEGORY_SLUGS:
        count = sum(1 for a in home_articles if a["category"] == slug)
        pills.append(f'<button type="button" class="pill" data-filter-category="{slug}">{esc(loc["categories"][slug]["name"])} ({count})</button>')

    stat_items = []
    for idx, (val, label) in enumerate(hm["stats"]):
        display_val = str(len(home_articles)) if idx == 0 else (str(len(CATEGORY_SLUGS)) if idx == 1 else val)
        stat_items.append(
            f'<div class="stat-item"><strong class="stat-value">{esc(display_val)}</strong>'
            f'<span class="stat-label">{esc(label)}</span></div>'
        )
    stats_html = "".join(stat_items)
    cards = "".join(render_card(loc, a) for a in home_articles)
    sort_pop_label, sort_new_label = SORT_LABELS.get(loc["code"], SORT_LABELS["en"])
    featured_html = ""

    body = f"""
    <main class="container">
      <div class="disclosure-banner" role="note" aria-label="Editorial and Affiliate Disclosure">
        <strong>{esc(hm['disclosureStrong'])}</strong>
        {esc(hm['disclosureText'])} <a href="{esc(loc_path(prefix, '/disclosure/'))}">{esc(hm['disclosureLink'])}</a>
      </div>

      <section class="hero">
        <div class="eyebrow">{esc(hm['eyebrow'])}</div>
        <h1>{esc(hm['heroTitle'])}</h1>
        <p class="lead">{esc(hm['heroLead'])}</p>
        <div class="hero-stats">{stats_html}</div>
      </section>

      {featured_html}

      <section aria-label="Filter buying guides">
        <div class="filter-bar">
          <div class="category-pills">{"".join(pills)}</div>
          <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap;">
            <select id="guide-sort" class="search-input" style="max-width:170px;" aria-label="Sort guides">
              <option value="popular">{esc(sort_pop_label)}</option>
              <option value="newest">{esc(sort_new_label)}</option>
            </select>
            <input type="search" id="guide-search" class="search-input" placeholder="{esc(hm['searchPlaceholder'])}" aria-label="{esc(hm['searchPlaceholder'])}" />
          </div>
        </div>
        <div class="guides-grid">{cards}</div>
      </section>
    </main>
    """
    home_ld = {
        "@context": "https://schema.org",
        "@graph": [
            build_org_entity(),
            {
                "@type": "WebSite",
                "@id": WEBSITE_ID,
                "name": SITE_NAME,
                "url": f"{SITE_URL}{loc_path(prefix, '/')}",
                "inLanguage": loc["htmlLang"],
                "description": hm["description"],
                "publisher": {"@id": ORG_ID},
            },
        ],
    }
    return render_layout(
        loc=loc,
        all_locales=all_locales,
        rel_path="/",
        title=hm["title"],
        description=hm["description"],
        body_html=body,
        active_nav="home",
        extra_head=f'<script type="application/ld+json">{json.dumps(home_ld, ensure_ascii=False)}</script>',
    )


def render_category_page(loc: dict, all_locales: list[dict], cat_slug: str, articles: list[dict]) -> str:
    prefix = loc["prefix"]
    cat = loc["categories"][cat_slug]
    cards = "".join(render_card(loc, a) for a in articles)
    body = f"""
    <main class="container">
      <nav class="breadcrumb" aria-label="Breadcrumb">
        <a href="{esc(loc_path(prefix, '/'))}">{esc(loc['article']['home'])}</a> &rsaquo; <span>{esc(cat['name'])}</span>
      </nav>
      <section class="hero" style="padding: 32px 0 28px;">
        <div class="eyebrow">{esc(loc['home']['categoryArchive'])}</div>
        <h1>{esc(cat['name'])}</h1>
        <p class="lead">{esc(cat['description'])}</p>
      </section>
      <div class="guides-grid" style="margin-top: 32px;">{cards}</div>
    </main>
    """
    home_url = f"{SITE_URL}{loc_path(prefix, '/')}"
    cat_url = f"{SITE_URL}{loc_path(prefix, f'/category/{cat_slug}/')}"
    breadcrumb_ld = {
        "@context": "https://schema.org",
        "@type": "BreadcrumbList",
        "itemListElement": [
            {"@type": "ListItem", "position": 1, "name": loc["article"]["home"], "item": home_url},
            {"@type": "ListItem", "position": 2, "name": cat["name"], "item": cat_url},
        ],
    }
    itemlist_ld = {
        "@context": "https://schema.org",
        "@type": "ItemList",
        "name": cat["name"],
        "description": cat["description"],
        "itemListElement": [
            {
                "@type": "ListItem",
                "position": idx,
                "name": a["title"],
                "url": f"{SITE_URL}{loc_path(prefix, '/guides/' + a['slug'] + '/')}",
            }
            for idx, a in enumerate(articles, start=1)
        ],
    }
    extra_head = (
        f'<script type="application/ld+json">{json.dumps(breadcrumb_ld, ensure_ascii=False)}</script>\n  '
        f'<script type="application/ld+json">{json.dumps(itemlist_ld, ensure_ascii=False)}</script>'
    )
    return render_layout(
        loc=loc,
        all_locales=all_locales,
        rel_path=f"/category/{cat_slug}/",
        title=f"{cat['name']} | {SITE_NAME}",
        description=cat["description"],
        body_html=body,
        active_nav=cat_slug,
        extra_head=extra_head,
    )


def render_404_page(loc: dict, all_locales: list[dict]) -> str:
    prefix = loc["prefix"]
    cat_links = "".join(
        f'<a class="pill" href="{esc(loc_path(prefix, f"/category/{slug}/"))}">{esc(loc["categories"][slug]["name"])}</a>'
        for slug in CATEGORY_SLUGS
    )
    body = f"""
    <main class="container" style="padding: 72px 0; text-align: center; max-width: 720px;">
      <div class="eyebrow">404 &mdash; Page Not Found</div>
      <h1 style="margin: 12px 0 16px;">We couldn't find that buying guide.</h1>
      <p class="lead" style="margin: 0 auto 28px;">The page may have moved or been updated. Explore our latest independent reviews and comparisons below.</p>
      <div style="margin-bottom: 28px;">
        <a class="ref-btn" href="{esc(loc_path(prefix, '/'))}">Back to TestedRigLab Home &rarr;</a>
      </div>
      <div class="category-pills" style="justify-content: center;">{cat_links}</div>
    </main>
    """
    return render_layout(
        loc=loc,
        all_locales=all_locales,
        rel_path="/404.html",
        title=f"Page Not Found (404) | {SITE_NAME}",
        description="The requested guide could not be found. Browse all independent hardware and AI tool reviews on TestedRigLab.",
        body_html=body,
        active_nav="",
        extra_head='<meta name="robots" content="noindex, follow" />',
    )


def generate_llms_txt(en_loc: dict, en_articles: list[dict]) -> str:
    lines = [
        f"# {SITE_NAME}",
        "",
        f"> Independent hardware, creator gear, and AI tool reviews with real buyer flaws, comparison tables, and transparent recommendations ({SITE_URL}).",
        "",
        "## Core Pages",
        f"- [Home]({SITE_URL}/): Browse all independent buying guides and comparisons.",
        f"- [About TestedRigLab]({SITE_URL}/about/): Who we are and how we evaluate hardware and creator tools.",
        f"- [Editorial Policy]({SITE_URL}/editorial-policy/): Methodology, testing standards, and update policy.",
        f"- [Affiliate Disclosure]({SITE_URL}/disclosure/): Reader-supported FTC disclosure.",
        f"- [Contact]({SITE_URL}/contact/): Editorial contact ({CONTACT_EMAIL}).",
        "",
        "## Categories",
    ]
    for slug in CATEGORY_SLUGS:
        cat = en_loc["categories"][slug]
        lines.append(f"- [{cat['name']}]({SITE_URL}/category/{slug}/): {cat['description']}")
    lines.append("")
    lines.append("## Buying Guides & Reviews")
    for art in en_articles:
        desc = (art.get("metaDescription") or art.get("subtitle") or "").replace("\n", " ").strip()
        lines.append(f"- [{art['title']}]({SITE_URL}/guides/{art['slug']}/) (Updated {art['updatedDate']}): {desc}")
    lines.append("")
    return "\n".join(lines)


def render_static_pages(loc: dict, all_locales: list[dict]) -> list[tuple[str, str]]:
    rendered = []
    for slug in ["about", "editorial-policy", "disclosure", "privacy", "contact"]:
        page = loc["staticPages"][slug]
        body = f'<main class="prose-container"><div class="prose-page">{page["html"]}</div></main>'
        rendered.append((
            slug,
            render_layout(
                loc=loc,
                all_locales=all_locales,
                rel_path=f"/{slug}/",
                title=f"{page['title']} | {SITE_NAME}",
                description=page["description"],
                body_html=body,
                active_nav=slug,
            ),
        ))
    return rendered


def main() -> int:
    if not PRODUCT_URLS_FILE.exists():
        print(f"Missing product URLs file: {PRODUCT_URLS_FILE}", file=sys.stderr)
        return 1
    product_urls: dict[str, str] = json.loads(PRODUCT_URLS_FILE.read_text(encoding="utf-8"))

    locales = []
    for code in LOCALE_CODES:
        i18n_file = I18N_DIR / f"{code}.json"
        if not i18n_file.exists():
            print(f"Missing locale file: {i18n_file}", file=sys.stderr)
            return 1
        locales.append(ensure_extra_categories(json.loads(i18n_file.read_text(encoding="utf-8"))))

    articles_by_lang: dict[str, list[dict]] = {}
    all_errors = []

    for loc in locales:
        code = loc["code"]
        src_dir = ARTICLES_DIR if code == "en" else ARTICLES_DIR / code
        files = sorted(src_dir.glob("*.json")) if src_dir.exists() else []
        lang_articles = []
        if files:
            print(f"Validating {code} ({len(files)} articles)...")
        for path in files:
            data = json.loads(path.read_text(encoding="utf-8"))
            wc, errs = validate_article(data, path, code)
            for pick in data.get("quickVerdict", {}).get("topPicks", []):
                pid = pick.get("productId", "")
                if pid not in product_urls or not product_urls[pid].startswith("https://"):
                    errs.append(f"Missing official HTTPS URL for topPick productId: {pid}")
            for prod in data.get("comparisonTable", {}).get("products", []):
                pid = prod.get("productId", "")
                if pid not in product_urls or not product_urls[pid].startswith("https://"):
                    errs.append(f"Missing official HTTPS URL for table productId: {pid}")
            status = "OK" if not errs else "FAIL"
            print(f"  [{status}] [{code}] {path.name}: {wc} Latin words / {len(collect_article_text(data))} chars")
            if errs:
                for e in errs:
                    print(f"       - {e}")
                all_errors.append((f"{code}/{path.name}", errs))
            lang_articles.append(data)
        lang_md_posts = load_markdown_posts_for_lang(code)
        lang_articles.extend(lang_md_posts)
        lang_articles.sort(key=lambda a: (-POPULARITY_SCORE.get(a["slug"], 50), -date_sort_num(a.get("updatedDate", "")), a["slug"]))
        articles_by_lang[code] = lang_articles

    if all_errors:
        print(f"\nValidation failed for {len(all_errors)} item(s).", file=sys.stderr)
        return 1

    if DIST_DIR.exists():
        shutil.rmtree(DIST_DIR)
    DIST_DIR.mkdir(parents=True, exist_ok=True)
    shutil.copytree(ASSETS_DIR, DIST_DIR / "assets")

    urls: list[tuple[str, str]] = []
    for loc in locales:
        code = loc["code"]
        prefix = loc["prefix"]
        out_root = DIST_DIR if not prefix else DIST_DIR / prefix
        out_root.mkdir(parents=True, exist_ok=True)
        articles = articles_by_lang[code]
        latest_site_date = max((a.get("updatedDate", "2026-12-12") for a in articles), default="2026-12-12")

        # Homepage
        (out_root / "index.html").write_text(render_homepage(loc, locales, articles), encoding="utf-8")
        urls.append((f"{SITE_URL}{loc_path(prefix, '/')}", latest_site_date))

        # Articles
        valid_slugs = {a["slug"] for a in articles}
        for art in articles:
            related = [a for a in articles if a["category"] == art["category"] and a["slug"] != art["slug"]]
            out_dir = out_root / "guides" / art["slug"]
            out_dir.mkdir(parents=True, exist_ok=True)
            (out_dir / "index.html").write_text(render_article_page(loc, locales, art, related, product_urls, valid_slugs=valid_slugs), encoding="utf-8")
            slug = art["slug"]
            urls.append((f"{SITE_URL}{loc_path(prefix, f'/guides/{slug}/')}", art.get("updatedDate", latest_site_date)))

        # Categories
        for cat_slug in CATEGORY_SLUGS:
            cat_articles = [a for a in articles if a["category"] == cat_slug]
            cat_latest = max((a.get("updatedDate", latest_site_date) for a in cat_articles), default=latest_site_date)
            out_dir = out_root / "category" / cat_slug
            out_dir.mkdir(parents=True, exist_ok=True)
            (out_dir / "index.html").write_text(render_category_page(loc, locales, cat_slug, cat_articles), encoding="utf-8")
            urls.append((f"{SITE_URL}{loc_path(prefix, f'/category/{cat_slug}/')}", cat_latest))

        # Static trust pages
        for slug, page_html in render_static_pages(loc, locales):
            out_dir = out_root / slug
            out_dir.mkdir(parents=True, exist_ok=True)
            (out_dir / "index.html").write_text(page_html, encoding="utf-8")
            urls.append((f"{SITE_URL}{loc_path(prefix, f'/{slug}/')}", latest_site_date))

    # Custom 404 page (Technical SEO)
    en_loc = locales[0]
    (DIST_DIR / "404.html").write_text(render_404_page(en_loc, locales), encoding="utf-8")

    # GEO llms.txt index for AI search engines
    (DIST_DIR / "llms.txt").write_text(generate_llms_txt(en_loc, articles_by_lang["en"]), encoding="utf-8")

    # Apache / LiteSpeed .htaccess for Hostinger (HTTPS, Compression, Caching, Custom 404)
    htaccess = """ErrorDocument 404 /404.html

<IfModule mod_rewrite.c>
  RewriteEngine On
  RewriteCond %{HTTPS} !=on
  RewriteRule ^ https://%{HTTP_HOST}%{REQUEST_URI} [L,R=301]
</IfModule>

<IfModule mod_deflate.c>
  AddOutputFilterByType DEFLATE text/html text/plain text/xml text/css text/javascript application/javascript application/json application/xml image/svg+xml
</IfModule>

<IfModule mod_expires.c>
  ExpiresActive On
  ExpiresByType image/jpeg "access plus 1 year"
  ExpiresByType image/png "access plus 1 year"
  ExpiresByType image/webp "access plus 1 year"
  ExpiresByType image/svg+xml "access plus 1 year"
  ExpiresByType text/css "access plus 1 month"
  ExpiresByType application/javascript "access plus 1 month"
</IfModule>
"""
    (DIST_DIR / ".htaccess").write_text(htaccess, encoding="utf-8")

    sitemap_items = "\n".join(f"  <url><loc>{u}</loc><lastmod>{lm}</lastmod></url>" for u, lm in urls)
    sitemap = f"""<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
{sitemap_items}
</urlset>
"""
    (DIST_DIR / "sitemap.xml").write_text(sitemap, encoding="utf-8")
    robots_txt = "\n".join([
        "# Search engines & AI answer/citation crawlers (SEO + AEO + GEO)",
        "User-agent: Googlebot",
        "Allow: /",
        "",
        "User-agent: Bingbot",
        "Allow: /",
        "",
        "User-agent: Applebot",
        "Allow: /",
        "",
        "User-agent: OAI-SearchBot",
        "Allow: /",
        "",
        "User-agent: ChatGPT-User",
        "Allow: /",
        "",
        "User-agent: PerplexityBot",
        "Allow: /",
        "",
        "User-agent: Perplexity-User",
        "Allow: /",
        "",
        "User-agent: Claude-SearchBot",
        "Allow: /",
        "",
        "User-agent: Claude-User",
        "Allow: /",
        "",
        "# Block pure bulk scraping / third-party SEO crawlers",
        "User-agent: Bytespider",
        "Disallow: /",
        "",
        "User-agent: CCBot",
        "Disallow: /",
        "",
        "User-agent: AhrefsBot",
        "Disallow: /",
        "",
        "User-agent: SemrushBot",
        "Disallow: /",
        "",
        "User-agent: MJ12bot",
        "Disallow: /",
        "",
        "User-agent: DotBot",
        "Disallow: /",
        "",
        "User-agent: *",
        "Allow: /",
        f"Sitemap: {SITE_URL}/sitemap.xml",
        f"# AI Index: {SITE_URL}/llms.txt",
        "",
    ])
    (DIST_DIR / "robots.txt").write_text(robots_txt, encoding="utf-8")
    (DIST_DIR / "googlec89bac0e5283c694.html").write_text(
        "google-site-verification: googlec89bac0e5283c694.html\n",
        encoding="utf-8",
    )

    print(f"\nBuild succeeded! Generated {len(urls)} pages across {len(locales)} languages in {DIST_DIR}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
