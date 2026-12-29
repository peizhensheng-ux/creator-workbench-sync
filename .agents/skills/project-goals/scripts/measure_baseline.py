#!/usr/bin/env python3
"""Read-only live baseline measurement script for creator-workbench-sync.

Measures hard numeric metrics across TestedRigLab, Creator Workbench,
Agent Swarm, and Dual-Machine Sync without modifying databases, dist/,
tsconfig.tsbuildinfo, or __pycache__.
"""

from __future__ import annotations

import argparse
import ast
import os
import re
import sqlite3
import subprocess
import sys
from pathlib import Path

if hasattr(sys.stdout, "reconfigure"):
    sys.stdout.reconfigure(encoding="utf-8")

REPO = Path(__file__).resolve().parents[4]
LANGS = ("zh", "fr", "es", "ja")
AFFILIATE_RE = re.compile(
    r"testedriglab-20|bandwagonhost\.com/aff|awin|sjv\.io|pxf\.io|impact\.com|amzn\.to|amazon\.",
    re.IGNORECASE,
)
PLACEHOLDER_RE = re.compile(r"yourtag-20|PLACEHOLDER")
GA4_ID_RE = re.compile(r"\bG-[A-Z0-9]{6,}\b")
RAW_SECRET_PATTERNS = [
    ("monid_live", re.compile(r"monid_live_[A-Za-z0-9]{10,}")),
    ("github_token", re.compile(r"gh[pousr]_[A-Za-z0-9_]{20,}")),
    ("impact_sid", re.compile(r"IR[A-Za-z0-9]{20,}")),
    ("impact_token", re.compile(r"CdAFJE~[A-Za-z0-9~._-]+")),
]


def _extract_product_match_words(name_en: str | None) -> list[str]:
    return [w for w in (name_en or "").lower().replace("-", " ").split() if len(w) > 2]


def measure_testedriglab() -> tuple[dict, bool]:
    site_dir = REPO / "testedriglab"
    posts_root = site_dir / "content" / "posts"
    en_posts = sorted(posts_root.glob("*.md"))
    en_slugs = {p.stem for p in en_posts}
    lang_slugs = {l: {p.stem for p in (posts_root / l).glob("*.md")} for l in LANGS}
    missing_by_lang = {l: sorted(en_slugs - lang_slugs[l]) for l in LANGS}

    covers_dir = site_dir / "assets" / "covers"
    thumbs_dir = covers_dir / "thumbs"
    cover_stems = {p.stem for p in covers_dir.glob("*") if p.is_file()} if covers_dir.exists() else set()
    thumb_stems = {p.stem for p in thumbs_dir.glob("*") if p.is_file()} if thumbs_dir.exists() else set()

    posts_with_cover = sum(1 for s in en_slugs if s in cover_stems)
    posts_with_thumb = sum(1 for s in en_slugs if s in thumb_stems)
    five_lang_complete = sum(1 for s in en_slugs if all(s in lang_slugs[l] for l in LANGS))

    posts_with_aff = 0
    placeholder_hits = 0
    monetization_ready = 0
    for p in en_posts:
        slug = p.stem
        text = p.read_text(encoding="utf-8", errors="ignore")
        has_aff = bool(AFFILIATE_RE.search(text))
        has_placeholder = bool(PLACEHOLDER_RE.search(text))
        if has_aff:
            posts_with_aff += 1
        if has_placeholder:
            placeholder_hits += 1
        if (
            all(slug in lang_slugs[l] for l in LANGS)
            and slug in cover_stems
            and slug in thumb_stems
            and has_aff
            and not has_placeholder
        ):
            monetization_ready += 1

    # Run audit_site.py unchanged as subprocess
    audit_script = site_dir / "audit_site.py"
    audit_env = os.environ.copy()
    audit_env["PYTHONDONTWRITEBYTECODE"] = "1"
    audit_proc = subprocess.run(
        [sys.executable, str(audit_script)],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
        env=audit_env,
    )
    audit_out = (audit_proc.stdout or "") + (audit_proc.stderr or "")
    m_issues = re.search(r"Found\s+(\d+)\s+issue", audit_out)
    audit_issues = int(m_issues.group(1)) if m_issues else (0 if audit_proc.returncode == 0 else -1)
    m_sd = re.search(r"Structured Data:\s*(\d+)\s*Article\s*JSON-LD\s*\|\s*(\d+)\s*FAQPage\s*JSON-LD", audit_out)
    article_ld = int(m_sd.group(1)) if m_sd else 0
    faq_ld = int(m_sd.group(2)) if m_sd else 0

    dist_dir = site_dir / "dist"
    html_files = list(dist_dir.rglob("*.html")) if dist_dir.exists() else []
    guide_pages = sum(1 for p in html_files if "guides" in p.parts)

    # Check GA4 live status
    ga4_ids: set[str] = set()
    dist_index = dist_dir / "index.html"
    if dist_index.exists():
        idx_text = dist_index.read_text(encoding="utf-8", errors="ignore")
        ga4_ids.update(GA4_ID_RE.findall(idx_text))
    elif (site_dir / "build.py").exists():
        bp_text = (site_dir / "build.py").read_text(encoding="utf-8", errors="ignore")
        ga4_ids.update(GA4_ID_RE.findall(bp_text))
    real_ga4_ids = sorted(i for i in ga4_ids if i != "G-XXXXXXXXXX")
    ga4_live = len(real_ga4_ids) > 0

    # Parse External 4-Gate Acceptance from SWARM_STATE.md
    swarm_state = REPO / "SWARM_STATE.md"
    gates_done = 0
    gates_total = 0
    if swarm_state.exists():
        in_section = False
        for line in swarm_state.read_text(encoding="utf-8", errors="ignore").splitlines():
            if "四格验收进度" in line:
                in_section = True
                continue
            if in_section:
                if line.startswith("#"):
                    break
                stripped = line.strip()
                if stripped.startswith("- [x]") or stripped.startswith("- [X]"):
                    gates_done += 1
                    gates_total += 1
                elif stripped.startswith("- [ ]"):
                    gates_total += 1

    hard_ok = (audit_proc.returncode == 0 and audit_issues == 0)
    data = {
        "en_posts": len(en_posts),
        "five_lang_complete": five_lang_complete,
        "missing_by_lang": missing_by_lang,
        "covers": posts_with_cover,
        "thumbs": posts_with_thumb,
        "aff_posts": posts_with_aff,
        "placeholder_hits": placeholder_hits,
        "monetization_ready": monetization_ready,
        "audit_rc": audit_proc.returncode,
        "audit_issues": audit_issues,
        "article_ld": article_ld,
        "faq_ld": faq_ld,
        "dist_html": len(html_files),
        "guide_pages": guide_pages,
        "ga4_live": ga4_live,
        "ga4_ids": real_ga4_ids,
        "gates_done": gates_done,
        "gates_total": gates_total,
    }
    return data, hard_ok


