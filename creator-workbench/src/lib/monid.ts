import { execFile } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { promisify } from "node:util";
import { getDb } from "./db";
import { getSettings, getTodaySpendUsd } from "./settings";
import type { Platform, WatchlistItem } from "./types";

const execFileAsync = promisify(execFile);

function resolveMonidBin(): string {
  if (process.env.MONID_BIN) return process.env.MONID_BIN;
  if (process.platform === "win32") {
    const siblingCmd = path.join(path.dirname(process.execPath), "monid.cmd");
    if (fs.existsSync(siblingCmd)) return siblingCmd;
    const appDataCmd = path.join(process.env.APPDATA || "", "npm", "monid.cmd");
    if (fs.existsSync(appDataCmd)) return appDataCmd;
    return "monid.cmd";
  }
  const siblingBin = path.join(path.dirname(process.execPath), "monid");
  if (fs.existsSync(siblingBin)) return siblingBin;
  if (fs.existsSync("/usr/local/bin/monid")) return "/usr/local/bin/monid";
  if (fs.existsSync("/Users/sean/.gemini/antigravity/bin/monid")) {
    return "/Users/sean/.gemini/antigravity/bin/monid";
  }
  return "monid";
}

function resolveMonidJs(): string | null {
  if (process.platform !== "win32") return null;
  const candidates = [
    path.join(process.env.APPDATA || "", "npm", "node_modules", "@monid-ai", "cli", "dist", "index.js"),
    path.join(path.dirname(process.execPath), "node_modules", "@monid-ai", "cli", "dist", "index.js"),
  ];
  for (const c of candidates) {
    if (fs.existsSync(c)) return c;
  }
  return null;
}

const MONID_JS = resolveMonidJs();
const MONID_BIN = resolveMonidBin();

function execMonid(
  args: string[],
  options: { timeout: number; maxBuffer?: number }
) {
  if (MONID_JS) {
    return execFileAsync(process.execPath, [MONID_JS, ...args], {
      ...options,
      shell: false,
      env: { ...process.env, NO_COLOR: "1" },
    });
  }
  return execFileAsync(MONID_BIN, args, {
    ...options,
    shell: process.platform === "win32",
    env: { ...process.env, NO_COLOR: "1" },
  });
}

export interface MonidEndpointSpec {
  provider: string;
  endpoint: string;
  priceUsd: number;
  isFree: boolean;
  label: string;
}

export const PLATFORM_SPECS: Record<Platform, MonidEndpointSpec> = {
  youtube: {
    provider: "sft",
    endpoint: "/free/youtube/search",
    priceUsd: 0,
    isFree: true,
    label: "YouTube 搜索 (免费)",
  },
  tiktok: {
    provider: "sft",
    endpoint: "/free/tiktok/search",
    priceUsd: 0,
    isFree: true,
    label: "TikTok 搜索 (免费)",
  },
  reddit: {
    provider: "sft",
    endpoint: "/free/reddit/search",
    priceUsd: 0,
    isFree: true,
    label: "Reddit 热帖搜索 (免费)",
  },
  x: {
    provider: "sft",
    endpoint: "/free/x/search",
    priceUsd: 0,
    isFree: true,
    label: "X/Twitter 搜索 (免费)",
  },
  instagram: {
    provider: "tikhub",
    endpoint: "/api/v1/instagram/v1/fetch_hashtag_posts",
    priceUsd: 0.001,
    isFree: false,
    label: "Instagram 标签爆款 ($0.001)",
  },
  threads: {
    provider: "tikhub",
    endpoint: "/api/v1/threads/web/search_recent",
    priceUsd: 0.002,
    isFree: false,
    label: "Threads 最新搜索 ($0.002)",
  },
  xiaohongshu: {
    provider: "tikhub",
    endpoint: "/api/v1/xiaohongshu/app_v2/search_notes",
    priceUsd: 0.01,
    isFree: false,
    label: "小红书笔记搜索 ($0.01)",
  },
  douyin: {
    provider: "tikhub",
    endpoint: "/api/v1/douyin/search/fetch_general_search_v2",
    priceUsd: 0.01,
    isFree: false,
    label: "抖音综合搜索 ($0.01)",
  },
  bilibili: {
    provider: "tikhub",
    endpoint: "/api/v1/bilibili/web/fetch_user_post_videos",
    priceUsd: 0.001,
    isFree: false,
    label: "B站 UP 主视频 ($0.001)",
  },
  wechat_channels: {
    provider: "tikhub",
    endpoint: "/api/v1/wechat_search/v2/fetch_search_videos",
    priceUsd: 0.01,
    isFree: false,
    label: "微信视频号 ($0.01)",
  },
  pinterest: {
    provider: "scrapecreators",
    endpoint: "/pinterest/search",
    priceUsd: 0.00188,
    isFree: false,
    label: "Pinterest Pin 搜索 ($0.00188)",
  },
  google_trends: {
    provider: "google_trends",
    endpoint: "/rss/trending",
    priceUsd: 0,
    isFree: true,
    label: "Google Trends 热搜 (免费)",
  },
};

