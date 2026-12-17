import { NextRequest, NextResponse } from "next/server";
import { classifyTrendTrack } from "@/lib/classify";
import { getDb } from "@/lib/db";
import { syncGoogleTrendsRss } from "@/lib/google-trends";
import { generateWithAi, runMonidEndpoint } from "@/lib/monid";
import { runWatchlistSync } from "@/lib/scheduler";
import type { TrackType, TrendItem } from "@/lib/types";

export async function GET(req: NextRequest) {
  const db = getDb();
  const market = req.nextUrl.searchParams.get("market");
  const platform = req.nextUrl.searchParams.get("platform");
  const track = req.nextUrl.searchParams.get("track");
  const dateFilter = req.nextUrl.searchParams.get("date");

  const clauses: string[] = [];
  const params: string[] = [];

  if (market && market !== "all") {
    clauses.push("market = ?");
    params.push(market);
  }
  if (platform && platform !== "all") {
    clauses.push("platform = ?");
    params.push(platform);
  }
  if (track && track !== "all") {
    if (track === "affiliate") {
      clauses.push("track IN ('affiliate_ai', 'affiliate_tech')");
    } else if (track === "meditation") {
      clauses.push("track IN ('taoism_cn', 'taoist_meditation_en')");
    } else {
      clauses.push("track = ?");
      params.push(track);
    }
  }
  if (dateFilter && dateFilter !== "all") {
    clauses.push("date(fetched_at) = ?");
    params.push(dateFilter);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  const trends = db
    .prepare(
      `SELECT * FROM trends ${where} ORDER BY is_outlier DESC, views DESC, likes DESC, id DESC LIMIT 120`
    )
    .all(...params);

  const dates = db
    .prepare(
      "SELECT date(fetched_at) as d, COUNT(*) as c FROM trends GROUP BY date(fetched_at) ORDER BY d DESC LIMIT 30"
    )
    .all();

  const briefs = db
    .prepare("SELECT * FROM daily_briefs ORDER BY id DESC LIMIT 15")
    .all();

  const commentInsights = db
    .prepare("SELECT * FROM comment_insights ORDER BY likes DESC, id DESC LIMIT 60")
    .all();

  return NextResponse.json({ trends, commentInsights, dates, briefs });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const db = getDb();

  // Action 1: Sync watchlist items via Monid
  if (body.action === "sync") {
    const result = await runWatchlistSync({
      includePaid: Boolean(body.includePaid),
      watchlistIds: Array.isArray(body.watchlistIds) ? body.watchlistIds : undefined,
    });
    return NextResponse.json({ ok: true, ...result });
  }

  if (body.action === "sync_google_trends") {
    try {
      const geo = String(body.geo || "US");
      const result = await syncGoogleTrendsRss(geo);
      return NextResponse.json({ ok: true, ...result });
    } catch (err) {
      return NextResponse.json(
        { ok: false, error: err instanceof Error ? err.message : String(err) },
        { status: 500 }
      );
    }
  }

  // Action 2: Top 5 YouTube videos -> 20 top comments each (sft free) -> classify into 提问/抱怨/求推荐/想要更多
  if (body.action === "distill_comments") {
    const topVideos = db
      .prepare(
        "SELECT * FROM trends WHERE platform = 'youtube' ORDER BY views DESC, likes DESC LIMIT 5"
      )
      .all() as unknown as TrendItem[];

    if (topVideos.length === 0) {
      return NextResponse.json(
        { error: "当前还没有 YouTube 爆款视频数据，请先点击「立即同步」抓取。" },
        { status: 400 }
      );
    }

    const collected: Array<{
      trend_id: number;
      title: string;
      text: string;
      likes: number;
    }> = [];
    const errors: string[] = [];

    for (const v of topVideos) {
      const videoRef = v.url || v.external_id;
      if (!videoRef || videoRef.length < 11) continue;

      const res = await runMonidEndpoint<{
        comments?: Array<{ text?: string; likes?: number }>;
        items?: Array<{ text?: string; likes?: number }>;
      }>({
        provider: "sft",
        endpoint: "/free/youtube/comments",
        purpose: `Top5 视频热评(免费): ${v.title.slice(0, 30)}`,
        estimatedCostUsd: 0,
        body: { video: videoRef, limit: 20 },
      });

      if (!res.ok || !res.data) {
        errors.push(`${v.title.slice(0, 24)}: ${res.error || "无评论"}`);
        continue;
      }

      const list = Array.isArray(res.data)
        ? res.data
        : res.data.comments || res.data.items || [];
      for (const c of list) {
        if (c?.text) {
          collected.push({
            trend_id: v.id,
            title: v.title,
            text: String(c.text).replace(/\s+/g, " ").slice(0, 260),
            likes: Number(c.likes || 0),
          });
        }
      }
    }

    // Sort by likes and keep top 35 for Gemini classification
    collected.sort((a, b) => b.likes - a.likes);
    const sample = collected.slice(0, 35);

    if (sample.length === 0) {
      return NextResponse.json({
        ok: false,
        error: "未能拉取到有效评论，请检查视频是否有公开评论。",
        errors,
      });
    }

    const prompt = [
      "你是自媒体爆款选题分析师。请把下面这些高赞评论按四类归类，并只返回严格的 JSON 数组（不要 markdown 代码块）：",
      '每项格式：{"category":"question|complaint|recommendation|want_more","quote":"中文概括 + (原话摘要)","likes":数字,"source_title":"来源标题"}',
      "四类含义：question=提问, complaint=抱怨/痛点, recommendation=求推荐, want_more=想要更多/催更。",
      "每类挑选最有代表性的 2-4 条。",
      "",
      "评论列表：",
      ...sample.map(
        (c, idx) =>
          `${idx + 1}. [赞:${c.likes}] [${c.title.slice(0, 40)}] ${c.text}`
      ),
    ].join("\n");

    const aiRes = await generateWithAi(prompt, "Top5 视频热评四分类蒸馏");
    let inserted = 0;

    if (aiRes.ok && aiRes.text) {
      const match = aiRes.text.match(/\[[\s\S]*\]/);
      if (match) {
        try {
          const parsed = JSON.parse(match[0]) as Array<{
            category?: string;
            quote?: string;
            likes?: number;
            source_title?: string;
          }>;
          const insert = db.prepare(
            `INSERT INTO comment_insights (trend_id, product_id, source_platform, source_title, category, quote, likes)
             VALUES (?, NULL, 'youtube', ?, ?, ?, ?)`
          );
          for (const item of parsed) {
            if (!item.quote) continue;
            const cat = ["question", "complaint", "recommendation", "want_more"].includes(
              String(item.category)
            )
              ? String(item.category)
              : "question";
            insert.run(
              topVideos[0]?.id ?? null,
              String(item.source_title || topVideos[0]?.title || ""),
              cat,
              String(item.quote),
              Number(item.likes || 0)
            );
            inserted += 1;
          }
        } catch {
          // fallback below
        }
      }
    }

    // Fallback: if AI didn't return clean JSON, store top 8 raw comments with simple heuristic
    if (inserted === 0) {
      const insert = db.prepare(
        `INSERT INTO comment_insights (trend_id, product_id, source_platform, source_title, category, quote, likes)
         VALUES (?, NULL, 'youtube', ?, ?, ?, ?)`
      );
      for (const c of sample.slice(0, 8)) {
        const lower = c.text.toLowerCase();
        const cat = lower.includes("?") || lower.includes("how") || lower.includes("what")
          ? "question"
          : lower.includes("recommend") || lower.includes("best") || lower.includes("which")
            ? "recommendation"
            : lower.includes("more") || lower.includes("part 2")
              ? "want_more"
              : "complaint";
        insert.run(c.trend_id, c.title, cat, c.text, c.likes);
        inserted += 1;
      }
    }

    return NextResponse.json({
      ok: true,
      videosChecked: topVideos.length,
      rawComments: collected.length,
      insertedInsights: inserted,
      costUsd: aiRes.costUsd,
      errors,
    });
  }

  // Action 3: Generate daily viral brief via Gemini
  if (body.action === "daily_brief") {
    const topTrends = db
      .prepare(
        "SELECT platform, market, title, views, likes, url FROM trends ORDER BY is_outlier DESC, views DESC, likes DESC LIMIT 20"
      )
      .all() as Array<{
        platform: string;
        market: string;
        title: string;
        views: number;
        likes: number;
        url: string;
      }>;

    const topInsights = db
      .prepare("SELECT category, quote, likes FROM comment_insights ORDER BY likes DESC LIMIT 15")
      .all() as Array<{ category: string; quote: string; likes: number }>;

    const prompt = [
      "你是我的自媒体与海外联盟运营军师。请根据我今天抓到的国内外爆款与评论区痛点，输出一份精炼的中文《每日爆款蒸馏简报》（Markdown 格式）：",
      "1. 国内「修道」方向：3 个最值得跟拍的选题 + 爆款前 3 秒开头句式",
      "2. 海外「修道冥想」方向：3 个最值得做的英文选题（附英文标题与钩子）",
      "3. 海外联盟（AI 工具 / 数码送礼）：2 个最有潜力的切入点或圣诞送礼角度",
      "4. 观众真实痛点总结（结合评论区提问/抱怨/求推荐）",
      "",
      "爆款列表：",
      ...topTrends.map(
        (t, i) =>
          `${i + 1}. [${t.market}/${t.platform}] ${t.title} (播放:${t.views}, 赞:${t.likes})`
      ),
      "",
      "评论区洞察：",
      ...topInsights.map((c) => `- [${c.category}] (赞:${c.likes}) ${c.quote}`),
    ].join("\n");

    const aiRes = await generateWithAi(prompt, "生成每日爆款蒸馏简报");
    if (aiRes.ok && aiRes.text) {
      db.prepare(
        "INSERT INTO daily_briefs (brief_date, content) VALUES (date('now'), ?)"
      ).run(aiRes.text);
    }
    return NextResponse.json(aiRes);
  }

  // Action 4: Fetch full body (Xiaohongshu via anyapi) or free transcript (YouTube via sft)
  if (body.action === "fetch_detail" && body.id) {
    const trend = db
      .prepare("SELECT * FROM trends WHERE id = ?")
      .get(Number(body.id)) as unknown as TrendItem | undefined;
    if (!trend) {
      return NextResponse.json({ error: "内容不存在" }, { status: 404 });
    }

    if (trend.platform === "xiaohongshu") {
      const res = await runMonidEndpoint<{
        data?: {
          title?: string;
          description?: string;
          url?: string;
          likeCount?: number;
          commentCount?: number;
        };
        description?: string;
        url?: string;
      }>({
        provider: "anyapi",
        endpoint: "/rednote.note",
        purpose: `拉取小红书完整正文: ${trend.title.slice(0, 24)}`,
        estimatedCostUsd: 0.02932,
        body: { noteId: trend.external_id },
        waitSeconds: 45,
      });

      if (!res.ok || !res.data) {
        return NextResponse.json({
          ok: false,
          error: res.error || "拉取小红书正文失败，可直接点原帖链接查看",
        });
      }

      const d = res.data.data || res.data;
      const fullText = String(d?.description || trend.summary || "");
      const canonicalUrl =
        String(d?.url || trend.url || `https://www.xiaohongshu.com/explore/${trend.external_id}`);

      db.prepare("UPDATE trends SET summary = ?, url = ? WHERE id = ?").run(
        fullText,
        canonicalUrl,
        trend.id
      );

      return NextResponse.json({
        ok: true,
        summary: fullText,
        url: canonicalUrl,
        costUsd: res.costUsd,
      });
    }

    if (trend.platform === "youtube") {
      const videoRef = trend.url || trend.external_id;
      const res = await runMonidEndpoint<{
        text?: string;
        transcript?: string;
      }>({
        provider: "sft",
        endpoint: "/free/youtube/transcript",
        purpose: `拉取 YouTube 完整字幕(免费): ${trend.title.slice(0, 24)}`,
        estimatedCostUsd: 0,
        body: { video: videoRef },
        waitSeconds: 35,
      });

      if (!res.ok || !res.data) {
        return NextResponse.json({
          ok: false,
          error: res.error || "该视频暂无公开字幕",
        });
      }

      const fullText = String(res.data.text || res.data.transcript || "");
      if (fullText) {
        db.prepare("UPDATE trends SET summary = ? WHERE id = ?").run(
          fullText.slice(0, 8000),
          trend.id
        );
      }
      return NextResponse.json({
        ok: true,
        summary: fullText.slice(0, 8000),
        url: trend.url,
        costUsd: 0,
      });
    }

    return NextResponse.json({
      ok: true,
      summary: trend.summary,
      url: trend.url,
      costUsd: 0,
    });
  }

  // Action 5: Reclassify all trends into the 3 main tracks
  if (body.action === "reclassify") {
    const rows = db
      .prepare("SELECT id, track, keyword, title, summary FROM trends")
      .all() as Array<{
      id: number;
      track: TrackType;
      keyword: string;
      title: string;
      summary: string;
    }>;
    const stmt = db.prepare("UPDATE trends SET track = ?, market = ? WHERE id = ?");
    let updated = 0;
    const counts: Record<string, number> = {
      affiliate_tech: 0,
      affiliate_ai: 0,
      meditation: 0,
    };
    for (const r of rows) {
      const nextTrack = classifyTrendTrack({
        title: r.title,
        summary: r.summary,
        keyword: r.keyword,
        currentTrack: r.track,
      });
      const nextMarket = nextTrack === "taoism_cn" ? "domestic" : "overseas";
      if (nextTrack !== r.track) {
        stmt.run(nextTrack, nextMarket, r.id);
        updated += 1;
      }
      if (nextTrack === "affiliate_tech") counts.affiliate_tech += 1;
      else if (nextTrack === "affiliate_ai") counts.affiliate_ai += 1;
      else counts.meditation += 1;
    }
    return NextResponse.json({ ok: true, total: rows.length, updated, counts });
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}

const VALID_TRACKS = new Set<TrackType>([
  "affiliate_tech",
  "affiliate_ai",
  "taoism_cn",
  "taoist_meditation_en",
]);

export async function PATCH(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const id = Number(body.id);
  const track = body.track as TrackType;
  if (!id || !VALID_TRACKS.has(track)) {
    return NextResponse.json({ error: "Invalid id or track" }, { status: 400 });
  }
  const db = getDb();
  const market = track === "taoism_cn" ? "domestic" : "overseas";
  db.prepare("UPDATE trends SET track = ?, market = ? WHERE id = ?").run(
    track,
    market,
    id
  );
  return NextResponse.json({ ok: true, id, track });
}

export async function DELETE(req: NextRequest) {
  const id = Number(req.nextUrl.searchParams.get("id"));
  if (!id) {
    return NextResponse.json({ error: "Missing id" }, { status: 400 });
  }
  const db = getDb();
  db.prepare("DELETE FROM trends WHERE id = ?").run(id);
  return NextResponse.json({ ok: true, id });
}
