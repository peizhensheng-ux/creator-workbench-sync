import { getDb } from "./db";
import { generateWithAi } from "./monid";

export async function extractAffiliateProductsFromTrends(): Promise<{
  ok: boolean;
  added: number;
  costUsd: number;
  error?: string;
}> {
  const db = getDb();
  const recentTrends = db
    .prepare(
      `SELECT platform, track, title, summary, url, views, likes
       FROM trends
       WHERE track IN ('affiliate_tech', 'affiliate_ai')
       ORDER BY fetched_at DESC, views DESC, likes DESC
       LIMIT 30`
    )
    .all() as Array<{
    platform: string;
    track: string;
    title: string;
    summary: string;
    url: string;
    views: number;
    likes: number;
  }>;

  if (recentTrends.length === 0) {
    return {
      ok: false,
      added: 0,
      costUsd: 0,
      error: "爆款雷达里还没有海外联盟/AI工具数据",
    };
  }

  const existing = db
    .prepare("SELECT name_en FROM affiliate_products")
    .all() as Array<{ name_en: string }>;
  const existingNames = existing.map((e) => e.name_en).join(", ");

  const prompt = [
    "你是海外品牌联盟选品专家。请从下面最新抓到的海外爆款视频/帖子/Pin中，提取 5 到 8 款值得做海外联盟评测的具体数码产品或 AI 软件（严禁与已有产品重复）。",
    "只返回严格合法的 JSON 数组（不要 markdown 代码块、不要多余说明），每项格式如下：",
    '{"name_cn":"中文名","name_en":"Exact English Product Name","category":"tech_gadget|ai_tool","brand":"Brand","price_usd":99,"affiliate_network":"Amazon Associates|Impact|PartnerStack|AppSumo|独立官网联盟","commission_rate":"4%-20%","affiliate_url":"https://...","verified_pros":["亮点1","亮点2"],"hidden_cons":["真实缺点1"],"best_for":"最适合谁","avoid_for":"劝退人群"}',
    "",
    `已有产品（必须跳过不要重复）：${existingNames}`,
    "",
    "最新爆款素材：",
    ...recentTrends.map(
      (t, i) =>
        `${i + 1}. [${t.platform}/${t.track}] (播:${t.views}, 赞:${t.likes}) ${t.title} — ${t.summary.slice(0, 140)}`
    ),
  ].join("\n");

  const aiRes = await generateWithAi(prompt, "自动从最新爆款雷达提取新联盟选品");
  if (!aiRes.ok || !aiRes.text) {
    return {
      ok: false,
      added: 0,
      costUsd: aiRes.costUsd,
      error: aiRes.error || "AI 提取失败",
    };
  }

  const cleaned = aiRes.text
    .replace(/```json\s*/gi, "")
    .replace(/```\s*/g, "")
    .trim();

  // Match specifically a JSON array of objects (avoids catching [1] citations)
  const match = cleaned.match(/\[\s*\{[\s\S]*\}\s*\]/);
  if (!match) {
    return { ok: false, added: 0, costUsd: aiRes.costUsd, error: "AI 返回中未找到 JSON 产品列表" };
  }

  let extracted: Array<{
    name_cn?: string;
    name_en?: string;
    category?: string;
    brand?: string;
    price_usd?: number;
    affiliate_network?: string;
    commission_rate?: string;
    affiliate_url?: string;
    verified_pros?: string[];
    hidden_cons?: string[];
    best_for?: string;
    avoid_for?: string;
  }> = [];

  try {
    extracted = JSON.parse(match[0]);
  } catch {
    // Fallback: fix trailing commas or unescaped newlines
    try {
      const sanitized = match[0]
        .replace(/,\s*([}\]])/g, "$1")
        .replace(/\r?\n/g, " ");
      extracted = JSON.parse(sanitized);
    } catch {
      return { ok: false, added: 0, costUsd: aiRes.costUsd, error: "JSON 解析失败" };
    }
  }

  const checkDup = db.prepare(
    "SELECT id FROM affiliate_products WHERE lower(name_en) = lower(?)"
  );
  const insertProd = db.prepare(
    `INSERT INTO affiliate_products
     (name_cn, name_en, category, brand, asin, price_usd, affiliate_network, commission_rate, affiliate_url, holiday_tags, rating, priority, verified_pros, hidden_cons, best_for, avoid_for)
     VALUES (?, ?, ?, ?, '', ?, ?, ?, ?, '["christmas-2026"]', 4.6, 'medium', ?, ?, ?, ?)`
  );

  let added = 0;
  for (const p of extracted) {
    const en = String(p.name_en || "").trim();
    const cn = String(p.name_cn || en).trim();
    if (!en || checkDup.get(en)) continue;
    insertProd.run(
      cn,
      en,
      p.category === "ai_tool" ? "ai_tool" : "tech_gadget",
      String(p.brand || ""),
      Number(p.price_usd || 0),
      String(p.affiliate_network || "Amazon Associates"),
      String(p.commission_rate || "4%"),
      String(p.affiliate_url || ""),
      JSON.stringify(Array.isArray(p.verified_pros) ? p.verified_pros : []),
      JSON.stringify(Array.isArray(p.hidden_cons) ? p.hidden_cons : []),
      String(p.best_for || ""),
      String(p.avoid_for || "")
    );
    added += 1;
  }

  return { ok: true, added, costUsd: aiRes.costUsd };
}
