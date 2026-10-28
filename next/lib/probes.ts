/**
 * Requests that hunt for secrets or server software the storefront does not have (.env, wp-config, .git, backups,
 * PHP files…). They are answered with 404 before any page code runs and counted by pattern for the security report.
 * `/.well-known/` stays open (certificates, security.txt).
 */
const PATTERNS: [name: string, pattern: RegExp][] = [
  ['env', /(^|\/)\.env|\.env(?:[./]|$)/i],
  ['vcs', /\/\.(git|svn|hg|bzr)(\/|$)/i],
  ['dotfile', /\/\.(htaccess|htpasswd|aws|ssh|docker|npmrc|yarnrc|DS_Store|vscode|idea|config|bash_history|bashrc|zshrc|profile|s3cfg|firebaserc|amplifyrc|terraform|dev\.vars|composer)/i],
  ['wordpress', /wp-(config|admin|login|content|includes|json)|xmlrpc\.php/i],
  ['admin-tools', /phpinfo|phpmyadmin|pma\/|adminer|server-status|cgi-bin\/|\/actuator|\/console\b|\/solr\/|\/boaform/i],
  ['php', /\.(php\d?|phtml|asp|aspx|jsp|cgi)$/i],
  ['backup', /\.(sql|bak|old|orig|swp|save|dump|tar|tgz|gz|zip|7z|rar|backup)$/i],
  ['config', /\.(ini|conf|cfg|log|pem|key|crt|p12|pfx|yml|yaml|toml|properties|sqlite|db|tfstate)(\.|$)|\/(?:gc-service|firebase-service-account|service-account|service_account|push_config)\.json$|\/(?:id_rsa|id_ed25519)(\.|$)/i],
  ['packages', /\/(vendor|node_modules)\/|(composer|package-lock)\.json$|\/(credentials|secrets?)(\.|\/|$)/i],
  ['admin-tools', /^\/(?:proc|sys)\/|^\/userfiles(?:\/|$)|\/flowise\/api\/v1\/node-load-method\/customMCP(?:\/|$)/i],
  ['config', /\/__(?:vite_rsc_findSourceMapURL|vite|webpack)(?:\/|$)|\.(?:[cm]?js|[cm]?tsx?|astro)\.map$/i],
];

export function probeOf(path: string): string | null {
  if (path.startsWith('/.well-known/')) return null;
  let decoded = path;
  // Inspect encoded separators and nested encoding before matching secret paths.
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      const next = decodeURIComponent(decoded);
      if (next === decoded) break;
      decoded = next;
    } catch { break; }
  }
  decoded = decoded.replace(/\\/g, '/');
  for (const [name, pattern] of PATTERNS) if (pattern.test(decoded)) return name;
  return null;
}
