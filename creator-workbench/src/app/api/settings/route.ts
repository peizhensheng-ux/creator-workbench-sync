import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import { getMonidBalance } from "@/lib/monid";
import { refreshScheduler } from "@/lib/scheduler";
import { getSettings, getTodaySpendUsd, updateSettings } from "@/lib/settings";

export async function GET() {
  const db = getDb();
  const settings = getSettings();
  const todaySpend = getTodaySpendUsd();
  const balance = await getMonidBalance();
  const runs = db
    .prepare("SELECT * FROM monid_runs ORDER BY id DESC LIMIT 50")
    .all();

  return NextResponse.json({ settings, todaySpend, balance, runs });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const updated = updateSettings({
    daily_budget_usd:
      body.daily_budget_usd !== undefined
        ? Number(body.daily_budget_usd)
        : undefined,
    cron_enabled:
      body.cron_enabled !== undefined ? Boolean(body.cron_enabled) : undefined,
    cron_time: body.cron_time !== undefined ? String(body.cron_time) : undefined,
    cron_interval_days:
      body.cron_interval_days !== undefined
        ? Number(body.cron_interval_days)
        : undefined,
    include_paid_in_cron:
      body.include_paid_in_cron !== undefined
        ? Boolean(body.include_paid_in_cron)
        : undefined,
    custom_llm_base_url:
      body.custom_llm_base_url !== undefined
        ? String(body.custom_llm_base_url)
        : undefined,
    custom_llm_api_key:
      body.custom_llm_api_key !== undefined
        ? String(body.custom_llm_api_key)
        : undefined,
    custom_llm_model:
      body.custom_llm_model !== undefined
        ? String(body.custom_llm_model)
        : undefined,
    site_sync_mode:
      body.site_sync_mode !== undefined ? body.site_sync_mode : undefined,
    wp_site_url:
      body.wp_site_url !== undefined ? String(body.wp_site_url) : undefined,
    wp_username:
      body.wp_username !== undefined ? String(body.wp_username) : undefined,
    wp_app_password:
      body.wp_app_password !== undefined
        ? String(body.wp_app_password)
        : undefined,
    local_posts_dir:
      body.local_posts_dir !== undefined
        ? String(body.local_posts_dir)
        : undefined,
    webhook_url:
      body.webhook_url !== undefined ? String(body.webhook_url) : undefined,
    webhook_secret:
      body.webhook_secret !== undefined
        ? String(body.webhook_secret)
        : undefined,
  });

  refreshScheduler();
  return NextResponse.json({ ok: true, settings: updated });
}
