/**
 * Requests that hunt for secrets or server software the storefront does not have (.env, wp-config, .git, backups,
 * PHP files…). They are answered with 404 before any page code runs and counted by pattern for the security report.
 * `/.well-known/` stays open (certificates, security.txt).
 */
const PATTERNS: [name: string, pattern: RegExp][] = [
  ['env', /(^|\/)\.env/i],
  ['vcs', /\/\.(git|svn|hg|bzr)(\/|$)/i],
  ['dotfile', /\/\.(htaccess|htpasswd|aws|ssh|docker|npmrc|yarnrc|DS_Store|vscode|idea|config|bash_history|composer)/i],
  ['wordpress', /wp-(config|admin|login|content|includes|json)|xmlrpc\.php/i],
  ['admin-tools', /phpinfo|phpmyadmin|pma\/|adminer|server-status|cgi-bin\/|\/actuator|\/console\b|\/solr\/|\/boaform/i],
  ['php', /\.(php\d?|phtml|asp|aspx|jsp|cgi)$/i],
  ['backup', /\.(sql|bak|old|orig|swp|save|dump|tar|tgz|gz|zip|7z|rar|backup)$/i],
  ['config', /\.(ini|conf|cfg|log|pem|key|crt|p12|pfx|yml|yaml|toml|properties|sqlite|db)$/i],
  ['packages', /\/(vendor|node_modules)\/|(composer|package-lock)\.json$|\/(credentials|secrets?)(\.|\/|$)/i],
];

export function probeOf(path: string): string | null {
  if (path.startsWith('/.well-known/')) return null;
  let decoded = path;
  try { decoded = decodeURIComponent(path); } catch {}
  for (const [name, pattern] of PATTERNS) if (pattern.test(decoded)) return name;
  return null;
}
