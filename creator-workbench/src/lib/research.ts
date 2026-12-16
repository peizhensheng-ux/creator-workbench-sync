import { runMonidEndpoint } from "./monid";

export interface ResearchSourceItem {
  source: "web" | "x" | "reddit";
  title: string;
  url: string;
  snippet: string;
  author?: string;
}

export interface LiveResearchResult {
  items: ResearchSourceItem[];
  totalCostUsd: number;
  summaryText: string;
  errors: string[];
}

export async function runLiveComparisonResearch(params: {
  topic: string;
  productNames: string[];
}): Promise<LiveResearchResult> {
  const queryBase =
    params.topic.trim() || params.productNames.slice(0, 3).join(" vs ");
  const webQuery = `${queryBase} price specs review pros cons 2026`.trim();
  const socialQuery = params.productNames.slice(0, 2).join(" OR ") || queryBase;

  const [webRes, xRes, redditRes] = await Promise.all([
    runMonidEndpoint<{
      results?: Array<{
        title?: string;
        link?: string;
        url?: string;
        snippet?: string;
        content?: string;
      }>;
    }>({
      provider: "search1api",
      endpoint: "/promo/search",
      purpose: `Web实时调研: ${queryBase.slice(0, 36)}`,
      estimatedCostUsd: 0.0005,
      body: {
        query: webQuery,
        max_results: 8,
        crawl_results: 0,
      },
      waitSeconds: 30,
    }),
    runMonidEndpoint<{
      tweets?: Array<{
        text?: string;
        full_text?: string;
        url?: string;
        author?: { userName?: string; name?: string };
      }>;
      results?: Array<Record<string, unknown>>;
    }>({
      provider: "sft",
      endpoint: "/free/x/search",
      purpose: `X实时讨论(免费): ${socialQuery.slice(0, 36)}`,
      estimatedCostUsd: 0,
      body: {
        query: socialQuery,
        limit: 8,
      },
      waitSeconds: 30,
    }),
    runMonidEndpoint<{
      posts?: Array<{
        title?: string;
        selftext?: string;
        url?: string;
        permalink?: string;
        author?: string;
      }>;
      results?: Array<Record<string, unknown>>;
    }>({
      provider: "sft",
      endpoint: "/free/reddit/search",
      purpose: `Reddit近30天吐槽(免费): ${socialQuery.slice(0, 36)}`,
      estimatedCostUsd: 0,
      body: {
        query: socialQuery,
        limit: 8,
        postedWithin: "this-month",
      },
      waitSeconds: 30,
    }),
  ]);

  const items: ResearchSourceItem[] = [];
  const errors: string[] = [];
  let totalCostUsd = 0;

  if (webRes.ok && webRes.data) {
    totalCostUsd += webRes.costUsd || 0.0005;
    const raw = Array.isArray(webRes.data)
      ? webRes.data
      : webRes.data.results || [];
    for (const r of raw.slice(0, 8)) {
      const title = String(r.title || "").trim();
      const url = String(r.link || r.url || "").trim();
      const snippet = String(r.snippet || r.content || "").trim();
      if (title || snippet) {
        items.push({ source: "web", title, url, snippet: snippet.slice(0, 320) });
      }
    }
  } else if (webRes.error) {
    errors.push(`Web Search: ${webRes.error}`);
  }

  if (xRes.ok && xRes.data) {
    const raw = Array.isArray(xRes.data)
      ? xRes.data
      : xRes.data.tweets || xRes.data.results || [];
    for (const r of raw.slice(0, 8)) {
      const rec = r as Record<string, unknown>;
      const text = String(rec.text || rec.full_text || rec.content || "").trim();
      const url = String(rec.url || "").trim();
      const authorObj = rec.author as Record<string, unknown> | undefined;
      const author = String(
        authorObj?.userName || authorObj?.name || rec.username || ""
      );
      if (text) {
        items.push({
          source: "x",
          title: text.slice(0, 90),
          url,
          snippet: text.slice(0, 320),
          author,
        });
      }
    }
  } else if (xRes.error) {
    errors.push(`X Search: ${xRes.error}`);
  }

  if (redditRes.ok && redditRes.data) {
    const raw = Array.isArray(redditRes.data)
      ? redditRes.data
      : redditRes.data.posts || redditRes.data.results || [];
    for (const r of raw.slice(0, 8)) {
      const rec = r as Record<string, unknown>;
      const title = String(rec.title || "").trim();
      const selftext = String(rec.selftext || rec.snippet || "").trim();
      const rawUrl = String(rec.url || rec.permalink || "").trim();
      const url = rawUrl.startsWith("/") ? `https://reddit.com${rawUrl}` : rawUrl;
      if (title || selftext) {
        items.push({
          source: "reddit",
          title: title || selftext.slice(0, 90),
          url,
          snippet: selftext.slice(0, 320),
          author: String(rec.author || ""),
        });
      }
    }
  } else if (redditRes.error) {
    errors.push(`Reddit Search: ${redditRes.error}`);
  }

  const lines: string[] = [];
  for (const it of items) {
    const tag = it.source === "web" ? "[Web]" : it.source === "x" ? "[X]" : "[Reddit]";
    lines.push(
      `${tag} ${it.title}${it.author ? ` (@${it.author})` : ""}\n  链接: ${it.url || "无"}\n  摘要: ${it.snippet}`
    );
  }

  return {
    items,
    totalCostUsd,
    summaryText: lines.join("\n"),
    errors,
  };
}
