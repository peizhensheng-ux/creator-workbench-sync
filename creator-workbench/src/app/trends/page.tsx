"use client";

import { useEffect, useState } from "react";
import {
  Flame,
  RefreshCw,
  MessageSquareQuote,
  Sparkles,
  BookmarkPlus,
  Send,
  Plus,
  Trash2,
  ExternalLink,
} from "lucide-react";
import type { CommentInsight, Market, Platform, TrendItem, WatchlistItem } from "@/lib/types";

const PLATFORM_LABELS: Record<Platform, string> = {
  xiaohongshu: "小红书",
  douyin: "抖音",
  bilibili: "B站",
  wechat_channels: "视频号",
  tiktok: "TikTok (免费)",
  youtube: "YouTube (免费)",
  reddit: "Reddit (免费)",
  x: "X (免费)",
  instagram: "Instagram",
  threads: "Threads",
  pinterest: "Pinterest",
  google_trends: "Google Trends (免费)",
};

const COMMENT_CAT_LABELS: Record<string, { label: string; color: string }> = {
  question: { label: "提问", color: "bg-blue-50 text-blue-700 border-blue-200" },
  complaint: { label: "抱怨/痛点", color: "bg-rose-50 text-rose-700 border-rose-200" },
  recommendation: { label: "求推荐", color: "bg-amber-50 text-amber-700 border-amber-200" },
  want_more: { label: "想要更多", color: "bg-emerald-50 text-emerald-700 border-emerald-200" },
};

const TRACK_LABELS: Record<string, string> = {
  affiliate_tech: "海外实体电子产品",
  affiliate_ai: "海外AI工具（虚拟软件）",
  taoism_cn: "修道冥想（国内）",
  taoist_meditation_en: "修道冥想（海外）",
};

