"use client";

import { useEffect, useState } from "react";
import { Settings, Save, ShieldCheck, Clock } from "lucide-react";
import type { AppSettings, MonidRunLog } from "@/lib/types";

export default function SettingsPage() {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [todaySpend, setTodaySpend] = useState(0);
  const [balanceUsd, setBalanceUsd] = useState<number | null>(null);
  const [runs, setRuns] = useState<MonidRunLog[]>([]);
  const [toast, setToast] = useState("");

  async function loadAll() {
    const res = await fetch("/api/settings");
    const json = await res.json();
    setSettings(json.settings);
    setTodaySpend(json.todaySpend || 0);
    setBalanceUsd(json.balance?.balanceUsd ?? null);
    setRuns(json.runs || []);
  }

  useEffect(() => {
    void loadAll();
  }, []);

  async function handleSave() {
    if (!settings) return;
    await fetch("/api/settings", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(settings),
    });
    setToast("设置已保存，定时任务已刷新");
    setTimeout(() => setToast(""), 4000);
    await loadAll();
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 flex items-center gap-2">
            <Settings className="w-6 h-6 text-gray-700" />
            设置、预算熔断与 Monid 账单
          </h1>
          <p className="text-sm text-gray-500 mt-1">
            当前钱包余额：{balanceUsd !== null ? `$${balanceUsd.toFixed(2)} USD` : "读取中..."} · 今日已花费：${todaySpend.toFixed(4)} USD
          </p>
        </div>
        <div className="flex items-center gap-2">
          {toast && (
            <span className="px-3 py-1.5 rounded-lg bg-teal-700 text-white text-xs font-medium">
              {toast}
            </span>
          )}
          <button
            onClick={handleSave}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-teal-700 text-white text-xs font-medium hover:bg-teal-800 cursor-pointer"
          >
            <Save className="w-4 h-4" /> 保存配置
          </button>
        </div>
      </div>

      {settings && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-4">
            <h2 className="font-semibold text-sm text-gray-900 flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-teal-600" />
              成本保护 & 定时自动抓取
            </h2>

            <div>
              <label className="block text-xs font-medium text-gray-600 mb-1">
                每日 Monid 费用上限（USD，超限自动拦截付费调用）
              </label>
              <input
                type="number"
                step="0.1"
                value={settings.daily_budget_usd}
                onChange={(e) =>
                  setSettings({
                    ...settings,
                    daily_budget_usd: Number(e.target.value),
                  })
                }
                className="w-full px-3 py-2 rounded-lg border border-gray-200 text-sm"
              />
            </div>

            <div className="pt-2 border-t border-gray-100 space-y-3">
              <label className="flex items-center gap-2 text-sm text-gray-800 cursor-pointer">
                <input
                  type="checkbox"
                  checked={settings.cron_enabled}
                  onChange={(e) =>
                    setSettings({ ...settings, cron_enabled: e.target.checked })
                  }
                  className="accent-teal-700"
                />
                <Clock className="w-4 h-4 text-gray-500" />
                开启每日定时自动抓取监控池
              </label>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs text-gray-500 mb-1">
                    采集频率
                  </label>
                  <select
                    value={settings.cron_interval_days || 2}
                    onChange={(e) =>
                      setSettings({
                        ...settings,
                        cron_interval_days: Number(e.target.value),
                      })
                    }
                    className="w-full px-2.5 py-1.5 rounded-lg border border-gray-200 text-xs"
                  >
                    <option value={1}>每 1 天（仅免费推荐）</option>
                    <option value={2}>每 2 天（推荐·最均衡）</option>
                    <option value={3}>每 3 天（含付费最省钱）</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-gray-500 mb-1">
                    执行时间
                  </label>
                  <input
                    type="time"
                    value={settings.cron_time}
                    onChange={(e) =>
                      setSettings({ ...settings, cron_time: e.target.value })
                    }
                    className="w-full px-3 py-1.5 rounded-lg border border-gray-200 text-xs"
                  />
                </div>
                <div className="flex items-end">
                  <label className="flex items-center gap-2 text-xs text-gray-700 pb-2 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={settings.include_paid_in_cron}
                      onChange={(e) =>
                        setSettings({
                          ...settings,
                          include_paid_in_cron: e.target.checked,
                        })
                      }
                      className="accent-teal-700"
                    />
                    包含付费平台
                  </label>
                </div>
              </div>
            </div>
          </div>

          <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-4">
            <h2 className="font-semibold text-sm text-gray-900">
              AI 生成模型配置（默认免配）
            </h2>
            <p className="text-xs text-gray-500">
              留空时自动使用 <strong>Monid 内置 Gemini（约 $0.001/次）</strong>；如果你想改用自己的 OpenAI / DeepSeek / 中转接口，填在下方即可：
            </p>
            <input
              value={settings.custom_llm_base_url}
              onChange={(e) =>
                setSettings({ ...settings, custom_llm_base_url: e.target.value })
              }
              placeholder="Base URL（可选，如 https://api.deepseek.com/v1）"
              className="w-full px-3 py-2 rounded-lg border border-gray-200 text-xs"
            />
            <input
              type="password"
              value={settings.custom_llm_api_key}
              onChange={(e) =>
                setSettings({ ...settings, custom_llm_api_key: e.target.value })
              }
              placeholder="API Key（可选）"
              className="w-full px-3 py-2 rounded-lg border border-gray-200 text-xs"
            />
            <input
              value={settings.custom_llm_model}
              onChange={(e) =>
                setSettings({ ...settings, custom_llm_model: e.target.value })
              }
              placeholder="模型名（可选，如 deepseek-chat / gpt-4o-mini）"
              className="w-full px-3 py-2 rounded-lg border border-gray-200 text-xs"
            />
          </div>
        </div>
      )}

      {/* Site One-Click Sync Settings */}
      {settings && (
        <div className="bg-white rounded-2xl border border-gray-200 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="font-semibold text-sm text-gray-900">
                🚀 独立站一键同步配置（供「评测视频&图文」一键推送使用）
              </h2>
              <p className="text-xs text-gray-500 mt-0.5">
                配好一次后，在 `/studio` 点「一键同步到独立站」即可直接推草稿或写入本地站目录
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {(
                [
                  { k: "wordpress", label: "WordPress 独立站" },
                  { k: "local_dir", label: "本地代码站目录 (.md)" },
                  { k: "webhook", label: "通用 Webhook" },
                ] as const
              ).map((m) => (
                <button
                  key={m.k}
                  onClick={() => setSettings({ ...settings, site_sync_mode: m.k })}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer ${
                    settings.site_sync_mode === m.k
                      ? "bg-teal-700 text-white"
                      : "bg-gray-100 text-gray-600 hover:bg-gray-200"
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {settings.site_sync_mode === "wordpress" && (
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <input
                value={settings.wp_site_url}
                onChange={(e) => setSettings({ ...settings, wp_site_url: e.target.value })}
                placeholder="站点地址（如 https://yourdomain.com）"
                className="px-3 py-2 rounded-lg border border-gray-200 text-xs"
              />
              <input
                value={settings.wp_username}
                onChange={(e) => setSettings({ ...settings, wp_username: e.target.value })}
                placeholder="WordPress 管理员用户名"
                className="px-3 py-2 rounded-lg border border-gray-200 text-xs"
              />
              <input
                type="password"
                value={settings.wp_app_password}
                onChange={(e) => setSettings({ ...settings, wp_app_password: e.target.value })}
                placeholder="Application Password（后台 用户→个人资料 生成）"
                className="px-3 py-2 rounded-lg border border-gray-200 text-xs"
              />
            </div>
          )}

          {settings.site_sync_mode === "local_dir" && (
            <input
              value={settings.local_posts_dir}
              onChange={(e) => setSettings({ ...settings, local_posts_dir: e.target.value })}
              placeholder="本地独立站文章目录绝对路径（如 /Users/sean/my-review-site/content/posts）"
              className="w-full px-3 py-2 rounded-lg border border-gray-200 text-xs font-mono"
            />
          )}

          {settings.site_sync_mode === "webhook" && (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <input
                value={settings.webhook_url}
                onChange={(e) => setSettings({ ...settings, webhook_url: e.target.value })}
                placeholder="Webhook POST 地址（兼容 Ghost / Shopify / n8n / 自定义 API）"
                className="px-3 py-2 rounded-lg border border-gray-200 text-xs"
              />
              <input
                type="password"
                value={settings.webhook_secret}
                onChange={(e) => setSettings({ ...settings, webhook_secret: e.target.value })}
                placeholder="Bearer Token / Secret（可选）"
                className="px-3 py-2 rounded-lg border border-gray-200 text-xs"
              />
            </div>
          )}
        </div>
      )}

      {/* Full Monid Run Ledger */}
      <div className="bg-white rounded-2xl border border-gray-200 p-5">
        <h2 className="font-semibold text-sm text-gray-900 mb-3">
          完整 Monid 调用账单（最近 50 条）
        </h2>
        {runs.length === 0 ? (
          <div className="text-xs text-gray-400 py-6 text-center">暂无调用记录</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs text-left">
              <thead>
                <tr className="border-b border-gray-100 text-gray-400">
                  <th className="py-2 pr-3">时间</th>
                  <th className="py-2 pr-3">用途</th>
                  <th className="py-2 pr-3">Provider / Endpoint</th>
                  <th className="py-2 pr-3">耗时</th>
                  <th className="py-2 pr-3">状态</th>
                  <th className="py-2 text-right">费用</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {runs.map((r) => (
                  <tr key={r.id}>
                    <td className="py-2 pr-3 text-gray-500 whitespace-nowrap">{r.created_at}</td>
                    <td className="py-2 pr-3 text-gray-800">{r.purpose}</td>
                    <td className="py-2 pr-3 font-mono text-gray-500">
                      {r.provider} {r.endpoint}
                    </td>
                    <td className="py-2 pr-3 text-gray-500">
                      {(r.duration_ms / 1000).toFixed(1)}s
                    </td>
                    <td className="py-2 pr-3">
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
                      {r.cost_usd === 0 ? "免费 $0" : `$${r.cost_usd.toFixed(5)}`}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