def _find_tsc_bin() -> Path | None:
    names = ("tsc.cmd", "tsc") if os.name == "nt" else ("tsc", "tsc.cmd")
    roots = [
        REPO / "creator-workbench" / "node_modules" / ".bin",
        REPO.parent / "creator-workbench" / "node_modules" / ".bin",
    ]
    for root in roots:
        for name in names:
            candidate = root / name
            if candidate.exists():
                return candidate
    return None


def measure_workbench() -> tuple[dict, bool]:
    wb_dir = REPO / "creator-workbench"
    db_path = wb_dir / "data" / "workbench.db"
    posts_root = REPO / "testedriglab" / "content" / "posts"
    en_slug_list = [p.stem.lower() for p in (posts_root.glob("*.md") if posts_root.exists() else [])]

    conn = sqlite3.connect(f"file:{db_path.as_posix()}?mode=ro", uri=True)
    try:
        prods = conn.execute(
            "SELECT id, name_en, name_cn, affiliate_url FROM affiliate_products ORDER BY id"
        ).fetchall()
        trends_cnt = conn.execute("SELECT COUNT(*) FROM trends").fetchone()[0]
        studios_cnt = conn.execute("SELECT COUNT(*) FROM review_studios").fetchone()[0]
        knowledge_cnt = conn.execute("SELECT COUNT(*) FROM knowledge_items").fetchone()[0]
    finally:
        conn.close()

    clean_urls = 0
    malformed: list[tuple[int, str, str]] = []
    covered = 0
    for pid, name_en, name_cn, url in prods:
        u = (url or "").strip()
        if (u.startswith("http://") or u.startswith("https://")) and not any(ch in u for ch in (" ", "[", "]")):
            clean_urls += 1
        else:
            malformed.append((pid, name_en or name_cn or "", u))
        words = _extract_product_match_words(name_en)
        if words and any(all(w in s for w in words[:2]) for s in en_slug_list):
            covered += 1

    # TypeScript check without writing tsconfig.tsbuildinfo
    tsc_bin = _find_tsc_bin()
    tsconfig = wb_dir / "tsconfig.json"
    tsc_status = "MISSING_TSC"
    tsc_rc = -1
    tsc_errors: list[str] = []
    if tsc_bin and tsconfig.exists():
        cmd = [str(tsc_bin), "-p", str(tsconfig), "--noEmit", "--incremental", "false"]
        proc = subprocess.run(
            cmd,
            capture_output=True,
            text=True,
            encoding="utf-8",
            errors="replace",
        )
        tsc_rc = proc.returncode
        combined = (proc.stdout or "") + (proc.stderr or "")
        tsc_errors = [ln for ln in combined.splitlines() if ln.strip()]
        tsc_status = "PASS" if tsc_rc == 0 else f"FAIL ({len(tsc_errors)} lines)"

    hard_ok = (tsc_rc == 0)
    data = {
        "products_total": len(prods),
        "clean_urls": clean_urls,
        "malformed": malformed,
        "covered": covered,
        "trends": trends_cnt,
        "review_studios": studios_cnt,
        "knowledge_items": knowledge_cnt,
        "tsc_bin": str(tsc_bin) if tsc_bin else None,
        "tsc_rc": tsc_rc,
        "tsc_status": tsc_status,
        "tsc_errors": tsc_errors[:20],
    }
    return data, hard_ok


