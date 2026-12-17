import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { NextRequest, NextResponse } from "next/server";
import { generateWithAi } from "@/lib/monid";
import { getSettings } from "@/lib/settings";

const execFileAsync = promisify(execFile);

const TARGET_LOCALES: Array<{ code: string; name: string }> = [
  { code: "zh", name: "Simplified Chinese (简体中文)" },
  { code: "fr", name: "French (Français)" },
  { code: "es", name: "Spanish (Español)" },
  { code: "ja", name: "Japanese (日本語)" },
];

function markdownToSimpleHtml(md: string): string {
  const lines = md.split("\n");
  const out: string[] = [];
  let inList = false;

  const inline = (text: string) =>
    text
      .replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>")
      .replace(/\*(.+?)\*/g, "<em>$1</em>")
      .replace(
        /\[([^\]]+)\]\((https?:\/\/[^)]+)\)/g,
        '<a href="$2" target="_blank" rel="sponsored noopener noreferrer">$1</a>'
      );

  for (const rawLine of lines) {
    const line = rawLine.trimEnd();
    if (/^[-*]\s+/.test(line)) {
      if (!inList) {
        out.push("<ul>");
        inList = true;
      }
      out.push(`<li>${inline(line.replace(/^[-*]\s+/, ""))}</li>`);
      continue;
    }
    if (inList) {
      out.push("</ul>");
      inList = false;
    }

    if (line.startsWith("### ")) {
      out.push(`<h3>${inline(line.slice(4))}</h3>`);
    } else if (line.startsWith("## ")) {
      out.push(`<h2>${inline(line.slice(3))}</h2>`);
    } else if (line.startsWith("# ")) {
      out.push(`<h1>${inline(line.slice(2))}</h1>`);
    } else if (line.startsWith("> ")) {
      out.push(`<blockquote>${inline(line.slice(2))}</blockquote>`);
    } else if (line === "---") {
      out.push("<hr />");
    } else if (line.trim() === "") {
      out.push("");
    } else {
      out.push(`<p>${inline(line)}</p>`);
    }
  }
  if (inList) out.push("</ul>");
  return out.filter(Boolean).join("\n");
}

const VALID_CATEGORIES = new Set([
  "holiday-gifts",
  "ai-tools",
  "pc-components-cooling",
  "monitors-displays",
  "keyboards-mice",
  "studio-audio-mics",
]);

function inferSiteCategory(title: string, body: string): string {
  const sample = `${title} ${body.slice(0, 600)}`;
  if (/christmas|holiday|gift/i.test(sample)) return "holiday-gifts";
  if (/\b(ai|saas|software|vps|hosting|neuronwriter|heygen|elevenlabs|notion|perplexity|appsumo|capcut|runway|kling)\b/i.test(sample)) {
    return "ai-tools";
  }
  if (/keyboard|mouse|mice|keychron|logitech|mx master|trackball/i.test(sample)) {
    return "keyboards-mice";
  }
  if (/headphone|earbud|mic|microphone|audio|dac|amp|shokz|sony wh|speaker|podcast/i.test(sample)) {
    return "studio-audio-mics";
  }
  if (/\b(monitor|display|ultrawide|oled|1440p|4k|rayneo|ar)\b|眼镜|显示器/i.test(sample)) {
    return "monitors-displays";
  }
  if (/charger|gan|power|ssd|nvme|cooler|psu|dock|3d printer|bambu|oura|insta360|camera/i.test(sample)) {
    return "pc-components-cooling";
  }
  return "holiday-gifts";
}

function extractMetaDescription(md: string, fallback: string): string {
  const m = md.match(
    /^\s*(?:[-*]\s*)?\*\*(?:Meta Description|元描述|Description méta|Meta descripción|メタディスクリプション)[:：]\*\*\s*(.+)$/im
  );
  return m?.[1]?.trim() || fallback;
}

function ensureCoverImage(
  siteRoot: string,
  slug: string,
  category: string,
  customCover?: string
): string {
  if (customCover && customCover.trim()) return customCover.trim();
  const coversDir = path.join(siteRoot, "assets", "covers");
  const targetFile = path.join(coversDir, `${slug}.jpg`);
  const publicUrl = `/assets/covers/${slug}.jpg`;
  if (fs.existsSync(targetFile)) return publicUrl;

  const fallbackByCategory: Record<string, string> = {
    "studio-audio-mics": "sony-wh-1000xm5-review-video-kit.jpg",
    "keyboards-mice": "logitech-mx-master-3s-review-video-kit.jpg",
    "monitors-displays": "best-27-inch-1440p-gaming-monitors.jpg",
    "pc-components-cooling": "best-nvme-ssds-for-creators.jpg",
    "holiday-gifts": "dji-osmo-pocket-3-review-video-kit.jpg",
    "ai-tools": "best-75-percent-mechanical-keyboards.jpg",
  };

  fs.mkdirSync(coversDir, { recursive: true });
  const candidate = path.join(
    coversDir,
    fallbackByCategory[category] || "best-75-percent-mechanical-keyboards.jpg"
  );
  if (fs.existsSync(candidate)) {
    fs.copyFileSync(candidate, targetFile);
    return publicUrl;
  }
  return "";
}

