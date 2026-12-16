import fs from "node:fs";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import { syncKnowledgeItemToMarkdown } from "./knowledge-sync";
import type { KnowledgeItem } from "./types";

const DATA_DIR = path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "workbench.db");

declare global {
  // eslint-disable-next-line no-var
  var __workbenchDb: DatabaseSync | undefined;
}

function initSchema(db: DatabaseSync) {
  db.exec(`
    PRAGMA journal_mode = WAL;
    PRAGMA foreign_keys = ON;

    CREATE TABLE IF NOT EXISTS settings (
      key TEXT PRIMARY KEY,
      value TEXT NOT NULL
    );

    CREATE TABLE IF NOT EXISTS watchlist (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      market TEXT NOT NULL,
      platform TEXT NOT NULL,
      type TEXT NOT NULL,
      track TEXT NOT NULL,
      value TEXT NOT NULL,
      label TEXT NOT NULL DEFAULT '',
      enabled INTEGER NOT NULL DEFAULT 1,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS trends (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      external_id TEXT NOT NULL,
      market TEXT NOT NULL,
      platform TEXT NOT NULL,
      track TEXT NOT NULL,
      keyword TEXT NOT NULL DEFAULT '',
      title TEXT NOT NULL,
      author TEXT NOT NULL DEFAULT '',
      url TEXT NOT NULL DEFAULT '',
      views INTEGER NOT NULL DEFAULT 0,
      likes INTEGER NOT NULL DEFAULT 0,
      comments_count INTEGER NOT NULL DEFAULT 0,
      is_outlier INTEGER NOT NULL DEFAULT 0,
      summary TEXT NOT NULL DEFAULT '',
      opening_hook TEXT NOT NULL DEFAULT '',
      raw_json TEXT NOT NULL DEFAULT '{}',
      fetched_at TEXT NOT NULL DEFAULT (datetime('now')),
      UNIQUE(platform, external_id)
    );

    CREATE TABLE IF NOT EXISTS comment_insights (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      trend_id INTEGER,
      product_id INTEGER,
      source_platform TEXT NOT NULL,
      source_title TEXT NOT NULL DEFAULT '',
      category TEXT NOT NULL,
      quote TEXT NOT NULL,
      likes INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS accounts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      handle TEXT NOT NULL,
      market TEXT NOT NULL,
      platform TEXT NOT NULL,
      language TEXT NOT NULL DEFAULT 'zh',
      niche TEXT NOT NULL DEFAULT '',
      cta_template TEXT NOT NULL DEFAULT '',
      followers INTEGER NOT NULL DEFAULT 0,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS content_posts (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      market TEXT NOT NULL,
      language TEXT NOT NULL DEFAULT 'zh',
      format TEXT NOT NULL DEFAULT 'video',
      status TEXT NOT NULL DEFAULT 'idea',
      target_platforms TEXT NOT NULL DEFAULT '[]',
      account_ids TEXT NOT NULL DEFAULT '[]',
      source_trend_id INTEGER,
      reference_notes TEXT NOT NULL DEFAULT '',
      hook TEXT NOT NULL DEFAULT '',
      body TEXT NOT NULL DEFAULT '',
      cta TEXT NOT NULL DEFAULT '',
      tags TEXT NOT NULL DEFAULT '',
      scheduled_date TEXT NOT NULL DEFAULT '',
      published_url TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS affiliate_products (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name_cn TEXT NOT NULL,
      name_en TEXT NOT NULL,
      category TEXT NOT NULL,
      brand TEXT NOT NULL DEFAULT '',
      asin TEXT NOT NULL DEFAULT '',
      price_usd REAL NOT NULL DEFAULT 0,
      affiliate_network TEXT NOT NULL DEFAULT 'Amazon Associates',
      commission_rate TEXT NOT NULL DEFAULT '4%',
      affiliate_url TEXT NOT NULL DEFAULT '',
      holiday_tags TEXT NOT NULL DEFAULT '[]',
      rating REAL NOT NULL DEFAULT 0,
      priority TEXT NOT NULL DEFAULT 'medium',
      domestic_feedback TEXT NOT NULL DEFAULT '[]',
      overseas_feedback TEXT NOT NULL DEFAULT '[]',
      verified_pros TEXT NOT NULL DEFAULT '[]',
      hidden_cons TEXT NOT NULL DEFAULT '[]',
      best_for TEXT NOT NULL DEFAULT '',
      avoid_for TEXT NOT NULL DEFAULT '',
      review_draft TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS holiday_campaigns (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      slug TEXT NOT NULL UNIQUE,
      name TEXT NOT NULL,
      date_label TEXT NOT NULL,
      target_category TEXT NOT NULL DEFAULT 'tech_gadget',
      audience TEXT NOT NULL DEFAULT '',
      product_ids TEXT NOT NULL DEFAULT '[]',
      generated_guide TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS knowledge_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      category TEXT NOT NULL,
      tags TEXT NOT NULL DEFAULT '',
      source_type TEXT NOT NULL DEFAULT 'manual',
      source_url TEXT NOT NULL DEFAULT '',
      content TEXT NOT NULL,
      file_path TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS monid_runs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      run_id TEXT NOT NULL DEFAULT '',
      provider TEXT NOT NULL,
      endpoint TEXT NOT NULL,
      purpose TEXT NOT NULL DEFAULT '',
      status TEXT NOT NULL,
      cost_usd REAL NOT NULL DEFAULT 0,
      is_free INTEGER NOT NULL DEFAULT 0,
      duration_ms INTEGER NOT NULL DEFAULT 0,
      error_message TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS review_studios (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      title TEXT NOT NULL,
      mode TEXT NOT NULL DEFAULT 'single',
      language TEXT NOT NULL DEFAULT 'en',
      video_format TEXT NOT NULL DEFAULT 'both',
      occasion TEXT NOT NULL DEFAULT '',
      product_ids TEXT NOT NULL DEFAULT '[]',
      article_md TEXT NOT NULL DEFAULT '',
      video_script TEXT NOT NULL DEFAULT '',
      social_snippets TEXT NOT NULL DEFAULT '',
      created_at TEXT NOT NULL DEFAULT (datetime('now')),
      updated_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS daily_briefs (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      brief_date TEXT NOT NULL,
      content TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );
  `);

  const prodCols = (
    db
      .prepare("PRAGMA table_info(affiliate_products)")
      .all() as Array<{ name: string }>
  ).map((c) => c.name);
  if (!prodCols.includes("image_url")) {
    db.exec(
      "ALTER TABLE affiliate_products ADD COLUMN image_url TEXT NOT NULL DEFAULT ''"
    );
  }
}

