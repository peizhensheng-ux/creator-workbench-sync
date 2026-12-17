"use client";

import { useEffect, useState } from "react";
import {
  Video,
  FileText,
  Sparkles,
  Copy,
  Download,
  BookmarkPlus,
  Save,
  Trash2,
  Share2,
  Send,
  ExternalLink,
  Globe,
  Archive,
  Search,
  X,
} from "lucide-react";
import type { AffiliateProduct, KnowledgeItem } from "@/lib/types";

interface HistoryArticle {
  id: string;
  source: "published" | "archived";
  filename: string;
  slug: string;
  title: string;
  category: string;
  updatedAt: string;
  content: string;
}

interface StudioRecord {
  id: number;
  title: string;
  mode: string;
  language: string;
  video_format: string;
  occasion: string;
  product_ids: string;
  article_md: string;
  video_script: string;
  social_snippets: string;
  created_at: string;
  updated_at: string;
}

const SITE_CATEGORIES = [
  { slug: "holiday-gifts", label: "🎄 节日送礼榜单" },
  { slug: "ai-tools", label: "⚡ AI 工具与软件" },
  { slug: "keyboards-mice", label: "⌨️ 键鼠与桌面外设" },
  { slug: "studio-audio-mics", label: "🎧 桌面音频与耳机" },
  { slug: "monitors-displays", label: "🖥️ 显示器与屏幕" },
  { slug: "pc-components-cooling", label: "🔧 核心硬件 / 电源 / 配件" },
];

function inferSiteCategory(selectedProds: AffiliateProduct[], occasionText: string): string {
  const sample = `${selectedProds.map((p) => `${p.name_en} ${p.name_cn} ${p.category}`).join(" ")} ${occasionText}`;
  if (/christmas|holiday|gift/i.test(occasionText)) return "holiday-gifts";
  if (
    selectedProds.some((p) => p.category === "ai_tool") ||
    /\b(ai|saas|software|vps|hosting|neuronwriter|heygen|elevenlabs|notion|perplexity|appsumo|capcut|runway|kling)\b/i.test(
      sample
    )
  ) {
    return "ai-tools";
  }
  if (/keyboard|mouse|mice|keychron|logitech|mx master|trackball|键盘|鼠标/i.test(sample)) {
    return "keyboards-mice";
  }
  if (/headphone|earbud|mic|microphone|audio|dac|amp|shokz|sony wh|speaker|耳机|麦克风|音箱/i.test(sample)) {
    return "studio-audio-mics";
  }
  if (/\b(monitor|display|ultrawide|oled|1440p|4k|rayneo|ar)\b|眼镜|显示器/i.test(sample)) {
    return "monitors-displays";
  }
  if (/charger|gan|power|ssd|nvme|cooler|psu|dock|3d printer|bambu|oura|insta360|camera|充电|电源|相机|打印机|戒指/i.test(sample)) {
    return "pc-components-cooling";
  }
  return "holiday-gifts";
}