function injectInlineImage(md: string, title: string, coverUrl: string): string {
  if (!coverUrl || /!\[[^\]]*\]\([^)]+\)/.test(md)) return md;
  const lines = md.split("\n");
  let h2Count = 0;
  for (let i = 0; i < lines.length; i++) {
    if (/^##\s+/.test(lines[i])) {
      h2Count += 1;
      if (h2Count === 2) {
        lines.splice(i, 0, `![${title}](${coverUrl})`, "");
        return lines.join("\n");
      }
    }
  }
  return `${md.trimEnd()}\n\n![${title}](${coverUrl})\n`;
}

function makeSlug(title: string): string {
  return (
    title
      .toLowerCase()
      .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60) || `review-${Date.now()}`
  );
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const settings = getSettings();

  const title = String(body.title || "Untitled Review").trim();
  const markdown = String(body.article_md || "")
    .trim()
    .replace(/yourtag-20/g, "testedriglab-20")
    .replace(/\[([^\]]+)\]\(https?:\/\/googleusercontent\.com\/lmdx_content\/[^\s)]+\)/g, "$1")
    .replace(/^[ \t]*https?:\/\/googleusercontent\.com\/lmdx_content\/\S+[ \t]*\n?/gm, "")
    .replace(/https?:\/\/googleusercontent\.com\/lmdx_content\/\S+/g, "");
  const videoScript = String(body.video_script || "");
  const socialSnippets = String(body.social_snippets || "");

  if (!markdown) {
    return NextResponse.json({ ok: false, error: "评测正文为空，请先生成内容" }, { status: 400 });
  }

  const slug = makeSlug(title);
  const html = markdownToSimpleHtml(markdown);

  // Mode 1: WordPress REST API (creates a draft post)
  if (settings.site_sync_mode === "wordpress") {
    if (!settings.wp_site_url || !settings.wp_username || !settings.wp_app_password) {
      return NextResponse.json({
        ok: false,
        needsConfig: true,
        error: "请先在「设置与账单」中填写 WordPress 站点地址、用户名和 Application Password",
      });
    }

    const base = settings.wp_site_url.replace(/\/$/, "");
    const auth = Buffer.from(
      `${settings.wp_username}:${settings.wp_app_password}`
    ).toString("base64");

    try {
      const resp = await fetch(`${base}/wp-json/wp/v2/posts`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Basic ${auth}`,
        },
        body: JSON.stringify({
          title,
          slug,
          content: html,
          status: "draft",
        }),
      });
      if (!resp.ok) {
        const text = await resp.text();
        return NextResponse.json({
          ok: false,
          error: `WordPress 同步失败 (HTTP ${resp.status}): ${text.slice(0, 200)}`,
        });
      }
      const created = await resp.json();
      return NextResponse.json({
        ok: true,
        mode: "wordpress",
        postId: created?.id,
        editUrl: created?.id ? `${base}/wp-admin/post.php?post=${created.id}&action=edit` : created?.link,
        message: `已一键推送至 WordPress 草稿箱（ID: ${created?.id}）`,
      });
    } catch (err) {
      return NextResponse.json({
        ok: false,
        error: `连接 WordPress 失败：${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }

  // Mode 2: Local Code Independent Site (TestedRigLab / Next.js / Astro / Hugo content directory)
  if (settings.site_sync_mode === "local_dir") {
    if (!settings.local_posts_dir) {
      return NextResponse.json({
        ok: false,
        needsConfig: true,
        error: "请先在「设置与账单」中填写本地独立站文章目录路径（如 /Users/sean/.gemini/antigravity/scratch/testedriglab/content/posts）",
      });
    }
    try {
      fs.mkdirSync(settings.local_posts_dir, { recursive: true });
      const filePath = path.join(settings.local_posts_dir, `${slug}.md`);
      const requestedCat = String(body.category || "").trim();
      const targetCategory = VALID_CATEGORIES.has(requestedCat)
        ? requestedCat
        : inferSiteCategory(title, markdown);
      const enDesc = extractMetaDescription(markdown, title);
      const siteRootForAssets = path.resolve(settings.local_posts_dir, "..", "..");
      const coverImageUrl = ensureCoverImage(
        siteRootForAssets,
        slug,
        targetCategory,
        typeof body.coverImage === "string" ? body.coverImage : ""
      );
      const enBodyWithImage = injectInlineImage(markdown, title, coverImageUrl);
      const frontmatter = [
        "---",
        `title: ${JSON.stringify(title)}`,
        `slug: ${JSON.stringify(slug)}`,
        `category: ${JSON.stringify(targetCategory)}`,
        `description: ${JSON.stringify(enDesc)}`,
        `updatedAt: "${new Date().toISOString().slice(0, 10)}"`,
        `readTime: "6 min read"`,
        `featured: "true"`,
        `affiliateDisclosure: true`,
        `coverImage: ${JSON.stringify(coverImageUrl)}`,
        `videoEmbedUrl: ""`,
        "---",
        "",
      ].join("\n");
      fs.writeFileSync(filePath, frontmatter + enBodyWithImage + "\n", "utf8");

      // Auto-translate into zh / fr / es / ja in parallel so all 5 languages switch 100% cleanly!
      let translatedCount = 0;
      const translateJobs = TARGET_LOCALES.map(async (loc) => {
        const tPrompt = [
          `Translate the following product review article and its title into natural, native ${loc.name}.`,
          "Rules: Keep ALL Markdown syntax, images, tables, and URLs intact. Keep product brand/model names in English. Output strictly with two markers:",
          "===TITLE=== translated title here ===BODY=== translated markdown body here",
          "",
          `Title: ${title}`,
          "",
          markdown.slice(0, 12000),
        ].join("\n");
        let tRes = await generateWithAi(tPrompt, `同步翻译(${loc.code}): ${title.slice(0, 20)}`);
        if (!tRes.ok || !tRes.text || /Network error:|Failed to perform, curl:/i.test(tRes.text)) {
          tRes = await generateWithAi(tPrompt, `重试翻译(${loc.code}): ${title.slice(0, 20)}`);
        }
        if (!tRes.ok || !tRes.text || /Network error:|Failed to perform, curl:/i.test(tRes.text)) return;
        const m = tRes.text.match(/===TITLE===([\s\S]*?)===BODY===([\s\S]*)/);
        const locTitle = m ? m[1].trim() : title;
        const locBodyRaw = (m ? m[2].trim() : tRes.text.trim()).replace(/yourtag-20/g, "testedriglab-20");
        const locBody = injectInlineImage(locBodyRaw, locTitle, coverImageUrl);
        const locDesc = extractMetaDescription(locBody, locTitle);
        const locDir = path.join(settings.local_posts_dir, loc.code);
        fs.mkdirSync(locDir, { recursive: true });
        const locFrontmatter = [
          "---",
          `title: ${JSON.stringify(locTitle)}`,
          `slug: ${JSON.stringify(slug)}`,
          `category: ${JSON.stringify(targetCategory)}`,
          `description: ${JSON.stringify(locDesc)}`,
          `updatedAt: "${new Date().toISOString().slice(0, 10)}"`,
          `readTime: "6 min"`,
          `featured: "true"`,
          `affiliateDisclosure: true`,
          `coverImage: ${JSON.stringify(coverImageUrl)}`,
          `videoEmbedUrl: ""`,
          "---",
          "",
        ].join("\n");
        fs.writeFileSync(path.join(locDir, `${slug}.md`), locFrontmatter + locBody + "\n", "utf8");
        translatedCount += 1;
      });
      await Promise.all(translateJobs);

      // Auto-run testedriglab/build.py if detected in ancestor directory
      let buildNote = "";
      const siteRoot = path.resolve(settings.local_posts_dir, "..", "..");
      const buildScript = path.join(siteRoot, "build.py");
      if (fs.existsSync(buildScript)) {
        try {
          const pyBin = process.platform === "win32" ? "python" : "python3";
          await execFileAsync(pyBin, [buildScript], {
            cwd: siteRoot,
            timeout: 30000,
          });
          buildNote = `，已归入栏目 [${targetCategory}]，完成 ${translatedCount + 1} 国语言同步并自动重建 dist/！`;
        } catch (buildErr) {
          buildNote = `（文件已写入，但 build.py 构建提示：${buildErr instanceof Error ? buildErr.message.slice(0, 120) : "请手动运行"}）`;
        }
      }

      return NextResponse.json({
        ok: true,
        mode: "local_dir",
        filePath,
        message: `已一键同步至独立站：${path.basename(filePath)}${buildNote}`,
      });
    } catch (err) {
      return NextResponse.json({
        ok: false,
        error: `写入目录失败：${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }

  // Mode 3: Generic Webhook (Ghost / Shopify / n8n / Custom API)
  if (settings.site_sync_mode === "webhook") {
    if (!settings.webhook_url) {
      return NextResponse.json({
        ok: false,
        needsConfig: true,
        error: "请先在「设置与账单」中填写独立站 Webhook URL",
      });
    }
    try {
      const headers: Record<string, string> = { "Content-Type": "application/json" };
      if (settings.webhook_secret) {
        headers.Authorization = `Bearer ${settings.webhook_secret}`;
      }
      const resp = await fetch(settings.webhook_url, {
        method: "POST",
        headers,
        body: JSON.stringify({
          title,
          slug,
          markdown,
          html,
          videoScript,
          socialSnippets,
          updatedAt: new Date().toISOString(),
        }),
      });
      if (!resp.ok) {
        return NextResponse.json({
          ok: false,
          error: `Webhook 返回 HTTP ${resp.status}`,
        });
      }
      return NextResponse.json({
        ok: true,
        mode: "webhook",
        message: "已通过 Webhook 一键同步到你的独立站",
      });
    } catch (err) {
      return NextResponse.json({
        ok: false,
        error: `Webhook 请求失败：${err instanceof Error ? err.message : String(err)}`,
      });
    }
  }

  return NextResponse.json({ ok: false, error: "未知同步模式" }, { status: 400 });
}
