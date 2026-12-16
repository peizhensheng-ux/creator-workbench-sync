import fs from "node:fs";
import path from "node:path";
import type { KnowledgeCategory, KnowledgeItem } from "./types";

const KNOWLEDGE_ROOT = path.join(process.cwd(), "knowledge");

const CATEGORY_DIR_MAP: Record<KnowledgeCategory, string> = {
  taoism_material: "修道素材",
  meditation_guide: "修道冥想",
  viral_hook: "爆款钩子",
  audience_pain: "观众痛点",
  product_insight: "产品口碑",
  holiday_template: "节日模板",
};

function slugify(title: string, id: number): string {
  const cleaned = title
    .trim()
    .replace(/[\/\\:*?"<>|]/g, "-")
    .replace(/\s+/g, "-")
    .slice(0, 48);
  return `${id}-${cleaned || "note"}.md`;
}

export function syncKnowledgeItemToMarkdown(item: KnowledgeItem): string {
  const dirName = CATEGORY_DIR_MAP[item.category] || "其他";
  const dirPath = path.join(KNOWLEDGE_ROOT, dirName);
  fs.mkdirSync(dirPath, { recursive: true });

  const fileName = slugify(item.title, item.id);
  const fullPath = path.join(dirPath, fileName);
  const relPath = path.relative(process.cwd(), fullPath);

  const md = [
    "---",
    `id: ${item.id}`,
    `title: ${JSON.stringify(item.title)}`,
    `category: ${item.category}`,
    `tags: ${JSON.stringify(item.tags)}`,
    `source_type: ${JSON.stringify(item.source_type)}`,
    `source_url: ${JSON.stringify(item.source_url)}`,
    `updated_at: ${JSON.stringify(item.updated_at)}`,
    "---",
    "",
    `# ${item.title}`,
    "",
    item.content,
    "",
  ].join("\n");

  fs.writeFileSync(fullPath, md, "utf8");
  return relPath;
}

export function deleteKnowledgeMarkdown(filePath: string) {
  if (!filePath) return;
  const fullPath = path.isAbsolute(filePath)
    ? filePath
    : path.join(process.cwd(), filePath);
  if (fs.existsSync(fullPath)) {
    try {
      fs.unlinkSync(fullPath);
    } catch {
      // ignore fs cleanup error
    }
  }
}
