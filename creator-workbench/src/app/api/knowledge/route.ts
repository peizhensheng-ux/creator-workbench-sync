import { NextRequest, NextResponse } from "next/server";
import { getDb } from "@/lib/db";
import {
  deleteKnowledgeMarkdown,
  syncKnowledgeItemToMarkdown,
} from "@/lib/knowledge-sync";
import type { KnowledgeItem } from "@/lib/types";

export async function GET(req: NextRequest) {
  const db = getDb();
  const q = (req.nextUrl.searchParams.get("q") || "").trim();
  const category = req.nextUrl.searchParams.get("category") || "all";

  const clauses: string[] = [];
  const params: string[] = [];

  if (category && category !== "all") {
    clauses.push("category = ?");
    params.push(category);
  }
  if (q) {
    clauses.push("(title LIKE ? OR content LIKE ? OR tags LIKE ?)");
    const like = `%${q}%`;
    params.push(like, like, like);
  }

  const where = clauses.length > 0 ? `WHERE ${clauses.join(" AND ")}` : "";
  const items = db
    .prepare(`SELECT * FROM knowledge_items ${where} ORDER BY updated_at DESC, id DESC`)
    .all(...params);

  return NextResponse.json({ items });
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const db = getDb();

  if (body.action === "delete" && body.id) {
    const existing = db
      .prepare("SELECT * FROM knowledge_items WHERE id = ?")
      .get(Number(body.id)) as unknown as KnowledgeItem | undefined;
    if (existing) {
      deleteKnowledgeMarkdown(existing.file_path);
      db.prepare("DELETE FROM knowledge_items WHERE id = ?").run(existing.id);
    }
    return NextResponse.json({ ok: true });
  }

  if (body.action === "update" && body.id) {
    db.prepare(
      `UPDATE knowledge_items SET title = ?, category = ?, tags = ?, content = ?, updated_at = datetime('now') WHERE id = ?`
    ).run(
      body.title || "未命名知识条目",
      body.category || "taoism_material",
      body.tags || "",
      body.content || "",
      Number(body.id)
    );
    const updated = db
      .prepare("SELECT * FROM knowledge_items WHERE id = ?")
      .get(Number(body.id)) as unknown as KnowledgeItem;
    const relPath = syncKnowledgeItemToMarkdown(updated);
    db.prepare("UPDATE knowledge_items SET file_path = ? WHERE id = ?").run(
      relPath,
      updated.id
    );
    return NextResponse.json({ ok: true, file_path: relPath });
  }

  const res = db
    .prepare(
      `INSERT INTO knowledge_items (title, category, tags, source_type, source_url, content, file_path)
       VALUES (?, ?, ?, ?, ?, ?, '')`
    )
    .run(
      body.title || "未命名知识条目",
      body.category || "taoism_material",
      body.tags || "",
      body.source_type || "manual",
      body.source_url || "",
      body.content || ""
    );
  const id = Number(res.lastInsertRowid);
  const created = db
    .prepare("SELECT * FROM knowledge_items WHERE id = ?")
    .get(id) as unknown as KnowledgeItem;
  const relPath = syncKnowledgeItemToMarkdown(created);
  db.prepare("UPDATE knowledge_items SET file_path = ? WHERE id = ?").run(
    relPath,
    id
  );

  return NextResponse.json({ ok: true, id, file_path: relPath });
}
