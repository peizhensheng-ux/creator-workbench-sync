import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { estimateWatchlistCost } from "@/lib/monid";
import type { WatchlistItem } from "@/lib/types";

export async function GET(req: NextRequest) {
  const db = getDb();
  const includePaid = req.nextUrl.searchParams.get("includePaid") === "true";
  const includeTop5Comments =
    req.nextUrl.searchParams.get("includeTop5Comments") === "true";

  const items = db
    .prepare("SELECT * FROM watchlist ORDER BY market ASC, id ASC")
    .all() as unknown as WatchlistItem[];

  const enabledItems = items.filter((i) => i.enabled === 1);
  const estimate = estimateWatchlistCost(
    enabledItems,
    includePaid,
    includeTop5Comments
  );

  return NextResponse.json({ items, estimate });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const db = getDb();

  if (body.action === "toggle" && body.id) {
    db.prepare("UPDATE watchlist SET enabled = CASE WHEN enabled = 1 THEN 0 ELSE 1 END WHERE id = ?").run(
      Number(body.id)
    );
    return NextResponse.json({ ok: true });
  }

  if (body.action === "delete" && body.id) {
    db.prepare("DELETE FROM watchlist WHERE id = ?").run(Number(body.id));
    return NextResponse.json({ ok: true });
  }

  const { market, platform, type, track, value, label } = body;
  if (!market || !platform || !value) {
    return NextResponse.json({ error: "缺少必填字段" }, { status: 400 });
  }

  const res = db
    .prepare(
      "INSERT INTO watchlist (market, platform, type, track, value, label, enabled) VALUES (?, ?, ?, ?, ?, ?, 1)"
    )
    .run(
      market,
      platform,
      type || "keyword",
      track || (market === "domestic" ? "taoism_cn" : "taoist_meditation_en"),
      String(value).trim(),
      String(label || `${platform}·${value}`).trim()
    );

  return NextResponse.json({ ok: true, id: Number(res.lastInsertRowid) });
}