export interface MonidRunResult<T = unknown> {
  ok: boolean;
  runId: string;
  costUsd: number;
  data: T | null;
  error?: string;
}

export async function getMonidBalance(): Promise<{
  ok: boolean;
  balanceUsd: number | null;
  raw?: string;
  error?: string;
}> {
  try {
    const { stdout } = await execMonid(["balance", "-j"], {
      timeout: 15000,
    });
    const parsed = JSON.parse(stdout);
    const val =
      parsed?.balance?.amount ??
      parsed?.balance?.value ??
      parsed?.amount ??
      parsed?.value ??
      null;
    return {
      ok: true,
      balanceUsd: val !== null ? Number(val) : null,
      raw: stdout,
    };
  } catch (err) {
    return {
      ok: false,
      balanceUsd: null,
      error: err instanceof Error ? err.message : String(err),
    };
  }
}

export async function runMonidEndpoint<T = unknown>(params: {
  provider: string;
  endpoint: string;
  purpose: string;
  estimatedCostUsd: number;
  body?: Record<string, unknown>;
  query?: Record<string, unknown>;
  pathParams?: Record<string, unknown>;
  waitSeconds?: number;
}): Promise<MonidRunResult<T>> {
  const db = getDb();
  const settings = getSettings();
  const todaySpend = getTodaySpendUsd();

  if (
    params.estimatedCostUsd > 0 &&
    todaySpend + params.estimatedCostUsd > settings.daily_budget_usd
  ) {
    const msg = `已触发每日预算熔断：今日已花费 $${todaySpend.toFixed(4)}，上限 $${settings.daily_budget_usd.toFixed(2)}`;
    db.prepare(
      `INSERT INTO monid_runs (run_id, provider, endpoint, purpose, status, cost_usd, is_free, duration_ms, error_message)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      "",
      params.provider,
      params.endpoint,
      params.purpose,
      "BUDGET_BLOCKED",
      0,
      params.estimatedCostUsd === 0 ? 1 : 0,
      0,
      msg
    );
    return { ok: false, runId: "", costUsd: 0, data: null, error: msg };
  }

  const args = ["run", "-p", params.provider, "-e", params.endpoint];
  if (params.body && Object.keys(params.body).length > 0) {
    args.push("-i", JSON.stringify(params.body));
  }
  if (params.query && Object.keys(params.query).length > 0) {
    args.push("--query", JSON.stringify(params.query));
  }
  if (params.pathParams && Object.keys(params.pathParams).length > 0) {
    args.push("--path", JSON.stringify(params.pathParams));
  }
  args.push("-w", String(params.waitSeconds ?? 35), "-j");

  const start = Date.now();
  try {
    const { stdout } = await execMonid(args, {
      timeout: ((params.waitSeconds ?? 35) + 15) * 1000,
      maxBuffer: 10 * 1024 * 1024,
    });
    const durationMs = Date.now() - start;
    const parsed = JSON.parse(stdout);
    const runId = String(parsed?.id || parsed?.runId || "");
    const status = String(parsed?.status || "COMPLETED");
    const costVal = Number(
      parsed?.cost?.value ?? parsed?.cost ?? params.estimatedCostUsd ?? 0
    );
    const output = (parsed?.output ?? parsed?.data ?? parsed) as T;

    db.prepare(
      `INSERT INTO monid_runs (run_id, provider, endpoint, purpose, status, cost_usd, is_free, duration_ms, error_message)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      runId,
      params.provider,
      params.endpoint,
      params.purpose,
      status,
      Number.isFinite(costVal) ? costVal : 0,
      params.estimatedCostUsd === 0 ? 1 : 0,
      durationMs,
      ""
    );

    return {
      ok: status === "COMPLETED",
      runId,
      costUsd: Number.isFinite(costVal) ? costVal : 0,
      data: output,
    };
  } catch (err) {
    const durationMs = Date.now() - start;
    const errMsg = err instanceof Error ? err.message : String(err);
    db.prepare(
      `INSERT INTO monid_runs (run_id, provider, endpoint, purpose, status, cost_usd, is_free, duration_ms, error_message)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      "",
      params.provider,
      params.endpoint,
      params.purpose,
      "FAILED",
      0,
      params.estimatedCostUsd === 0 ? 1 : 0,
      durationMs,
      errMsg.slice(0, 500)
    );
    return {
      ok: false,
      runId: "",
      costUsd: 0,
      data: null,
      error: errMsg,
    };
  }
}

export function estimateWatchlistCost(
  items: WatchlistItem[],
  includePaid: boolean,
  includeTop5Comments: boolean
) {
  let freeCalls = 0;
  let paidCalls = 0;
  let maxCostUsd = 0;
  const breakdown: Array<{
    id: number;
    label: string;
    platform: Platform;
    costUsd: number;
    isFree: boolean;
  }> = [];

  for (const item of items) {
    const spec = PLATFORM_SPECS[item.platform];
    if (!spec) continue;
    if (!spec.isFree && !includePaid) continue;

    if (spec.isFree) {
      freeCalls += 1;
    } else {
      paidCalls += 1;
      maxCostUsd += spec.priceUsd;
    }
    breakdown.push({
      id: item.id,
      label: item.label || `${item.platform}: ${item.value}`,
      platform: item.platform,
      costUsd: spec.priceUsd,
      isFree: spec.isFree,
    });
  }

  if (includeTop5Comments) {
    freeCalls += 5; // Top 5 YouTube videos * 20 comments (sft free)
  }

  return {
    freeCalls,
    paidCalls,
    maxCostUsd: Number(maxCostUsd.toFixed(4)),
    breakdown,
  };
}

export interface NormalizedTrend {
  external_id: string;
  title: string;
  author: string;
  url: string;
  views: number;
  likes: number;
  comments_count: number;
  summary: string;
  raw_json: string;
}

// eslint-disable-next-line @typescript-eslint/no-explicit-any
function extractArray(data: any): any[] {
  if (!data) return [];
  if (Array.isArray(data)) return data;
  if (Array.isArray(data.results)) return data.results;
  if (Array.isArray(data.items)) return data.items;
  if (Array.isArray(data.videos)) return data.videos;
  if (Array.isArray(data.posts)) return data.posts;
  if (Array.isArray(data.pins)) return data.pins;
  if (Array.isArray(data.threads)) return data.threads;
  if (Array.isArray(data.data?.videos)) return data.data.videos;
  if (Array.isArray(data.data?.items)) return data.data.items;
  if (Array.isArray(data.data?.data)) return data.data.data;
  if (Array.isArray(data.data?.list?.vlist)) return data.data.list.vlist;
  if (Array.isArray(data.data?.hashtag?.edge_hashtag_to_media?.edges)) {
    return data.data.hashtag.edge_hashtag_to_media.edges.map(
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      (e: any) => e.node || e
    );
  }
  if (Array.isArray(data.data)) return data.data;
  return [];
}

function daysAgoIso(days: number): string {
  const d = new Date(Date.now() - days * 86400 * 1000);
  return d.toISOString().slice(0, 10);
}

function getTrackMaxAgeDays(track: string): number | null {
  if (track === "affiliate_ai") return 31; // AI 工具：1 个月内
  if (track === "affiliate_tech") return 180; // 电子数码产品：3-6 个月内
  return null; // 修道 / 修道冥想：时间不限
}

function isWithinFreshness(rawPostedAt: unknown, maxAgeDays: number | null): boolean {
  if (maxAgeDays === null || !rawPostedAt) return true;
  let tsMs = NaN;
  if (typeof rawPostedAt === "number") {
    tsMs = rawPostedAt > 1e12 ? rawPostedAt : rawPostedAt * 1000;
  } else if (typeof rawPostedAt === "string") {
    const num = Number(rawPostedAt);
    if (!Number.isNaN(num) && num > 1e9) {
      tsMs = num > 1e12 ? num : num * 1000;
    } else {
      tsMs = Date.parse(rawPostedAt);
    }
  }
  if (Number.isNaN(tsMs)) return true;
  const ageDays = (Date.now() - tsMs) / (86400 * 1000);
  return ageDays <= maxAgeDays;
}

export async function fetchWatchlistItem(
  item: WatchlistItem
): Promise<{
  ok: boolean;
  trends: NormalizedTrend[];
  costUsd: number;
  error?: string;
}> {
  const spec = PLATFORM_SPECS[item.platform];
  if (!spec) {
    return { ok: false, trends: [], costUsd: 0, error: "Unsupported platform" };
  }

  const maxAgeDays = getTrackMaxAgeDays(item.track);

  let res: MonidRunResult<unknown>;
  switch (item.platform) {
    case "youtube": {
      const q =
        maxAgeDays !== null && !/\b202[56]\b/.test(item.value)
          ? `${item.value} 2026`
          : item.value;
      res = await runMonidEndpoint({
        provider: spec.provider,
        endpoint: spec.endpoint,
        purpose: `YouTube 爆款搜索: ${q}`,
        estimatedCostUsd: 0,
        body: { query: q, limit: 10 },
      });
      break;
    }
    case "tiktok": {
      const ttBody: Record<string, unknown> = {
        query: item.value,
        limit: 10,
        sortBy: "most-liked",
      };
      if (item.track === "affiliate_ai") ttBody.postedWithin = "this-month";
      else if (item.track === "affiliate_tech") ttBody.postedWithin = "last-6-months";
      res = await runMonidEndpoint({
        provider: spec.provider,
        endpoint: spec.endpoint,
        purpose: `TikTok 爆款搜索: ${item.value}`,
        estimatedCostUsd: 0,
        body: ttBody,
      });
      break;
    }
    case "reddit": {
      const postedWithin =
        item.track === "affiliate_ai"
          ? "this-month"
          : item.track === "affiliate_tech"
          ? "this-year"
          : "all-time";
      res = await runMonidEndpoint({
        provider: spec.provider,
        endpoint: spec.endpoint,
        purpose: `Reddit 热帖搜索: ${item.value}`,
        estimatedCostUsd: 0,
        body: { query: item.value, limit: 10, postedWithin },
      });
      break;
    }
    case "x": {
      const xQuery =
        maxAgeDays !== null && !item.value.includes("after:")
          ? `${item.value} after:${daysAgoIso(maxAgeDays)}`
          : item.value;
      res = await runMonidEndpoint({
        provider: spec.provider,
        endpoint: spec.endpoint,
        purpose: `X 爆款搜索: ${xQuery}`,
        estimatedCostUsd: 0,
        body: { query: xQuery, limit: 10 },
      });
      break;
    }
    case "instagram":
      res = await runMonidEndpoint({
        provider: spec.provider,
        endpoint: spec.endpoint,
        purpose: `Instagram 标签抓取: #${item.value}`,
        estimatedCostUsd: spec.priceUsd,
        query: { hashtag: item.value.replace(/^#/, "") },
      });
      break;
    case "threads":
      res = await runMonidEndpoint({
        provider: spec.provider,
        endpoint: spec.endpoint,
        purpose: `Threads 搜索: ${item.value}`,
        estimatedCostUsd: spec.priceUsd,
        query: { query: item.value },
      });
      break;
    case "xiaohongshu":
      res = await runMonidEndpoint({
        provider: spec.provider,
        endpoint: spec.endpoint,
        purpose: `小红书笔记搜索: ${item.value}`,
        estimatedCostUsd: spec.priceUsd,
        query: {
          keyword: item.value,
          page: 1,
          sort_type: "general",
          note_type: "不限",
        },
      });
      break;
    case "douyin":
      res = await runMonidEndpoint({
        provider: spec.provider,
        endpoint: spec.endpoint,
        purpose: `抖音综合搜索: ${item.value}`,
        estimatedCostUsd: spec.priceUsd,
        body: {
          keyword: item.value,
          cursor: 0,
          sort_type: "1",
          publish_time: "0",
          filter_duration: "0",
          content_type: "0",
          search_id: "",
          backtrace: "",
        },
      });
      break;
    case "bilibili":
      res = await runMonidEndpoint({
        provider: spec.provider,
        endpoint: spec.endpoint,
        purpose: `B站 UP 主视频: ${item.value}`,
        estimatedCostUsd: spec.priceUsd,
        query: { uid: item.value, pn: 1, ps: 15, order: "click" },
      });
      break;
    case "wechat_channels": {
      const isFinderId = /^v2_[0-9a-fA-F]+@finder$/.test(item.value.trim());
      res = await runMonidEndpoint({
        provider: "tikhub",
        endpoint: isFinderId
          ? "/api/v1/wechat_channels/v2/fetch_user_videos"
          : "/api/v1/wechat_search/v2/fetch_search_videos",
        purpose: `微信视频号抓取: ${item.label || item.value}`,
        estimatedCostUsd: 0.01,
        body: isFinderId
          ? { username: item.value.trim(), last_buffer: "", raw: false }
          : {
              keyword: item.value.trim(),
              duration: "all",
              sort: "latest",
              publish_time: "all",
              offset: 0,
              raw: false,
            },
        waitSeconds: 45,
      });
      break;
    }
    case "pinterest":
      res = await runMonidEndpoint({
        provider: spec.provider,
        endpoint: spec.endpoint,
        purpose: `Pinterest Pin 搜索: ${item.value}`,
        estimatedCostUsd: spec.priceUsd,
        query: { query: item.value.trim(), trim: false },
      });
      break;
    default:
      return { ok: false, trends: [], costUsd: 0, error: "Unsupported platform" };
  }

  if (!res.ok || !res.data) {
    return { ok: false, trends: [], costUsd: res.costUsd, error: res.error };
  }

  const rawItems = extractArray(res.data);
  const trends: NormalizedTrend[] = [];

  for (let i = 0; i < rawItems.length; i++) {
    const raw = rawItems[i];
    const info = raw?.aweme_info || raw?.note_card || raw?.note || raw;

    // Enforce track freshness: AI tools <= 1 month, Tech gadgets <= 6 months, Taoism = unlimited
    const postedRaw =
      info?.postedAt ??
      info?.create_time ??
      info?.created_at ??
      info?.pubdate ??
      info?.taken_at_timestamp ??
      null;
    if (!isWithinFreshness(postedRaw, maxAgeDays)) {
      continue;
    }
    const id = String(
      info?.id ||
        info?.aweme_id ||
        info?.note_id ||
        info?.bvid ||
        info?.shortcode ||
        `${item.platform}-${item.id}-${i}-${Date.now()}`
    );
    const title = String(
      info?.title ||
        info?.display_title ||
        info?.desc ||
        info?.text ||
        info?.edge_media_to_caption?.edges?.[0]?.node?.text ||
        "(无标题)"
    )
      .replace(/\s+/g, " ")
      .slice(0, 180);

    const rawAuthor = info?.author ?? info?.user ?? info?.pinner ?? info?.channel ?? info?.owner;
    const author =
      typeof rawAuthor === "string"
        ? rawAuthor
        : String(
            info?.nickname ||
              rawAuthor?.nickname ||
              rawAuthor?.name ||
              rawAuthor?.title ||
              rawAuthor?.username ||
              rawAuthor?.handle ||
              info?.channel?.name ||
              info?.channel?.title ||
              ""
          );

    const url = String(
      info?.url ||
        info?.share_url ||
        (item.platform === "xiaohongshu" && id
          ? `https://www.xiaohongshu.com/explore/${id}`
          : item.platform === "douyin" && id
          ? `https://www.douyin.com/video/${id}`
          : item.platform === "bilibili" && info?.bvid
          ? `https://www.bilibili.com/video/${info.bvid}`
          : item.platform === "instagram" && info?.shortcode
          ? `https://www.instagram.com/p/${info.shortcode}/`
          : "")
    );

    const views = Number(
      info?.views ??
        info?.play ??
        info?.statistics?.play_count ??
        info?.video_view_count ??
        0
    );
    const likes = Number(
      info?.likes ??
        info?.like_count ??
        info?.liked_count ??
        info?.interact_info?.liked_count ??
        info?.statistics?.digg_count ??
        info?.edge_liked_by?.count ??
        0
    );
    const commentsCount = Number(
      info?.comments ??
        info?.comment_count ??
        info?.comment ??
        info?.statistics?.comment_count ??
        info?.edge_media_to_comment?.count ??
        0
    );

    trends.push({
      external_id: id,
      title,
      author,
      url,
      views: Number.isFinite(views) ? views : 0,
      likes: Number.isFinite(likes) ? likes : 0,
      comments_count: Number.isFinite(commentsCount) ? commentsCount : 0,
      summary: String(info?.text || info?.desc || info?.description || "").slice(
        0,
        400
      ),
      raw_json: JSON.stringify(info).slice(0, 4000),
    });
  }

  return { ok: true, trends, costUsd: res.costUsd };
}

export async function generateWithAi(
  prompt: string,
  purpose: string
): Promise<{ ok: boolean; text: string; costUsd: number; error?: string }> {
  const settings = getSettings();

  // If user configured a custom OpenAI-compatible LLM, use it first
  if (settings.custom_llm_base_url && settings.custom_llm_api_key) {
    try {
      const baseUrl = settings.custom_llm_base_url.replace(/\/$/, "");
      const resp = await fetch(`${baseUrl}/chat/completions`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${settings.custom_llm_api_key}`,
        },
        body: JSON.stringify({
          model: settings.custom_llm_model || "gpt-4o-mini",
          messages: [{ role: "user", content: prompt }],
          temperature: 0.7,
        }),
      });
      if (!resp.ok) {
        throw new Error(`Custom LLM HTTP ${resp.status}`);
      }
      const json = await resp.json();
      const text = json?.choices?.[0]?.message?.content || "";
      return { ok: true, text, costUsd: 0 };
    } catch (err) {
      return {
        ok: false,
        text: "",
        costUsd: 0,
        error: err instanceof Error ? err.message : String(err),
      };
    }
  }

  // Otherwise use Monid built-in Gemini ($0.001/call)
  const res = await runMonidEndpoint<{ answer?: string; text?: string; response?: string }>({
    provider: "mrscraper",
    endpoint: "/gemini/ask",
    purpose,
    estimatedCostUsd: 0.001,
    body: { query: prompt },
    waitSeconds: 45,
  });

  if (!res.ok || !res.data) {
    return {
      ok: false,
      text: "",
      costUsd: res.costUsd,
      error: res.error || "Gemini 调用失败",
    };
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const d: any = res.data;
  const rawText =
    typeof d === "string"
      ? d
      : typeof d?.answer === "string"
      ? d.answer
      : typeof d?.text === "string"
      ? d.text
      : typeof d?.response === "string"
      ? d.response
      : typeof d?.result?.answer === "string"
      ? d.result.answer
      : typeof d?.data?.answer === "string"
      ? d.data.answer
      : typeof d?.answer?.markdown === "string"
      ? d.answer.markdown
      : typeof d?.answer?.text === "string"
      ? d.answer.text
      : JSON.stringify(d);

  return { ok: true, text: String(rawText || ""), costUsd: res.costUsd };
}
