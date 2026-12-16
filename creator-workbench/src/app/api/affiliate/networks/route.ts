import { NextRequest, NextResponse } from "next/server";
import { getSettings, updateSettings } from "@/lib/settings";

function maskSecret(val: string): string {
  if (!val) return "";
  if (val.length <= 8) return "****";
  return `${val.slice(0, 4)}****${val.slice(-4)}`;
}

export async function GET() {
  const s = getSettings();
  return NextResponse.json({
    ok: true,
    impact: {
      configured: Boolean(s.impact_account_sid && s.impact_auth_token),
      accountSid: s.impact_account_sid,
      authTokenMasked: maskSecret(s.impact_auth_token),
    },
    partnerboost: {
      configured: Boolean(s.partnerboost_token),
      tokenMasked: maskSecret(s.partnerboost_token),
    },
  });
}

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => ({}));
  const action = String(body.action || "");

  if (action === "save_keys") {
    const patch: Record<string, string> = {};
    if (typeof body.impact_account_sid === "string") {
      patch.impact_account_sid = body.impact_account_sid.trim();
    }
    if (
      typeof body.impact_auth_token === "string" &&
      body.impact_auth_token.trim() &&
      !body.impact_auth_token.includes("****")
    ) {
      patch.impact_auth_token = body.impact_auth_token.trim();
    }
    if (
      typeof body.partnerboost_token === "string" &&
      body.partnerboost_token.trim() &&
      !body.partnerboost_token.includes("****")
    ) {
      patch.partnerboost_token = body.partnerboost_token.trim();
    }
    updateSettings(patch);
    const s = getSettings();
    return NextResponse.json({
      ok: true,
      impactConfigured: Boolean(s.impact_account_sid && s.impact_auth_token),
      partnerboostConfigured: Boolean(s.partnerboost_token),
    });
  }

  if (action === "sync_impact") {
    const s = getSettings();
    const sid = String(body.impact_account_sid || s.impact_account_sid || "").trim();
    const token =
      typeof body.impact_auth_token === "string" &&
      body.impact_auth_token.trim() &&
      !body.impact_auth_token.includes("****")
        ? body.impact_auth_token.trim()
        : s.impact_auth_token;

    if (!sid || !token) {
      return NextResponse.json(
        { ok: false, error: "请先填写 Impact Account SID 和 Auth Token" },
        { status: 400 }
      );
    }

    try {
      const auth = Buffer.from(`${sid}:${token}`).toString("base64");
      const resp = await fetch(
        `https://api.impact.com/Mediapartners/${encodeURIComponent(sid)}/Campaigns?PageSize=50`,
        {
          headers: {
            Authorization: `Basic ${auth}`,
            Accept: "application/json",
          },
          signal: AbortSignal.timeout(15000),
        }
      );
      const text = await resp.text();
      if (!resp.ok) {
        return NextResponse.json(
          { ok: false, error: `Impact API 返回 ${resp.status}: ${text.slice(0, 200)}` },
          { status: resp.status }
        );
      }
      const data = JSON.parse(text);
      const list = Array.isArray(data.Campaigns) ? data.Campaigns : [];
      const campaigns = list.map((c: Record<string, unknown>) => ({
        id: String(c.CampaignId || ""),
        name: String(c.CampaignName || ""),
        status: String(c.InsertionOrderStatus || c.ContractStatus || "Unknown"),
        url: String(c.CampaignUrl || ""),
        trackingLink: String(c.TrackingLink || ""),
      }));
      return NextResponse.json({ ok: true, count: campaigns.length, campaigns });
    } catch (err) {
      return NextResponse.json(
        { ok: false, error: err instanceof Error ? err.message : String(err) },
        { status: 500 }
      );
    }
  }

  if (action === "sync_partnerboost") {
    const s = getSettings();
    const token =
      typeof body.partnerboost_token === "string" &&
      body.partnerboost_token.trim() &&
      !body.partnerboost_token.includes("****")
        ? body.partnerboost_token.trim()
        : s.partnerboost_token;

    if (!token) {
      return NextResponse.json(
        { ok: false, error: "请先填写 PartnerBoost 渠道 Token" },
        { status: 400 }
      );
    }

    try {
      const resp = await fetch(
        "https://app.partnerboost.com/api.php?mod=medium&op=monetization_api",
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            token,
            brand_type: "DTC",
            relationship: "Joined",
          }),
          signal: AbortSignal.timeout(15000),
        }
      );
      const data = await resp.json();
      if (data?.status?.code !== 0) {
        return NextResponse.json(
          {
            ok: false,
            error: `PartnerBoost 返回 (${data?.status?.code ?? "?"}): ${data?.status?.msg || "未知错误"}`,
          },
          { status: 400 }
        );
      }
      const rawList = Array.isArray(data?.data?.list)
        ? data.data.list
        : Array.isArray(data?.data)
        ? data.data
        : [];
      const brands = rawList.map((b: Record<string, unknown>) => ({
        id: String(b.brand_id || b.id || ""),
        name: String(b.brand_name || b.name || ""),
        commission: String(b.commission || b.commission_rate || ""),
        url: String(b.tracking_link || b.url || ""),
        status: String(b.status || "Joined"),
      }));
      return NextResponse.json({ ok: true, count: brands.length, brands });
    } catch (err) {
      return NextResponse.json(
        { ok: false, error: err instanceof Error ? err.message : String(err) },
        { status: 500 }
      );
    }
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
