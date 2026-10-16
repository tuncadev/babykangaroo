/**
 * Known crawlers and AI agents by user agent, grouped for the «Боти та AI» statistics. Order matters: the first
 * match wins. Human visitors are never matched here (their anonymous statistics live in lib/tracking-server.ts).
 */
export type BotGroup = 'search' | 'ai-search' | 'ai-training' | 'preview' | 'seo' | 'other';

const BOTS: [name: string, group: BotGroup, pattern: RegExp][] = [
  ['OAI-SearchBot', 'ai-search', /OAI-SearchBot/i], ['ChatGPT-User', 'ai-search', /ChatGPT-User/i],
  ['Claude-SearchBot', 'ai-search', /Claude-SearchBot/i], ['Claude-User', 'ai-search', /Claude-User/i],
  ['Perplexity-User', 'ai-search', /Perplexity-User/i], ['PerplexityBot', 'ai-search', /PerplexityBot/i],
  ['DuckAssistBot', 'ai-search', /DuckAssistBot/i], ['MistralAI-User', 'ai-search', /MistralAI-User/i],
  ['GPTBot', 'ai-training', /GPTBot/i], ['ClaudeBot', 'ai-training', /ClaudeBot|anthropic-ai/i],
  ['meta-externalagent', 'ai-training', /meta-externalagent/i], ['CCBot', 'ai-training', /CCBot/i],
  ['Bytespider', 'ai-training', /Bytespider/i], ['Amazonbot', 'ai-training', /Amazonbot/i], ['cohere-ai', 'ai-training', /cohere-ai/i],
  ['Googlebot', 'search', /Googlebot|Google-InspectionTool|GoogleOther/i], ['Google Merchant', 'search', /Storebot-Google|Google-Shopping/i],
  ['Bingbot', 'search', /bingbot|BingPreview/i], ['Applebot', 'search', /Applebot/i], ['DuckDuckBot', 'search', /DuckDuckBot/i],
  ['YandexBot', 'search', /YandexBot|YandexImages/i], ['Baiduspider', 'search', /Baiduspider/i],
  ['facebookexternalhit', 'preview', /facebookexternalhit|meta-externalfetcher|facebookcatalog/i], ['TelegramBot', 'preview', /TelegramBot/i],
  ['Viber', 'preview', /Viber/i], ['WhatsApp', 'preview', /WhatsApp/i], ['Twitterbot', 'preview', /Twitterbot/i],
  ['Slackbot', 'preview', /Slackbot/i], ['LinkedInBot', 'preview', /LinkedInBot/i], ['Discordbot', 'preview', /Discordbot/i],
  ['AhrefsBot', 'seo', /AhrefsBot|AhrefsSiteAudit/i], ['SemrushBot', 'seo', /SemrushBot/i], ['MJ12bot', 'seo', /MJ12bot/i],
  ['DotBot', 'seo', /DotBot/i], ['DataForSeoBot', 'seo', /DataForSeoBot/i],
];
const GENERIC = /bot\b|bot\/|crawl|spider|slurp/i;

export function classifyBot(agent: string): { bot: string; group: BotGroup } | null {
  if (!agent) return null;
  for (const [bot, group, pattern] of BOTS) if (pattern.test(agent)) return { bot, group };
  return GENERIC.test(agent) ? { bot: 'Other bot', group: 'other' } : null;
}