function seedIfEmpty(db: DatabaseSync) {
  // Default settings
  const defaultSettings: Record<string, string> = {
    daily_budget_usd: "0.50",
    cron_enabled: "false",
    cron_time: "08:30",
    include_paid_in_cron: "false",
    custom_llm_base_url: "",
    custom_llm_api_key: "",
    custom_llm_model: "",
  };
  const insertSetting = db.prepare(
    "INSERT OR IGNORE INTO settings (key, value) VALUES (?, ?)"
  );
  for (const [k, v] of Object.entries(defaultSettings)) {
    insertSetting.run(k, v);
  }

  const watchlistCount = (
    db.prepare("SELECT COUNT(*) as c FROM watchlist").get() as { c: number }
  ).c;
  if (watchlistCount === 0) {
    const insertWatch = db.prepare(
      "INSERT INTO watchlist (market, platform, type, track, value, label, enabled) VALUES (?, ?, ?, ?, ?, ?, ?)"
    );
    const seedWatchlist: Array<[string, string, string, string, string, string, number]> = [
      // 国内：修道（小红书 / 抖音 / B站）
      ["domestic", "xiaohongshu", "keyword", "taoism_cn", "修道 打坐", "小红书·修道打坐", 1],
      ["domestic", "xiaohongshu", "keyword", "taoism_cn", "道家养生 静心", "小红书·道家养生", 1],
      ["domestic", "douyin", "keyword", "taoism_cn", "修道 道德经", "抖音·修道道德经", 1],
      ["domestic", "bilibili", "account", "taoism_cn", "178360345", "B站·对标修道UP(可替换UID)", 0],

      // 海外：修道冥想（YouTube / TikTok / Reddit / Instagram / Threads / X）
      ["overseas", "youtube", "keyword", "taoist_meditation_en", "Taoist meditation", "YouTube·Taoist Meditation (免费)", 1],
      ["overseas", "tiktok", "keyword", "taoist_meditation_en", "Taoist meditation stillness", "TikTok·Taoist Meditation (免费)", 1],
      ["overseas", "reddit", "subreddit", "taoist_meditation_en", "taoism meditation", "Reddit·r/taoism & r/Meditation (免费)", 1],
      ["overseas", "instagram", "keyword", "taoist_meditation_en", "taoistmeditation", "IG·#taoistmeditation", 1],
      ["overseas", "threads", "keyword", "taoist_meditation_en", "Taoist meditation", "Threads·修道冥想", 1],
      ["overseas", "x", "keyword", "taoist_meditation_en", "Taoist meditation", "X·Taoist Meditation (免费)", 1],

      // 海外联盟：AI 工具 & 数码送礼爆款
      ["overseas", "reddit", "subreddit", "affiliate_ai", "aivideo tools", "Reddit·r/aivideo (免费)", 1],
      ["overseas", "youtube", "keyword", "affiliate_tech", "best christmas tech gifts 2026", "YouTube·圣诞数码礼物 (免费)", 1],
      ["overseas", "tiktok", "keyword", "affiliate_tech", "christmas tech gift ideas", "TikTok·圣诞数码好物 (免费)", 1],
    ];
    for (const row of seedWatchlist) {
      insertWatch.run(...row);
    }
  }

  const accCount = (
    db.prepare("SELECT COUNT(*) as c FROM accounts").get() as { c: number }
  ).c;
  if (accCount === 0) {
    const insertAcc = db.prepare(
      "INSERT INTO accounts (name, handle, market, platform, language, niche, cta_template, followers) VALUES (?, ?, ?, ?, ?, ?, ?, ?)"
    );
    const seedAccounts: Array<[string, string, string, string, string, string, string, number]> = [
      ["清静修道笔记", "@qingjing_dao", "domestic", "xiaohongshu", "zh", "修道 · 道家静心", "评论区扣「静心」，送你 7 天道家入门打坐音频", 0],
      ["日常修道录", "@dao_daily", "domestic", "douyin", "zh", "修道 · 道德经实践", "点主页进群，每天早晚一起静坐 10 分钟", 0],
      ["云水修道馆", "@yunshui_dao", "domestic", "bilibili", "zh", "修道 · 深度讲读与跟练", "三连收藏，评论区置顶领取完整跟练音频", 0],
      ["Stillness Tao", "@stillnesstao", "overseas", "tiktok", "en", "Taoist Meditation", "Comment 'STILL' for our free 7-day Taoist breathwork guide", 0],
      ["Daoist Calm", "@daoistcalm", "overseas", "youtube", "en", "Taoist Meditation & Qi Gong", "Download the free 10-min Taoist evening meditation in bio", 0],
      ["Taoist Mind", "@taoistmind", "overseas", "instagram", "en", "Eastern Mindfulness", "Save this carousel & tap bio link to join our meditation circle", 0],
      ["Taoist Notes", "@taoistnotes", "overseas", "threads", "en", "Daily Dao & Stillness", "Follow for daily 1-minute Taoist mental resets", 0],
    ];
    for (const row of seedAccounts) {
      insertAcc.run(...row);
    }
  }

  const holidayCount = (
    db.prepare("SELECT COUNT(*) as c FROM holiday_campaigns").get() as { c: number }
  ).c;
  if (holidayCount === 0) {
    const insertHoliday = db.prepare(
      "INSERT INTO holiday_campaigns (slug, name, date_label, target_category, audience, product_ids, generated_guide) VALUES (?, ?, ?, ?, ?, ?, ?)"
    );
    insertHoliday.run(
      "christmas-2026",
      "🎄 2026 圣诞节送礼推荐（Christmas Gift Guide）",
      "12月25日（即将到来）",
      "tech_gadget",
      "送科技爱好者 / 远程办公党 / 创作者 / 运动人士",
      "[1,2,3]",
      ""
    );
    insertHoliday.run(
      "new-year-2027",
      "✨ 2027 新年效率升级（New Year AI & Productivity）",
      "1月1日",
      "ai_tool",
      "独立开发者 / 创作者 / 职场提效人群",
      "[4]",
      ""
    );
    insertHoliday.run(
      "valentines-2027",
      "💝 2027 情人节精选数码好礼",
      "2月14日",
      "tech_gadget",
      "情侣互送 / 高颜值实用数码",
      "[]",
      ""
    );
    insertHoliday.run(
      "prime-day-2027",
      "📦 Amazon Prime Day 必买清单",
      "7月中旬",
      "tech_gadget",
      "高折扣刚需数码产品",
      "[]",
      ""
    );
    insertHoliday.run(
      "bfcm-2027",
      "🔥 黑五网一（BFCM）年度史低合集",
      "11月下旬",
      "ai_tool",
      "AI 工具年付折扣 + 数码全年最低价",
      "[]",
      ""
    );
  }

  const prodCount = (
    db.prepare("SELECT COUNT(*) as c FROM affiliate_products").get() as { c: number }
  ).c;
  if (prodCount === 0) {
    const insertProd = db.prepare(
      `INSERT INTO affiliate_products
      (name_cn, name_en, category, brand, asin, price_usd, affiliate_network, commission_rate, affiliate_url, holiday_tags, rating, priority, verified_pros, hidden_cons, best_for, avoid_for)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertProd.run(
      "韶音 OpenRun Pro 2 骨传导耳机",
      "Shokz OpenRun Pro 2",
      "tech_gadget",
      "Shokz",
      "B0D6G57J4S",
      179.95,
      "Amazon Associates",
      "4%",
      "https://amazon.com/dp/B0D6G57J4S?tag=yourtag-20",
      JSON.stringify(["christmas-2026", "valentines-2027"]),
      4.7,
      "high",
      JSON.stringify(["双单元低音比上一代明显更饱满", "久戴不胀耳，跑步/散步听冥想音频非常安全舒适", "USB-C 充电口终于不用专用磁吸线"]),
      JSON.stringify(["地铁或嘈杂环境几乎没有隔音（开放式物理特性）", "头围偏小的人建议选 Mini 版，否则后挂容易晃"]),
      "送给爱跑步、骑行、或不喜欢入耳式耳机的朋友/家人",
      "经常坐飞机/地铁需要强降噪的人群"
    );
    insertProd.run(
      "影石 Insta360 GO 3S 拇指相机",
      "Insta360 GO 3S",
      "tech_gadget",
      "Insta360",
      "B0D5435L2T",
      399.99,
      "Impact / Amazon",
      "5%",
      "https://www.insta360.com/sal/go-3s",
      JSON.stringify(["christmas-2026"]),
      4.6,
      "high",
      JSON.stringify(["4K 体积只有拇指大小，磁吸胸前第一视角拍 Vlog 极方便", "支持 Apple Find My 防丢定位"]),
      JSON.stringify(["4K 连续录 15-20 分钟机身明显发热，更适合碎片化短拍", "夜景暗光画质弱于大底运动相机"]),
      "送给旅行博主、宠物主人、亲子记录或轻量化创作者",
      "需要长时间拍 4K 夜景或室内弱光长视频的用户"
    );
    insertProd.run(
      "安克 Anker MagGo 3合1 折叠无线充",
      "Anker MagGo 3-in-1 Charging Station Qi2",
      "tech_gadget",
      "Anker",
      "B0CF56WHV4",
      109.99,
      "Amazon Associates",
      "4%",
      "https://amazon.com/dp/B0CF56WHV4?tag=yourtag-20",
      JSON.stringify(["christmas-2026", "valentines-2027"]),
      4.7,
      "medium",
      JSON.stringify(["Qi2 真 15W 快充，折叠后比 AirPods 盒子大不了多少", "出差旅行一根线解决手机+手表+耳机"]),
      JSON.stringify(["价格比普通杂牌贵一倍，适合送礼而非极简性价比党", "带厚重非磁吸壳时吸力会下降"]),
      "送给苹果全家桶用户、经常出差或追求桌面极简的人",
      "纯安卓无磁吸手机用户"
    );
    insertProd.run(
      "ElevenLabs AI 语音合成",
      "ElevenLabs AI Voice",
      "ai_tool",
      "ElevenLabs",
      "",
      22,
      "PartnerStack",
      "22% Recurring",
      "https://elevenlabs.io/?from=yourref",
      JSON.stringify(["new-year-2027", "bfcm-2027"]),
      4.8,
      "high",
      JSON.stringify(["英文情绪与停顿自然度行业第一，非常适合冥想引导与 YouTube 配音", "声音克隆仅需 1 分钟素材"]),
      JSON.stringify(["中英文混读或古文断句偶尔需要手动加停顿标点", "高阶套餐按字符计费，批量生成前需精修脚本"]),
      "海外 YouTube / TikTok 创作者、冥想音频制作者、播客主",
      "只需要极低成本中文机械配音的用户"
    );
  }

  const postCount = (
    db.prepare("SELECT COUNT(*) as c FROM content_posts").get() as { c: number }
  ).c;
  if (postCount === 0) {
    const insertPost = db.prepare(
      `INSERT INTO content_posts (title, market, language, format, status, target_platforms, account_ids, reference_notes, hook, body, cta, tags, scheduled_date)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    );
    insertPost.run(
      "为什么越想静下来，大脑反而越吵？道家「坐忘」3步入门",
      "domestic",
      "zh",
      "video",
      "drafting",
      JSON.stringify(["xiaohongshu", "douyin", "bilibili"]),
      JSON.stringify([1, 2, 3]),
      "结合小红书高赞痛点：很多人打坐 5 分钟就焦虑放弃",
      "你是不是一闭眼打坐，脑子里的杂念反而比平时多十倍？其实不是你定力差，是你用错了力。",
      "1. 道家讲「致虚极，守静笃」，静不是硬把念头按下去，而是像看云飘过一样不跟着走。\n2. 实操三步：松肩沉肘 → 吐气比吸气慢两秒 → 把注意力轻放在下丹田。\n3. 每天睡前只练 5 分钟，比硬撑半小时有效十倍。",
      "评论区扣「静心」，我把这套 7 天道家入门引导音频发你，今晚就能跟着试。",
      "#修道 #道家养生 #打坐静心 #正念冥想 #睡前放松",
      "2026-12-14"
    );
    insertPost.run(
      "Why Western Meditation Feels Hard (Try This 3-Min Taoist Reset)",
      "overseas",
      "en",
      "video",
      "scheduled",
      JSON.stringify(["tiktok", "youtube", "instagram", "threads"]),
      JSON.stringify([4, 5, 6, 7]),
      "Adapted from domestic Taoist stillness insight for overseas stress/burnout audience",
      "If sitting still makes your anxiety worse, stop trying to empty your mind. Ancient Taoists never forced silence.",
      "1. Instead of fighting thoughts, practice 'Wu Wei' (effortless observing).\n2. Drop your tongue from the roof of your mouth, relax your jaw, exhale twice as slow as you inhale.\n3. Let your attention sink two inches below your navel for 90 seconds.",
      "Comment 'STILL' and I'll send you our free 7-day Taoist evening meditation audio.",
      "#taoistmeditation #mindfulness #nervoussystemreset #wuwei #guidedmeditation",
      "2026-12-15"
    );
  }

  const kbCount = (
    db.prepare("SELECT COUNT(*) as c FROM knowledge_items").get() as { c: number }
  ).c;
  if (kbCount === 0) {
    const insertKb = db.prepare(
      `INSERT INTO knowledge_items (title, category, tags, source_type, source_url, content, file_path)
      VALUES (?, ?, ?, ?, ?, ?, ?)`
    );
    const seedKb = [
      {
        title: "道家「致虚极，守静笃」白话拆解与打坐引导词",
        category: "taoism_material",
        tags: "道德经,修道,打坐,静心",
        source_type: "manual",
        source_url: "",
        content:
          "核心心法：不压制念头，不追随念头。\n\n引导句式：\n- 吸气时感受气息轻柔下沉，不必刻意用力。\n- 呼气时把肩膀、眉心、下巴的紧绷一并放掉。\n- 杂念来了只默念一句「知道了」，再回到呼吸。",
      },
      {
        title: "高转化修道冥想视频前 3 秒爆款钩子库",
        category: "viral_hook",
        tags: "钩子,短视频,双语",
        source_type: "trend",
        source_url: "",
        content:
          "1. 反常识型：「一闭眼就胡思乱想？千万别硬憋着清空大脑。」\n2. 痛点共鸣型：「凌晨两点身体很累、脑子却停不下来的人，试试这个 3 分钟道家吐纳法。」\n3. 英文海外版：\"Stop trying to empty your mind — here is how ancient Taoists actually calmed racing thoughts in 2 minutes.\"",
      },
      {
        title: "海外圣诞节数码送礼评测结构模板（高转化联盟版）",
        category: "holiday_template",
        tags: "圣诞节,联盟评测,数码产品,GiftGuide",
        source_type: "affiliate",
        source_url: "",
        content:
          "推荐结构：\n1. 开头直接按「送礼对象 + 预算区间」给结论（Quick Picks 表）\n2. 每个产品写清：为什么值得送 + 国内外真实用户都在夸的 2 个亮点 + 1 个必须提前知道的真实缺点（Hidden Con，极大提升信任度）\n3. 结尾明确写「买给谁最稳 / 哪些人千万别买」并附清晰联盟 CTA。",
      },
    ];
    for (const item of seedKb) {
      const res = insertKb.run(
        item.title,
        item.category,
        item.tags,
        item.source_type,
        item.source_url,
        item.content,
        ""
      );
      const id = Number(res.lastInsertRowid);
      const row = db
        .prepare("SELECT * FROM knowledge_items WHERE id = ?")
        .get(id) as unknown as KnowledgeItem;
      const relPath = syncKnowledgeItemToMarkdown(row);
      db.prepare("UPDATE knowledge_items SET file_path = ? WHERE id = ?").run(
        relPath,
        id
      );
    }
  }
}

export function getDb(): DatabaseSync {
  if (!global.__workbenchDb) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const db = new DatabaseSync(DB_PATH);
    initSchema(db);
    seedIfEmpty(db);
    global.__workbenchDb = db;
  }
  return global.__workbenchDb;
}