def measure_swarm() -> tuple[dict, bool]:
    swarm_dir = REPO / "swarm"
    md_files = sorted(swarm_dir.glob("*.md"))
    py_files = sorted(swarm_dir.glob("*.py"))

    ast_ok = 0
    ast_failed: list[str] = []
    for pf in py_files:
        try:
            source = pf.read_text(encoding="utf-8")
            ast.parse(source, filename=str(pf))
            ast_ok += 1
        except SyntaxError as exc:
            ast_failed.append(f"{pf.name}: {exc}")

    outputs_dir = swarm_dir / "outputs"
    reports = sorted(outputs_dir.rglob("compliance_report.md")) if outputs_dir.exists() else []
    pass_count = 0
    block_count = 0
    unknown_count = 0
    for rp in reports:
        txt = rp.read_text(encoding="utf-8", errors="ignore")
        if re.search(r"BLOCK", txt):
            block_count += 1
        elif re.search(r"PASS", txt):
            pass_count += 1
        else:
            unknown_count += 1

    hard_ok = (len(ast_failed) == 0)
    data = {
        "playbooks_md": len(md_files),
        "scripts_py": len(py_files),
        "ast_ok": ast_ok,
        "ast_failed": ast_failed,
        "compliance_reports": len(reports),
        "compliance_pass": pass_count,
        "compliance_block": block_count,
        "compliance_unknown": unknown_count,
    }
    return data, hard_ok


def measure_sync() -> tuple[dict, bool]:
    conv_dir = REPO / "conversations"
    arch_dir = REPO / "classified_archives"
    conv_files = sorted(conv_dir.rglob("*.md")) if conv_dir.exists() else []
    arch_files = sorted(arch_dir.glob("*.md")) if arch_dir.exists() else []

    leaks: list[str] = []
    for md in conv_files + arch_files:
        txt = md.read_text(encoding="utf-8", errors="ignore")
        for label, pat in RAW_SECRET_PATTERNS:
            if pat.search(txt):
                leaks.append(f"{md.relative_to(REPO)} ({label})")
                break

    git_proc = subprocess.run(
        ["git", "-C", str(REPO), "status", "--porcelain"],
        capture_output=True,
        text=True,
        encoding="utf-8",
        errors="replace",
    )
    dirty_lines = [ln for ln in (git_proc.stdout or "").splitlines() if ln.strip()]

    hard_ok = (len(leaks) == 0)
    data = {
        "conv_files": len(conv_files),
        "arch_files": len(arch_files),
        "leaks": leaks,
        "dirty_count": len(dirty_lines),
    }
    return data, hard_ok


