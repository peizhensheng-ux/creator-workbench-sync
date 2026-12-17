import { classifyTrendTrack } from "./classify";
import { getDb } from "./db";

function decodeXml(str: string): string {
  return str
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;/g, "'")
    .trim();
}

function pickTag(block: string, tag: string): string {
  const m = block.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, "i"));
  return m ? decodeXml(m[1]) : "";
}

function parseTraffic(raw: string): number {
  const num = Number(raw.replace(/[^0-9]/g, ""));
  return Number.isFinite(num) ? num : 0;
}

export async function syncGoogleTrendsRss(geo = "US"): Promise<{
  inserted: number;
  geo: string;
  sampleTitles: string[];
}> {
  const cleanGeo = geo.toUpperCase().replace(/[^A-Z]/g, "") || "US";
  const url = `https://trends.google.com/trending/rss?geo=${cleanGeo}`;
  const resp = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36",
    },
    signal: AbortSignal.timeout(15000),
  });

  if (!resp.ok) {
    throw new Error(`Google Trends RSS 返回状态 ${resp.status}`);
  }

  const xml = await resp.text();
  const itemMatches = xml.match(/<item>[\s\S]*?<\/item>/gi) || [];

  const db = getDb();
  const upsert = db.prepare(`
    INSERT INTO trends (external_id, market, platform, track, keyword, title, author, url, views, likes, comments_count, is_outlier, summary, raw_json, fetched_at)
    VALUES (?, 'overseas', 'google_trends', ?, ?, ?, ?, ?, ?, 0, 0, ?, ?, ?, datetime('now'))
    ON CONFLICT(platform, external_id) DO UPDATE SET
      views = excluded.views,
      is_outlier = excluded.is_outlier,
      summary = excluded.summary,
      url = excluded.url,
      fetched_at = datetime('now')
  `);

  let inserted = 0;
  const sampleTitles: string[] = [];

  for (const block of itemMatches) {
    const title = pickTag(block, "title");
    if (!title) continue;

    const trafficStr = pickTag(block, "ht:approx_traffic");
    const views = parseTraffic(trafficStr);
    const newsTitle = pickTag(block, "ht:news_item_title");
    const newsUrl = pickTag(block, "ht:news_item_url");
    const newsSource = pickTag(block, "ht:news_item_source");
    const pubDate = pickTag(block, "pubDate");

    const externalId = `gt_${cleanGeo}_${title.toLowerCase().replace(/\s+/g, "_").slice(0, 80)}`;
    const summaryParts = [
      trafficStr ? `搜索热度: ${trafficStr}` : "",
      newsTitle ? `关联热点: ${newsTitle}` : "",
      newsSource ? `来源: ${newsSource}` : "",
    ].filter(Boolean);
    const summary = summaryParts.join(" | ");

    const track = classifyTrendTrack({
      title,
      summary,
      keyword: `google_trends_${cleanGeo}`,
      currentTrack: "affiliate_tech",
    });

    const isOutlier = views >= 20000 ? 1 : 0;
    const link = newsUrl || `https://trends.google.com/trending?geo=${cleanGeo}`;

    upsert.run(
      externalId,
      track,
      `Google Trends (${cleanGeo})`,
      title,
      newsSource || `Google Trends ${cleanGeo}`,
      link,
      views,
      isOutlier,
      summary,
      JSON.stringify({ geo: cleanGeo, trafficStr, newsTitle, newsUrl, pubDate })
    );
    inserted += 1;
    if (sampleTitles.length < 5) sampleTitles.push(title);
  }

  return { inserted, geo: cleanGeo, sampleTitles };
}
