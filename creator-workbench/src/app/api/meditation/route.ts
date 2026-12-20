import { NextRequest, NextResponse } from "next/server";
import fs from "fs";
import path from "path";
import { getDb } from "@/lib/db";
import { generateWithAi } from "@/lib/monid";
import type { KnowledgeItem } from "@/lib/types";

const MEDITATION_INBOX_DIR =
  process.env.MEDITATION_INBOX_DIR || "/Users/sean/自动化自媒体运营/inbox";

function exportToMeditationInbox(body: Record<string, unknown>): string | null {
  try {
    fs.mkdirSync(MEDITATION_INBOX_DIR, { recursive: true });
    const rawTitle = String(body.title || "untitled_meditation_topic").trim();
    const safeTitle = rawTitle
      .replace(/[\\/:*?"<>|\r\n]+/g, "_")
      .replace(/\s+/g, "_")
      .slice(0, 48);
    const dateStr = new Date().toISOString().slice(0, 10);
    const suffix = String(Date.now()).slice(-4);
    const filename = `radar_${dateStr}_${safeTitle || "topic"}_${suffix}.txt`;
    const filePath = path.join(MEDITATION_INBOX_DIR, filename);

    const lines = [
      `Topic / Title: ${rawTitle}`,
      `Market: ${String(body.market || "overseas")} | Language: ${String(body.language || "en")}`,
      `Imported From: Creator Workbench Trend Radar (${dateStr})`,
      "",
      "--- Source Reference & Notes ---",
      String(body.reference_notes || ""),
    ];
    if (body.hook) {
      lines.push("", "--- Opening Hook ---", String(body.hook));
    }
    if (body.body) {
      lines.push("", "--- Draft / Body ---", String(body.body));
    }

    fs.writeFileSync(filePath, lines.join("\n"), "utf-8");
    return filename;
  } catch {
    return null;
  }
}

export async function GET() {
  const db = getDb();
  const accounts = db.prepare("SELECT * FROM accounts ORDER BY market ASC, id ASC").all();
  const posts = db
    .prepare("SELECT * FROM content_posts ORDER BY updated_at DESC, id DESC")
    .all();
  return NextResponse.json({ accounts, posts });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const db = getDb();

  if (body.action === "create_account") {
    const res = db
      .prepare(
        `INSERT INTO accounts (name, handle, market, platform, language, niche, cta_template, followers)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        body.name || "新账号",
        body.handle || "",
        body.market || "domestic",
        body.platform || "xiaohongshu",
        body.language || (body.market === "overseas" ? "en" : "zh"),
        body.niche || "",
        body.cta_template || "",
        Number(body.followers || 0)
      );
    return NextResponse.json({ ok: true, id: Number(res.lastInsertRowid) });
  }

  if (body.action === "delete_account" && body.id) {
    db.prepare("DELETE FROM accounts WHERE id = ?").run(Number(body.id));
    return NextResponse.json({ ok: true });
  }

  if (body.action === "create_post") {
    const res = db
      .prepare(
        `INSERT INTO content_posts
         (title, market, language, format, status, target_platforms, account_ids, source_trend_id, reference_notes, hook, body, cta, tags, scheduled_date)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .run(
        body.title || "未命名选题",
        body.market || "domestic",
        body.language || (body.market === "overseas" ? "en" : "zh"),
        body.format || "video",
        body.status || "idea",
        JSON.stringify(body.target_platforms || []),
        JSON.stringify(body.account_ids || []),
        body.source_trend_id ? Number(body.source_trend_id) : null,
        body.reference_notes || "",
        body.hook || "",
        body.body || "",
        body.cta || "",
        body.tags || "",
        body.scheduled_date || ""
      );
    const inboxFile = exportToMeditationInbox(body);
    return NextResponse.json({ ok: true, id: Number(res.lastInsertRowid), inboxFile });
  }

  if (body.action === "update_post" && body.id) {
    db.prepare(
      `UPDATE content_posts SET
        title = ?, market = ?, language = ?, format = ?, status = ?,
        target_platforms = ?, reference_notes = ?, hook = ?, body = ?, cta = ?,
        tags = ?, scheduled_date = ?, published_url = ?, updated_at = datetime('now')
       WHERE id = ?`
    ).run(
      body.title || "",
      body.market || "domestic",
      body.language || "zh",
      body.format || "video",
      body.status || "idea",
      typeof body.target_platforms === "string"
        ? body.target_platforms
        : JSON.stringify(body.target_platforms || []),
      body.reference_notes || "",
      body.hook || "",
      body.body || "",
      body.cta || "",
      body.tags || "",
      body.scheduled_date || "",
      body.published_url || "",
      Number(body.id)
    );
    return NextResponse.json({ ok: true });
  }

  if (body.action === "delete_post" && body.id) {
    db.prepare("DELETE FROM content_posts WHERE id = ?").run(Number(body.id));
    return NextResponse.json({ ok: true });
  }

  if (body.action === "ai_draft") {
    const kbIds: number[] = Array.isArray(body.knowledgeIds) ? body.knowledgeIds : [];
    let kbContext = "";
    if (kbIds.length > 0) {
      const placeholders = kbIds.map(() => "?").join(",");
      const kbRows = db
        .prepare(`SELECT title, content FROM knowledge_items WHERE id IN (${placeholders})`)
        .all(...kbIds) as unknown as KnowledgeItem[];
      kbContext = kbRows
        .map((k) => `【知识库参考：${k.title}】\n${k.content}`)
        .join("\n\n");
    }

    const isOverseas = body.market === "overseas" || body.language === "en";
    const modeDesc =
      body.mode === "bilingual"
        ? isOverseas
          ? "把下面的内容改写成适合欧美受众的英文「修道冥想（Taoist Meditation）」本土化脚本"
          : "把下面的内容改写成适合国内小红书/抖音/B站的中文「修道 / 道家静心」本土化脚本"
        : isOverseas
        ? "创作一篇面向 TikTok / YouTube Shorts / Instagram / Threads 的英文「修道冥想（Taoist Meditation）」内容"
        : "创作一篇面向小红书 / 抖音 / B站的中文「修道 / 道家静心」内容";

    const prompt = [
      `你是资深自媒体内容主编。任务：${modeDesc}，形式为 ${body.format === "carousel" ? "图文笔记（封面+分页）" : "短视频口播脚本"}。`,
      "请严格按下面 4 段输出，便于直接填入编辑器：",
      "【HOOK】前 3 秒抓人开头",
      "【BODY】正文（分点清晰，真实可跟练/有启发）",
      "【CTA】引导观众来学习冥想/进群/领音频的结尾行动指令",
      "【TAGS】5-8 个精准标签",
      "",
      `主题：${body.title || ""}`,
      `参考爆款/笔记：${body.reference_notes || ""}`,
      body.hook ? `已有开头：${body.hook}` : "",
      body.body ? `已有正文：${body.body}` : "",
      kbContext ? `\n可引用的本地知识库素材：\n${kbContext}` : "",
    ]
      .filter(Boolean)
      .join("\n");

    const aiRes = await generateWithAi(prompt, `AI 生成修道冥想内容: ${String(body.title || "").slice(0, 24)}`);
    return NextResponse.json(aiRes);
  }

  return NextResponse.json({ error: "Unknown action" }, { status: 400 });
}
