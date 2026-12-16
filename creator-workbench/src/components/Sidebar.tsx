"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Flame,
  Sparkles,
  ShoppingBag,
  Video,
  BookOpen,
  Settings,
} from "lucide-react";

const NAV_ITEMS = [
  { href: "/", label: "总览台", icon: LayoutDashboard, sub: "余额 · 日报 · 快捷入口" },
  { href: "/trends", label: "每日爆款雷达", icon: Flame, sub: "修道 · 冥想 · Top5热评" },
  { href: "/meditation", label: "修道冥想运营", icon: Sparkles, sub: "多账号 · 双语脚本 · 排期" },
  { href: "/affiliate", label: "海外联盟选品", icon: ShoppingBag, sub: "按平台 · 口碑 · 节日" },
  { href: "/studio", label: "评测视频&图文", icon: Video, sub: "一键出长文 + 视频分镜" },
  { href: "/knowledge", label: "本地知识库", icon: BookOpen, sub: "SQLite + Markdown 沉淀" },
  { href: "/settings", label: "设置与账单", icon: Settings, sub: "预算熔断 · 定时任务" },
];

export function Sidebar() {
  const pathname = usePathname();
  if (pathname === "/login") return null;

  return (
    <aside className="w-56 shrink-0 bg-white border-r border-gray-200 min-h-screen flex flex-col">
      <div className="px-5 py-5 border-b border-gray-100">
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-teal-700 text-white flex items-center justify-center font-bold text-lg shadow-sm">
            道
          </div>
          <div>
            <h1 className="font-semibold text-gray-900 text-sm leading-tight">
              修道冥想 & 联盟工作台
            </h1>
            <p className="text-[11px] text-gray-500 mt-0.5">
              Powered by Monid · 本地优先
            </p>
          </div>
        </div>
      </div>

      <nav className="flex-1 p-3 space-y-1">
        {NAV_ITEMS.map((item) => {
          const active =
            item.href === "/"
              ? pathname === "/"
              : pathname.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              className={`flex items-start gap-3 px-3 py-2.5 rounded-xl transition-colors ${
                active
                  ? "bg-teal-50 text-teal-900 border border-teal-100"
                  : "text-gray-600 hover:bg-gray-50 hover:text-gray-900"
              }`}
            >
              <Icon
                className={`w-4 h-4 mt-0.5 shrink-0 ${
                  active ? "text-teal-700" : "text-gray-400"
                }`}
              />
              <div className="min-w-0">
                <div className="text-sm font-medium leading-tight">
                  {item.label}
                </div>
                <div className="text-[11px] text-gray-400 truncate mt-0.5">
                  {item.sub}
                </div>
              </div>
            </Link>
          );
        })}
      </nav>

      <div className="p-4 border-t border-gray-100 text-[11px] text-gray-500 space-y-1">
        <div className="flex items-center justify-between">
          <span>海外平台</span>
          <span className="text-gray-700 font-medium">TT/IG/TH/YT/X/Pin</span>
        </div>
        <div className="flex items-center justify-between">
          <span>国内平台</span>
          <span className="text-gray-700 font-medium">小红书/抖音/B站/视频号</span>
        </div>
      </div>
    </aside>
  );
}
