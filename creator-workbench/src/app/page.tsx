"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  Wallet,
  Flame,
  Sparkles,
  ShoppingBag,
  BookOpen,
  Calendar,
  ArrowRight,
  RefreshCw,
} from "lucide-react";
import type { HolidayCampaign, MonidRunLog } from "@/lib/types";

interface OverviewData {
  counts: {
    trends: number;
    outliers: number;
    watchlist: number;
    accounts: number;
    posts: number;
    scheduledPosts: number;
    products: number;
    knowledge: number;
    commentInsights: number;
  };
  settings: {
    daily_budget_usd: number;
    cron_enabled: boolean;
    cron_time: string;
  };
  todaySpend: number;
  balance: { ok: boolean; balanceUsd: number | null; error?: string };
  recentRuns: MonidRunLog[];
  campaigns: HolidayCampaign[];
}

interface ArchiveData {
  dates: string[];
  selectedDate: string;
  trendsTotal: number;
  trends: Array<{
    id: number;
    platform: string;
    title: string;
    views: number;
    likes: number;
    is_outlier: number;
    url: string;
  }>;
  briefs: Array<{ id: number; brief_date: string; content: string }>;
  posts: Array<{ id: number; title: string; market: string; status: string }>;
  studios: Array<{ id: number; title: string; language: string }>;
  knowledge: Array<{ id: number; title: string; category: string }>;
}

