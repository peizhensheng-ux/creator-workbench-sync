import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { getDb } from "@/lib/db";
import { generateWithAi } from "@/lib/monid";
import { runLiveComparisonResearch } from "@/lib/research";
import type { AffiliateProduct, KnowledgeItem } from "@/lib/types";

interface HistoryArticle {
  id: string;
  source: "published" | "archived";
  filename: string;
  slug: string;
  title: string;
  category: string;
  updatedAt: string;
  content: string;
}

function getPostsDirs(db: ReturnType<typeof getDb>) {
  const row = db
    .prepare("SELECT value FROM settings WHERE key = 'local_posts_dir'")
    .get() as { value: string } | undefined;
  const postsDir =
    row?.value ||
    path.resolve(process.cwd(), "..", "testedriglab", "content", "posts");
  const archivedDir = path.resolve(postsDir, "..", "_archived_articles");
  return { postsDir, archivedDir };
}

function parseFrontmatter(raw: string): {
  title?: string;
  category?: string;
  updatedAt?: string;
  body: string;
} {
  const match = raw.match(/^---\r?\n([\s\S]*?)\r?\n---\r?\n([\s\S]*)$/);
  if (!match) return { body: raw };
  const fm = match[1];
  const body = match[2];
  const getField = (name: string) => {
    const m = fm.match(new RegExp(`^${name}:\\s*(.+)$`, "m"));
    if (!m) return undefined;
    return m[1].trim().replace(/^["']|["']$/g, "");
  };
  return {
    title: getField("title"),
    category: getField("category"),
    updatedAt: getField("updatedAt") || getField("date"),
    body,
  };
}

function readHistoryArticles(db: ReturnType<typeof getDb>): HistoryArticle[] {
  const { postsDir, archivedDir } = getPostsDirs(db);
  const items: HistoryArticle[] = [];

  if (fs.existsSync(postsDir)) {
    for (const file of fs.readdirSync(postsDir)) {
      if (!file.endsWith(".md")) continue;
      const fullPath = path.join(postsDir, file);
      const raw = fs.readFileSync(fullPath, "utf-8");
      const stat = fs.statSync(fullPath);
      const parsed = parseFrontmatter(raw);
      const slug = file.replace(/\.md$/i, "");
      items.push({
        id: `published:${file}`,
        source: "published",
        filename: file,
        slug,
        title: parsed.title || slug,
        category: parsed.category || "guides",
        updatedAt: parsed.updatedAt || stat.mtime.toISOString().slice(0, 10),
        content: raw,
      });
    }
  }

  if (fs.existsSync(archivedDir)) {
    for (const file of fs.readdirSync(archivedDir)) {
      if (!file.endsWith(".json")) continue;
      const fullPath = path.join(archivedDir, file);
      const raw = fs.readFileSync(fullPath, "utf-8");
      const stat = fs.statSync(fullPath);
      const slug = file.replace(/\.json$/i, "");
      try {
        const data = JSON.parse(raw);
        const sectionsText = Array.isArray(data.sections)
          ? data.sections
              .map(
                (s: { heading?: string; body?: string }) =>
                  `## ${s.heading || ""}\n\n${s.body || ""}`
              )
              .join("\n\n")
          : "";
        const mdContent = `# ${data.title || slug}\n\n${data.summary ? `> ${data.summary}\n\n` : ""}${sectionsText}`;
        items.push({
          id: `archived:${file}`,
          source: "archived",
          filename: file,
          slug: data.slug || slug,
          title: data.title || slug,
          category: data.category || "archived",
          updatedAt:
            data.updatedAt || data.publishedAt || stat.mtime.toISOString().slice(0, 10),
          content: mdContent,
        });
      } catch {
        items.push({
          id: `archived:${file}`,
          source: "archived",
          filename: file,
          slug,
          title: slug,
          category: "archived",
          updatedAt: stat.mtime.toISOString().slice(0, 10),
          content: raw,
        });
      }
    }
  }

  items.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return items;
}

export async function GET() {
  const db = getDb();
  const studios = db
    .prepare("SELECT * FROM review_studios ORDER BY updated_at DESC, id DESC LIMIT 30")
    .all();
  const historyArticles = readHistoryArticles(db);
  return NextResponse.json({ studios, historyArticles });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const db = getDb();

  if (body.action === "delete" && body.id) {
    db.prepare("DELETE FROM review_studios WHERE id = ?").run(Number(body.id));
    return NextResponse.json({ ok: true });
  }

  if (body.action === "delete_history" && body.filename && body.source) {
    const safeName = path.basename(String(body.filename));
    const { postsDir, archivedDir } = getPostsDirs(db);
    const targetDir = body.source === "archived" ? archivedDir : postsDir;
    const targetPath = path.join(targetDir, safeName);
    if (fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }
    return NextResponse.json({ ok: true });
  }

  if (body.action === "update" && body.id) {
    db.prepare(
      `UPDATE review_studios SET title = ?, article_md = ?, video_script = ?, social_snippets = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(
      body.title || "",
      body.article_md || "",
      body.video_script || "",
      body.social_snippets || "",
      Number(body.id)
    );
    return NextResponse.json({ ok: true });
  }

  if (body.action === "generate") {
    const productIds: number[] = Array.isArray(body.productIds)
      ? body.productIds.map(Number).filter((n: number) => n > 0)
      : [];
    const customProductsRaw = String(body.customProducts || "").trim();
    const customNames = customProductsRaw
      ? customProductsRaw
          .split(/[\n,，]+/)
          .map((s) => s.trim())
          .filter(Boolean)
      : [];

    if (productIds.length === 0 && customNames.length === 0 && !String(body.occasion || "").trim()) {
      return NextResponse.json(
        { error: "请至少选择 1 款产品，或输入对比产品/主题" },
        { status: 400 }
      );
    }

    let products: AffiliateProduct[] = [];
    if (productIds.length > 0) {
      const ph = productIds.map(() => "?").join(",");
      products = db
        .prepare(`SELECT * FROM affiliate_products WHERE id IN (${ph})`)
        .all(...productIds) as unknown as AffiliateProduct[];
    }

    const kbIds: number[] = Array.isArray(body.knowledgeIds)
      ? body.knowledgeIds.map(Number)
      : [];
    let kbContext = "";
    if (kbIds.length > 0) {
      const kph = kbIds.map(() => "?").join(",");
      const kbRows = db
        .prepare(`SELECT title, content FROM knowledge_items WHERE id IN (${kph})`)
        .all(...kbIds) as unknown as KnowledgeItem[];
      kbContext = kbRows.map((k) => `【知识库模板：${k.title}】\n${k.content}`).join("\n\n");
    }

    const totalItemCount = products.length + customNames.length;
    const mode = body.mode === "single" ? "single" : totalItemCount > 1 ? "roundup" : "single";
    const language = body.language || "en";
    const videoFormat = body.videoFormat || "both";
    const occasion = String(body.occasion || "").trim();
    const enableLiveResearch = body.enableLiveResearch !== false;

    const allNames = [
      ...products.map((p) => p.name_en || p.name_cn),
      ...customNames,
    ].filter(Boolean);

    let liveResearchText = "";
    let researchCostUsd = 0;
    let researchCount = 0;
    let researchErrors: string[] = [];

    if (enableLiveResearch) {
      const r = await runLiveComparisonResearch({
        topic: occasion,
        productNames: allNames,
      });
      liveResearchText = r.summaryText;
      researchCostUsd = r.totalCostUsd;
      researchCount = r.items.length;
      researchErrors = r.errors;
    }

    const langInstruction =
      language === "en"
        ? "全部正文与口播台词使用地道自然的英文（面向欧美买家与品牌联盟过审）。"
        : language === "bilingual"
          ? "正文与视频台词使用英文，并在每个小节附简短中文要点说明方便审核。"
          : "全部使用自然流畅的中文（适合国内评测号/B站/小红书）。";

    const videoInstruction =
      videoFormat === "short"
        ? "输出 60 秒 TikTok / YouTube Shorts / Reels 快节奏口播分镜脚本"
        : videoFormat === "long"
          ? "输出 6-8 分钟 YouTube 深度评测口播分镜脚本（含时间码、画面 B-roll 建议、描述栏联盟链接布局）"
          : "同时输出「60 秒短视频版（TikTok/Shorts）」和「6 分钟 YouTube 深度版」两套分镜口播脚本，并附 YouTube 描述栏成交链接模板";

    const prompt = [
      `You are a native English affiliate editor with 5+ years of experience writing for independent review publications (like TestedRigLab / Wirecutter) AND a high-converting review video director. ${langInstruction}`,
      `主题模式：${mode === "roundup" ? `多品对比 / 榜单合集${occasion ? `（场景/节日：${occasion}）` : ""}` : `单品深度评测${occasion ? `（场景：${occasion}）` : ""}`}`,
      "",
      "【核心写作风格与反 AI 味硬约束（必须严格遵守）】",
      "- Tone: Warm, direct, conversational editorial tone — write like a knowledgeable friend helping a buyer avoid wasting money, NEVER corporate press-release speak.",
      "- Strict Anti-AI-Cliché Banlist: NEVER use 'In today\\'s fast-paced world', 'unlock the power of', 'game-changer', 'elevate your', 'delve into', 'tapestry', 'seamless experience', or 'in conclusion'.",
      "- Specifics over fluff: Always include concrete numbers (prices, battery hours, weights, subscription costs, commission/deal savings) and real buyer trade-offs from the provided feedback.",
      "- Honest Evidence Framing: Instead of fabricating fake hands-on ownership if not tested physically, frame insights authentically (e.g., 'After cross-checking long-term owner reports and 1-to-3-star buyer complaints...').",
      "- Internal Linking: Include 2-3 natural internal link suggestions pointing to related TestedRigLab guides (e.g., /guides/best-75-percent-mechanical-keyboards/, /guides/best-ergonomic-mice-long-sessions/, /guides/best-34-inch-ultrawide-monitors/, /guides/2026-christmas-tech-gift-guide/, /guides/best-ai-tools-for-creators-2026/).",
      "",
      "请严格使用下面三个分隔标记输出（不要省略标记），方便系统自动拆分到三个编辑面板：",
      "",
      "===ARTICLE_START===",
      "【独立站高转化文字评测页（Markdown，Wirecutter × 去 AI 味融合终极结构）】",
      "1. **FTC Affiliate Disclosure** + `Updated December 2026` + **SEO Title & Meta Description**",
      "2. **Introduction**：直击读者买前最真实痛点（2-3 句，不啰嗦）",
      "3. **Quick Picks Winner Box**：Best Overall / Best Value / Best Splurge + 联盟链接占位",
      "4. 🎥 `[VIDEO EMBED: 在此处嵌入配套 YouTube 评测视频]`",
      "5. **Who This Article Is NOT For**：直接劝退不适合的读者（大幅提升信任度）",
      "6. **Our 3 Selection Criteria**：清晰说明筛选这批产品的 3 个硬标准",
      "7. **Side-by-Side Comparison Table**：移动端友好 Markdown 表格（Product / Price / Best For / Key Strength / Honest Flaw / Link）",
      "8. **Individual Deep-Dive Reviews**：每款含真实亮点（Pros）、必须提前知道的真实缺点（Cons）、以及具体适合人群（Who It's For）。⚠️ 如果下方产品档案中提供了「产品实拍图 URL」，请务必在该产品小标题下方紧接着插入一行 Markdown 图片：`![产品英文名](图片URL)`",
      mode === "single"
        ? "【单品深度测评特别要求】全文聚焦这一款核心产品深度拆解（开箱定位 → 核心规格与真实表现 → 实测缺点与劝退点 → 与 1-2 个同价位热门竞品的简短对比 → 购买建议与 FAQ），不要写成泛泛的多品合集。"
        : "",
      "9. **Recommendation by Use Case**：按场景/预算对号入座（如送礼、远程办公、创作者、预算党）",
      "10. **FAQ（3-4 个高频买前问题）+ Internal Linking Suggestions + Warm Conclusion & CTA**",
      "===ARTICLE_END===",
      "",
      "===VIDEO_START===",
      `【配套评测视频脚本 & 分镜表（${videoInstruction}）】`,
      "- 给出 3 个高点击率备选标题 + 封面缩略图大字建议",
      "- 按 [时间码 | 画面/B-roll 建议 | 口播台词] 格式写出自然口语化、零 AI 腔的提词稿（适合直接丢进 ElevenLabs / HeyGen 或自己配音）",
      "- 必须主动讲 1 个真实缺点建立信任",
      "- 附 YouTube 描述栏成交布局（主推链接 + 折扣码占位 + 替代品链接 + 导流回独立站完整对比表）",
      "===VIDEO_END===",
      "",
      "===SOCIAL_START===",
      "【配套社媒引流短帖 + Pinterest 挂链图文 Pin】",
      "- **Pinterest 竖图 Pin（2 套，2:3 比例，专为挂独立站/联盟链接优化）**：每套包含 SEO Pin Title（100 字符内）、Pin Description（含自然搜索关键词 + CTA）、竖图封面大字文案、Destination URL（指向 TestedRigLab 对应评测页）",
      "- **X / Threads 实话种草短帖（2 条）** + **Instagram 图文封面与要点（1 条）**",
      "===SOCIAL_END===",
      "",
      "产品档案与真实口碑数据：",
      ...products.map(
        (p, idx) =>
          `${idx + 1}. ${p.name_en} (${p.name_cn}) | $${p.price_usd} | 联盟: ${p.affiliate_network} (${p.commission_rate}) | 链接: ${p.affiliate_url}${p.image_url ? ` | 产品实拍图: ${p.image_url}` : ""}\n   优点: ${p.verified_pros}\n   避坑: ${p.hidden_cons}\n   适合: ${p.best_for} | 劝退: ${p.avoid_for}\n   海外实抓: ${p.overseas_feedback.slice(0, 600)}\n   国内实抓: ${p.domestic_feedback.slice(0, 400)}`
      ),
      ...customNames.map(
        (name, idx) => `${products.length + idx + 1}. ${name}（外部对比对象，价格与优缺点请参考下方实时调研数据）`
      ),
      liveResearchText
        ? `\n【Monid 实时调研一手资料（Web Search + X + Reddit 近30天讨论，请在对比表和评测中引用真实价格/痛点与原帖链接）】\n${liveResearchText}`
        : "",
      kbContext ? `\n参考知识库模板：\n${kbContext}` : "",
    ].join("\n");

    const defaultTitle =
      occasion ||
      (products.length === 1 && customNames.length === 0
        ? `${products[0].name_en} Review & Video Kit`
        : `Top ${totalItemCount} Picks (${allNames.slice(0, 4).map((n) => n.split(" ")[0]).join(" vs ")})`);

    const aiRes = await generateWithAi(prompt, `一键生成评测图文+视频: ${defaultTitle.slice(0, 28)}`);
    if (!aiRes.ok || !aiRes.text || /Network error:|Failed to perform, curl:/i.test(aiRes.text)) {
      return NextResponse.json({
        ok: false,
        error: aiRes.error || "生成时网络波动，请稍后重试",
      });
    }

    const raw = aiRes.text;
    const pick = (startTag: string, endTag: string) => {
      const re = new RegExp(`${startTag}([\\s\\S]*?)${endTag}`);
      const m = raw.match(re);
      return m ? m[1].trim() : "";
    };

    let articleMd = (pick("===ARTICLE_START===", "===ARTICLE_END===") || raw)
      .replace(/yourtag-20/g, "testedriglab-20")
      .replace(/\[([^\]]+)\]\(https?:\/\/googleusercontent\.com\/lmdx_content\/[^\s)]+\)/g, "$1")
      .replace(/^[ \t]*https?:\/\/googleusercontent\.com\/lmdx_content\/\S+[ \t]*\n?/gm, "")
      .replace(/https?:\/\/googleusercontent\.com\/lmdx_content\/\S+/g, "");
    // Ensure single-product review includes its product image if provided and missing
    if (products.length === 1 && products[0].image_url && !articleMd.includes(products[0].image_url)) {
      const imgMd = `\n\n![${products[0].name_en}](${products[0].image_url})\n`;
      const firstH2 = articleMd.indexOf("\n## ");
      articleMd =
        firstH2 !== -1
          ? articleMd.slice(0, firstH2) + imgMd + articleMd.slice(firstH2)
          : imgMd + articleMd;
    }
    const videoScript = (pick("===VIDEO_START===", "===VIDEO_END===") || "").replace(/yourtag-20/g, "testedriglab-20");
    const socialSnippets = (pick("===SOCIAL_START===", "===SOCIAL_END===") || "").replace(/yourtag-20/g, "testedriglab-20");

    const insertRes = db
      .prepare(
        `INSERT INTO review_studios (title, mode, language, video_format, occasion, product_ids, article_md, video_script, social_snippets)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        defaultTitle,
        mode,
        language,
        videoFormat,
        occasion,
        JSON.stringify(productIds),
        articleMd,
        videoScript,
        socialSnippets
      );

    const created = db
      .prepare("SELECT * FROM review_studios WHERE id = ?")
      .get(Number(insertRes.lastInsertRowid));

    return NextResponse.json({
      ok: true,
      studio: created,
      costUsd: aiRes.costUsd + researchCostUsd,
      researchCostUsd,
      researchCount,
      researchErrors,
    });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
