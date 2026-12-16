import { NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getMonidBalance } from "@/lib/monid";
import { getSettings, getTodaySpendUsd } from "@/lib/settings";

export async function GET() {
  const db = getDb();
  const settings = getSettings();
  const todaySpend = getTodaySpendUsd();

  const counts = {
    trends: (db.prepare("SELECT COUNT(*) as c FROM trends").get() as { c: number }).c,
    outliers: (db.prepare("SELECT COUNT(*) as c FROM trends WHERE is_outlier = 1").get() as { c: number }).c,
    watchlist: (db.prepare("SELECT COUNT(*) as c FROM watchlist WHERE enabled = 1").get() as { c: number }).c,
    accounts: (db.prepare("SELECT COUNT(*) as c FROM accounts").get() as { c: number }).c,
    posts: (db.prepare("SELECT COUNT(*) as c FROM content_posts").get() as { c: number }).c,
    scheduledPosts: (db.prepare("SELECT COUNT(*) as c FROM content_posts WHERE status = 'scheduled'").get() as { c: number }).c,
    products: (db.prepare("SELECT COUNT(*) as c FROM affiliate_products").get() as { c: number }).c,
    knowledge: (db.prepare("SELECT COUNT(*) as c FROM knowledge_items").get() as { c: number }).c,
    commentInsights: (db.prepare("SELECT COUNT(*) as c FROM comment_insights").get() as { c: number }).c,
  };

  const recentRuns = db
    .prepare("SELECT * FROM monid_runs ORDER BY id DESC LIMIT 12")
    .all();

  const campaigns = db
    .prepare("SELECT * FROM holiday_campaigns ORDER BY id ASC LIMIT 3")
    .all();

  const balance = await getMonidBalance();

  return NextResponse.json({
    counts,
    settings,
    todaySpend,
    balance,
    recentRuns,
    campaigns,
  });
}
