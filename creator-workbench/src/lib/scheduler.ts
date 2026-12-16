import cron, { type ScheduledTask } from "node-cron";
import { extractAffiliateProductsFromTrends } from "./affiliate-sync";
import { classifyTrendTrack } from "./classify";
import { getDb } from "./db";
import { fetchWatchlistItem } from "./monid";
import { getSettings } from "./settings";
import type { WatchlistItem } from "./types";

declare global {
  // eslint-disable-next-line no-var
  var __workbenchCronTask: ScheduledTask | undefined;
}

export async function runWatchlistSync(options?: {
  includePaid?: boolean;
  watchlistIds?: number[];
}) {
  const db = getDb();
  const settings = getSettings();
  const includePaid = options?.includePaid ?? settings.include_paid_in_cron;

  let items = db
    .prepare("SELECT * FROM watchlist WHERE enabled = 1")
    .all() as unknown as WatchlistItem[];

  if (options?.watchlistIds && options.watchlistIds.length > 0) {
    const idSet = new Set(options.watchlistIds);
    items = items.filter((it) => idSet.has(it.id));
  }

  const upsertTrend = db.prepare(`
    INSERT INTO trends (external_id, market, platform, track, keyword, title, author, url, views, likes, comments_count, is_outlier, summary, raw_json, fetched_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, datetime('now'))
    ON CONFLICT(platform, external_id) DO UPDATE SET
      views = excluded.views,
      likes = excluded.likes,
      comments_count = excluded.comments_count,
      is_outlier = excluded.is_outlier,
      fetched_at = datetime('now')
  `);

  let totalInserted = 0;
  let totalCostUsd = 0;
  const errors: string[] = [];

  const targetItems = items.filter((item) => {
    const isFree = ["youtube", "tiktok", "reddit", "x"].includes(item.platform);
    return isFree || includePaid;
  });

  // Run in parallel batches of 4 so full sync completes in ~10-20s instead of 80s+
  const BATCH_SIZE = 4;
  for (let i = 0; i < targetItems.length; i += BATCH_SIZE) {
    const batch = targetItems.slice(i, i + BATCH_SIZE);
    const results = await Promise.all(
      batch.map(async (item) => ({ item, result: await fetchWatchlistItem(item) }))
    );

    for (const { item, result } of results) {
      totalCostUsd += result.costUsd;

      if (!result.ok) {
        errors.push(`${item.label || item.value}: ${result.error || "failed"}`);
        continue;
      }

      const scores = result.trends
        .map((t) => (t.views > 0 ? t.views : t.likes))
        .sort((a, b) => a - b);
      const median =
        scores.length > 0 ? scores[Math.floor(scores.length / 2)] : 0;

      for (const t of result.trends) {
        const score = t.views > 0 ? t.views : t.likes;
        const isOutlier = median > 0 && score >= median * 2 ? 1 : 0;
        const classifiedTrack = classifyTrendTrack({
          title: t.title,
          summary: t.summary,
          keyword: item.value,
          currentTrack: item.track,
        });
        const classifiedMarket = classifiedTrack === "taoism_cn" ? "domestic" : "overseas";
        upsertTrend.run(
          t.external_id,
          classifiedMarket,
          item.platform,
          classifiedTrack,
          item.value,
          t.title,
          t.author,
          t.url,
          t.views,
          t.likes,
          t.comments_count,
          isOutlier,
          t.summary,
          t.raw_json
        );
        totalInserted += 1;
      }
    }
  }

  let autoExtractedProducts = 0;
  const touchedAffiliate = targetItems.some(
    (it) => it.track === "affiliate_tech" || it.track === "affiliate_ai"
  );
  if (touchedAffiliate && totalInserted > 0) {
    const ext = await extractAffiliateProductsFromTrends();
    if (ext.ok) {
      autoExtractedProducts = ext.added;
      totalCostUsd += ext.costUsd;
    }
  }

  return {
    syncedItems: targetItems.length,
    totalInserted,
    autoExtractedProducts,
    totalCostUsd: Number(totalCostUsd.toFixed(4)),
    errors,
  };
}

export function refreshScheduler() {
  if (global.__workbenchCronTask) {
    global.__workbenchCronTask.stop();
    global.__workbenchCronTask = undefined;
  }
  const settings = getSettings();
  if (!settings.cron_enabled) return;

  const [hh, mm] = (settings.cron_time || "08:30").split(":");
  const days = Math.max(1, Math.min(7, Number(settings.cron_interval_days || 2)));
  const dayExpr = days === 1 ? "*" : `*/${days}`;
  const expr = `${Number(mm || 30)} ${Number(hh || 8)} ${dayExpr} * *`;
  if (!cron.validate(expr)) return;

  global.__workbenchCronTask = cron.schedule(expr, () => {
    void runWatchlistSync({ includePaid: settings.include_paid_in_cron });
  });
}
