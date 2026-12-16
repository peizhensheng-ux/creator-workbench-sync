import fs from "node:fs";
import path from "node:path";
import { getDb } from "./db";
import type { AppSettings } from "./types";

function resolveCrossPlatformPostsDir(rawPath: string): string {
  const trimmed = rawPath.trim();
  if (trimmed && fs.existsSync(trimmed)) {
    return trimmed;
  }
  const sibling = path.resolve(process.cwd(), "..", "testedriglab", "content", "posts");
  if (fs.existsSync(sibling)) {
    return sibling;
  }
  return trimmed;
}

export function getSettings(): AppSettings {
  const db = getDb();
  const rows = db
    .prepare("SELECT key, value FROM settings")
    .all() as Array<{ key: string; value: string }>;
  const map = new Map(rows.map((r) => [r.key, r.value]));

  return {
    daily_budget_usd: Number(map.get("daily_budget_usd") || "0.50"),
    cron_enabled: map.get("cron_enabled") === "true",
    cron_time: map.get("cron_time") || "08:30",
    cron_interval_days: Number(map.get("cron_interval_days") || "2"),
    include_paid_in_cron: map.get("include_paid_in_cron") === "true",
    custom_llm_base_url: map.get("custom_llm_base_url") || "",
    custom_llm_api_key: map.get("custom_llm_api_key") || "",
    custom_llm_model: map.get("custom_llm_model") || "",
    site_sync_mode:
      (map.get("site_sync_mode") as AppSettings["site_sync_mode"]) || "wordpress",
    wp_site_url: map.get("wp_site_url") || "",
    wp_username: map.get("wp_username") || "",
    wp_app_password: map.get("wp_app_password") || "",
    local_posts_dir: resolveCrossPlatformPostsDir(map.get("local_posts_dir") || ""),
    webhook_url: map.get("webhook_url") || "",
    webhook_secret: map.get("webhook_secret") || "",
    impact_account_sid: map.get("impact_account_sid") || "",
    impact_auth_token: map.get("impact_auth_token") || "",
    partnerboost_token: map.get("partnerboost_token") || "",
  };
}

export function updateSettings(partial: Partial<AppSettings>): AppSettings {
  const db = getDb();
  const upsert = db.prepare(
    "INSERT INTO settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value"
  );
  for (const [k, v] of Object.entries(partial)) {
    if (v !== undefined) {
      upsert.run(k, String(v));
    }
  }
  return getSettings();
}

export function getTodaySpendUsd(): number {
  const db = getDb();
  const row = db
    .prepare(
      "SELECT COALESCE(SUM(cost_usd), 0) as total FROM monid_runs WHERE date(created_at) = date('now')"
    )
    .get() as { total: number };
  return Number(row?.total || 0);
}
