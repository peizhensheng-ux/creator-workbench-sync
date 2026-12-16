"use client";

import { useEffect, useState } from "react";
import {
  Sparkles,
  Plus,
  Copy,
  Save,
  BookmarkPlus,
  Languages,
  Trash2,
  Users,
} from "lucide-react";
import type { AccountItem, ContentPost, ContentStatus, KnowledgeItem } from "@/lib/types";

const STATUS_LABELS: Record<ContentStatus, string> = {
  idea: "💡 灵感池",
  drafting: "✍️ 创作中",
  scheduled: "📅 待发布",
  published: "✅ 已发布",
};

export default function MeditationPage() {
  const [accounts, setAccounts] = useState<AccountItem[]>([]);
  const [posts, setPosts] = useState<ContentPost[]>([]);
  const [kbItems, setKbItems] = useState<KnowledgeItem[]>([]);
  const [selectedKbIds, setSelectedKbIds] = useState<number[]>([]);
  const [selectedPost, setSelectedPost] = useState<ContentPost | null>(null);
  const [marketFilter, setMarketFilter] = useState<"all" | "domestic" | "overseas">("all");
  const [busy, setBusy] = useState(false);
  const [toast, setToast] = useState("");

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 4500);
  }

  async function loadAll() {
    const [mRes, kRes] = await Promise.all([
      fetch("/api/meditation"),
      fetch("/api/knowledge"),
    ]);
    const mJson = await mRes.json();
    const kJson = await kRes.json();
    const list: ContentPost[] = mJson.posts || [];
    setAccounts(mJson.accounts || []);
    setPosts(list);
    setKbItems(kJson.items || []);
    if (!selectedPost && list.length > 0) {
      setSelectedPost(list[0]);
    } else if (selectedPost) {
      const updated = list.find((p) => p.id === selectedPost.id);
      if (updated) setSelectedPost(updated);
    }
  }

  useEffect(() => {
    void loadAll();
  }, []);

  async function handleCreatePost(market: "domestic" | "overseas") {
    const res = await fetch("/api/meditation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "create_post",
        title: market === "domestic" ? "新建国内修道选题" : "New Overseas Taoist Meditation",
        market,
        language: market === "domestic" ? "zh" : "en",
        format: "video",
        status: "idea",
        target_platforms:
          market === "domestic"
            ? ["xiaohongshu", "douyin", "bilibili"]
            : ["tiktok", "youtube", "instagram", "threads"],
      }),
    });
    const json = await res.json();
    await loadAll();
    const freshRes = await fetch("/api/meditation");
    const fresh = await freshRes.json();
    const found = (fresh.posts || []).find((p: ContentPost) => p.id === json.id);
    if (found) setSelectedPost(found);
  }

  async function handleSavePost() {
    if (!selectedPost) return;
    await fetch("/api/meditation", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update_post",
        ...selectedPost,
      }),
    });
    notify("内容已保存");
    await loadAll();
  }

  async function handleAiDraft(mode: "draft" | "bilingual") {
    if (!selectedPost) return;
    setBusy(true);
    try {
      const targetMarket =
        mode === "bilingual"
          ? selectedPost.market === "domestic"
            ? "overseas"
            : "domestic"
          : selectedPost.market;

      const res = await fetch("/api/meditation", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "ai_draft",
          mode,
          market: targetMarket,
          language: targetMarket === "overseas" ? "en" : "zh",
          format: selectedPost.format,
          title: selectedPost.title,
          reference_notes: selectedPost.reference_notes,
          hook: selectedPost.hook,
          body: selectedPost.body,
          knowledgeIds: selectedKbIds,
        }),
      });
      const json = await res.json();
      if (!json.ok || !json.text) {
        notify(json.error || "AI 生成失败");
        return;
      }

      const text: string = json.text;
      const extract = (label: string) => {
        const re = new RegExp(`【${label}】([\\s\\S]*?)(?=【[A-Z]+】|$)`);
        const m = text.match(re);
        return m ? m[1].trim() : "";
      };

      const hook = extract("HOOK") || selectedPost.hook;
      const body = extract("BODY") || text;
      const cta = extract("CTA") || selectedPost.cta;
      const tags = extract("TAGS") || selectedPost.tags;

      setSelectedPost({
        ...selectedPost,
        market: targetMarket,
        language: targetMarket === "overseas" ? "en" : "zh",
        hook,
        body,
        cta,
        tags,
      });
      notify(`已生成初稿（花费 $${Number(json.costUsd || 0).toFixed(4)}），记得点保存`);
    } finally {
      setBusy(false);
    }
  }

  function handleCopyAll() {
    if (!selectedPost) return;
    const text = [
      selectedPost.title,
      "",
      selectedPost.hook,
      "",
      selectedPost.body,
      "",
      selectedPost.cta,
      "",
      selectedPost.tags,
    ]
      .filter(Boolean)
      .join("\n");
    navigator.clipboard.writeText(text);
    notify("已一键复制完整发布文案与标签");
  }

  async function handleSaveToKb() {
    if (!selectedPost) return;
    await fetch("/api/knowledge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: selectedPost.title,
        category: selectedPost.market === "domestic" ? "taoism_material" : "meditation_guide",
        tags: selectedPost.tags || "修道,冥想",
        source_type: "meditation_post",
        content: `【开头钩子】\n${selectedPost.hook}\n\n【正文】\n${selectedPost.body}\n\n【引流 CTA】\n${selectedPost.cta}`,
      }),
    });
    notify("已沉淀到本地知识库（knowledge/）");
    await loadAll();
  }

  const filteredPosts = posts.filter((p) =>
    marketFilter === "all" ? true : p.market === marketFilter
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Sparkles className="w-6 h-6 text-indigo-600" />
            修道 & 冥想多账号运营台
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            国内主打「修道」（小红书/抖音/B站）· 海外主打「修道冥想」（TikTok/IG/Threads/YT/X）
          </p>
        </div>
        <div className="flex items-center gap-2">
          {toast && (
            <span className="px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-medium">
              {toast}
            </span>
          )}
          <button
            onClick={() => handleCreatePost("domestic")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white border border-gray-200 text-xs font-medium text-gray-800 hover:bg-gray-50 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> 新建国内修道
          </button>
          <button
            onClick={() => handleCreatePost("overseas")}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> 新建海外修道冥想
          </button>
        </div>
      </div>

      {/* Accounts Strip */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4">
        <div className="flex items-center gap-2 text-xs font-semibold text-gray-700 mb-3">
          <Users className="w-4 h-4 text-teal-600" />
          多平台账号矩阵（{accounts.length} 个）
        </div>
        <div className="flex flex-wrap gap-2">
          {accounts.map((a) => (
            <div
              key={a.id}
              className="px-3 py-1.5 rounded-xl border border-gray-100 bg-gray-50 text-xs flex items-center gap-2"
            >
              <span
                className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                  a.market === "domestic"
                    ? "bg-amber-100 text-amber-800"
                    : "bg-indigo-100 text-indigo-800"
                }`}
              >
                {a.platform}
              </span>
              <span className="font-medium text-gray-800">{a.name}</span>
              <span className="text-gray-400">{a.handle}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Main Workspace: Post list + Split Editor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Left: Content Pipeline */}
        <div className="lg:col-span-4 bg-white rounded-2xl border border-gray-200 p-4 space-y-3">
          <div className="flex items-center gap-1.5">
            {(["all", "domestic", "overseas"] as const).map((m) => (
              <button
                key={m}
                onClick={() => setMarketFilter(m)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                  marketFilter === m
                    ? "bg-teal-700 text-white"
                    : "bg-gray-100 text-gray-600"
                }`}
              >
                {m === "all" ? "全部" : m === "domestic" ? "国内·修道" : "海外·冥想"}
              </button>
            ))}
          </div>

          <div className="space-y-2 max-h-[600px] overflow-y-auto pr-1">
            {filteredPosts.map((p) => (
              <div
                key={p.id}
                onClick={() => setSelectedPost(p)}
                className={`p-3 rounded-xl border cursor-pointer transition-colors ${
                  selectedPost?.id === p.id
                    ? "border-teal-500 bg-teal-50/40"
                    : "border-gray-100 hover:bg-gray-50"
                }`}
              >
                <div className="flex items-center justify-between gap-2 text-[11px]">
                  <span className="font-medium text-gray-600">
                    {STATUS_LABELS[p.status]}
                  </span>
                  <span className="text-gray-400">
                    {p.scheduled_date || "未排期"}
                  </span>
                </div>
                <div className="text-sm font-medium text-gray-900 mt-1 line-clamp-2">
                  {p.title}
                </div>
                <div className="flex items-center gap-2 mt-1.5 text-[11px] text-gray-400">
                  <span>{p.market === "domestic" ? "国内中文" : "海外英文"}</span>
                  <span>·</span>
                  <span>{p.format === "carousel" ? "图文笔记" : "短视频脚本"}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Right: Editor + Knowledge Base RAG */}
        <div className="lg:col-span-8 bg-white rounded-2xl border border-gray-200 p-5">
          {!selectedPost ? (
            <div className="py-16 text-center text-sm text-gray-400">
              从左侧选择一条内容，或点击右上角新建。
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-gray-100">
                <div className="flex flex-wrap items-center gap-2">
                  <select
                    value={selectedPost.status}
                    onChange={(e) =>
                      setSelectedPost({
                        ...selectedPost,
                        status: e.target.value as ContentStatus,
                      })
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs font-medium"
                  >
                    {Object.entries(STATUS_LABELS).map(([k, v]) => (
                      <option key={k} value={k}>
                        {v}
                      </option>
                    ))}
                  </select>
                  <select
                    value={selectedPost.format}
                    onChange={(e) =>
                      setSelectedPost({
                        ...selectedPost,
                        format: e.target.value as ContentPost["format"],
                      })
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs"
                  >
                    <option value="video">短视频脚本</option>
                    <option value="carousel">图文笔记</option>
                    <option value="post">短帖 (Threads/X)</option>
                  </select>
                  <input
                    type="date"
                    value={selectedPost.scheduled_date}
                    onChange={(e) =>
                      setSelectedPost({
                        ...selectedPost,
                        scheduled_date: e.target.value,
                      })
                    }
                    className="px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    disabled={busy}
                    onClick={() => handleAiDraft("draft")}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-600 text-white text-xs font-medium hover:bg-indigo-700 disabled:opacity-50 cursor-pointer"
                  >
                    <Sparkles className="w-3.5 h-3.5" />
                    {busy ? "生成中..." : "AI 写脚本 ($0.001)"}
                  </button>
                  <button
                    disabled={busy}
                    onClick={() => handleAiDraft("bilingual")}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-indigo-50 text-indigo-700 text-xs font-medium hover:bg-indigo-100 disabled:opacity-50 cursor-pointer"
                  >
                    <Languages className="w-3.5 h-3.5" />
                    中英双语本土化
                  </button>
                  <button
                    onClick={handleCopyAll}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-gray-100 text-gray-700 text-xs hover:bg-gray-200 cursor-pointer"
                  >
                    <Copy className="w-3.5 h-3.5" /> 复制
                  </button>
                  <button
                    onClick={handleSaveToKb}
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 text-emerald-700 text-xs hover:bg-emerald-100 cursor-pointer"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" /> 存知识库
                  </button>
                  <button
                    onClick={handleSavePost}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" /> 保存
                  </button>
                  <button
                    onClick={async () => {
                      await fetch("/api/meditation", {
                        method: "POST",
                        headers: { "Content-Type": "application/json" },
                        body: JSON.stringify({ action: "delete_post", id: selectedPost.id }),
                      });
                      setSelectedPost(null);
                      await loadAll();
                    }}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Knowledge Base Context Picker */}
              {kbItems.length > 0 && (
                <div className="p-3 rounded-xl bg-gray-50 border border-gray-100">
                  <div className="text-[11px] font-medium text-gray-600 mb-2">
                    勾选本地知识库素材作为 AI 创作参考（可选）：
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {kbItems.slice(0, 8).map((k) => {
                      const checked = selectedKbIds.includes(k.id);
                      return (
                        <button
                          key={k.id}
                          onClick={() =>
                            setSelectedKbIds(
                              checked
                                ? selectedKbIds.filter((x) => x !== k.id)
                                : [...selectedKbIds, k.id]
                            )
                          }
                          className={`px-2 py-1 rounded-md text-[11px] border cursor-pointer ${
                            checked
                              ? "bg-teal-700 text-white border-teal-700"
                              : "bg-white text-gray-600 border-gray-200 hover:border-teal-300"
                          }`}
                        >
                          {k.title.slice(0, 22)}
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              <div className="space-y-3">
                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">
                    标题 / 封面大字
                  </label>
                  <input
                    value={selectedPost.title}
                    onChange={(e) =>
                      setSelectedPost({ ...selectedPost, title: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm font-medium"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">
                    爆款参考笔记
                  </label>
                  <textarea
                    rows={2}
                    value={selectedPost.reference_notes}
                    onChange={(e) =>
                      setSelectedPost({
                        ...selectedPost,
                        reference_notes: e.target.value,
                      })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-gray-200 text-xs text-gray-600"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">
                    前 3 秒钩子（Hook）
                  </label>
                  <textarea
                    rows={2}
                    value={selectedPost.hook}
                    onChange={(e) =>
                      setSelectedPost({ ...selectedPost, hook: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-gray-600 mb-1">
                    正文脚本 / 图文分页
                  </label>
                  <textarea
                    rows={7}
                    value={selectedPost.body}
                    onChange={(e) =>
                      setSelectedPost({ ...selectedPost, body: e.target.value })
                    }
                    className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm leading-relaxed"
                  />
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      引流学冥想 CTA
                    </label>
                    <input
                      value={selectedPost.cta}
                      onChange={(e) =>
                        setSelectedPost({ ...selectedPost, cta: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-gray-200 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium text-gray-600 mb-1">
                      标签（Tags）
                    </label>
                    <input
                      value={selectedPost.tags}
                      onChange={(e) =>
                        setSelectedPost({ ...selectedPost, tags: e.target.value })
                      }
                      className="w-full px-3 py-2 rounded-lg border border-gray-200 text-xs"
                    />
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