export default function StudioPage() {
  const [products, setProducts] = useState<AffiliateProduct[]>([]);
  const [availableDates, setAvailableDates] = useState<Array<{ d: string; c: number }>>([]);
  const [prodDateFilter, setProdDateFilter] = useState<string>("all");
  const [kbItems, setKbItems] = useState<KnowledgeItem[]>([]);
  const [studios, setStudios] = useState<StudioRecord[]>([]);
  const [historyArticles, setHistoryArticles] = useState<HistoryArticle[]>([]);
  const [viewMode, setViewMode] = useState<"workspace" | "history">("workspace");
  const [historyFilter, setHistoryFilter] = useState<"all" | "studios" | "published" | "archived">("all");
  const [historySearch, setHistorySearch] = useState("");
  const [previewHistory, setPreviewHistory] = useState<HistoryArticle | null>(null);
  const [active, setActive] = useState<StudioRecord | null>(null);

  // Generator controls
  const [selectedProdIds, setSelectedProdIds] = useState<number[]>([]);
  const [selectedKbIds, setSelectedKbIds] = useState<number[]>([]);
  const [language, setLanguage] = useState<"en" | "bilingual" | "zh">("en");
  const [videoFormat, setVideoFormat] = useState<"both" | "long" | "short">("both");
  const [occasion, setOccasion] = useState("2026 Christmas Tech Gift Guide");
  const [customProducts, setCustomProducts] = useState("");
  const [enableLiveResearch, setEnableLiveResearch] = useState(true);
  const [reviewMode, setReviewMode] = useState<"single" | "roundup">("roundup");
  const [siteCategory, setSiteCategory] = useState("holiday-gifts");

  const [busy, setBusy] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [deploying, setDeploying] = useState(false);
  const [syncLink, setSyncLink] = useState("");
  const [toast, setToast] = useState("");

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 5000);
  }

  async function loadAll() {
    const [aRes, kRes, sRes] = await Promise.all([
      fetch("/api/affiliate", { cache: "no-store" }),
      fetch("/api/knowledge", { cache: "no-store" }),
      fetch("/api/studio", { cache: "no-store" }),
    ]);
    const aJson = await aRes.json();
    const kJson = await kRes.json();
    const sJson = await sRes.json();

    const prods: AffiliateProduct[] = aJson.products || [];
    const kbs: KnowledgeItem[] = kJson.items || [];
    const list: StudioRecord[] = sJson.studios || [];

    setProducts(prods);
    setAvailableDates(aJson.dates || []);
    setKbItems(kbs);
    setStudios(list);
    setHistoryArticles(sJson.historyArticles || []);

    const params = new URLSearchParams(window.location.search);
    const paramProdId = Number(params.get("productId") || 0);
    const paramMode = params.get("mode");

    if (paramProdId > 0) {
      const targetProd = prods.find((p) => p.id === paramProdId);
      if (targetProd) {
        setSelectedProdIds([targetProd.id]);
        setReviewMode("single");
        setOccasion("");
        setCustomProducts("");
        setSiteCategory(inferSiteCategory([targetProd], ""));
        notify(`已锁定单品「${targetProd.name_cn}」深度测评模式，直接点击下方生成即可`);
      }
    } else if (selectedProdIds.length === 0 && prods.length > 0) {
      setSelectedProdIds([prods[0].id]);
    }
    if (paramMode === "single") {
      setReviewMode("single");
    }
  }

  useEffect(() => {
    void loadAll();
    const onVis = () => {
      if (document.visibilityState === "visible") void loadAll();
    };
    document.addEventListener("visibilitychange", onVis);
    return () => document.removeEventListener("visibilitychange", onVis);
  }, []);

  async function handleGenerate() {
    if (selectedProdIds.length === 0 && !customProducts.trim() && !occasion.trim()) {
      notify("请先勾选至少 1 款产品，或输入对比产品/主题");
      return;
    }
    setBusy(true);
    setToast(
      enableLiveResearch
        ? "正在并发调用 Web Search + X + Reddit 实时抓价与吐槽，再一键生成对比评测，预计 20-40 秒..."
        : "正在调用 Monid Gemini 一键生成「独立站文字评测 + 配套视频分镜脚本」，预计 15-30 秒..."
    );
    try {
      const res = await fetch("/api/studio", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate",
          mode: reviewMode,
          productIds: selectedProdIds,
          customProducts,
          enableLiveResearch,
          knowledgeIds: selectedKbIds,
          language,
          videoFormat,
          occasion,
        }),
      });
      const json = await res.json();
      if (json.ok && json.studio) {
        setActive(json.studio);
        const researchNote = json.researchCount
          ? `已引用 ${json.researchCount} 条 Web/X/Reddit 实测情报 · `
          : "";
        notify(`${researchNote}生成完成！（花费 $${Number(json.costUsd || 0).toFixed(4)}）可直接在右侧编辑或导出`);
        await loadAll();
      } else {
        notify(json.error || "生成失败");
      }
    } finally {
      setBusy(false);
    }
  }

  async function handleSaveActive() {
    if (!active) return;
    await fetch("/api/studio", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "update", ...active }),
    });
    notify("已保存修改");
    await loadAll();
  }

  function downloadFile(filename: string, content: string, ext: "md" | "txt") {
    const finalContent =
      ext === "md"
        ? `---\ntitle: ${JSON.stringify(active?.title || filename)}\nupdatedAt: "${new Date().toISOString().slice(0, 10)}"\naffiliateDisclosure: true\nvideoEmbedUrl: ""\n---\n\n${content}`
        : content;
    const blob = new Blob([finalContent], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${filename.replace(/[^a-zA-Z0-9\u4e00-\u9fa5-_]+/g, "-")}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
    notify(`已导出 .${ext} 文件`);
  }

  function getPreviewUrl(title: string) {
    const slug = title
      .toLowerCase()
      .replace(/[^a-z0-9\u4e00-\u9fa5]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 60);
    return slug ? `http://127.0.0.1:3210/guides/${slug}/` : "http://127.0.0.1:3210/";
  }

  async function handleDeployProduction() {
    if (!confirm("确认构建并准备发布最新内容到正式网站 https://testedriglab.com/ 吗？")) {
      return;
    }
    setDeploying(true);
    setToast("正在重新构建 5 国语言静态站并打包发布...");
    try {
      const res = await fetch("/api/deploy", { method: "POST" });
      const json = await res.json();
      if (json.ok) {
        notify(json.message);
      } else {
        notify(json.error || "发布失败");
      }
    } finally {
      setDeploying(false);
    }
  }

  async function handleSyncToSite() {
    if (!active) return;
    setSyncing(true);
    setSyncLink("");
    try {
      const res = await fetch("/api/publish", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          title: active.title,
          category: siteCategory,
          article_md: active.article_md,
          video_script: active.video_script,
          social_snippets: active.social_snippets,
        }),
      });
      const json = await res.json();
      if (json.ok) {
        notify(json.message || "已一键同步到你的独立站！");
        if (json.editUrl) setSyncLink(json.editUrl);
      } else {
        notify(json.error || "同步失败，请检查设置");
      }
    } finally {
      setSyncing(false);
    }
  }

  async function saveToKb(title: string, content: string, category: string) {
    await fetch("/api/knowledge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        category,
        tags: "评测工厂,文字+视频",
        source_type: "studio",
        content,
      }),
    });
    notify("已沉淀到本地知识库（knowledge/）");
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <Video className="w-5 h-5 text-indigo-600" />
            一键评测工厂 · 独立站文字评测 + 配套视频脚本
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            勾选 1 款（单品深测）或多款产品（节日/横评榜单），一键同步产出独立站长文（Wirecutter 结构）+ 视频分镜提词稿 + 社媒短帖
          </p>
        </div>
        {toast && (
          <span className="px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-medium">
            {toast}
          </span>
        )}
      </div>

      {/* Top View Switcher: Active Workspace vs Dedicated Historical Reviews Space */}
      <div className="flex flex-wrap items-center gap-2 border-b border-gray-200 pb-3">
        <button
          onClick={() => setViewMode("workspace")}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition ${
            viewMode === "workspace"
              ? "bg-indigo-600 text-white shadow-sm"
              : "bg-white border border-gray-200 text-gray-700 hover:bg-gray-50"
          }`}
        >
          <Sparkles className="w-3.5 h-3.5" />
          评测生成工作区
        </button>
        <button
          onClick={() => setViewMode("history")}
          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold cursor-pointer transition ${
            viewMode === "history"
              ? "bg-teal-700 text-white shadow-sm"
              : "bg-white border border-gray-200 text-gray-700 hover:bg-gray-50"
          }`}
        >
          <Archive className="w-3.5 h-3.5" />
          历史测评文章库（{studios.length + historyArticles.length} 篇）
        </button>
      </div>

      {viewMode === "history" ? (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
          {/* Left: Filter + Historical Articles List (5 cols) */}
          <div className="xl:col-span-5 bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-semibold text-gray-900 flex items-center gap-1.5">
                <Archive className="w-4 h-4 text-teal-700" />
                历史测评文章专属空间
              </div>
              <span className="text-[11px] text-gray-400">
                共 {studios.length} 份套装 + {historyArticles.length} 篇独立站文章
              </span>
            </div>

            <div className="relative">
              <Search className="w-3.5 h-3.5 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="搜索历史测评标题、栏目或文件名..."
                className="w-full pl-8 pr-3 py-2 rounded-xl border border-gray-200 text-xs focus:outline-none focus:border-teal-600"
              />
            </div>

            <div className="flex flex-wrap gap-1.5">
              {[
                { key: "all", label: `全部 (${studios.length + historyArticles.length})` },
                { key: "studios", label: `工作台生成套装 (${studios.length})` },
                {
                  key: "published",
                  label: `独立站已发布 (${historyArticles.filter((a) => a.source === "published").length})`,
                },
                {
                  key: "archived",
                  label: `已归档旧文 (${historyArticles.filter((a) => a.source === "archived").length})`,
                },
              ].map((tab) => (
                <button
                  key={tab.key}
                  onClick={() =>
                    setHistoryFilter(tab.key as "all" | "studios" | "published" | "archived")
                  }
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-medium cursor-pointer ${
                    historyFilter === tab.key
                      ? "bg-teal-700 text-white"
                      : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
              {(historyFilter === "all" || historyFilter === "studios") &&
                studios
                  .filter((s) =>
                    !historySearch.trim()
                      ? true
                      : s.title.toLowerCase().includes(historySearch.toLowerCase())
                  )
                  .map((s) => (
                    <div
                      key={`studio-${s.id}`}
                      onClick={() => {
                        setPreviewHistory(null);
                        setActive(s);
                        setViewMode("workspace");
                        const matchingProds = products.filter((p) =>
                          s.product_ids?.includes(String(p.id))
                        );
                        setSiteCategory(
                          inferSiteCategory(matchingProds, s.title || s.occasion || "")
                        );
                      }}
                      className="p-3 rounded-xl border border-gray-100 hover:border-indigo-300 hover:bg-indigo-50/30 cursor-pointer flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <span className="px-1.5 py-0.5 rounded bg-indigo-50 text-indigo-700 text-[10px] font-medium">
                            生成套装 · {s.mode === "single" ? "单品" : "对比"}
                          </span>
                          <span className="text-[10px] text-gray-400">{s.created_at}</span>
                        </div>
                        <div className="text-xs font-semibold text-gray-900 truncate">
                          {s.title}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <span className="text-[11px] text-indigo-600 font-medium px-2 py-1 rounded bg-indigo-50">
                          打开编辑
                        </span>
                        <button
                          onClick={async (e) => {
                            e.stopPropagation();
                            await fetch("/api/studio", {
                              method: "POST",
                              headers: { "Content-Type": "application/json" },
                              body: JSON.stringify({ action: "delete", id: s.id }),
                            });
                            if (active?.id === s.id) setActive(null);
                            notify("已删除该历史套装");
                            await loadAll();
                          }}
                          className="text-gray-300 hover:text-red-500 p-1 cursor-pointer"
                          title="删除"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}

              {(historyFilter === "all" ||
                historyFilter === "published" ||
                historyFilter === "archived") &&
                historyArticles
                  .filter((a) =>
                    historyFilter === "all" ? true : a.source === historyFilter
                  )
                  .filter((a) =>
                    !historySearch.trim()
                      ? true
                      : `${a.title} ${a.category} ${a.filename}`
                          .toLowerCase()
                          .includes(historySearch.toLowerCase())
                  )
                  .map((a) => (
                    <div
                      key={a.id}
                      onClick={() => setPreviewHistory(a)}
                      className={`p-3 rounded-xl border cursor-pointer flex items-center justify-between gap-2 ${
                        previewHistory?.id === a.id
                          ? "border-teal-600 bg-teal-50/40"
                          : "border-gray-100 hover:bg-gray-50"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 mb-0.5">
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                              a.source === "published"
                                ? "bg-emerald-50 text-emerald-700"
                                : "bg-amber-50 text-amber-700"
                            }`}
                          >
                            {a.source === "published" ? "独立站已发布" : "已归档旧文"}
                          </span>
                          <span className="text-[10px] text-gray-400">
                            {a.category} · {a.updatedAt}
                          </span>
                        </div>
                        <div className="text-xs font-semibold text-gray-900 truncate">
                          {a.title}
                        </div>
                        <div className="text-[10px] text-gray-400 truncate">{a.filename}</div>
                      </div>
                      <button
                        onClick={async (e) => {
                          e.stopPropagation();
                          if (!confirm(`确定删除历史文章「${a.title}」(${a.filename}) 吗？`)) {
                            return;
                          }
                          await fetch("/api/studio", {
                            method: "POST",
                            headers: { "Content-Type": "application/json" },
                            body: JSON.stringify({
                              action: "delete_history",
                              source: a.source,
                              filename: a.filename,
                            }),
                          });
                          if (previewHistory?.id === a.id) setPreviewHistory(null);
                          notify("已删除历史文章");
                          await loadAll();
                        }}
                        className="text-gray-300 hover:text-red-500 p-1 cursor-pointer shrink-0"
                        title="删除文件"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  ))}
            </div>
          </div>

          {/* Right: Historical Article Reader (7 cols) */}
          <div className="xl:col-span-7">
            {!previewHistory ? (
              <div className="bg-white rounded-2xl border border-gray-200 p-16 text-center space-y-2">
                <div className="text-base font-semibold text-gray-700">
                  在左侧点击任意历史测评文章即可预览全文
                </div>
                <p className="text-xs text-gray-400">
                  「工作台生成套装」可直接打开到工作区继续编辑和同步；「独立站已发布 / 已归档旧文」可在此预览、复制或清理。
                </p>
              </div>
            ) : (
              <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-gray-100">
                  <div className="min-w-0">
                    <div className="text-sm font-bold text-gray-900">{previewHistory.title}</div>
                    <div className="text-[11px] text-gray-400">
                      {previewHistory.filename} · {previewHistory.category} · {previewHistory.updatedAt}
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(previewHistory.content);
                        notify("已复制历史测评全文");
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-gray-100 text-xs text-gray-700 font-medium cursor-pointer hover:bg-gray-200"
                    >
                      <Copy className="w-3.5 h-3.5" /> 复制全文
                    </button>
                    <button
                      onClick={() => setPreviewHistory(null)}
                      className="p-1.5 rounded-lg text-gray-400 hover:text-gray-600 hover:bg-gray-100 cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>
                </div>
                <textarea
                  readOnly
                  rows={26}
                  value={previewHistory.content}
                  className="w-full p-3 rounded-xl border border-gray-100 bg-gray-50/70 text-xs font-mono leading-relaxed text-gray-800"
                />
              </div>
            )}
          </div>
        </div>
      ) : (
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Left: Generator Config + History (3 cols) */}
        <div className="xl:col-span-3 space-y-4">
          <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="text-xs font-semibold text-gray-800">
                1. 选择评测产品（{products.length} 款 · 已选 {selectedProdIds.length}）
              </div>
              <div className="flex items-center gap-2">
                {selectedProdIds.length > 0 && (
                  <button
                    onClick={() => setSelectedProdIds([])}
                    className="text-[11px] text-gray-500 hover:underline cursor-pointer"
                  >
                    清空
                  </button>
                )}
                <button
                  onClick={() => void loadAll()}
                  className="text-[11px] text-teal-700 hover:underline cursor-pointer"
                >
                  刷新
                </button>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-1.5 bg-gray-100 p-1 rounded-lg text-[11px]">
              <button
                onClick={() => {
                  setReviewMode("single");
                  if (selectedProdIds.length > 1) {
                    setSelectedProdIds([selectedProdIds[0]]);
                  }
                  if (/christmas/i.test(occasion)) setOccasion("");
                }}
                className={`py-1 rounded-md font-medium cursor-pointer ${
                  reviewMode === "single"
                    ? "bg-white text-orange-700 shadow-sm"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                🎯 单品深度测评
              </button>
              <button
                onClick={() => setReviewMode("roundup")}
                className={`py-1 rounded-md font-medium cursor-pointer ${
                  reviewMode === "roundup"
                    ? "bg-white text-teal-800 shadow-sm"
                    : "text-gray-600 hover:text-gray-900"
                }`}
              >
                📊 多品对比/榜单
              </button>
            </div>
            {availableDates.length > 0 && (
              <select
                value={prodDateFilter}
                onChange={(e) => setProdDateFilter(e.target.value)}
                className="w-full px-2 py-1 rounded-lg border border-gray-200 text-[11px] bg-white text-gray-700"
              >
                <option value="all">全部入库日期（{products.length} 款）</option>
                {availableDates.map((d) => (
                  <option key={d.d} value={d.d}>
                    {d.d} 入库（{d.c} 款）
                  </option>
                ))}
              </select>
            )}
            <div className="flex flex-wrap gap-1.5 max-h-48 overflow-y-auto pr-1">
              {products
                .filter((p) =>
                  prodDateFilter === "all"
                    ? true
                    : (p.created_at || "").slice(0, 10) === prodDateFilter
                )
                .map((p) => {
                  const checked = selectedProdIds.includes(p.id);
                  return (
                    <button
                      key={p.id}
                      onClick={() => {
                        const nextIds =
                          reviewMode === "single"
                            ? checked
                              ? []
                              : [p.id]
                            : checked
                            ? selectedProdIds.filter((x) => x !== p.id)
                            : [...selectedProdIds, p.id];
                        setSelectedProdIds(nextIds);
                        const nextProds = products.filter((item) => nextIds.includes(item.id));
                        setSiteCategory(inferSiteCategory(nextProds, occasion));
                      }}
                      className={`px-2 py-1 rounded-lg border text-[11px] text-left cursor-pointer ${
                        checked
                          ? "bg-teal-700 text-white border-teal-700 font-medium"
                          : "bg-gray-50 text-gray-700 border-gray-200 hover:border-teal-300"
                      }`}
                    >
                      {p.name_cn}
                    </button>
                  );
                })}
            </div>

            <div className="space-y-2 pt-2 border-t border-gray-100">
              <div>
                <label className="block text-[11px] font-medium text-gray-600 mb-1">
                  2. 专题 / 节日 / 角度（可选）
                </label>
                <input
                  value={occasion}
                  onChange={(e) => setOccasion(e.target.value)}
                  placeholder="如：2026 Christmas Tech Gifts Under $200"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-medium text-gray-600 mb-1">
                  额外对比产品 / 竞品（可选，逗号分隔）
                </label>
                <input
                  value={customProducts}
                  onChange={(e) => setCustomProducts(e.target.value)}
                  placeholder="如：Vultr, DigitalOcean, Hetzner, RackNerd"
                  className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs"
                />
              </div>

              <label className="flex items-start gap-2 p-2 rounded-lg bg-teal-50/70 border border-teal-100 cursor-pointer">
                <input
                  type="checkbox"
                  checked={enableLiveResearch}
                  onChange={(e) => setEnableLiveResearch(e.target.checked)}
                  className="mt-0.5 rounded text-teal-700"
                />
                <span className="text-[11px] text-teal-900 leading-snug">
                  <strong>开启 Web Search + X + Reddit 实时调研</strong>
                  <br />
                  生成前自动抓最新价格与近30天真实吐槽（约 $0.0005）
                </span>
              </label>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-medium text-gray-600 mb-1">
                    输出语言
                  </label>
                  <select
                    value={language}
                    onChange={(e) => setLanguage(e.target.value as "en" | "bilingual" | "zh")}
                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 text-xs"
                  >
                    <option value="en">纯英文（独立站）</option>
                    <option value="bilingual">英文+中文标注</option>
                    <option value="zh">纯中文</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] font-medium text-gray-600 mb-1">
                    视频脚本形式
                  </label>
                  <select
                    value={videoFormat}
                    onChange={(e) => setVideoFormat(e.target.value as "both" | "long" | "short")}
                    className="w-full px-2 py-1.5 rounded-lg border border-gray-200 text-xs"
                  >
                    <option value="both">短视频 + 长视频（全套）</option>
                    <option value="long">仅 YouTube 长测</option>
                    <option value="short">仅 60s 短视频</option>
                  </select>
                </div>
              </div>

              <button
                disabled={busy}
                onClick={handleGenerate}
                className="w-full mt-2 inline-flex items-center justify-center gap-1.5 py-2.5 rounded-xl bg-indigo-600 text-white text-xs font-semibold hover:bg-indigo-700 disabled:opacity-50 cursor-pointer shadow-sm"
              >
                <Sparkles className="w-4 h-4" />
                {busy
                  ? "正在同步生成深度评测 + 长短视频..."
                  : "⚡ 一键生成深度测评 + 长短视频 ($0.001)"}
              </button>
            </div>
          </div>

          {/* Quick link to dedicated History Space */}
          <div className="bg-white rounded-2xl border border-gray-200 p-4 flex items-center justify-between gap-2">
            <div>
              <div className="text-xs font-semibold text-gray-800">
                历史测评文章库
              </div>
              <div className="text-[11px] text-gray-400">
                {studios.length} 份套装 · {historyArticles.length} 篇独立站文章
              </div>
            </div>
            <button
              onClick={() => setViewMode("history")}
              className="px-3 py-1.5 rounded-lg bg-teal-50 text-teal-700 border border-teal-200 text-xs font-medium hover:bg-teal-100 cursor-pointer"
            >
              进入查看 →
            </button>
          </div>
        </div>

        {/* Right: Dual Side-by-Side Workspace (9 cols) */}
        <div className="xl:col-span-9 space-y-4">
          {!active ? (
            <div className="bg-white rounded-2xl border border-gray-200 p-16 text-center space-y-2">
              <div className="text-base font-semibold text-gray-700">
                左侧选好产品，点「⚡ 一键生成文字评测 + 视频脚本」
              </div>
              <p className="text-xs text-gray-400">
                左边将直接输出符合 Wirecutter 过审标准的独立站文字长评，右边同步输出可直接配音/拍摄的视频分镜提词稿。
              </p>
            </div>
          ) : (
            <>
              {/* Title & Save bar */}
              <div className="bg-white rounded-2xl border border-gray-200 px-4 py-3 flex flex-wrap items-center justify-between gap-3">
                <input
                  value={active.title}
                  onChange={(e) => setActive({ ...active, title: e.target.value })}
                  className="flex-1 min-w-[240px] text-sm font-bold text-gray-900 bg-transparent focus:outline-none"
                />
                <div className="flex flex-wrap items-center gap-2">
                  {syncLink && (
                    <a
                      href={syncLink}
                      target="_blank"
                      rel="noreferrer"
                      className="px-3 py-1.5 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-medium hover:bg-emerald-100"
                    >
                      打开独立站草稿 ↗
                    </a>
                  )}
                  <select
                    value={siteCategory}
                    onChange={(e) => setSiteCategory(e.target.value)}
                    title="选择这篇评测同步到独立站的哪个栏目"
                    className="px-2.5 py-1.5 rounded-lg border border-gray-300 bg-white text-xs font-medium text-gray-800"
                  >
                    {SITE_CATEGORIES.map((c) => (
                      <option key={c.slug} value={c.slug}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                  <button
                    disabled={syncing}
                    onClick={handleSyncToSite}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-semibold hover:bg-amber-700 disabled:opacity-50 cursor-pointer shadow-sm"
                  >
                    <Send className="w-3.5 h-3.5" />
                    {syncing ? "5语同步中..." : "🚀 一键同步到独立站"}
                  </button>
                  <a
                    href={getPreviewUrl(active.title)}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white border border-gray-300 text-gray-800 text-xs font-semibold hover:bg-gray-50"
                  >
                    <ExternalLink className="w-3.5 h-3.5 text-teal-700" />
                    一键前往预览页
                  </a>
                  <button
                    disabled={deploying}
                    onClick={handleDeployProduction}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold hover:bg-emerald-700 disabled:opacity-50 cursor-pointer shadow-sm"
                  >
                    <Globe className="w-3.5 h-3.5" />
                    {deploying ? "构建打包中..." : "一键发布正式网站"}
                  </button>
                  <button
                    onClick={handleSaveActive}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" /> 保存
                  </button>
                  <button
                    onClick={() => setActive(null)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-gray-100 text-gray-600 text-xs font-medium hover:bg-gray-200 cursor-pointer"
                    title="清空当前右侧预览"
                  >
                    <X className="w-3.5 h-3.5" /> 收起
                  </button>
                </div>
              </div>

              {/* Dual Columns: Website Article + Video Script */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {/* Column 1: Website Written Review */}
                <div className="bg-white rounded-2xl border border-gray-200 p-4 flex flex-col space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-gray-100">
                    <div className="flex items-center gap-1.5 text-sm font-semibold text-gray-900">
                      <FileText className="w-4 h-4 text-teal-700" />
                      独立站文字评测（Wirecutter 结构）
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(active.article_md);
                          notify("已复制独立站文字评测");
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-gray-100 text-xs text-gray-700 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" /> 复制
                      </button>
                      <button
                        onClick={() => downloadFile(active.title, active.article_md, "md")}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-teal-700 text-xs text-white font-medium cursor-pointer"
                      >
                        <Download className="w-3 h-3" /> 导出 .md
                      </button>
                      <button
                        onClick={() =>
                          saveToKb(`文字评测：${active.title}`, active.article_md, "product_insight")
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-50 text-xs text-emerald-700 cursor-pointer"
                      >
                        <BookmarkPlus className="w-3 h-3" /> 存库
                      </button>
                    </div>
                  </div>
                  <textarea
                    rows={22}
                    value={active.article_md}
                    onChange={(e) => setActive({ ...active, article_md: e.target.value })}
                    className="w-full flex-1 p-3 rounded-xl border border-gray-100 bg-gray-50/70 text-xs font-mono leading-relaxed text-gray-800"
                  />
                </div>

                {/* Column 2: Video Script & Shot List */}
                <div className="bg-white rounded-2xl border border-gray-200 p-4 flex flex-col space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b border-gray-100">
                    <div className="flex items-center gap-1.5 text-sm font-semibold text-gray-900">
                      <Video className="w-4 h-4 text-indigo-600" />
                      配套评测视频脚本 & 分镜提词稿
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={() => {
                          navigator.clipboard.writeText(active.video_script);
                          notify("已复制视频脚本（可直接贴入 ElevenLabs / HeyGen / 提词器）");
                        }}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-gray-100 text-xs text-gray-700 cursor-pointer"
                      >
                        <Copy className="w-3 h-3" /> 复制口播
                      </button>
                      <button
                        onClick={() =>
                          downloadFile(`${active.title}-video-script`, active.video_script, "txt")
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-indigo-600 text-xs text-white font-medium cursor-pointer"
                      >
                        <Download className="w-3 h-3" /> 导出 .txt
                      </button>
                      <button
                        onClick={() =>
                          saveToKb(`视频脚本：${active.title}`, active.video_script, "viral_hook")
                        }
                        className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-50 text-xs text-emerald-700 cursor-pointer"
                      >
                        <BookmarkPlus className="w-3 h-3" /> 存库
                      </button>
                    </div>
                  </div>
                  <textarea
                    rows={22}
                    value={active.video_script}
                    onChange={(e) => setActive({ ...active, video_script: e.target.value })}
                    className="w-full flex-1 p-3 rounded-xl border border-gray-100 bg-gray-50/70 text-xs font-mono leading-relaxed text-gray-800"
                  />
                </div>
              </div>

              {/* Bottom: Social Snippets */}
              {active.social_snippets && (
                <div className="bg-white rounded-2xl border border-gray-200 p-4 space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-gray-800">
                      <Share2 className="w-4 h-4 text-amber-600" />
                      配套社媒引流短帖（X / Threads / IG）
                    </div>
                    <button
                      onClick={() => {
                        navigator.clipboard.writeText(active.social_snippets);
                        notify("已复制社媒短帖");
                      }}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-gray-100 text-xs text-gray-700 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" /> 复制全部
                    </button>
                  </div>
                  <textarea
                    rows={5}
                    value={active.social_snippets}
                    onChange={(e) => setActive({ ...active, social_snippets: e.target.value })}
                    className="w-full p-3 rounded-xl border border-gray-100 bg-gray-50/70 text-xs leading-relaxed text-gray-800"
                  />
                </div>
              )}
            </>
          )}
        </div>
      </div>
      )}
    </div>
  );
}
