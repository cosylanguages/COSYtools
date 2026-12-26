const fs = require('fs');
const path = require('path');

const footerTemplate = fs.readFileSync(path.join(__dirname, '../shared/templates/footer.html'), 'utf8');
const tokenCss = fs.readFileSync(path.join(__dirname, '../shared/css/cosy-tokens.css'), 'utf8');

// One browser-chrome colour for the whole site, read from the canonical token.
const THEME_COLOUR = /--cosy-signal:\s*(#[0-9A-Fa-f]{3,8})/.exec(tokenCss)[1].toUpperCase();
const THEME_COLOUR_META = `<meta name="theme-color" content="${THEME_COLOUR}">`;

const TRANSLATIONS = require(path.join(__dirname, '..', 'shared', 'data', 'shell-translations.json'));

function getFiles(dir) {
  let res = [];
  const list = fs.readdirSync(dir);
  for (const f of list) {
    if (f === 'node_modules' || f === '.git' || f === 'shared') continue;
    const full = path.join(dir, f);
    const stat = fs.statSync(full);
    if (stat.isDirectory()) res = res.concat(getFiles(full));
    else if (f.endsWith('.html')) res.push(full);
  }
  return res;
}

function normalizePath(p) {
  return p.replace(/\\/g, '/');
}

// Prefix that walks from a page back to the repository root.
function getRelativeRoot(fromFile) {
  const parts = normalizePath(fromFile).split('/').filter(Boolean);
  return '../'.repeat(parts.length - 1);
}

function getFileLang(content) {
  const match = content.match(/<html[^>]*lang=["']([^"']+)["']/i);
  if (match) {
    const lang = match[1].toLowerCase();
    if (TRANSLATIONS[lang]) return lang;
  }
  return 'en';
}

function renderFooter(lang) {
  const trans = TRANSLATIONS[lang] || TRANSLATIONS.en;
  return footerTemplate
    .replace('{{FOOTER_TEXT}}', trans.footerText)
    .replace('{{FOOTER_SUBTEXT}}', trans.footerSubtext);
}

const files = getFiles('.');

files.forEach(f => {
  let content = fs.readFileSync(f, 'utf8');
  const lang = getFileLang(content);

  // One browser-chrome colour for every page, so the address bar matches the brand.
  if (/<meta[^>]+name=["']theme-color["'][^>]*>/i.test(content)) {
    content = content.replace(/<meta[^>]+name=["']theme-color["'][^>]*>/i, THEME_COLOUR_META);
  } else if (content.includes('</head>')) {
    content = content.replace('</head>', `  ${THEME_COLOUR_META}\n</head>`);
  }

  const footer = renderFooter(lang);
  if (content.includes('class="cosy-footer"') || content.includes('<footer')) {
    content = content.replace(/(<!-- Shared Shell Footer -->\s*)*<footer[\s\S]*?<\/footer>/i, footer.trim());
  } else if (content.includes('</body>')) {
    content = content.replace('</body>', `    ${footer.trim()}\n</body>`);
  }

  fs.writeFileSync(f, content, 'utf8');
});

console.log(`Synced shell footer and theme colour across ${files.length} HTML files.`);
