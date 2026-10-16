/**
 * Known crawlers and AI agents. A user agent only says who a bot *claims* to be (attackers copy AI-bot headers), so
 * each bot names how its owner lets us check the claim: published IP ranges or reverse DNS (lib/bot-verify.ts).
 * Order matters: the first match wins. Human visitors are never matched here.
 */
export type BotGroup = 'search' | 'ai-search' | 'ai-training' | 'preview' | 'seo' | 'other';
export type Verification = { ranges?: string[]; rdns?: string[] };
export type Bot = { bot: string; company: string; group: BotGroup; verify: Verification };

const GOOGLE_RANGES = ['googlebot', 'special-crawlers', 'user-triggered-fetchers', 'user-triggered-fetchers-google']
  .map((name) => `https://developers.google.com/static/search/apis/ipranges/${name}.json`);
const GOOGLE_DNS = ['.googlebot.com', '.google.com'];

const BOTS: [pattern: RegExp, bot: Bot][] = [
  [/OAI-SearchBot/i, { bot: 'OAI-SearchBot', company: 'OpenAI', group: 'ai-search', verify: { ranges: ['https://openai.com/searchbot.json'] } }],
  [/ChatGPT-User/i, { bot: 'ChatGPT-User', company: 'OpenAI', group: 'ai-search', verify: { ranges: ['https://openai.com/chatgpt-user.json'] } }],
  [/GPTBot/i, { bot: 'GPTBot', company: 'OpenAI', group: 'ai-training', verify: { ranges: ['https://openai.com/gptbot.json'] } }],
  [/Perplexity-User/i, { bot: 'Perplexity-User', company: 'Perplexity', group: 'ai-search', verify: { ranges: ['https://www.perplexity.ai/perplexity-user.json'] } }],
  [/PerplexityBot/i, { bot: 'PerplexityBot', company: 'Perplexity', group: 'ai-search', verify: { ranges: ['https://www.perplexity.ai/perplexitybot.json'] } }],
  [/Claude-SearchBot/i, { bot: 'Claude-SearchBot', company: 'Anthropic', group: 'ai-search', verify: {} }],
  [/Claude-User/i, { bot: 'Claude-User', company: 'Anthropic', group: 'ai-search', verify: {} }],
  [/ClaudeBot|anthropic-ai/i, { bot: 'ClaudeBot', company: 'Anthropic', group: 'ai-training', verify: {} }],
  [/DuckAssistBot/i, { bot: 'DuckAssistBot', company: 'DuckDuckGo', group: 'ai-search', verify: {} }],
  [/MistralAI-User/i, { bot: 'MistralAI-User', company: 'Mistral', group: 'ai-search', verify: {} }],
  [/Google-Extended|Google-CloudVertexBot/i, { bot: 'Google AI', company: 'Google', group: 'ai-training', verify: { ranges: GOOGLE_RANGES, rdns: GOOGLE_DNS } }],
  [/meta-externalagent/i, { bot: 'meta-externalagent', company: 'Meta', group: 'ai-training', verify: {} }],
  [/CCBot/i, { bot: 'CCBot', company: 'Common Crawl', group: 'ai-training', verify: { ranges: ['https://index.commoncrawl.org/ccbot.json'] } }],
  [/Bytespider/i, { bot: 'Bytespider', company: 'ByteDance', group: 'ai-training', verify: {} }],
  [/Amazonbot/i, { bot: 'Amazonbot', company: 'Amazon', group: 'ai-training', verify: { rdns: ['.crawl.amazonbot.amazon'] } }],
  [/cohere-ai/i, { bot: 'cohere-ai', company: 'Cohere', group: 'ai-training', verify: {} }],
  [/Storebot-Google|Google-Shopping/i, { bot: 'Google Merchant', company: 'Google', group: 'search', verify: { ranges: GOOGLE_RANGES, rdns: GOOGLE_DNS } }],
  [/Googlebot|Google-InspectionTool|GoogleOther|AdsBot-Google|Mediapartners-Google|APIs-Google/i, { bot: 'Googlebot', company: 'Google', group: 'search', verify: { ranges: GOOGLE_RANGES, rdns: GOOGLE_DNS } }],
  [/bingbot|BingPreview|msnbot|adidxbot/i, { bot: 'Bingbot', company: 'Microsoft', group: 'search', verify: { ranges: ['https://www.bing.com/toolbox/bingbot.json'], rdns: ['.search.msn.com'] } }],
  [/Applebot/i, { bot: 'Applebot', company: 'Apple', group: 'search', verify: { ranges: ['https://search.developer.apple.com/applebot.json'], rdns: ['.applebot.apple.com'] } }],
  [/DuckDuckBot/i, { bot: 'DuckDuckBot', company: 'DuckDuckGo', group: 'search', verify: {} }],
  [/YandexBot|YandexImages|YandexMobileBot/i, { bot: 'YandexBot', company: 'Yandex', group: 'search', verify: { rdns: ['.yandex.ru', '.yandex.net', '.yandex.com'] } }],
  [/Baiduspider/i, { bot: 'Baiduspider', company: 'Baidu', group: 'search', verify: { rdns: ['.baidu.com', '.baidu.jp'] } }],
  [/facebookexternalhit|meta-externalfetcher|facebookcatalog/i, { bot: 'facebookexternalhit', company: 'Meta', group: 'preview', verify: {} }],
  [/TelegramBot/i, { bot: 'TelegramBot', company: 'Telegram', group: 'preview', verify: {} }],
  [/Viber/i, { bot: 'Viber', company: 'Rakuten Viber', group: 'preview', verify: {} }],
  [/WhatsApp/i, { bot: 'WhatsApp', company: 'Meta', group: 'preview', verify: {} }],
  [/Twitterbot/i, { bot: 'Twitterbot', company: 'X', group: 'preview', verify: {} }],
  [/Slackbot/i, { bot: 'Slackbot', company: 'Slack', group: 'preview', verify: {} }],
  [/LinkedInBot/i, { bot: 'LinkedInBot', company: 'LinkedIn', group: 'preview', verify: {} }],
  [/Discordbot/i, { bot: 'Discordbot', company: 'Discord', group: 'preview', verify: {} }],
  [/AhrefsBot|AhrefsSiteAudit/i, { bot: 'AhrefsBot', company: 'Ahrefs', group: 'seo', verify: {} }],
  [/SemrushBot/i, { bot: 'SemrushBot', company: 'Semrush', group: 'seo', verify: {} }],
  [/MJ12bot/i, { bot: 'MJ12bot', company: 'Majestic', group: 'seo', verify: {} }],
  [/DotBot/i, { bot: 'DotBot', company: 'Moz', group: 'seo', verify: {} }],
  [/DataForSeoBot/i, { bot: 'DataForSeoBot', company: 'DataForSEO', group: 'seo', verify: {} }],
];
const GENERIC = /bot\b|bot\/|crawl|spider|slurp|python-requests|curl\/|wget|go-http-client|scrapy|httpclient/i;

export function classifyBot(agent: string): Bot | null {
  if (!agent) return { bot: 'No user agent', company: '', group: 'other', verify: {} };
  for (const [pattern, bot] of BOTS) if (pattern.test(agent)) return bot;
  return GENERIC.test(agent) ? { bot: 'Other bot', company: '', group: 'other', verify: {} } : null;
}
