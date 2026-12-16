"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import {
  ShoppingBag,
  Search,
  Sparkles,
  Gift,
  Plus,
  RefreshCw,
  BookmarkPlus,
  Copy,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Save,
  Zap,
  Image as ImageIcon,
} from "lucide-react";
import type { AffiliateProduct, HolidayCampaign } from "@/lib/types";

interface AmazonSearchHit {
  asin: string;
  title: string;
  link: string;
  price_usd: number;
  rating: number;
}

export default function AffiliatePage() {
  const [products, setProducts] = useState<AffiliateProduct[]>([]);
  const [availableDates, setAvailableDates] = useState<Array<{ d: string; c: number }>>([]);
  const [dateFilter, setDateFilter] = useState<string>("all");
  const [campaigns, setCampaigns] = useState<HolidayCampaign[]>([]);
  const [networkFilter, setNetworkFilter] = useState<string>("all");
  const [catFilter, setCatFilter] = useState<"all" | "tech_gadget" | "ai_tool">("all");
  const [searchProd, setSearchProd] = useState("");
  const [selectedProd, setSelectedProd] = useState<AffiliateProduct | null>(null);
  const [selectedCampaign, setSelectedCampaign] = useState<HolidayCampaign | null>(null);
  const [campaignProductIds, setCampaignProductIds] = useState<number[]>([]);

  const [amzQuery, setAmzQuery] = useState("");
  const [amzResults, setAmzResults] = useState<AmazonSearchHit[]>([]);
  const [includePaidScrape, setIncludePaidScrape] = useState(false);

  const [showHolidayPicker, setShowHolidayPicker] = useState(false);

  // Add product form
  const [showAdd, setShowAdd] = useState(false);

  // Affiliate networks API panel
  const [showNetworks, setShowNetworks] = useState(false);
  const [impactSid, setImpactSid] = useState("");
  const [impactToken, setImpactToken] = useState("");
  const [impactConfigured, setImpactConfigured] = useState(false);
  const [pbToken, setPbToken] = useState("");
  const [pbConfigured, setPbConfigured] = useState(false);
  const [impactCampaigns, setImpactCampaigns] = useState<
    Array<{ id: string; name: string; status: string; url: string; trackingLink: string }>
  >([]);
  const [pbBrands, setPbBrands] = useState<
    Array<{ id: string; name: string; commission: string; url: string; status: string }>
  >([]);
  const [networkError, setNetworkError] = useState("");
  const [newCn, setNewCn] = useState("");
  const [newEn, setNewEn] = useState("");
  const [newCat, setNewCat] = useState<"tech_gadget" | "ai_tool">("tech_gadget");
  const [newNetwork, setNewNetwork] = useState("Amazon Associates");
  const [newAsin, setNewAsin] = useState("");
  const [newPrice, setNewPrice] = useState("");
  const [newLink, setNewLink] = useState("");

  const [busy, setBusy] = useState<string | null>(null);
  const [toast, setToast] = useState("");

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 5000);
  }

  async function loadAll() {
    const res = await fetch("/api/affiliate");
    const json = await res.json();
    const prods: AffiliateProduct[] = json.products || [];
    const camps: HolidayCampaign[] = json.campaigns || [];
    setProducts(prods);
    setAvailableDates(json.dates || []);
    setCampaigns(camps);

    if (!selectedProd && prods.length > 0) setSelectedProd(prods[0]);
    else if (selectedProd) {
      const u = prods.find((p) => p.id === selectedProd.id);
      if (u) setSelectedProd(u);
    }

    if (!selectedCampaign && camps.length > 0) {
      setSelectedCampaign(camps[0]);
      try {
        setCampaignProductIds(JSON.parse(camps[0].product_ids || "[]"));
      } catch {
        setCampaignProductIds([]);
      }
    } else if (selectedCampaign) {
      const u = camps.find((c) => c.id === selectedCampaign.id);
      if (u) setSelectedCampaign(u);
    }
  }

  async function loadNetworks() {
    const res = await fetch("/api/affiliate/networks");
    const json = await res.json();
    if (json.ok) {
      setImpactConfigured(Boolean(json.impact?.configured));
      setImpactSid(json.impact?.accountSid || "");
      if (json.impact?.authTokenMasked) setImpactToken(json.impact.authTokenMasked);
      setPbConfigured(Boolean(json.partnerboost?.configured));
      if (json.partnerboost?.tokenMasked) setPbToken(json.partnerboost.tokenMasked);
    }
  }

  useEffect(() => {
    void loadAll();
    void loadNetworks();
  }, []);

  async function handleSaveNetworkKeys() {
    setBusy("net_save");
    setNetworkError("");
    try {
      const res = await fetch("/api/affiliate/networks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "save_keys",
          impact_account_sid: impactSid,
          impact_auth_token: impactToken,
          partnerboost_token: pbToken,
        }),
      });
      const json = await res.json();
      if (json.ok) {
        setImpactConfigured(Boolean(json.impactConfigured));
        setPbConfigured(Boolean(json.partnerboostConfigured));
        notify("联盟 API 密钥已安全保存到服务器");
        await loadNetworks();
      }
    } finally {
      setBusy(null);
    }
  }

  async function handleSyncImpact() {
    setBusy("net_impact");
    setNetworkError("");
    try {
      const res = await fetch("/api/affiliate/networks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "sync_impact",
          impact_account_sid: impactSid,
          impact_auth_token: impactToken,
        }),
      });
      const json = await res.json();
      if (json.ok) {
        setImpactCampaigns(json.campaigns || []);
        notify(`Impact.com 同步成功：共 ${json.count} 个品牌项目`);
      } else {
        setNetworkError(json.error || "Impact 同步失败");
      }
    } finally {
      setBusy(null);
    }
  }

  async function handleSyncPartnerBoost() {
    setBusy("net_pb");
    setNetworkError("");
    try {
      const res = await fetch("/api/affiliate/networks", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "sync_partnerboost",
          partnerboost_token: pbToken,
        }),
      });
      const json = await res.json();
      if (json.ok) {
        setPbBrands(json.brands || []);
        notify(`PartnerBoost 同步成功：共 ${json.count} 个品牌`);
      } else {
        setNetworkError(json.error || "PartnerBoost 同步失败");
      }
    } finally {
      setBusy(null);
    }
  }

  async function handleAmazonSearch() {
    if (!amzQuery.trim()) return;
    setBusy("amz");
    try {
      const res = await fetch("/api/affiliate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "amazon_search", keyword: amzQuery }),
      });
      const json = await res.json();
      if (json.ok) {
        setAmzResults(json.items || []);
        notify(`Amazon 返回 ${json.items?.length || 0} 款产品（花费 $${Number(json.costUsd || 0).toFixed(5)}）`);
      } else {
        notify(json.error || "搜索失败");
      }
    } finally {
      setBusy(null);
    }
  }

  async function handleImportAmazon(item: AmazonSearchHit) {
    await fetch("/api/affiliate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_product",
        name_en: item.title.slice(0, 70),
        name_cn: item.title.slice(0, 40),
        category: "tech_gadget",
        asin: item.asin,
        price_usd: item.price_usd,
        affiliate_url: item.link,
        rating: item.rating,
      }),
    });
    notify("已加入双市场选品库，记得补充中文名方便抓国内口碑");
    await loadAll();
  }

  async function handleExtractFromTrends() {
    setBusy("extract");
    setToast("正在分析最新爆款雷达并提取新选品，预计 10-20 秒...");
    try {
      const res = await fetch("/api/affiliate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "extract_from_trends" }),
      });
      const json = await res.json();
      if (json.ok) {
        notify(
          `已从最新爆款雷达自动提取并入库 ${json.added} 款新产品（花费 $${Number(json.costUsd || 0).toFixed(4)}）`
        );
        await loadAll();
      } else {
        notify(json.error || "提取失败");
      }
    } finally {
      setBusy(null);
    }
  }

  async function handleCreateProduct() {
    if (!newEn.trim() && !newCn.trim()) return;
    await fetch("/api/affiliate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_product",
        name_cn: newCn || newEn,
        name_en: newEn || newCn,
        category: newCat,
        affiliate_network: newNetwork,
        asin: newAsin,
        price_usd: Number(newPrice || 0),
        affiliate_url: newLink,
      }),
    });
    setShowAdd(false);
    setNewCn("");
    setNewEn("");
    setNewAsin("");
    setNewPrice("");
    setNewLink("");
    notify("已添加到双市场选品库");
    await loadAll();
  }

  async function handleFetchFeedback(prod: AffiliateProduct) {
    setBusy("feedback");
    try {
      const res = await fetch("/api/affiliate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "fetch_feedback",
          id: prod.id,
          includePaid: includePaidScrape,
        }),
      });
      const json = await res.json();
      const modeText =
        json.mode === "overseas_software"
          ? "纯海外软件模式(Reddit+YT+X 免费)"
          : "双市场实体模式";
      notify(
        `${modeText}完成：海外 ${json.overseasCount || 0} 条 / 国内 ${json.domesticCount || 0} 条（花费 $${Number(json.totalCostUsd || 0).toFixed(4)}）`
      );
      await loadAll();
    } finally {
      setBusy(null);
    }
  }

  async function handleSynthesizeReview(prod: AffiliateProduct) {
    setBusy("review");
    try {
      const res = await fetch("/api/affiliate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "synthesize_review", id: prod.id }),
      });
      const json = await res.json();
      if (json.ok) {
        notify(`已生成双市场交叉评测（花费 $${Number(json.costUsd || 0).toFixed(4)}）`);
        await loadAll();
      } else {
        notify(json.error || "评测生成失败");
      }
    } finally {
      setBusy(null);
    }
  }

  async function handleGenerateHolidayGuide() {
    if (!selectedCampaign) return;
    setBusy("holiday");
    try {
      const res = await fetch("/api/affiliate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "generate_holiday_guide",
          campaignId: selectedCampaign.id,
          productIds: campaignProductIds,
        }),
      });
      const json = await res.json();
      if (json.ok) {
        notify(`已生成节日送礼推荐合集（花费 $${Number(json.costUsd || 0).toFixed(4)}）`);
        await loadAll();
      } else {
        notify(json.error || "生成失败");
      }
    } finally {
      setBusy(null);
    }
  }

  async function handleSaveProductLink() {
    if (!selectedProd) return;
    await fetch("/api/affiliate", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_product",
        ...selectedProd,
      }),
    });
    notify("产品链接、实拍图与信息已保存");
    await loadAll();
  }

  async function handleFetchProductImage(prod: AffiliateProduct) {
    setBusy("image");
    try {
      const res = await fetch("/api/affiliate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "fetch_image",
          id: prod.id,
          url: prod.affiliate_url,
        }),
      });
      const json = await res.json();
      if (json.ok && json.image_url) {
        setSelectedProd({ ...prod, image_url: json.image_url });
        notify("已自动提取官网高清产品图");
        await loadAll();
      } else {
        notify(json.error || "未能提取到图片，请手动粘贴产品图 URL");
      }
    } finally {
      setBusy(null);
    }
  }

  async function handleSaveToKb(title: string, content: string, category: string) {
    await fetch("/api/knowledge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title,
        category,
        tags: "海外联盟,独立站评测",
        source_type: "affiliate",
        content,
      }),
    });
    notify("已沉淀到本地知识库（knowledge/）");
  }

  function handleDownloadMarkdown(filename: string, title: string, content: string) {
    const frontmatter = [
      "---",
      `title: ${JSON.stringify(title)}`,
      `updatedAt: "${new Date().toISOString().slice(0, 10)}"`,
      `affiliateDisclosure: true`,
      `videoEmbedUrl: ""`,
      "---",
      "",
    ].join("\n");
    const blob = new Blob([frontmatter + content], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${filename.replace(/[^a-zA-Z0-9\u4e00-\u9fa5-_]+/g, "-")}.md`;
    a.click();
    URL.revokeObjectURL(url);
    notify("已导出独立站 Markdown (.md) 文件（含 YAML Frontmatter）");
  }

  const safeJsonArray = (str: string): string[] => {
    try {
      const arr = JSON.parse(str || "[]");
      return Array.isArray(arr) ? arr : [];
    } catch {
      return [];
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-gray-900 flex items-center gap-2">
            <ShoppingBag className="w-5 h-5 text-teal-700" />
            海外品牌联盟 · 双市场交叉评测 & 节日专题
          </h1>
          <p className="text-xs text-gray-500 mt-0.5">
            按联盟平台管理 AI 工具 & 数码爆款，双端口碑交叉验证，一键出独立站文字评测 + 配套视频脚本
          </p>
        </div>
        <div className="flex items-center gap-2">
          {toast && (
            <span className="px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-medium">
              {toast}
            </span>
          )}
          <button
            onClick={() => setShowNetworks(!showNetworks)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-slate-800 text-white text-xs font-medium hover:bg-slate-900 cursor-pointer"
          >
            <RefreshCw className="w-4 h-4" />
            联盟 API 对接
          </button>
          <button
            disabled={busy !== null}
            onClick={handleExtractFromTrends}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            {busy === "extract" ? "提取中..." : "⚡ 从爆款雷达提取新选品 ($0.001)"}
          </button>
          <button
            onClick={() => setShowAdd(!showAdd)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> 手动新增双语产品
          </button>
        </div>
      </div>

      {/* Affiliate Networks API Sync Panel */}
      {showNetworks && (
        <div className="bg-white rounded-2xl border border-slate-200 p-4 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-bold text-gray-900">
                联盟平台 API 状态与一键同步
              </h2>
              <p className="text-xs text-gray-500">
                已配置 Amazon（testedriglab-20）与搬瓦工（aff=86603）；下方可填入 Impact.com 和 PartnerBoost 的 API 密钥直接同步品牌审核状态
              </p>
            </div>
            <button
              disabled={busy !== null}
              onClick={handleSaveNetworkKeys}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              {busy === "net_save" ? "保存中..." : "保存密钥"}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {/* Impact.com */}
            <div className="p-3.5 rounded-xl border border-gray-200 bg-gray-50/60 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-900">
                  Impact.com API（Settings → Technical → API）
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                    impactConfigured
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-gray-200 text-gray-600"
                  }`}
                >
                  {impactConfigured ? "已配置" : "未配置"}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  value={impactSid}
                  onChange={(e) => setImpactSid(e.target.value)}
                  placeholder="Account SID（如 IRxxxx）"
                  className="px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs"
                />
                <input
                  type="password"
                  value={impactToken}
                  onChange={(e) => setImpactToken(e.target.value)}
                  placeholder="Auth Token"
                  className="px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs"
                />
              </div>
              <button
                disabled={busy !== null}
                onClick={handleSyncImpact}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {busy === "net_impact" ? "同步中..." : "同步 Impact 品牌状态"}
              </button>
              {impactCampaigns.length > 0 && (
                <div className="max-h-36 overflow-y-auto space-y-1 pt-1">
                  {impactCampaigns.map((c) => (
                    <div
                      key={c.id}
                      className="flex items-center justify-between text-xs bg-white px-2.5 py-1.5 rounded border border-gray-100"
                    >
                      <span className="font-medium text-gray-800 truncate">{c.name}</span>
                      <span className="px-1.5 py-0.5 rounded bg-teal-50 text-teal-700 text-[11px] shrink-0">
                        {c.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* PartnerBoost */}
            <div className="p-3.5 rounded-xl border border-gray-200 bg-gray-50/60 space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-gray-900">
                  PartnerBoost API（后台 → Token Manage）
                </span>
                <span
                  className={`px-2 py-0.5 rounded text-[11px] font-medium ${
                    pbConfigured
                      ? "bg-emerald-100 text-emerald-700"
                      : "bg-gray-200 text-gray-600"
                  }`}
                >
                  {pbConfigured ? "已配置" : "未配置"}
                </span>
              </div>
              <input
                type="password"
                value={pbToken}
                onChange={(e) => setPbToken(e.target.value)}
                placeholder="Channel Token（渠道 Token）"
                className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 bg-white text-xs"
              />
              <button
                disabled={busy !== null}
                onClick={handleSyncPartnerBoost}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                {busy === "net_pb" ? "同步中..." : "同步 PartnerBoost 状态"}
              </button>
              {pbBrands.length > 0 && (
                <div className="max-h-36 overflow-y-auto space-y-1 pt-1">
                  {pbBrands.map((b) => (
                    <div
                      key={b.id || b.name}
                      className="flex items-center justify-between text-xs bg-white px-2.5 py-1.5 rounded border border-gray-100"
                    >
                      <span className="font-medium text-gray-800 truncate">{b.name}</span>
                      <span className="px-1.5 py-0.5 rounded bg-teal-50 text-teal-700 text-[11px] shrink-0">
                        {b.commission || b.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {networkError && (
            <p className="text-xs text-red-600 bg-red-50 border border-red-200 rounded-lg px-3 py-2">
              {networkError}
            </p>
          )}
        </div>
      )}

      {/* Add product drawer */}
      {showAdd && (
        <div className="bg-white rounded-2xl border border-teal-200 p-4 grid grid-cols-1 md:grid-cols-7 gap-3">
          <input
            value={newCn}
            onChange={(e) => setNewCn(e.target.value)}
            placeholder="中文名（纯海外软件可留空）"
            className="px-3 py-2 rounded-lg border border-gray-200 text-xs"
          />
          <input
            value={newEn}
            onChange={(e) => setNewEn(e.target.value)}
            placeholder="英文名（如：HeyGen / DJI Pocket 3）"
            className="px-3 py-2 rounded-lg border border-gray-200 text-xs"
          />
          <select
            value={newCat}
            onChange={(e) => setNewCat(e.target.value as "tech_gadget" | "ai_tool")}
            className="px-3 py-2 rounded-lg border border-gray-200 text-xs"
          >
            <option value="tech_gadget">数码实体（双市场）</option>
            <option value="ai_tool">AI 虚拟软件（纯海外）</option>
          </select>
          <select
            value={newNetwork}
            onChange={(e) => setNewNetwork(e.target.value)}
            className="px-3 py-2 rounded-lg border border-gray-200 text-xs"
          >
            <option value="Amazon Associates">Amazon Associates</option>
            <option value="Impact">Impact</option>
            <option value="PartnerStack">PartnerStack</option>
            <option value="AppSumo">AppSumo</option>
            <option value="独立官网联盟">独立官网联盟</option>
          </select>
          <input
            value={newAsin}
            onChange={(e) => setNewAsin(e.target.value)}
            placeholder="Amazon ASIN（可选）"
            className="px-3 py-2 rounded-lg border border-gray-200 text-xs"
          />
          <input
            value={newPrice}
            onChange={(e) => setNewPrice(e.target.value)}
            placeholder="售价 USD"
            className="px-3 py-2 rounded-lg border border-gray-200 text-xs"
          />
          <button
            onClick={handleCreateProduct}
            className="px-4 py-2 rounded-lg bg-gray-900 text-white text-xs font-medium hover:bg-gray-800 cursor-pointer"
          >
            确认入库
          </button>
        </div>
      )}

      {/* Top compact 2-column strip: Amazon Search + Holiday Campaign */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
        {/* Amazon quick discovery */}
        <div className="xl:col-span-5 bg-white rounded-2xl border border-gray-200 p-3.5 space-y-2">
          <div className="flex items-center gap-2">
            <Search className="w-4 h-4 text-gray-400 shrink-0" />
            <input
              value={amzQuery}
              onChange={(e) => setAmzQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && handleAmazonSearch()}
              placeholder="搜 Amazon 爆款（$0.00015/次）..."
              className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs"
            />
            <button
              disabled={busy !== null}
              onClick={handleAmazonSearch}
              className="shrink-0 px-3 py-1.5 rounded-lg bg-gray-900 text-white text-xs font-medium hover:bg-gray-800 disabled:opacity-50 cursor-pointer"
            >
              {busy === "amz" ? "搜索中..." : "搜 Amazon"}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-1 text-[11px]">
            <span className="text-gray-400">快搜：</span>
            {[
              "best christmas tech gifts 2026",
              "desk setup gadgets under 100",
              "sleep meditation gadgets",
              "creator vlogging gear",
            ].map((kw) => (
              <button
                key={kw}
                onClick={() => setAmzQuery(kw)}
                className="px-2 py-0.5 rounded bg-gray-100 text-gray-600 hover:bg-teal-50 hover:text-teal-800 cursor-pointer"
              >
                {kw}
              </button>
            ))}
          </div>
          {amzResults.length > 0 && (
            <div className="grid grid-cols-1 gap-1.5 pt-2 border-t border-gray-100 max-h-48 overflow-y-auto">
              {amzResults.map((item, idx) => (
                <div
                  key={`${item.asin}-${idx}`}
                  className="p-2 rounded-lg bg-gray-50 flex items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-medium text-gray-800 truncate">{item.title}</div>
                    <div className="text-[11px] text-gray-500">
                      {item.asin || "-"} · ${item.price_usd || "?"} · ★{item.rating || "-"}
                    </div>
                  </div>
                  <button
                    onClick={() => handleImportAmazon(item)}
                    className="shrink-0 px-2 py-1 rounded bg-teal-700 text-white text-[11px] font-medium hover:bg-teal-800 cursor-pointer"
                  >
                    + 入库
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Holiday Campaign Generator (Compact) */}
        <div className="xl:col-span-7 bg-gradient-to-br from-amber-50 to-white rounded-2xl border border-amber-200 p-3.5 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Gift className="w-4 h-4 text-amber-600 shrink-0" />
              <select
                value={selectedCampaign?.id ?? ""}
                onChange={(e) => {
                  const c = campaigns.find((x) => x.id === Number(e.target.value));
                  if (c) {
                    setSelectedCampaign(c);
                    try {
                      setCampaignProductIds(JSON.parse(c.product_ids || "[]"));
                    } catch {
                      setCampaignProductIds([]);
                    }
                  }
                }}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-amber-200 text-xs font-semibold text-gray-900"
              >
                {campaigns.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.date_label})
                  </option>
                ))}
              </select>
            </div>
            <div className="flex items-center gap-2">
              <button
                onClick={() => setShowHolidayPicker(!showHolidayPicker)}
                className="px-2.5 py-1.5 rounded-lg bg-white border border-amber-200 text-amber-900 text-xs font-medium hover:bg-amber-50 cursor-pointer"
              >
                已选 {campaignProductIds.length} 款 {showHolidayPicker ? "▲" : "▼ 调整选品"}
              </button>
              <button
                disabled={busy !== null || !selectedCampaign}
                onClick={handleGenerateHolidayGuide}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-medium hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
              >
                <Sparkles className="w-3.5 h-3.5" />
                {busy === "holiday" ? "生成中..." : "生成节日合集 ($0.001)"}
              </button>
            </div>
          </div>

          {!showHolidayPicker ? (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] text-amber-900">
              <span className="text-amber-700 font-medium">本期入选：</span>
              {products
                .filter((p) => campaignProductIds.includes(p.id))
                .map((p) => (
                  <span
                    key={p.id}
                    className="px-2 py-0.5 rounded-md bg-amber-600 text-white font-medium"
                  >
                    {p.name_cn} (${p.price_usd})
                  </span>
                ))}
            </div>
          ) : (
            <div className="flex flex-wrap items-center gap-1.5 text-[11px] pt-1">
              {products.map((p) => {
                const checked = campaignProductIds.includes(p.id);
                return (
                  <button
                    key={p.id}
                    onClick={() =>
                      setCampaignProductIds(
                        checked
                          ? campaignProductIds.filter((x) => x !== p.id)
                          : [...campaignProductIds, p.id]
                      )
                    }
                    className={`px-2 py-0.5 rounded-md border cursor-pointer ${
                      checked
                        ? "bg-amber-600 text-white border-amber-600"
                        : "bg-white text-gray-700 border-gray-200"
                    }`}
                  >
                    {p.name_cn} (${p.price_usd})
                  </button>
                );
              })}
            </div>
          )}

          {selectedCampaign?.generated_guide && (
            <div className="bg-white rounded-xl border border-amber-100 p-3 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-amber-800">
                  已生成：{selectedCampaign.name}
                </span>
                <div className="flex gap-1.5">
                  <button
                    onClick={() => {
                      navigator.clipboard.writeText(selectedCampaign.generated_guide);
                      notify("已复制节日推荐合集");
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-gray-100 text-xs text-gray-700 cursor-pointer"
                  >
                    <Copy className="w-3 h-3" /> 复制
                  </button>
                  <button
                    onClick={() =>
                      handleDownloadMarkdown(
                        selectedCampaign.slug,
                        selectedCampaign.name,
                        selectedCampaign.generated_guide
                      )
                    }
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-amber-600 text-xs text-white font-medium cursor-pointer"
                  >
                    导出 .md
                  </button>
                  <button
                    onClick={() =>
                      handleSaveToKb(
                        selectedCampaign.name,
                        selectedCampaign.generated_guide,
                        "holiday_template"
                      )
                    }
                    className="inline-flex items-center gap-1 px-2 py-1 rounded bg-emerald-50 text-xs text-emerald-700 cursor-pointer"
                  >
                    <BookmarkPlus className="w-3 h-3" /> 存知识库
                  </button>
                </div>
              </div>
              <pre className="whitespace-pre-wrap text-xs text-gray-700 font-sans leading-relaxed max-h-[260px] overflow-y-auto">
                {selectedCampaign.generated_guide}
              </pre>
            </div>
          )}
        </div>
      </div>

      {/* Product Library + Dual-Market Review Detail (Wide full-bleed 12-col) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <div className="lg:col-span-4 xl:col-span-3 bg-white rounded-2xl border border-gray-200 p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-semibold text-sm text-gray-900">
              选品库（{products.length} 款）
            </h2>
            <select
              value={dateFilter}
              onChange={(e) => setDateFilter(e.target.value)}
              className="px-2 py-1 rounded-lg border border-gray-200 text-[11px] font-medium text-gray-700 bg-white"
            >
              <option value="all">全部入库日期</option>
              {availableDates.map((d) => (
                <option key={d.d} value={d.d}>
                  {d.d}（{d.c} 款）
                </option>
              ))}
            </select>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            {[
              { k: "all", label: "全部平台" },
              { k: "Amazon", label: "Amazon" },
              { k: "Impact", label: "Impact" },
              { k: "PartnerStack", label: "PartnerStack" },
              { k: "AppSumo", label: "AppSumo" },
              { k: "other", label: "独立联盟" },
            ].map((n) => (
              <button
                key={n.k}
                onClick={() => setNetworkFilter(n.k)}
                className={`px-2 py-1 rounded-md text-[11px] font-medium cursor-pointer ${
                  networkFilter === n.k
                    ? "bg-gray-900 text-white"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                {n.label}
              </button>
            ))}
          </div>
          <div className="flex items-center gap-1.5">
            {(
              [
                { k: "all", label: `全部 (${products.length})` },
                {
                  k: "tech_gadget",
                  label: `数码实体 (${products.filter((x) => x.category === "tech_gadget").length})`,
                },
                {
                  k: "ai_tool",
                  label: `AI软件 (${products.filter((x) => x.category === "ai_tool").length})`,
                },
              ] as const
            ).map((t) => (
              <button
                key={t.k}
                onClick={() => setCatFilter(t.k)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                  catFilter === t.k
                    ? "bg-teal-700 text-white"
                    : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
          <input
            value={searchProd}
            onChange={(e) => setSearchProd(e.target.value)}
            placeholder="筛选产品中/英文名或联盟平台..."
            className="w-full px-3 py-1.5 rounded-lg border border-gray-200 text-xs"
          />
          <div className="space-y-2 max-h-[540px] overflow-y-auto pr-1">
            {products
              .filter((p) =>
                dateFilter === "all"
                  ? true
                  : (p.created_at || "").slice(0, 10) === dateFilter
              )
              .filter((p) => (catFilter === "all" ? true : p.category === catFilter))
              .filter((p) => {
                if (networkFilter === "all") return true;
                const net = (p.affiliate_network || "").toLowerCase();
                if (networkFilter === "other") {
                  return (
                    !net.includes("amazon") &&
                    !net.includes("impact") &&
                    !net.includes("partnerstack") &&
                    !net.includes("appsumo")
                  );
                }
                return net.includes(networkFilter.toLowerCase());
              })
              .filter((p) =>
                searchProd.trim()
                  ? `${p.name_cn} ${p.name_en} ${p.brand} ${p.affiliate_network}`
                      .toLowerCase()
                      .includes(searchProd.trim().toLowerCase())
                  : true
              )
              .map((p) => (
                <div
                  key={p.id}
                  onClick={() => setSelectedProd(p)}
                  className={`p-3 rounded-xl border cursor-pointer transition-colors ${
                    selectedProd?.id === p.id
                      ? "border-teal-500 bg-teal-50/40"
                      : "border-gray-100 hover:bg-gray-50"
                  }`}
                >
                  <div className="flex items-center justify-between text-[11px] gap-1">
                    <span className="px-2 py-0.5 rounded bg-gray-100 text-gray-700 font-medium truncate">
                      {p.affiliate_network}
                    </span>
                    <span className="font-mono text-gray-600 shrink-0">
                      ${p.price_usd} · {p.commission_rate}
                    </span>
                  </div>
                  <div className="font-medium text-sm text-gray-900 mt-1">{p.name_cn}</div>
                  <div className="flex items-center justify-between gap-2 mt-0.5">
                    <span className="text-xs text-gray-500 truncate">{p.name_en}</span>
                    <span className="text-[10px] text-gray-400 shrink-0">
                      {(p.created_at || "").slice(0, 10)}
                    </span>
                  </div>
                </div>
              ))}
          </div>
        </div>

        <div className="lg:col-span-8 xl:col-span-9 bg-white rounded-2xl border border-gray-200 p-5">
          {!selectedProd ? (
            <div className="py-12 text-center text-sm text-gray-400">
              从左侧选择一款产品查看双市场口碑与评测。
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3 pb-3 border-b border-gray-100">
                <div>
                  <div className="flex items-center gap-2">
                    <h3 className="text-lg font-bold text-gray-900">
                      {selectedProd.name_cn}
                    </h3>
                    <span
                      className={`px-2 py-0.5 rounded-md text-[11px] font-medium ${
                        selectedProd.category === "ai_tool"
                          ? "bg-indigo-50 text-indigo-700"
                          : "bg-teal-50 text-teal-800"
                      }`}
                    >
                      {selectedProd.category === "ai_tool"
                        ? "纯海外软件模式 (Reddit+YT+X 免费)"
                        : "双市场实体模式"}
                    </span>
                  </div>
                  <p className="text-xs text-gray-500 mt-0.5">
                    {selectedProd.name_en} · {selectedProd.affiliate_network} ({selectedProd.commission_rate})
                    {selectedProd.asin ? ` · ASIN: ${selectedProd.asin}` : ""}
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {selectedProd.category !== "ai_tool" && (
                    <label className="inline-flex items-center gap-1.5 text-xs text-gray-600 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={includePaidScrape}
                        onChange={(e) => setIncludePaidScrape(e.target.checked)}
                        className="accent-teal-700"
                      />
                      含付费（Amazon评论+小红书）
                    </label>
                  )}
                  <button
                    disabled={busy !== null}
                    onClick={() => handleFetchFeedback(selectedProd)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 disabled:opacity-50 cursor-pointer"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${busy === "feedback" ? "animate-spin" : ""}`} />
                    {busy === "feedback"
                      ? "抓取中..."
                      : selectedProd.category === "ai_tool"
                      ? "免费抓海外口碑 ($0)"
                      : "抓取双端口碑"}
                  </button>
                  <button
                    disabled={busy !== null}
                    onClick={() => handleSynthesizeReview(selectedProd)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {busy === "review" ? "生成中..." : "生成交叉评测 ($0.001)"}
                  </button>
                  <Link
                    href={`/studio?productId=${selectedProd.id}&mode=single`}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-orange-600 text-white text-xs font-medium hover:bg-orange-700"
                  >
                    <Zap className="w-3.5 h-3.5" />
                    一键单品深测
                  </Link>
                </div>
              </div>

              {/* Product Link & Quick Research Bar */}
              <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-100 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-gray-600 shrink-0">
                    产品 / 联盟链接：
                  </span>
                  <input
                    value={selectedProd.affiliate_url || ""}
                    onChange={(e) =>
                      setSelectedProd({
                        ...selectedProd,
                        affiliate_url: e.target.value,
                      })
                    }
                    placeholder="填入产品官网或你的专属联盟链接..."
                    className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-lg bg-white border border-gray-200 text-xs font-mono text-gray-700"
                  />
                  <button
                    onClick={handleSaveProductLink}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-gray-900 text-white text-xs font-medium hover:bg-gray-800 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" /> 保存链接
                  </button>
                  {selectedProd.affiliate_url && (
                    <a
                      href={selectedProd.affiliate_url}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-medium hover:bg-teal-800"
                    >
                      打开产品页 <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs font-medium text-gray-600 shrink-0">
                    产品实拍图 URL：
                  </span>
                  <input
                    value={selectedProd.image_url || ""}
                    onChange={(e) =>
                      setSelectedProd({
                        ...selectedProd,
                        image_url: e.target.value,
                      })
                    }
                    placeholder="粘贴产品真实图片链接，生成独立站评测时会自动插入..."
                    className="flex-1 min-w-[200px] px-2.5 py-1.5 rounded-lg bg-white border border-gray-200 text-xs font-mono text-gray-700"
                  />
                  <button
                    disabled={busy !== null}
                    onClick={() => handleFetchProductImage(selectedProd)}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-amber-600 text-white text-xs font-medium hover:bg-amber-700 disabled:opacity-50 cursor-pointer"
                  >
                    <ImageIcon className="w-3.5 h-3.5" />
                    {busy === "image" ? "抓图中..." : "自动抓官网图"}
                  </button>
                  {selectedProd.image_url && (
                    <img
                      src={selectedProd.image_url}
                      alt={selectedProd.name_en}
                      className="h-8 w-8 rounded border border-gray-200 object-cover bg-white"
                    />
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 text-[11px]">
                  <span className="text-gray-400">快速打开学习/调研：</span>
                  <a
                    href={`https://www.youtube.com/results?search_query=${encodeURIComponent(selectedProd.name_en + " review")}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white border border-gray-200 text-gray-700 hover:border-teal-300"
                  >
                    YouTube 实测 <ExternalLink className="w-3 h-3" />
                  </a>
                  <a
                    href={`https://www.reddit.com/search/?q=${encodeURIComponent(selectedProd.name_en + " review")}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white border border-gray-200 text-gray-700 hover:border-teal-300"
                  >
                    Reddit 讨论 <ExternalLink className="w-3 h-3" />
                  </a>
                  {selectedProd.asin && (
                    <a
                      href={`https://www.amazon.com/dp/${selectedProd.asin}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white border border-gray-200 text-gray-700 hover:border-teal-300"
                    >
                      Amazon 商品页 <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  {(selectedProd.affiliate_network || "").toLowerCase().includes("appsumo") && (
                    <a
                      href={`https://appsumo.com/search/?query=${encodeURIComponent(selectedProd.name_en)}`}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-white border border-gray-200 text-gray-700 hover:border-teal-300"
                    >
                      AppSumo 买断页 <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  <a
                    href={`https://www.google.com/search?q=${encodeURIComponent(selectedProd.name_en + " affiliate program")}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md bg-amber-50 border border-amber-200 text-amber-800 hover:bg-amber-100"
                  >
                    查联盟申请入口 <ExternalLink className="w-3 h-3" />
                  </a>
                </div>
              </div>

              {/* Verified Pros & Hidden Cons */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="p-3.5 rounded-xl bg-emerald-50/60 border border-emerald-100 space-y-2">
                  <div className="text-xs font-semibold text-emerald-800 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" /> 国内外共识卖点（Verified Pros）
                  </div>
                  <ul className="space-y-1 text-xs text-emerald-950 list-disc pl-4">
                    {safeJsonArray(selectedProd.verified_pros).map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                  {selectedProd.best_for && (
                    <div className="text-[11px] text-emerald-800 pt-1 border-t border-emerald-100">
                      <strong>最适合送给：</strong> {selectedProd.best_for}
                    </div>
                  )}
                </div>

                <div className="p-3.5 rounded-xl bg-rose-50/60 border border-rose-100 space-y-2">
                  <div className="text-xs font-semibold text-rose-800 flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4" /> 真实避坑点（Hidden Cons）
                  </div>
                  <ul className="space-y-1 text-xs text-rose-950 list-disc pl-4">
                    {safeJsonArray(selectedProd.hidden_cons).map((item, i) => (
                      <li key={i}>{item}</li>
                    ))}
                  </ul>
                  {selectedProd.avoid_for && (
                    <div className="text-[11px] text-rose-800 pt-1 border-t border-rose-100">
                      <strong>劝退人群：</strong> {selectedProd.avoid_for}
                    </div>
                  )}
                </div>
              </div>

              {/* Raw scraped quotes */}
              {(safeJsonArray(selectedProd.overseas_feedback).length > 0 ||
                safeJsonArray(selectedProd.domestic_feedback).length > 0) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <div className="p-3 rounded-xl bg-gray-50 border border-gray-100">
                    <div className="font-semibold text-gray-700 mb-1.5">
                      海外实抓口碑（Reddit / YT / Amazon）
                    </div>
                    <ul className="space-y-1 text-gray-600 max-h-40 overflow-y-auto">
                      {safeJsonArray(selectedProd.overseas_feedback).map((q, i) => (
                        <li key={i}>• {q}</li>
                      ))}
                    </ul>
                  </div>
                  <div className="p-3 rounded-xl bg-gray-50 border border-gray-100">
                    <div className="font-semibold text-gray-700 mb-1.5">
                      国内实抓口碑（小红书避坑）
                    </div>
                    <ul className="space-y-1 text-gray-600 max-h-40 overflow-y-auto">
                      {safeJsonArray(selectedProd.domestic_feedback).length > 0 ? (
                        safeJsonArray(selectedProd.domestic_feedback).map((q, i) => (
                          <li key={i}>• {q}</li>
                        ))
                      ) : (
                        <li className="text-gray-400">勾选「含付费」后可一键抓取小红书避坑帖</li>
                      )}
                    </ul>
                  </div>
                </div>
              )}

              {/* Generated Review Draft */}
              {selectedProd.review_draft && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-gray-700">
                      独立站文字评测 + 配套视频脚本（Wirecutter 结构）
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        onClick={() =>
                          handleDownloadMarkdown(
                            selectedProd.name_en,
                            `${selectedProd.name_en} Review (2026)`,
                            selectedProd.review_draft
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-teal-700 text-xs text-white font-medium cursor-pointer"
                      >
                        导出独立站 .md
                      </button>
                      <button
                        onClick={() =>
                          handleSaveToKb(
                            `产品口碑：${selectedProd.name_cn} (${selectedProd.name_en})`,
                            selectedProd.review_draft,
                            "product_insight"
                          )
                        }
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-50 text-xs text-emerald-700 cursor-pointer"
                      >
                        <BookmarkPlus className="w-3 h-3" /> 存入知识库
                      </button>
                    </div>
                  </div>
                  <pre className="whitespace-pre-wrap text-xs text-gray-700 font-sans leading-relaxed bg-gray-50 p-4 rounded-xl border border-gray-100 max-h-[360px] overflow-y-auto">
                    {selectedProd.review_draft}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
