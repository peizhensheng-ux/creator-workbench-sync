import type { TrackType } from "./types";

const AI_PATTERNS = [
  /\b(ai\s*tool|ai\s*video|ai\s*voice|ai\s*agent|saas|software|app|extension|plugin|api|llm|gpt|chatgpt|claude|gemini|midjourney|sora|runway|elevenlabs|heygen|cursor|notion|perplexity|n8n|zapier|workflow|automation|faceless\s*video|text[- ]to[- ]speech|tts|lipsync|lip-sync|monid|vps|cloud\s*hosting|hostinger)\b/i,
  /(ai工具|ai视频|ai软件|虚拟软件|大模型|提示词|自动化|工作流|配音软件|数字人|云服务器|独立站|插件)/i,
];

const TECH_PATTERNS = [
  /\b(charger|charging|qi2|magsafe|power\s*bank|keyboard|keychron|mouse|monitor|oled|display|headphone|earbuds|microphone|mic|dac|amp|ssd|nvme|gpu|cpu|laptop|macbook|iphone|ipad|camera|insta360|dji|drone|bambu|3d\s*printer|anker|sony|logitech|razer|usb-c|thunderbolt|desk\s*setup|gadget|hardware|electronics|smartwatch|oura|ring|speaker)\b/i,
  /(电子产品|数码|硬件|充电器|充电宝|机械键盘|鼠标|显示器|耳机|麦克风|固态硬盘|显卡|笔记本|相机|无人机|3d打印机|桌面好物|外设)/i,
];

const MEDITATION_PATTERNS = [
  /\b(tao|taoist|taoism|dao|daoist|daoism|meditat|mindfulness|stillness|wu\s*wei|zuowang|qigong|qi\b|tai\s*chi|breathwork|zen|zazen|monk|buddha|bodhidharma|inner\s*peace|calm|relaxation|sleep\s*music|mantra|chakra|spiritual)\b/i,
  /(修道|冥想|打坐|静心|道家|道教|道德经|老子|庄子|无为|坐忘|气功|太极|禅修|修行|养生|吐纳|内观|失眠|助眠|焦虑)/,
];

const CJK_RE = /[\u4e00-\u9fff]/;

export function classifyTrendTrack(input: {
  title?: string;
  summary?: string;
  keyword?: string;
  currentTrack?: TrackType;
}): TrackType {
  const text = `${input.title || ""}\n${input.summary || ""}`;
  const full = `${text}\n${input.keyword || ""}`;

  // 1. Check meditation/Taoism first if clearly about meditation/Tao
  if (MEDITATION_PATTERNS.some((re) => re.test(text))) {
    return CJK_RE.test(text) ? "taoism_cn" : "taoist_meditation_en";
  }

  // 2. Check AI / virtual software tools
  if (AI_PATTERNS.some((re) => re.test(text))) {
    return "affiliate_ai";
  }

  // 3. Check physical electronics / hardware
  if (TECH_PATTERNS.some((re) => re.test(text))) {
    return "affiliate_tech";
  }

  // 4. Fallback to keyword hint
  if (MEDITATION_PATTERNS.some((re) => re.test(full))) {
    return CJK_RE.test(full) ? "taoism_cn" : "taoist_meditation_en";
  }
  if (AI_PATTERNS.some((re) => re.test(full))) {
    return "affiliate_ai";
  }
  if (TECH_PATTERNS.some((re) => re.test(full))) {
    return "affiliate_tech";
  }

  return input.currentTrack || "affiliate_tech";
}
