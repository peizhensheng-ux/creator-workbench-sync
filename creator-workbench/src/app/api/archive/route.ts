import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";

export async function GET(req: NextRequest) {
  const db = getDb();
  const dateParam = req.nextUrl.searchParams.get("date");

  // Collect all unique dates across all modules
  const dateRows = db
    .prepare(`
      SELECT d FROM (
        SELECT date(fetched_at) as d FROM trends
        UNION
        SELECT date(created_at) as d FROM content_posts
        UNION
        SELECT date(created_at) as d FROM review_studios
        UNION
        SELECT date(created_at) as d FROM knowledge_items
        UNION
        SELECT brief_date as d FROM daily_briefs
      ) WHERE d IS NOT NULL ORDER BY d DESC LIMIT 30
    `)
    .all() as Array<{ d: string }>;

  const dates = dateRows.map((r) => r.d);
  const selectedDate = dateParam || dates[0] || new Date().toISOString().slice(0, 10);

  const trends = db
    .prepare(
      "SELECT id, platform, track, title, author, views, likes, is_outlier, url FROM trends WHERE date(fetched_at) = ? ORDER BY is_outlier DESC, views DESC, likes DESC LIMIT 20"
    )
    .all(selectedDate);

  const trendsTotal = (
    db
      .prepare("SELECT COUNT(*) as c FROM trends WHERE date(fetched_at) = ?")
      .get(selectedDate) as { c: number }
  ).c;

  const briefs = db
    .prepare("SELECT * FROM daily_briefs WHERE brief_date = ? ORDER BY id DESC")
    .all(selectedDate);

  const posts = db
    .prepare(
      "SELECT id, title, market, format, status, scheduled_date FROM content_posts WHERE date(created_at) = ? OR date(updated_at) = ? ORDER BY id DESC"
    )
    .all(selectedDate, selectedDate);

  const studios = db
    .prepare(
      "SELECT id, title, mode, language, video_format, created_at FROM review_studios WHERE date(created_at) = ? OR date(updated_at) = ? ORDER BY id DESC"
    )
    .all(selectedDate, selectedDate);

  const knowledge = db
    .prepare(
      "SELECT id, title, category, tags, file_path FROM knowledge_items WHERE date(created_at) = ? OR date(updated_at) = ? ORDER BY id DESC"
    )
    .all(selectedDate, selectedDate);

  return NextResponse.json({
    dates,
    selectedDate,
    trendsTotal,
    trends,
    briefs,
    posts,
    studios,
    knowledge,
  });
}
