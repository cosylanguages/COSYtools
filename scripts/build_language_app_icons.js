#!/usr/bin/env node
/**
 * Generate the install icons for one language app.
 *
 * Usage:
 *   node scripts/build_language_app_icons.js --lang de
 *
 * The icons are screenshots of a small local HTML tile, so they need no image
 * library and stay reproducible with the pinned Chromium used by Puppeteer.
 */
const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer');

const ROOT = path.resolve(__dirname, '..');
const argValue = (name) => {
    const prefix = `--${name}=`;
    const inline = process.argv.find((arg) => arg.startsWith(prefix));
    if (inline) return inline.slice(prefix.length);
    const index = process.argv.indexOf(`--${name}`);
    return index >= 0 ? process.argv[index + 1] : undefined;
};
const LANG = argValue('lang') || 'de';

const META = {
    ba: { code: 'BA', native: 'Башҡорт' },
    br: { code: 'BR', native: 'Brezhoneg' },
    cv: { code: 'CV', native: 'Чӑваш' },
    de: { code: 'DE', native: 'Deutsch' },
    el: { code: 'EL', native: 'Ελληνικά' },
    en: { code: 'EN', native: 'English' },
    es: { code: 'ES', native: 'Español' },
    fr: { code: 'FR', native: 'Français' },
    hy: { code: 'HY', native: 'Հայերեն' },
    it: { code: 'IT', native: 'Italiano' },
    ka: { code: 'KA', native: 'ქართული' },
    pt: { code: 'PT', native: 'Português' },
    ru: { code: 'RU', native: 'Русский' },
    tt: { code: 'TT', native: 'Татарча' },
};

const variants = [
    { file: 'icon-192.png', size: 192, codeSize: 84, brandSize: 15 },
    { file: 'icon-512.png', size: 512, codeSize: 224, brandSize: 38 },
    { file: 'icon-maskable-512.png', size: 512, codeSize: 168, brandSize: 30 },
    { file: 'apple-touch-icon.png', size: 180, codeSize: 78, brandSize: 14 },
];

function html(meta, variant) {
    return `<!doctype html>
<html><head><meta charset="utf-8"><style>
  html, body { margin: 0; width: 100%; height: 100%; background: #0ABBB5; }
  .tile {
    width: 100vw; height: 100vh; display: flex; flex-direction: column;
    align-items: center; justify-content: center; gap: ${Math.round(variant.size * 0.018)}px;
    color: #ffffff; font-family: 'DejaVu Sans', Arial, sans-serif;
  }
  .code { font-size: ${variant.codeSize}px; font-weight: 800; line-height: .9; letter-spacing: -.055em; }
  .brand { font-size: ${variant.brandSize}px; font-weight: 700; letter-spacing: .24em; text-indent: .24em; }
</style></head>
<body><div class="tile"><div class="code">${meta.code}</div><div class="brand">COSY</div></div></body></html>`;
}

async function main() {
    const meta = META[LANG];
    if (!meta) throw new Error(`No icon metadata for ${LANG}`);
    const outDir = path.join(ROOT, 'tools', LANG, 'icons');
    fs.mkdirSync(outDir, { recursive: true });

    const browser = await puppeteer.launch({
        headless: 'new',
        executablePath: process.env.CHROMIUM_PATH || '/usr/bin/chromium',
        args: ['--no-sandbox', '--disable-dev-shm-usage'],
    });
    try {
        const page = await browser.newPage();
        for (const variant of variants) {
            await page.setViewport({ width: variant.size, height: variant.size, deviceScaleFactor: 1 });
            await page.setContent(html(meta, variant), { waitUntil: 'load' });
            await page.evaluate(() => document.fonts.ready);
            await page.screenshot({
                path: path.join(outDir, variant.file),
                clip: { x: 0, y: 0, width: variant.size, height: variant.size },
            });
            console.log(`wrote tools/${LANG}/icons/${variant.file} (${variant.size}x${variant.size})`);
        }
    } finally {
        await browser.close();
    }
}

main().catch((error) => {
    console.error(error);
    process.exit(1);
});
