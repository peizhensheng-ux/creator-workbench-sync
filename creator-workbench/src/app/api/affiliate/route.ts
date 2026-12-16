import { NextRequest, NextResponse } from "next/server";
import { extractAffiliateProductsFromTrends } from "@/lib/affiliate-sync";
import { getDb } from "@/lib/db";
import { generateWithAi, runMonidEndpoint } from "@/lib/monid";
import type { AffiliateProduct, HolidayCampaign, KnowledgeItem } from "@/lib/types";

export async function GET() {
  const db = getDb();
  const products = db
    .prepare("SELECT * FROM affiliate_products ORDER BY created_at DESC, id DESC")
    .all();
  const dates = db
    .prepare(
      "SELECT date(created_at) as d, COUNT(*) as c FROM affiliate_products GROUP BY date(created_at) ORDER BY d DESC LIMIT 30"
    )
    .all();
  const campaigns = db
    .prepare("SELECT * FROM holiday_campaigns ORDER BY id ASC")
    .all();
  return NextResponse.json({ products, dates, campaigns });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const db = getDb();

  if (body.action === "create_product") {
    const res = db
      .prepare(
        `INSERT INTO affiliate_products
         (name_cn, name_en, category, brand, asin, price_usd, affiliate_network, commission_rate, affiliate_url, image_url, holiday_tags, rating, priority)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        body.name_cn || body.name_en || "新产品",
        body.name_en || body.name_cn || "New Product",
        body.category || "tech_gadget",
        body.brand || "",
        body.asin || "",
        Number(body.price_usd || 0),
        body.affiliate_network || "Amazon Associates",
        body.commission_rate || "4%",
        body.affiliate_url || "",
        body.image_url || "",
        JSON.stringify(body.holiday_tags || ["christmas-2026"]),
        Number(body.rating || 4.5),
        body.priority || "medium"
      );
    return NextResponse.json({ ok: true, id: Number(res.lastInsertRowid) });
  }

  if (body.action === "update_product" && body.id) {
    db.prepare(
      `UPDATE affiliate_products SET
        name_cn = ?, name_en = ?, category = ?, brand = ?, asin = ?, price_usd = ?,
        affiliate_network = ?, commission_rate = ?, affiliate_url = ?, image_url = ?, priority = ?,
        best_for = ?, avoid_for = ?, review_draft = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      body.name_cn || "",
      body.name_en || "",
      body.category || "tech_gadget",
      body.brand || "",
      body.asin || "",
      Number(body.price_usd || 0),
      body.affiliate_network || "",
      body.commission_rate || "",
      body.affiliate_url || "",
      body.image_url || "",
      body.priority || "medium",
      body.best_for || "",
      body.avoid_for || "",
      body.review_draft || "",
      Number(body.id)
    );
    return NextResponse.json({ ok: true });
  }

  if (body.action === "fetch_image" && body.id) {
    const prod = db
      .prepare("SELECT * FROM affiliate_products WHERE id = ?")
      .get(Number(body.id)) as unknown as AffiliateProduct | undefined;
    const targetUrl = String(body.url || prod?.affiliate_url || "").trim();
    if (!targetUrl || !/^https?:\/\//i.test(targetUrl)) {
      return NextResponse.json({ ok: false, error: "请先填入有效的产品官网或商品链接" }, { status: 400 });
    }
    try {
      const resp = await fetch(targetUrl, {
        headers: {
          "User-Agent":
            "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36",
          Accept: "text/html,application/xhtml+xml",
        },
        signal: AbortSignal.timeout(8000),
      });
      const html = await resp.text();
      const patterns = [
        /<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i,
        /<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i,
        /<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i,
        /<meta[^>]+content=["']([^"']+)["'][^>]+name=["']twitter:image["']/i,
      ];
      let found = "";
      for (const re of patterns) {
        const m = html.match(re);
        if (m?.[1]) {
          found = m[1].trim();
          break;
        }
      }
      if (!found) {
        return NextResponse.json({
          ok: false,
          error: "该页面未返回公开 og:image 主图，请直接右键复制官网产品图链接粘贴到上方",
        });
      }
      const resolvedUrl = new URL(found, targetUrl).toString();
      db.prepare("UPDATE affiliate_products SET image_url = ?, updated_at = datetime('now') WHERE id = ?").run(
        resolvedUrl,
        Number(body.id)
      );
      return NextResponse.json({ ok: true, image_url: resolvedUrl });
    } catch (err) {
      return NextResponse.json({
        ok: false,
        error: `抓图失败（${err instanceof Error ? err.message : "网络超时"}），可手动粘贴产品图链接`,
      });
    }
  }

  if (body.action === "delete_product" && body.id) {
    db.prepare("DELETE FROM affiliate_products WHERE id = ?").run(Number(body.id));
    return NextResponse.json({ ok: true });
  }

  // Search Amazon bestsellers/products via litescrape ($0.00015/call)
  if (body.action === "amazon_search") {
    const keyword = String(body.keyword || "").trim();
    if (!keyword) {
      return NextResponse.json({ error: "请输入英文搜索关键词" }, { status: 400 });
    }
    const res = await runMonidEndpoint<{
      organic_results?: Array<{
        asin?: string;
        title?: string;
        link?: string;
        price?: string | { raw?: string; value?: number };
        rating?: number;
      }>;
    }>({
      provider: "litescrape",
      endpoint: "/amazon/search",
      purpose: `Amazon 选品搜索: ${keyword}`,
      estimatedCostUsd: 0.00015,
      query: { k: keyword, amazon_domain: "amazon.com", language: "en_US", page: 1 },
    });

    if (!res.ok || !res.data) {
      return NextResponse.json({ ok: false, error: res.error || "Amazon 搜索失败" });
    }

    const items = (res.data.organic_results || []).slice(0, 10).map((it) => {
      const priceVal =
        typeof it.price === "number"
          ? it.price
          : typeof it.price === "object" && it.price?.value
          ? Number(it.price.value)
          : Number(String(it.price || "").replace(/[^0-9.]/g, "")) || 0;
      return {
        asin: it.asin || "",
        title: it.title || "",
        link: it.link || (it.asin ? `https://amazon.com/dp/${it.asin}` : ""),
        price_usd: priceVal,
        rating: Number(it.rating || 0),
      };
    });

    return NextResponse.json({ ok: true, items, costUsd: res.costUsd });
  }

  // Dual-market feedback scraping for a product
  if (body.action === "fetch_feedback" && body.id) {
    const product = db
      .prepare("SELECT * FROM affiliate_products WHERE id = ?")
      .get(Number(body.id)) as unknown as AffiliateProduct | undefined;

    if (!product) {
      return NextResponse.json({ error: "产品不存在" }, { status: 404 });
    }

    const includePaid = Boolean(body.includePaid);
    const overseasQuotes: string[] = [];
    const domesticQuotes: string[] = [];
    let totalCostUsd = 0;
    const notes: string[] = [];

    // 1. Free Reddit feedback
    const redditRes = await runMonidEndpoint<{
      posts?: Array<{ title?: string; text?: string; likes?: number }>;
      results?: Array<{ title?: string; text?: string; likes?: number }>;
    }>({
      provider: "sft",
      endpoint: "/free/reddit/search",
      purpose: `海外口碑(Reddit免费): ${product.name_en}`,
      estimatedCostUsd: 0,
      body: { query: `${product.name_en} review`, limit: 8, postedWithin: "this-year" },
    });
    if (redditRes.ok && redditRes.data) {
      const arr = Array.isArray(redditRes.data)
        ? redditRes.data
        : redditRes.data.posts || redditRes.data.results || [];
      for (const r of arr.slice(0, 6)) {
        if (r?.title) {
          overseasQuotes.push(`[Reddit 赞:${r.likes ?? 0}] ${r.title}`);
        }
      }
    } else {
      notes.push(`Reddit: ${redditRes.error || "无结果"}`);
    }

    // 2. Free YouTube review search
    const ytRes = await runMonidEndpoint<{
      videos?: Array<{ title?: string; views?: number }>;
      results?: Array<{ title?: string; views?: number }>;
    }>({
      provider: "sft",
      endpoint: "/free/youtube/search",
      purpose: `海外评测视频(YT免费): ${product.name_en}`,
      estimatedCostUsd: 0,
      body: { query: `${product.name_en} honest review`, limit: 6 },
    });
    if (ytRes.ok && ytRes.data) {
      const arr = Array.isArray(ytRes.data)
        ? ytRes.data
        : ytRes.data.videos || ytRes.data.results || [];
      for (const v of arr.slice(0, 5)) {
        if (v?.title) {
          overseasQuotes.push(`[YouTube 播:${v.views ?? 0}] ${v.title}`);
        }
      }
    }

    const isVirtualSoftware = product.category === "ai_tool";

    // 3. For virtual AI tools: pull FREE X/Twitter user discussions instead of Amazon/Xiaohongshu
    if (isVirtualSoftware) {
      const xRes = await runMonidEndpoint<{
        posts?: Array<{ text?: string; likes?: number; author?: string }>;
        results?: Array<{ text?: string; likes?: number; author?: string }>;
      }>({
        provider: "sft",
        endpoint: "/free/x/search",
        purpose: `海外软件口碑(X免费): ${product.name_en}`,
        estimatedCostUsd: 0,
        body: { query: `${product.name_en} review OR worth it`, limit: 8 },
      });
      if (xRes.ok && xRes.data) {
        const arr = Array.isArray(xRes.data)
          ? xRes.data
          : xRes.data.posts || xRes.data.results || [];
        for (const t of arr.slice(0, 6)) {
          if (t?.text) {
            overseasQuotes.push(
              `[X 赞:${t.likes ?? 0}] ${String(t.text).replace(/\s+/g, " ").slice(0, 180)}`
            );
          }
        }
      }
    }

    // 4. Paid Amazon reviews (physical tech gadgets with ASIN)
    if (!isVirtualSoftware && includePaid && product.asin) {
      const amzRes = await runMonidEndpoint<{
        reviews?: Array<{ rating?: number; title?: string; text?: string }>;
        results?: Array<{ rating?: number; title?: string; text?: string }>;
      }>({
        provider: "crawl4ai",
        endpoint: "/amazon/reviews",
        purpose: `Amazon 买家评论: ${product.asin}`,
        estimatedCostUsd: 0.00138,
        body: { product: product.asin, limit: 15 },
      });
      totalCostUsd += amzRes.costUsd;
      if (amzRes.ok && amzRes.data) {
        const arr = Array.isArray(amzRes.data)
          ? amzRes.data
          : amzRes.data.reviews || amzRes.data.results || [];
        for (const r of arr.slice(0, 12)) {
          overseasQuotes.push(
            `[Amazon ${r.rating ?? "?"}★] ${r.title || ""} - ${String(r.text || "").slice(0, 180)}`
          );
        }
      }
    }

    // 5. Paid domestic Xiaohongshu feedback (physical tech gadgets sold in China)
    if (!isVirtualSoftware && includePaid && product.name_cn) {
      const xhsRes = await runMonidEndpoint<{
        data?: { items?: Array<{ note_card?: { display_title?: string; interact_info?: { liked_count?: string } } }> };
      }>({
        provider: "tikhub",
        endpoint: "/api/v1/xiaohongshu/app_v2/search_notes",
        purpose: `国内口碑(小红书避坑): ${product.name_cn}`,
        estimatedCostUsd: 0.01,
        query: {
          keyword: `${product.name_cn} 避坑 体验`,
          page: 1,
          sort_type: "general",
        },
      });
      totalCostUsd += xhsRes.costUsd;
      if (xhsRes.ok && xhsRes.data) {
        const items = xhsRes.data?.data?.items || [];
        for (const it of items.slice(0, 8)) {
          const title = it?.note_card?.display_title;
          if (title) {
            domesticQuotes.push(
              `[小红书 赞:${it?.note_card?.interact_info?.liked_count ?? 0}] ${title}`
            );
          }
        }
      }
    }

    db.prepare(
      `UPDATE affiliate_products SET
        overseas_feedback = ?, domestic_feedback = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      JSON.stringify(overseasQuotes),
      JSON.stringify(domesticQuotes),
      product.id
    );

    return NextResponse.json({
      ok: true,
      mode: isVirtualSoftware ? "overseas_software" : "dual_market_physical",
      overseasCount: overseasQuotes.length,
      domesticCount: domesticQuotes.length,
      totalCostUsd: Number(totalCostUsd.toFixed(4)),
      notes,
    });
  }

  // AI Cross-market synthesis for a single product
  if (body.action === "synthesize_review" && body.id) {
    const product = db
      .prepare("SELECT * FROM affiliate_products WHERE id = ?")
      .get(Number(body.id)) as unknown as AffiliateProduct | undefined;
    if (!product) {
      return NextResponse.json({ error: "产品不存在" }, { status: 404 });
    }

    const kbIds: number[] = Array.isArray(body.knowledgeIds) ? body.knowledgeIds : [];
    let kbContext = "";
    if (kbIds.length > 0) {
      const placeholders = kbIds.map(() => "?").join(",");
      const kbRows = db
        .prepare(`SELECT title, content FROM knowledge_items WHERE id IN (${placeholders})`)
        .all(...kbIds) as unknown as KnowledgeItem[];
      kbContext = kbRows.map((k) => `【知识库：${k.title}】\n${k.content}`).join("\n\n");
    }

    const prompt = [
      `你是专注海外独立站与品牌联盟的高转化主编。请严格按照 Wirecutter 2026 独立站高转化结构，基于真实反馈为「${product.name_en}（${product.name_cn}）」一次性输出【两部分完整内容】（英文为主，便于直接发布到海外独立站并通过品牌联盟审核，关键小节附简短中文提示）：`,
      "",
      "## PART 1: 独立站文字评测页（含视频嵌入位，Markdown 格式）",
      "1. SEO Title & Meta Description + FTC Affiliate Disclosure（顶部联盟披露 + Updated December 2026）",
      "2. Quick Picks 胜出框（一句话 Verdict + 价格 + Check Current Price 按钮占位符）",
      "3. 🎥 [VIDEO EMBED PLACEHOLDER: 在此处嵌入配套 YouTube 评测视频]",
      "4. Who Should Buy This vs Who Should Skip This（买前资格筛选，建立极强客观信任感）",
      "5. Verified Pros（真实亮点，引用海外/国内实测共识）& Flaws, But Not Dealbreakers（真实隐藏缺点/避坑点）",
      "6. Head-to-Head Comparison Table（与 2 个同价位热门竞品的横向对比表）",
      "7. FAQ（3-5 个买前高频问题，适合 Google AI Overview）",
      "",
      "## PART 2: 配套 YouTube / TikTok 视频评测脚本（与网页文字页互补）",
      "1. 爆款英文标题 + 0-15 秒强反差 Hook",
      "2. 60 秒短视频版 / 5 分钟 YouTube 版分段口播大纲（含主动爆 1 个真实缺点）",
      "3. YouTube 描述栏成交布局（主推联盟链接 + 折扣码占位 + 1 个替代品链接 + 导流回独立站完整对比表）",
      "",
      `产品信息：${product.name_en} (${product.name_cn}) | 品类：${product.category} | 价格：$${product.price_usd} | 联盟平台：${product.affiliate_network} (${product.commission_rate}) | 链接：${product.affiliate_url || "[AFFILIATE_LINK]"}`,
      `海外真实反馈：${product.overseas_feedback}`,
      `国内真实反馈：${product.domestic_feedback}`,
      `已有优点：${product.verified_pros}`,
      `已有避坑点：${product.hidden_cons}`,
      kbContext ? `\n参考知识库：\n${kbContext}` : "",
    ].join("\n");

    const aiRes = await generateWithAi(prompt, `双市场交叉评测生成: ${product.name_en}`);
    if (aiRes.ok && aiRes.text) {
      db.prepare(
        "UPDATE affiliate_products SET review_draft = ?, updated_at = datetime('now') WHERE id = ?"
      ).run(aiRes.text, product.id);
    }
    return NextResponse.json(aiRes);
  }

  // Generate Holiday Gift Guide (e.g. Christmas Top N)
  if (body.action === "generate_holiday_guide" && body.campaignId) {
    const campaign = db
      .prepare("SELECT * FROM holiday_campaigns WHERE id = ?")
      .get(Number(body.campaignId)) as unknown as HolidayCampaign | undefined;
    if (!campaign) {
      return NextResponse.json({ error: "节日专题不存在" }, { status: 404 });
    }

    const selectedIds: number[] = Array.isArray(body.productIds)
      ? body.productIds
      : JSON.parse(campaign.product_ids || "[]");

    let products: AffiliateProduct[] = [];
    if (selectedIds.length > 0) {
      const ph = selectedIds.map(() => "?").join(",");
      products = db
        .prepare(`SELECT * FROM affiliate_products WHERE id IN (${ph})`)
        .all(...selectedIds) as unknown as AffiliateProduct[];
    } else {
      products = db
        .prepare("SELECT * FROM affiliate_products ORDER BY id DESC LIMIT 4")
        .all() as unknown as AffiliateProduct[];
    }

    const prompt = [
      `你是顶级海外独立站联盟主编。请按 Wirecutter 2026 独立站高转化模板 + 50 万播放 YouTube 送礼视频模板，为节日专题「${campaign.name}（${campaign.date_label}）」一次性输出【独立站文字专题页 + 配套视频脚本】（英文发布稿为主，便于通过 Amazon / Impact / PartnerStack 品牌联盟审核）：`,
      `目标受众：${body.audience || campaign.audience}`,
      "",
      "## PART 1: 独立站节日送礼文字专题页（Markdown）",
      "1. SEO Title + Meta Description + FTC Affiliate Disclosure + Updated December 2026",
      "2. 首屏 Quick Picks 胜出框（Best Overall / Best Budget / Best Splurge + CTA 链接）",
      "3. 🎥 [VIDEO EMBED PLACEHOLDER: 嵌入配套圣诞/节日送礼 YouTube 视频]",
      "4. Head-to-Head Comparison Table（产品名 / 价格 / 最适合送给谁 / 核心亮点 / 真实避坑点 / 联盟链接）",
      "5. 每款产品深度推荐段（Why It Made the Cut / Verified Pros / Flaws to Know / Best Gift For）",
      "6. FAQ（3 个节日采购与质保/退换常见问题）",
      "",
      "## PART 2: 配套 YouTube / TikTok 送礼推荐视频脚本",
      "1. 爆款标题（预算/场景分档型）+ 0-15 秒反差 Hook",
      "2. 按预算分档的口播脚本大纲（每款 45-60 秒，必提 1 个真实缺点）",
      "3. YouTube 描述栏成交链接模板 + 3 条 X / Threads / Instagram 引流短帖",
      "",
      "入选产品档案：",
      ...products.map(
        (p, idx) =>
          `${idx + 1}. ${p.name_en} (${p.name_cn}) | $${p.price_usd} | 联盟: ${p.affiliate_network} | 优点: ${p.verified_pros} | 避坑: ${p.hidden_cons} | 适合: ${p.best_for} | 不适合: ${p.avoid_for} | 链接: ${p.affiliate_url}`
      ),
    ].join("\n");

    const aiRes = await generateWithAi(prompt, `生成节日联盟专题: ${campaign.name}`);
    if (aiRes.ok && aiRes.text) {
      db.prepare(
        "UPDATE holiday_campaigns SET product_ids = ?, audience = ?, generated_guide = ?, updated_at = datetime('now') WHERE id = ?"
      ).run(
        JSON.stringify(selectedIds),
        body.audience || campaign.audience,
        aiRes.text,
        campaign.id
      );
    }
    return NextResponse.json(aiRes);
  }

  // Extract new affiliate products from latest viral trends via Monid Gemini ($0.001)
  if (body.action === "extract_from_trends") {
    const res = await extractAffiliateProductsFromTrends();
    return NextResponse.json(res);
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