export default function TrendsPage() {
  const [trackFilter, setTrackFilter] = useState<string>("all");
  const [platform, setPlatform] = useState<string>("all");
  const [dateFilter, setDateFilter] = useState<string>("all");
  const [availableDates, setAvailableDates] = useState<Array<{ d: string; c: number }>>([]);
  const [savedBriefs, setSavedBriefs] = useState<Array<{ id: number; brief_date: string; content: string }>>([]);
  const [trends, setTrends] = useState<TrendItem[]>([]);
  const [insights, setInsights] = useState<CommentInsight[]>([]);
  const [watchlist, setWatchlist] = useState<WatchlistItem[]>([]);
  const [estimate, setEstimate] = useState<{
    freeCalls: number;
    paidCalls: number;
    maxCostUsd: number;
  }>({ freeCalls: 0, paidCalls: 0, maxCostUsd: 0 });

  const [includePaid, setIncludePaid] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState<string>("");
  const [brief, setBrief] = useState<string>("");
  const [activeTrend, setActiveTrend] = useState<TrendItem | null>(null);
  const [showWatchlist, setShowWatchlist] = useState(true);

  // Add watchlist form
  const [newTrack, setNewTrack] = useState<string>("taoist_meditation_en");
  const [newPlatform, setNewPlatform] = useState<Platform>("youtube");
  const [newValue, setNewValue] = useState("");
  const [newLabel, setNewLabel] = useState("");

  async function loadAll() {
    const [tRes, wRes] = await Promise.all([
      fetch(`/api/trends?track=${trackFilter}&platform=${platform}&date=${dateFilter}`),
      fetch(`/api/watchlist?includePaid=${includePaid}&includeTop5Comments=false`),
    ]);
    const tJson = await tRes.json();
    const wJson = await wRes.json();
    setTrends(tJson.trends || []);
    setInsights(tJson.commentInsights || []);
    setAvailableDates(tJson.dates || []);
    setSavedBriefs(tJson.briefs || []);
    setWatchlist(wJson.items || []);
    setEstimate(wJson.estimate || { freeCalls: 0, paidCalls: 0, maxCostUsd: 0 });
  }

  useEffect(() => {
    void loadAll();
  }, [trackFilter, platform, dateFilter, includePaid]);

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 5000);
  }

  async function handleSync(singleId?: number) {
    setBusy("sync");
    setToast(
      singleId
        ? "正在抓取该条监控项，预计 5-15 秒..."
        : `正在并行抓取 ${estimate.freeCalls + estimate.paidCalls} 个监控项，预计 10-25 秒...`
    );
    try {
      const res = await fetch("/api/trends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "sync",
          includePaid: singleId ? true : includePaid,
          watchlistIds: singleId ? [singleId] : undefined,
        }),
      });
      if (!res.ok) {
        throw new Error(`HTTP ${res.status}`);
      }
      const json = await res.json();
      notify(
        `同步完成：入库 ${json.totalInserted ?? 0} 条，实际花费 $${Number(json.totalCostUsd || 0).toFixed(4)}` +
        (json.errors?.length ? `（跳过 ${json.errors.length} 项）` : "")
      );
      await loadAll();
    } catch (err) {
      notify(`同步失败：${err instanceof Error ? err.message : "请刷新页面重试"}`);
    } finally {
      setBusy(null);
    }
  }

  async function handleDistillComments() {
    setBusy("comments");
    try {
      const res = await fetch("/api/trends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "distill_comments" }),
      });
      const json = await res.json();
      if (!json.ok && json.error) {
        notify(json.error);
      } else {
        notify(
          `已完成 Top ${json.videosChecked} 视频热评蒸馏：抓到 ${json.rawComments} 条评论，提炼 ${json.insertedInsights} 条分类洞察`
        );
        await loadAll();
      }
    } finally {
      setBusy(null);
    }
  }

  async function handleDailyBrief() {
    setBusy("brief");
    try {
      const res = await fetch("/api/trends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "daily_brief" }),
      });
      const json = await res.json();
      if (json.ok && json.text) {
        setBrief(json.text);
        notify(`已生成每日爆款简报（花费 $${Number(json.costUsd || 0).toFixed(4)}）`);
      } else {
        notify(json.error || "生成失败");
      }
    } finally {
      setBusy(null);
    }
  }

  async function handleAddWatch() {
    if (!newValue.trim()) return;
    const derivedMarket: Market = newTrack === "taoism_cn" ? "domestic" : "overseas";
    await fetch("/api/watchlist", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        market: derivedMarket,
        platform: newPlatform,
        type: newPlatform === "reddit" ? "subreddit" : "keyword",
        track: newTrack,
        value: newValue,
        label: newLabel || `${PLATFORM_LABELS[newPlatform]}·${newValue}`,
      }),
    });
    setNewValue("");
    setNewLabel("");
    await loadAll();
  }

  async function handleSendToAffiliate(t: TrendItem) {
    await fetch("/api/affiliate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_product",
        name_cn: t.title.slice(0, 36),
        name_en: t.title.slice(0, 60),
        category: t.track === "affiliate_ai" ? "ai_tool" : "tech_gadget",
        affiliate_network: t.track === "affiliate_ai" ? "PartnerStack" : "Amazon Associates",
        affiliate_url: t.url || "",
      }),
    });
    notify("已一键加入「海外联盟选品库」（按今日日期归档）");
  }

  async function handleSendToMeditation(t: TrendItem) {
    const res = await fetch("/api/meditation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_post",
        title: t.title,
        market: t.market,
        language: t.market === "overseas" ? "en" : "zh",
        format: "video",
        status: "idea",
        target_platforms:
          t.market === "domestic"
            ? ["xiaohongshu", "douyin", "bilibili"]
            : ["tiktok", "youtube", "instagram", "threads"],
        source_trend_id: t.id,
        reference_notes: `来源：${t.platform} | 作者：${t.author} | 播放：${t.views} | 赞：${t.likes}\n链接：${t.url}\n摘要：${t.summary}`,
        hook: t.opening_hook || "",
      }),
    });
    const json = await res.json().catch(() => ({}));
    if (json.inboxFile) {
      notify(`已投递到 8765 道家冥想工厂 inbox（${json.inboxFile}），可直接去 127.0.0.1:8765 生成 6 平台内容包与卡片！`);
    } else {
      notify("已一键送入「修道冥想运营台」灵感池");
    }
  }

  async function handleReclassifyAll() {
    setBusy("reclassify");
    try {
      const res = await fetch("/api/trends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "reclassify" }),
      });
      const json = await res.json();
      if (json.ok) {
        notify(
          `已完成智能重分类（调整 ${json.updated} 条）：实体电子 ${json.counts.affiliate_tech} 条 · AI工具 ${json.counts.affiliate_ai} 条 · 修道冥想 ${json.counts.meditation} 条`
        );
        await loadAll();
      }
    } finally {
      setBusy("");
    }
  }

  async function handleChangeTrack(id: number, track: string) {
    await fetch("/api/trends", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, track }),
    });
    notify(`已调整分类为「${TRACK_LABELS[track] || track}」`);
    await loadAll();
  }

  async function handleDeleteTrend(id: number) {
    await fetch(`/api/trends?id=${id}`, { method: "DELETE" });
    notify("已移除该条无关内容");
    await loadAll();
  }

  async function handleSyncGoogleTrends() {
    setBusy("gt");
    try {
      const res = await fetch("/api/trends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync_google_trends", geo: "US" }),
      });
      const json = await res.json();
      if (json.ok) {
        notify(`已免费抓取 Google Trends (${json.geo}) ${json.inserted} 条飙升热词！`);
        await loadAll();
      } else {
        notify(json.error || "Google Trends 抓取失败");
      }
    } finally {
      setBusy(null);
    }
  }

  async function handleFetchDetail(t: TrendItem) {
    setBusy("detail");
    try {
      const res = await fetch("/api/trends", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "fetch_detail", id: t.id }),
      });
      const json = await res.json();
      if (json.ok) {
        const updated = {
          ...t,
          summary: json.summary ?? t.summary,
          url: json.url ?? t.url,
        };
        setActiveTrend(updated);
        notify(`已拉取完整内容（花费 $${Number(json.costUsd || 0).toFixed(4)}）`);
        await loadAll();
      } else {
        notify(json.error || "拉取详情失败");
      }
    } finally {
      setBusy(null);
    }
  }

  async function handleSaveToKnowledge(title: string, content: string, category: string, url = "") {
    await fetch("/api/knowledge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        category,
        tags: "爆款雷达,自动沉淀",
        source_type: "trend",
        source_url: url,
        content,
      }),
    });
    notify("已存入本地知识库（同步写入 knowledge/ Markdown）");
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Flame className="w-6 h-6 text-orange-500" />
            每日爆款雷达 & Top 5 热评蒸馏
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            国内盯「修道」· 海外盯「修道冥想」+ AI/数码爆款，优先走 Monid 免费接口
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-white border border-gray-200 text-xs text-gray-700 cursor-pointer">
            <input
              type="checkbox"
              checked={includePaid}
              onChange={(e) => setIncludePaid(e.target.checked)}
              className="rounded accent-teal-700"
            />
            包含付费平台（小红书/抖音/B站/IG/Threads）
          </label>
          <button
            disabled={busy !== null}
            onClick={() => handleSync()}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-teal-700 text-white text-sm font-medium hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className={`w-4 h-4 ${busy === "sync" ? "animate-spin" : ""}`} />
            {busy === "sync" ? "并行抓取中..." : "立即同步"}
          </button>
          <button
            disabled={busy !== null}
            onClick={handleSyncGoogleTrends}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-amber-600 text-white text-sm font-medium hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
          >
            <Flame className="w-4 h-4" />
            {busy === "gt" ? "抓取中..." : "Google Trends 热榜 (免费)"}
          </button>
          <button
            disabled={busy !== null}
            onClick={handleDistillComments}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white border border-gray-200 text-sm text-gray-800 hover:bg-gray-50 disabled:opacity-50 cursor-pointer"
          >
            <MessageSquareQuote className="w-4 h-4 text-teal-700" />
            {busy === "comments" ? "拉取热评中..." : "蒸馏 Top 5 热评"}
          </button>
          <button
            disabled={busy !== null}
            onClick={handleDailyBrief}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-indigo-600 text-white text-sm font-medium hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            {busy === "brief" ? "生成简报中..." : "生成每日简报 ($0.001)"}
          </button>
        </div>
      </div>

      {/* Pre-run cost estimator bar */}
      <div className="bg-teal-50/70 border border-teal-200 rounded-xl px-4 py-3 flex flex-wrap items-center justify-between gap-3 text-xs text-teal-900">
        <div>
          <strong>跑前报价预估：</strong>
          当前已勾选的监控池共包含 <strong>{estimate.freeCalls} 次免费调用 ($0)</strong> +{" "}
          <strong>{estimate.paidCalls} 次付费调用</strong>，预计本次最高花费{" "}
          <strong className="font-mono">${estimate.maxCostUsd.toFixed(4)} USD</strong>
        </div>
        {toast && (
          <span className="px-2.5 py-1 rounded-md bg-teal-700 text-white font-medium">
            {toast}
          </span>
        )}
      </div>

      {/* AI Daily Brief */}
      {brief && (
        <div className="bg-white rounded-2xl border border-indigo-200 p-5 space-y-3">
          <div className="flex items-center justify-between">
            <h2 className="font-semibold text-gray-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-indigo-600" />
              今日爆款蒸馏简报（Monid Gemini）
            </h2>
            <button
              onClick={() =>
                handleSaveToKnowledge(
                  `每日爆款蒸馏简报 (${new Date().toISOString().slice(0, 10)})`,
                  brief,
                  "viral_hook"
                )
              }
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-medium hover:bg-indigo-100 cursor-pointer"
            >
              <BookmarkPlus className="w-3.5 h-3.5" />
              存入本地知识库
            </button>
          </div>
          <pre className="whitespace-pre-wrap text-sm text-gray-700 font-sans leading-relaxed bg-gray-50 p-4 rounded-xl border border-gray-100">
            {brief}
          </pre>
        </div>
      )}

      {/* Top 5 Comments 4-way Classification */}
      <div className="bg-white rounded-2xl border border-gray-200 p-5">
        <div className="flex items-center justify-between mb-3">
          <h2 className="font-semibold text-gray-900">
            观众真实需求蒸馏（Top 5 高播视频 × 20 条热评四分类）
          </h2>
          <span className="text-xs text-gray-400">
            按「提问 / 抱怨 / 求推荐 / 想要更多」自动归类
          </span>
        </div>
        {insights.length === 0 ? (
          <div className="text-sm text-gray-400 py-4 text-center">
            暂无热评分类洞察。先点右上角「立即同步」拉取 YouTube 视频，再点「蒸馏 Top 5 热评」。
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {insights.slice(0, 12).map((item) => {
              const meta = COMMENT_CAT_LABELS[item.category] || COMMENT_CAT_LABELS.question;
              return (
                <div
                  key={item.id}
                  className="p-3.5 rounded-xl border border-gray-100 bg-gray-50/70 flex flex-col justify-between gap-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className={`px-2 py-0.5 rounded-md border text-[11px] font-medium ${meta.color}`}>
                      {meta.label}
                    </span>
                    <span className="text-[11px] text-gray-400">👍 {item.likes}</span>
                  </div>
                  <p className="text-xs text-gray-800 leading-relaxed">{item.quote}</p>
                  <div className="flex items-center justify-between pt-1">
                    <span className="text-[11px] text-gray-400 truncate max-w-[220px]">
                      来源：{item.source_title}
                    </span>
                    <button
                      onClick={() =>
                        handleSaveToKnowledge(
                          `观众${meta.label}：${item.quote.slice(0, 28)}`,
                          `分类：${meta.label}\n点赞：${item.likes}\n来源：${item.source_title}\n\n原话：\n${item.quote}`,
                          "audience_pain"
                        )
                      }
                      className="text-[11px] text-teal-700 hover:underline cursor-pointer"
                    >
                      + 存知识库
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Top: Watchlist Panel (Full-width compact horizontal grid, collapsible) */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h2 className="font-semibold text-sm text-gray-900">
              监控池（关键词 / 社区 / 账号 · 共 {watchlist.length} 项）
            </h2>
            <button
              onClick={() => setShowWatchlist(!showWatchlist)}
              className="px-2 py-0.5 rounded-md bg-gray-100 text-gray-600 text-[11px] hover:bg-gray-200 cursor-pointer"
            >
              {showWatchlist ? "收起 ▲" : "展开 ▼"}
            </button>
          </div>

          {/* Inline quick add bar */}
          <div className="flex flex-wrap items-center gap-1.5">
            <select
              value={newTrack}
              onChange={(e) => {
                const t = e.target.value;
                setNewTrack(t);
                setNewPlatform(t === "taoism_cn" ? "xiaohongshu" : "youtube");
              }}
              className="px-2 py-1 rounded-lg border border-gray-200 text-xs bg-white"
            >
              <option value="taoism_cn">国内·修道</option>
              <option value="taoist_meditation_en">海外·修道冥想</option>
              <option value="affiliate_ai">海外联盟·AI工具</option>
              <option value="affiliate_tech">海外联盟·数码产品</option>
            </select>
            <select
              value={newPlatform}
              onChange={(e) => setNewPlatform(e.target.value as Platform)}
              className="px-2 py-1 rounded-lg border border-gray-200 text-xs bg-white"
            >
              {newTrack === "taoism_cn" ? (
                <>
                  <option value="xiaohongshu">小红书 ($0.01)</option>
                  <option value="douyin">抖音 ($0.01)</option>
                  <option value="wechat_channels">微信视频号 ($0.01)</option>
                  <option value="bilibili">B站 UP UID ($0.001)</option>
                </>
              ) : (
                <>
                  <option value="youtube">YouTube (免费)</option>
                  <option value="tiktok">TikTok (免费)</option>
                  <option value="reddit">Reddit (免费)</option>
                  <option value="x">X (免费)</option>
                  <option value="instagram">Instagram ($0.001)</option>
                  <option value="threads">Threads ($0.002)</option>
                  <option value="pinterest">Pinterest ($0.00188)</option>
                </>
              )}
            </select>
            <input
              value={newValue}
              onChange={(e) => setNewValue(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAddWatch()}
              placeholder="新增关键词 / Reddit词 / B站UID..."
              className="w-48 px-2.5 py-1 rounded-lg border border-gray-200 text-xs bg-white"
            />
            <button
              onClick={handleAddWatch}
              className="inline-flex items-center gap-1 px-3 py-1 rounded-lg bg-gray-900 text-white text-xs font-medium hover:bg-gray-800 cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" /> 添加
            </button>
          </div>
        </div>

        {showWatchlist && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 2xl:grid-cols-5 gap-2">
            {watchlist.map((w) => (
              <div
                key={w.id}
                className="flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl border border-gray-100 bg-white/70 hover:border-teal-300"
              >
                <label className="flex items-start gap-2 cursor-pointer min-w-0">
                  <input
                    type="checkbox"
                    checked={w.enabled === 1}
                    onChange={async () => {
                      await fetch("/api/watchlist", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ action: "toggle", id: w.id }),
                      });
                      await loadAll();
                    }}
                    className="mt-0.5 accent-teal-700"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-gray-800 truncate">
                      {w.label || w.value}
                    </div>
                    <div className="text-[10px] text-gray-500 truncate">
                      {PLATFORM_LABELS[w.platform]} · {w.value}
                    </div>
                  </div>
                </label>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    disabled={busy !== null}
                    title="单独抓取此项"
                    onClick={() => handleSync(w.id)}
                    className="px-2 py-0.5 rounded bg-teal-50 text-teal-700 hover:bg-teal-100 text-[11px] font-medium disabled:opacity-40 cursor-pointer"
                  >
                    抓取
                  </button>
                  <button
                    onClick={async () => {
                      await fetch("/api/watchlist", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ action: "delete", id: w.id }),
                      });
                      await loadAll();
                    }}
                    className="text-gray-300 hover:text-red-500 p-0.5 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Bottom: Full-width Trends Grid (3 columns on desktop!) */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-1.5">
              {[
                { key: "all", label: "全部" },
                { key: "affiliate_tech", label: "海外实体电子产品" },
                { key: "affiliate_ai", label: "海外AI工具（虚拟软件）" },
                { key: "meditation", label: "修道冥想内容" },
              ].map((tab) => (
                <button
                  key={tab.key}
                  onClick={() => setTrackFilter(tab.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${trackFilter === tab.key
                    ? "bg-teal-700 text-white"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                    }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={handleReclassifyAll}
                disabled={busy === "reclassify"}
                className="px-2.5 py-1.5 rounded-lg bg-teal-50 text-teal-700 text-xs font-medium hover:bg-teal-100 disabled:opacity-50 cursor-pointer"
              >
                {busy === "reclassify" ? "分类中..." : "一键智能重分类"}
              </button>
              <select
                value={dateFilter}
                onChange={(e) => setDateFilter(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs font-medium text-gray-700"
              >
                <option value="all">全部抓取日期</option>
                {availableDates.map((d) => (
                  <option key={d.d} value={d.d}>
                    {d.d}（{d.c} 条）
                  </option>
                ))}
              </select>
              {savedBriefs.length > 0 && (
                <button
                  onClick={() => setBrief(savedBriefs[0].content)}
                  className="px-2.5 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-medium hover:bg-indigo-100 cursor-pointer"
                >
                  回看最近简报 ({savedBriefs[0].brief_date})
                </button>
              )}
              <select
                value={platform}
                onChange={(e) => setPlatform(e.target.value)}
                className="px-3 py-1.5 rounded-lg border border-gray-200 text-xs"
              >
                <option value="all">全部平台</option>
                {Object.entries(PLATFORM_LABELS).map(([k, v]) => (
                  <option key={k} value={k}>
                    {v}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {trends.length === 0 ? (
            <div className="py-12 text-center text-sm text-gray-400">
              还没有抓取到爆款数据。点击右上角 <strong>「立即同步」</strong> 即可免费抓回 YouTube / TikTok / Reddit / X 的最新数据！
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
              {trends.map((t) => (
                <div
                  key={t.id}
                  className="p-4 rounded-xl border border-gray-100 hover:border-teal-200 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-700 text-[11px] font-medium">
                          {PLATFORM_LABELS[t.platform] || t.platform}
                        </span>
                        <select
                          value={t.track}
                          onChange={(e) => handleChangeTrack(t.id, e.target.value)}
                          title="点击切换所属分类"
                          className="px-2 py-0.5 rounded bg-teal-50 text-teal-700 text-[11px] font-medium border border-teal-200 cursor-pointer focus:outline-none"
                        >
                          <option value="affiliate_tech">海外实体电子产品</option>
                          <option value="affiliate_ai">海外AI工具（虚拟软件）</option>
                          <option value="taoism_cn">修道冥想（国内）</option>
                          <option value="taoist_meditation_en">修道冥想（海外）</option>
                        </select>
                        {t.is_outlier === 1 && (
                          <span className="px-2 py-0.5 rounded bg-orange-100 text-orange-700 text-[11px] font-semibold">
                            🔥 异常爆款 (&gt;2x中位数)
                          </span>
                        )}
                        <span className="text-[11px] text-gray-400">
                          词：{t.keyword}
                        </span>
                      </div>
                      <h3
                        onClick={() => setActiveTrend(t)}
                        className="font-medium text-sm text-gray-900 leading-snug hover:text-teal-700 cursor-pointer"
                      >
                        {t.title}
                      </h3>
                      {t.summary && (
                        <p className="text-xs text-gray-500 line-clamp-2">
                          {t.summary}
                        </p>
                      )}
                      <div className="text-xs text-gray-500 flex flex-wrap gap-3">
                        {t.author && <span>作者：{t.author}</span>}
                        {t.views > 0 && <span>播放：{t.views.toLocaleString()}</span>}
                        {t.likes > 0 && <span>赞：{t.likes.toLocaleString()}</span>}
                        {t.comments_count > 0 && (
                          <span>评论：{t.comments_count.toLocaleString()}</span>
                        )}
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center gap-1">
                      {t.url && (
                        <a
                          href={t.url}
                          target="_blank"
                          rel="noreferrer"
                          title="在新标签页打开原帖"
                          className="p-1.5 rounded-lg text-gray-400 hover:text-teal-700 hover:bg-teal-50"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      )}
                      <button
                        onClick={() => handleDeleteTrend(t.id)}
                        title="删除此条无关内容"
                        className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 hover:bg-red-50 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center gap-2 mt-3 pt-2.5 border-t border-gray-50">
                    <button
                      onClick={() => setActiveTrend(t)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-900 text-white text-xs font-medium hover:bg-gray-800 cursor-pointer"
                    >
                      查看详情
                    </button>
                    {t.url && (
                      <a
                        href={t.url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white border border-gray-200 text-gray-700 text-xs hover:bg-gray-50"
                      >
                        打开原帖 <ExternalLink className="w-3 h-3" />
                      </a>
                    )}
                    <button
                      onClick={() => handleSendToMeditation(t)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-teal-50 text-teal-800 text-xs font-medium hover:bg-teal-100 cursor-pointer"
                    >
                      <Send className="w-3 h-3" /> 送入修道冥想工厂
                    </button>
                    <button
                      onClick={() => handleSendToAffiliate(t)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-50 text-amber-800 text-xs font-medium hover:bg-amber-100 cursor-pointer"
                    >
                      + 加入联盟选品库
                    </button>
                    <button
                      onClick={() =>
                        handleSaveToKnowledge(
                          `爆款参考：${t.title.slice(0, 36)}`,
                          `平台：${t.platform}\n作者：${t.author}\n播放：${t.views} | 赞：${t.likes}\n链接：${t.url}\n\n正文/摘要：\n${t.summary || t.title}`,
                          "viral_hook",
                          t.url
                        )
                      }
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-100 text-gray-700 text-xs hover:bg-gray-200 cursor-pointer"
                    >
                      <BookmarkPlus className="w-3 h-3" /> 存入知识库
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
      </div>

      {/* Trend Detail Modal */}
      {activeTrend && (
        <div
          onClick={() => setActiveTrend(null)}
          className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="bg-white rounded-2xl border border-gray-200 max-w-2xl w-full max-h-[85vh] flex flex-col shadow-xl"
          >
            <div className="p-5 border-b border-gray-100 flex items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2 text-xs text-gray-500 mb-1">
                  <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-700 font-medium">
                    {PLATFORM_LABELS[activeTrend.platform] || activeTrend.platform}
                  </span>
                  {activeTrend.author && <span>作者：{activeTrend.author}</span>}
                  {activeTrend.views > 0 && (
                    <span>播放：{activeTrend.views.toLocaleString()}</span>
                  )}
                  {activeTrend.likes > 0 && (
                    <span>赞：{activeTrend.likes.toLocaleString()}</span>
                  )}
                </div>
                <h3 className="font-bold text-base text-gray-900">
                  {activeTrend.title}
                </h3>
              </div>
              <button
                onClick={() => setActiveTrend(null)}
                className="text-gray-400 hover:text-gray-700 text-sm px-2 py-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 flex-1">
              <div className="text-xs font-semibold text-gray-500">
                正文 / 摘要 / 字幕内容
              </div>
              <div className="whitespace-pre-wrap text-sm text-gray-800 leading-relaxed bg-gray-50 p-4 rounded-xl border border-gray-100 min-h-[120px]">
                {activeTrend.summary || "列表接口只返回了标题，点击下方按钮可拉取完整正文或直接打开原帖。"}
              </div>
            </div>

            <div className="p-4 border-t border-gray-100 flex flex-wrap items-center justify-between gap-2 bg-gray-50/50 rounded-b-2xl">
              <div className="flex flex-wrap items-center gap-2">
                {activeTrend.platform === "xiaohongshu" && (
                  <button
                    disabled={busy !== null}
                    onClick={() => handleFetchDetail(activeTrend)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-rose-600 text-white text-xs font-medium hover:bg-rose-700 disabled:opacity-50 cursor-pointer"
                  >
                    {busy === "detail" ? "拉取中..." : "拉取完整正文 ($0.029)"}
                  </button>
                )}
                {activeTrend.platform === "youtube" && (
                  <button
                    disabled={busy !== null}
                    onClick={() => handleFetchDetail(activeTrend)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                  >
                    {busy === "detail" ? "拉取字幕中..." : "免费拉取完整字幕 ($0)"}
                  </button>
                )}
                {activeTrend.url && (
                  <a
                    href={activeTrend.url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-white border border-gray-200 text-gray-800 text-xs font-medium hover:bg-gray-50"
                  >
                    去原平台查看 <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                )}
              </div>

              <div className="flex items-center gap-2">
                <button
                  onClick={() => handleSendToMeditation(activeTrend)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-50 text-teal-800 text-xs font-medium hover:bg-teal-100 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" /> 送入内容工厂
                </button>
                <button
                  onClick={() =>
                    handleSaveToKnowledge(
                      `爆款参考：${activeTrend.title.slice(0, 36)}`,
                      `平台：${activeTrend.platform}\n作者：${activeTrend.author}\n链接：${activeTrend.url}\n\n正文/字幕：\n${activeTrend.summary || activeTrend.title}`,
                      "viral_hook",
                      activeTrend.url
                    )
                  }
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-medium hover:bg-emerald-700 cursor-pointer"
                >
                  <BookmarkPlus className="w-3.5 h-3.5" /> 存知识库
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
