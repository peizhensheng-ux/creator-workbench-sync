#!/usr/bin/env python3
"""Zero-quota automated SEO / AEO / GEO & broken-asset audit for TestedRigLab dist/."""
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
DIST = ROOT / "dist"


def main() -> int:
    if not DIST.exists():
        print("ERROR: dist/ not found. Run build.py first.", file=sys.stderr)
        return 1

    html_files = sorted(DIST.rglob("*.html"))
    issues: list[str] = []
    faq_pages = 0
    article_pages = 0
    guide_pages = [p for p in html_files if "/guides/" in str(p)]

    # Check required root files
    for req in ["robots.txt", "sitemap.xml", "llms.txt", "404.html", ".htaccess"]:
        if not (DIST / req).exists():
            issues.append(f"MISSING_ROOT_FILE: {req}")

    for p in html_files:
        rel = p.relative_to(DIST)
        text = p.read_text(encoding="utf-8", errors="ignore")
        if p.name == "googlec89bac0e5283c694.html":
            continue

        if "image_agent_tag_" in text:
            issues.append(f"BROKEN_IMAGE_TAG: {rel}")
        if "[VIDEO EMBED:" in text:
            issues.append(f"LEAKED_VIDEO_PLACEHOLDER: {rel}")
        if re.search(r"<p>#{4,6}\s+", text):
            issues.append(f"LEAKED_MARKDOWN_HEADING: {rel}")
        if "<title></title>" in text or "<title>" not in text:
            issues.append(f"MISSING_TITLE: {rel}")
        if 'name="description"' not in text:
            issues.append(f"MISSING_META_DESC: {rel}")
        if 'rel="canonical"' not in text:
            issues.append(f"MISSING_CANONICAL: {rel}")

        # Check local image paths exist
        for src in re.findall(r'<img[^>]+src="(/[^"]+)"', text):
            if not (DIST / src.lstrip("/")).exists():
                issues.append(f"MISSING_LOCAL_IMG: {rel} -> {src}")

        # Check internal /guides/ links exist
        for href in re.findall(r'href="(/(?:zh/|fr/|es/|ja/)?guides/[^"]+)"', text):
            target = DIST / href.lstrip("/") / "index.html"
            if not target.exists():
                issues.append(f"BROKEN_INTERNAL_LINK: {rel} -> {href}")

        if '"@type": "FAQPage"' in text:
            faq_pages += 1
        if '"@type": "Article"' in text:
            article_pages += 1

    print(f"Audited {len(html_files)} HTML files ({len(guide_pages)} guide pages)")
    print(f"Structured Data: {article_pages} Article JSON-LD | {faq_pages} FAQPage JSON-LD")
    print(f"Root checks: robots.txt, sitemap.xml, llms.txt, 404.html, .htaccess")
    if issues:
        print(f"\nFound {len(issues)} issue(s):")
        for item in issues[:30]:
            print(f"  - {item}")
        if len(issues) > 30:
            print(f"  ... and {len(issues) - 30} more")
        return 1
    print("\nALL CHECKS PASSED (0 issues)!")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