export default function DashboardPage() {
  const [data, setData] = useState<OverviewData | null>(null);
  const [archive, setArchive] = useState<ArchiveData | null>(null);
  const [loading, setLoading] = useState(true);

  async function loadArchive(date?: string) {
    const q = date ? `?date=${encodeURIComponent(date)}` : "";
    const res = await fetch(`/api/archive${q}`);
    setArchive(await res.json());
  }

  async function load() {
    setLoading(true);
    try {
      const [oRes, aRes] = await Promise.all([
        fetch("/api/overview"),
        fetch("/api/archive"),
      ]);
      setData(await oRes.json());
      setArchive(await aRes.json());
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    void load();
  }, []);

  const spendPct = data
    ? Math.min(100, (data.todaySpend / (data.settings.daily_budget_usd || 0.5)) * 100)
    : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">工作台总览</h1>
          <p className="text-sm text-gray-500 mt-1">
            国内「修道」· 海外「修道冥想」· 海外 AI 工具 & 数码产品节日联盟
          </p>
        </div>
        <button
          onClick={load}
          className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-white border border-gray-200 text-sm text-gray-700 hover:bg-gray-50 cursor-pointer"
        >
          <RefreshCw className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
          刷新状态
        </button>
      </div>

      {/* Top metric cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white rounded-2xl border border-gray-200 p-5">
          <div className="flex items-center justify-between text-gray-500 text-xs font-medium">
            <span>Monid 钱包余额</span>
            <Wallet className="w-4 h-4 text-teal-600" />
          </div>
          <div className="text-2xl font-bold text-gray-900 mt-2">
            {data?.balance?.balanceUsd !== null && data?.balance?.balanceUsd !== undefined
              ? `$${data.balance.balanceUsd.toFixed(2)}`
              : loading
              ? "读取中..."
              : "未连接"}
          </div>
          <div className="mt-3">
            <div className="flex justify-between text-[11px] text-gray-500 mb-1">
              <span>今日已用 ${data?.todaySpend.toFixed(4) ?? "0.0000"}</span>
              <span>上限 ${data?.settings.daily_budget_usd.toFixed(2) ?? "0.50"}</span>
            </div>
            <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
              <div
                className="h-full bg-teal-600 rounded-full transition-all"
                style={{ width: `${spendPct}%` }}
              />
            </div>
          </div>
        </div>

        <Link
          href="/trends"
          className="bg-white rounded-2xl border border-gray-200 p-5 hover:border-teal-300 transition-colors"
        >
          <div className="flex items-center justify-between text-gray-500 text-xs font-medium">
            <span>爆款雷达数据</span>
            <Flame className="w-4 h-4 text-orange-500" />
          </div>
          <div className="text-2xl font-bold text-gray-900 mt-2">
            {data?.counts.trends ?? 0} 条
          </div>
          <p className="text-xs text-gray-500 mt-2">
            异常爆款 {data?.counts.outliers ?? 0} 条 · 评论痛点 {data?.counts.commentInsights ?? 0} 条 · 监控项 {data?.counts.watchlist ?? 0}
          </p>
        </Link>

        <Link
          href="/meditation"
          className="bg-white rounded-2xl border border-gray-200 p-5 hover:border-teal-300 transition-colors"
        >
          <div className="flex items-center justify-between text-gray-500 text-xs font-medium">
            <span>修道 & 冥想内容</span>
            <Sparkles className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="text-2xl font-bold text-gray-900 mt-2">
            {data?.counts.posts ?? 0} 篇
          </div>
          <p className="text-xs text-gray-500 mt-2">
            待发布排期 {data?.counts.scheduledPosts ?? 0} 篇 · 运营账号 {data?.counts.accounts ?? 0} 个
          </p>
        </Link>

        <Link
          href="/knowledge"
          className="bg-white rounded-2xl border border-gray-200 p-5 hover:border-teal-300 transition-colors"
        >
          <div className="flex items-center justify-between text-gray-500 text-xs font-medium">
            <span>联盟选品 & 知识库</span>
            <BookOpen className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-gray-900 mt-2">
            {data?.counts.products ?? 0} 款 / {data?.counts.knowledge ?? 0} 篇
          </div>
          <p className="text-xs text-gray-500 mt-2">
            双市场口碑沉淀 · 同步本地 Markdown
          </p>
        </Link>
      </div>

      {/* Upcoming Holiday Campaigns + Quick Actions */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-200 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="font-semibold text-gray-900 flex items-center gap-2">
              <Calendar className="w-4 h-4 text-teal-600" />
              海外节日联盟营销日历
            </h2>
            <Link
              href="/affiliate"
              className="text-xs text-teal-700 hover:underline inline-flex items-center gap-1"
            >
              进入选品与节日专题 <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>
          <div className="space-y-3">
            {(data?.campaigns || []).map((c, idx) => (
              <div
                key={c.id}
                className={`p-4 rounded-xl border ${
                  idx === 0
                    ? "bg-amber-50/70 border-amber-200"
                    : "bg-gray-50 border-gray-100"
                } flex items-center justify-between gap-4`}
              >
                <div>
                  <div className="font-medium text-sm text-gray-900">{c.name}</div>
                  <div className="text-xs text-gray-500 mt-1">
                    节点：{c.date_label} · 受众：{c.audience}
                  </div>
                </div>
                <Link
                  href="/affiliate"
                  className="shrink-0 px-3 py-1.5 rounded-lg bg-white border border-gray-200 text-xs font-medium text-gray-700 hover:bg-gray-50"
                >
                  出推荐合集
                </Link>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white rounded-2xl border border-gray-200 p-5 flex flex-col justify-between">
          <div>
            <h2 className="font-semibold text-gray-900 mb-3">每日推荐工作流</h2>
            <ol className="space-y-3 text-sm text-gray-600">
              <li className="flex gap-2.5">
                <span className="w-5 h-5 rounded-full bg-teal-100 text-teal-800 text-xs font-bold flex items-center justify-center shrink-0">
                  1
                </span>
                <span>
                  去 <Link href="/trends" className="text-teal-700 font-medium underline">爆款雷达</Link> 点「立即同步」（优先跑免费接口），再跑一次 <strong>Top 5 热评四分类</strong>。
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="w-5 h-5 rounded-full bg-teal-100 text-teal-800 text-xs font-bold flex items-center justify-center shrink-0">
                  2
                </span>
                <span>
                  把好钩子/痛点一键存进 <Link href="/knowledge" className="text-teal-700 font-medium underline">本地知识库</Link>，再送入 <Link href="/meditation" className="text-teal-700 font-medium underline">修道冥想运营台</Link> 产出中英双语脚本。
                </span>
              </li>
              <li className="flex gap-2.5">
                <span className="w-5 h-5 rounded-full bg-teal-100 text-teal-800 text-xs font-bold flex items-center justify-center shrink-0">
                  3
                </span>
                <span>
                  去 <Link href="/affiliate" className="text-teal-700 font-medium underline">海外联盟评测</Link> 挑国内外同步有售的爆款，抓双端口碑，出 <strong>圣诞节 Top N 送礼推荐</strong>。
                </span>
              </li>
            </ol>
          </div>
          <div className="mt-5 pt-4 border-t border-gray-100 text-xs text-gray-500 flex items-center justify-between">
            <span>定时自动抓取</span>
            <span className="font-medium text-gray-800">
              {data?.settings.cron_enabled
                ? `已开启（每日 ${data.settings.cron_time}）`
                : "未开启（可在设置中打开）"}
            </span>
          </div>
        </div>
      </div>

      {/* By-Date Batch History Timeline */}
      <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold text-gray-900">
              📅 按期 / 按日期回看历史资料（每 2 天一波自动归档）
            </h2>
            <p className="text-xs text-gray-500 mt-0.5">
              切换任意日期，集中回看该批次抓到的爆款、修道冥想脚本、评测套装与沉淀知识
            </p>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {(archive?.dates || []).map((d) => (
              <button
                key={d}
                onClick={() => loadArchive(d)}
                className={`px-3 py-1 rounded-lg text-xs font-medium cursor-pointer ${
                  archive?.selectedDate === d
                    ? "bg-teal-700 text-white"
                    : "bg-gray-100 text-gray-700 hover:bg-gray-200"
                }`}
              >
                {d}
              </button>
            ))}
          </div>
        </div>

        {archive && (
          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
            <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-100 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-gray-800">
                <span>🔥 当期爆款 ({archive.trendsTotal} 条)</span>
                <Link href="/trends" className="text-teal-700 hover:underline font-normal">
                  全部
                </Link>
              </div>
              {archive.trends.length === 0 ? (
                <div className="text-xs text-gray-400">当日无抓取记录</div>
              ) : (
                <ul className="space-y-1.5 text-xs text-gray-700 max-h-44 overflow-y-auto">
                  {archive.trends.slice(0, 6).map((t) => (
                    <li key={t.id} className="truncate">
                      <span className="text-[10px] px-1.5 py-0.5 rounded bg-white border border-gray-200 mr-1">
                        {t.platform}
                      </span>
                      {t.title}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-100 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-gray-800">
                <span>✨ 修道冥想脚本 ({archive.posts.length})</span>
                <Link href="/meditation" className="text-teal-700 hover:underline font-normal">
                  打开
                </Link>
              </div>
              {archive.posts.length === 0 ? (
                <div className="text-xs text-gray-400">当日无新建/更新脚本</div>
              ) : (
                <ul className="space-y-1.5 text-xs text-gray-700 max-h-44 overflow-y-auto">
                  {archive.posts.map((p) => (
                    <li key={p.id} className="truncate">
                      • {p.title}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-100 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-gray-800">
                <span>🎥 评测视频&图文 ({archive.studios.length})</span>
                <Link href="/studio" className="text-teal-700 hover:underline font-normal">
                  打开
                </Link>
              </div>
              {archive.studios.length === 0 ? (
                <div className="text-xs text-gray-400">当日无新生成评测套装</div>
              ) : (
                <ul className="space-y-1.5 text-xs text-gray-700 max-h-44 overflow-y-auto">
                  {archive.studios.map((s) => (
                    <li key={s.id} className="truncate">
                      • {s.title}
                    </li>
                  ))}
                </ul>
              )}
            </div>

            <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-100 space-y-2">
              <div className="flex items-center justify-between text-xs font-semibold text-gray-800">
                <span>📚 本地知识沉淀 ({archive.knowledge.length})</span>
                <Link href="/knowledge" className="text-teal-700 hover:underline font-normal">
                  打开
                </Link>
              </div>
              {archive.knowledge.length === 0 ? (
                <div className="text-xs text-gray-400">当日无新增知识条目</div>
              ) : (
                <ul className="space-y-1.5 text-xs text-gray-700 max-h-44 overflow-y-auto">
                  {archive.knowledge.map((k) => (
                    <li key={k.id} className="truncate">
                      • {k.title}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Recent Monid Runs */}
      <div className="bg-white rounded-2xl border border-gray-200 p-5">
        <div className="flex items-center justify-between mb-4">
          <h2 className="font-semibold text-gray-900">最近 Monid 调用账单</h2>
          <Link href="/settings" className="text-xs text-teal-700 hover:underline">
            查看完整记录
          </Link>
        </div>
        {data?.recentRuns && data.recentRuns.length > 0 ? (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-gray-100 text-gray-400">
                  <th className="py-2 pr-4 font-medium">时间</th>
                  <th className="py-2 pr-4 font-medium">用途</th>
                  <th className="py-2 pr-4 font-medium">接口</th>
                  <th className="py-2 pr-4 font-medium">状态</th>
                  <th className="py-2 text-right font-medium">费用</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {data.recentRuns.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 pr-4 text-gray-500 whitespace-nowrap">
                      {r.created_at}
                    </td>
                    <td className="py-2 pr-4 text-gray-800">{r.purpose}</td>
                    <td className="py-2 pr-4 font-mono text-gray-500">
                      {r.provider} {r.endpoint}
                    </td>
                    <td className="py-2 pr-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                          r.status === "COMPLETED"
                            ? "bg-emerald-50 text-emerald-700"
                            : "bg-red-50 text-red-700"
                        }`}
                      >
                        {r.status}
                      </span>
                    </td>
                    <td className="py-2 text-right font-mono">
                      {r.cost_usd === 0 ? (
                        <span className="text-emerald-600 font-medium">免费 $0</span>
                      ) : (
                        `$${r.cost_usd.toFixed(5)}`
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <div className="text-sm text-gray-400 py-6 text-center">
            还没有调用记录，去「每日爆款雷达」跑一次免费抓取试试吧。
          </div>
        )}
      </div>
    </div>
  );
}