def print_testedriglab(d: dict) -> None:
    print("\n## TestedRigLab (`testedriglab/`)")
    print(f"- Monetization-ready 5-lang posts: {d['monetization_ready']}/{d['en_posts']}")
    print(f"- External 4-Gate Acceptance: {d['gates_done']}/{d['gates_total']}")
    print(f"- 5-lang parity: {d['five_lang_complete']}/{d['en_posts']}")
    for lang in LANGS:
        miss = d["missing_by_lang"][lang]
        if miss:
            print(f"  - missing `{lang}` ({len(miss)}): {', '.join(miss)}")
    print(f"- Dedicated covers: {d['covers']}/{d['en_posts']} | 640x360 thumbs: {d['thumbs']}/{d['en_posts']}")
    print(f"- EN posts w/ affiliate link: {d['aff_posts']}/{d['en_posts']} | placeholder tags: {d['placeholder_hits']}")
    print(f"- `audit_site.py`: exit={d['audit_rc']} | issues={d['audit_issues']} | Article LD={d['article_ld']} | FAQPage LD={d['faq_ld']}")
    print(f"- Dist HTML: {d['dist_html']} total | {d['guide_pages']} guide pages (cross-platform count)")
    print(f"- GA4 live: {d['ga4_live']}" + (f" ({', '.join(d['ga4_ids'])})" if d["ga4_ids"] else ""))


def print_workbench(d: dict) -> None:
    print("\n## Creator Workbench (`creator-workbench/`)")
    print(f"- TypeScript (`--noEmit --incremental false`): {d['tsc_status']}")
    if d["tsc_bin"]:
        print(f"  - tsc binary: `{d['tsc_bin']}`")
    for err in d["tsc_errors"]:
        print(f"  - {err}")
    print(f"- Affiliate products: {d['products_total']} total | clean HTTP URLs: {d['clean_urls']}/{d['products_total']} | malformed: {len(d['malformed'])}")
    for pid, name, url in d["malformed"]:
        print(f"  - malformed #{pid} ({name}): `{url or '<empty>'}`")
    print(f"- Product-to-EN-review coverage: {d['covered']}/{d['products_total']}")
    print(f"- DB rows: trends={d['trends']} | review_studios={d['review_studios']} | knowledge_items={d['knowledge_items']}")


def print_swarm(d: dict) -> None:
    print("\n## Agent Swarm (`swarm/`)")
    print(f"- Playbooks: {d['playbooks_md']} md | Scripts: {d['scripts_py']} py | AST parse clean: {d['ast_ok']}/{d['scripts_py']}")
    for fail in d["ast_failed"]:
        print(f"  - AST FAIL: {fail}")
    print(
        f"- Compliance reports: {d['compliance_reports']} total "
        f"(PASS/EDITS={d['compliance_pass']}, BLOCK={d['compliance_block']}, OTHER={d['compliance_unknown']})"
    )


def print_sync(d: dict) -> None:
    print("\n## Dual-Machine Sync (`sync_conversations.py`)")
    print(f"- Synced conversations: {d['conv_files']} md | Classified archives: {d['arch_files']} md")
    print(f"- Raw secret leaks: {len(d['leaks'])}")
    for leak in d["leaks"][:20]:
        print(f"  - LEAK: {leak}")
    print(f"- Git dirty paths: {d['dirty_count']}")


def main() -> int:
    parser = argparse.ArgumentParser(description="Read-only baseline metrics for creator-workbench-sync.")
    parser.add_argument(
        "--subsystem",
        choices=["all", "testedriglab", "workbench", "swarm", "sync"],
        default="all",
        help="Subsystem to measure (default: all).",
    )
    parser.add_argument(
        "--strict",
        action="store_true",
        help="Exit 1 if any hard invariant fails (audit_site issues > 0, tsc errors > 0, AST errors > 0, or secret leaks > 0).",
    )
    args = parser.parse_args()

    print(f"# Baseline Report — `{REPO.name}`")
    all_ok = True
    failed_checks: list[str] = []

    if args.subsystem in ("all", "testedriglab"):
        data, ok = measure_testedriglab()
        print_testedriglab(data)
        if not ok:
            all_ok = False
            failed_checks.append(f"testedriglab audit_site.py (rc={data['audit_rc']}, issues={data['audit_issues']})")

    if args.subsystem in ("all", "workbench"):
        data, ok = measure_workbench()
        print_workbench(data)
        if not ok:
            all_ok = False
            failed_checks.append(f"workbench tsc ({data['tsc_status']})")

    if args.subsystem in ("all", "swarm"):
        data, ok = measure_swarm()
        print_swarm(data)
        if not ok:
            all_ok = False
            failed_checks.append("swarm python AST syntax error")

    if args.subsystem in ("all", "sync"):
        data, ok = measure_sync()
        print_sync(data)
        if not ok:
            all_ok = False
            failed_checks.append(f"sync secret leaks ({len(data['leaks'])})")

    print("")
    if all_ok:
        print("HARD INVARIANTS: PASS")
        return 0

    print("HARD INVARIANTS: FAIL -> " + "; ".join(failed_checks))
    return 1 if args.strict else 0


if __name__ == "__main__":
    raise SystemExit(main())
