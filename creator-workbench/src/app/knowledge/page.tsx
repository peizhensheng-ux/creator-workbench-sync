"use client";

import { useEffect, useState } from "react";
import { BookOpen, Search, Plus, Save, Trash2, FileText } from "lucide-react";
import type { KnowledgeCategory, KnowledgeItem } from "@/lib/types";

const CATEGORIES: Array<{ key: "all" | KnowledgeCategory; label: string }> = [
  { key: "all", label: "全部" },
  { key: "taoism_material", label: "修道素材" },
  { key: "meditation_guide", label: "修道冥想" },
  { key: "viral_hook", label: "爆款钩子" },
  { key: "audience_pain", label: "观众痛点" },
  { key: "product_insight", label: "产品口碑" },
  { key: "holiday_template", label: "节日模板" },
];

export default function KnowledgePage() {
  const [items, setItems] = useState<KnowledgeItem[]>([]);
  const [category, setCategory] = useState<"all" | KnowledgeCategory>("all");
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<KnowledgeItem | null>(null);
  const [toast, setToast] = useState("");

  function notify(msg: string) {
    setToast(msg);
    setTimeout(() => setToast(""), 4000);
  }

  async function loadAll() {
    const params = new URLSearchParams();
    if (category !== "all") params.set("category", category);
    if (query.trim()) params.set("q", query.trim());
    const res = await fetch(`/api/knowledge?${params.toString()}`);
    const json = await res.json();
    const list: KnowledgeItem[] = json.items || [];
    setItems(list);
    if (!selected && list.length > 0) setSelected(list[0]);
    else if (selected) {
      const u = list.find((i) => i.id === selected.id);
      if (u) setSelected(u);
    }
  }

  useEffect(() => {
    void loadAll();
  }, [category]);

  async function handleCreate() {
    const res = await fetch("/api/knowledge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        title: "新建本地知识条目",
        category: category === "all" ? "taoism_material" : category,
        tags: "手动笔记",
        content: "在这里沉淀你的修道心法、爆款钩子或产品口碑要点...",
      }),
    });
    const json = await res.json();
    notify(`已创建并同步至 ${json.file_path}`);
    await loadAll();
  }

  async function handleSave() {
    if (!selected) return;
    const res = await fetch("/api/knowledge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "update",
        ...selected,
      }),
    });
    const json = await res.json();
    notify(`已保存并同步 Markdown：${json.file_path}`);
    await loadAll();
  }

  async function handleDelete() {
    if (!selected) return;
    await fetch("/api/knowledge", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete", id: selected.id }),
    });
    setSelected(null);
    notify("已从数据库和本地 Markdown 删除");
    await loadAll();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <BookOpen className="w-6 h-6 text-emerald-600" />
            本地知识库（SQLite + Markdown 双写）
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            每条知识同步保存在本地 <code className="px-1.5 py-0.5 rounded bg-gray-100 text-xs">knowledge/</code> 目录，可在创作修道脚本和联盟评测时直接勾选引用
          </p>
        </div>
        <div className="flex items-center gap-2">
          {toast && (
            <span className="px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-medium">
              {toast}
            </span>
          )}
          <button
            onClick={handleCreate}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 cursor-pointer"
          >
            <Plus className="w-4 h-4" /> 新建知识条目
          </button>
        </div>
      </div>

      {/* Filter & Search */}
      <div className="bg-white rounded-2xl border border-gray-200 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {CATEGORIES.map((c) => (
            <button
              key={c.key}
              onClick={() => setCategory(c.key)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                category === c.key
                  ? "bg-teal-700 text-white"
                  : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
            >
              {c.label}
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-gray-400 absolute left-2.5 top-2.5" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && loadAll()}
              placeholder="全文检索知识库..."
              className="pl-8 pr-3 py-1.5 rounded-lg border border-gray-200 text-xs w-56"
            />
          </div>
          <button
            onClick={loadAll}
            className="px-3 py-1.5 rounded-lg bg-gray-900 text-white text-xs cursor-pointer"
          >
            搜索
          </button>
        </div>
      </div>

      {/* Split view */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-4 bg-white rounded-2xl border border-gray-200 p-4 space-y-2 max-h-[620px] overflow-y-auto">
          {items.length === 0 ? (
            <div className="py-12 text-center text-xs text-gray-400">暂无匹配的知识条目</div>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                onClick={() => setSelected(item)}
                className={`p-3 rounded-xl border cursor-pointer transition-colors ${
                  selected?.id === item.id
                    ? "border-teal-500 bg-teal-50/40"
                    : "border-gray-100 hover:bg-gray-50"
                }`}
              >
                <div className="font-medium text-sm text-gray-900 line-clamp-2">
                  {item.title}
                </div>
                <div className="flex items-center justify-between text-[11px] text-gray-400 mt-1.5">
                  <span>{CATEGORIES.find((c) => c.key === item.category)?.label}</span>
                  <span className="truncate max-w-[140px]">{item.tags}</span>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="lg:col-span-8 bg-white rounded-2xl border border-gray-200 p-5">
          {!selected ? (
            <div className="py-16 text-center text-sm text-gray-400">
              从左侧选择条目进行阅读或编辑。
            </div>
          ) : (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-gray-100">
                <div className="flex items-center gap-2 text-xs text-gray-500">
                  <FileText className="w-4 h-4 text-emerald-600" />
                  <span className="font-mono">{selected.file_path || "同步中..."}</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    onClick={handleSave}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 cursor-pointer"
                  >
                    <Save className="w-3.5 h-3.5" /> 保存并同步 MD
                  </button>
                  <button
                    onClick={handleDelete}
                    className="p-1.5 rounded-lg text-gray-400 hover:text-red-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <input
                value={selected.title}
                onChange={(e) => setSelected({ ...selected, title: e.target.value })}
                className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm font-semibold"
              />

              <div className="grid grid-cols-2 gap-3">
                <select
                  value={selected.category}
                  onChange={(e) =>
                    setSelected({
                      ...selected,
                      category: e.target.value as KnowledgeCategory,
                    })
                  }
                  className="px-3 py-2 rounded-lg border border-gray-200 text-xs"
                >
                  {CATEGORIES.filter((c) => c.key !== "all").map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </select>
                <input
                  value={selected.tags}
                  onChange={(e) => setSelected({ ...selected, tags: e.target.value })}
                  placeholder="标签（逗号分隔）"
                  className="px-3 py-2 rounded-lg border border-gray-200 text-xs"
                />
              </div>

              <textarea
                rows={14}
                value={selected.content}
                onChange={(e) => setSelected({ ...selected, content: e.target.value })}
                className="w-full px-3 py-2.5 rounded-lg border border-gray-200 text-sm leading-relaxed font-mono"
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
