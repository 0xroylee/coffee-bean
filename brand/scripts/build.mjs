#!/usr/bin/env node
// Build the Coffee Bean brand kit: node brand/scripts/build.mjs
// Writes SVG sources, PNG exports (needs rsvg-convert), tokens and brand/index.html.
import { execFileSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COLOR, CONSTRUCTION, EXPRESSIONS, POSES, VIEWS, front, svg, BODY, CHAR } from './bean.mjs';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const words = JSON.parse(readFileSync(join(root, 'scripts/wordmark.json'), 'utf8'));
const written = [];

function out(rel, content) {
  const path = join(root, rel);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, content);
  written.push(rel);
}
function png(srcRel, outRel, width, height) {
  const args = ['-w', String(width)];
  if (height) args.push('-h', String(height));
  mkdirSync(dirname(join(root, outRel)), { recursive: true });
  execFileSync('rsvg-convert', [...args, join(root, srcRel), '-o', join(root, outRel)]);
  written.push(outRel);
}

// ---------- mascot ----------
for (const [name, v] of Object.entries(VIEWS)) {
  out(`mascot/turnaround/${name}.svg`, svg(v.render({}), { fuzz: true, title: `Bean, ${v.label.toLowerCase()} view` }));
}
for (const [name, e] of Object.entries(EXPRESSIONS)) {
  out(`mascot/expressions/${name}.svg`, svg(front({ expr: name }), { fuzz: true, title: `Bean looking ${name}: ${e.state}` }));
  out(`mascot/flat/${name}.svg`, svg(front({ expr: name, fuzz: false }), { fuzz: false, title: `Bean, flat, ${name}` }));
}
// Head-and-shoulders crops: the face stays readable at emoji and status-icon sizes.
const HEAD = '86 34 340 340';
const head = (inner, title, fuzz = true) => svg(inner, { fuzz, title, viewBox: HEAD, size: 340 });
for (const [name, e] of Object.entries(EXPRESSIONS)) {
  out(`mascot/heads/${name}.svg`, head(front({ expr: name, fuzz: false }), `Bean ${name}: ${e.state}`, false));
}
for (const [name, p] of Object.entries(POSES)) {
  out(`mascot/flat/pose-${name}.svg`, svg(p.render({ fuzz: false }), { fuzz: false, title: `Bean, flat, ${p.label} pose` }));
  out(`mascot/poses/${name}.svg`, svg(p.render({}), { fuzz: true, title: `Bean, ${p.label} pose` }));
}

// Turnaround sheet with shared guide lines.
{
  const cells = Object.values(VIEWS).map((v, i) => `<svg x="${i * 512}" y="0" width="512" height="512" viewBox="0 0 512 512">${v.render({})}</svg>`).join('');
  const guides = [CONSTRUCTION.bandTop, CONSTRUCTION.crown, CONSTRUCTION.eyeLine, CONSTRUCTION.base]
    .map((y) => `<line x1="0" x2="2048" y1="${y}" y2="${y}" stroke="${COLOR.blueprint}" stroke-width="1.5" stroke-dasharray="6 8" opacity="0.45"/>`).join('');
  out('mascot/turnaround.svg', svg(guides + cells, { fuzz: true, title: 'Bean turnaround: front, three-quarter, side, back', viewBox: '0 0 2048 512', size: 2048 }).replace('height="2048"', 'height="512"'));
}

// Construction sheet.
{
  const c = CONSTRUCTION;
  const label = (x, y, t, anchor = 'start') => `<text x="${x}" y="${y}" text-anchor="${anchor}" font-family="Bricolage Grotesque, ui-sans-serif, system-ui, sans-serif" font-size="15" fill="${COLOR.blueprint}">${t}</text>`;
  const half = c.width / 2;
  const g = `<g fill="none" stroke="${COLOR.blueprint}" stroke-width="1.5">
    <path d="${BODY}" stroke-dasharray="4 6" transform="${CHAR}" vector-effect="non-scaling-stroke"/>
    <line x1="${c.center}" x2="${c.center}" y1="30" y2="500" stroke-dasharray="2 6"/>
    ${[c.bandTop, c.crown, c.eyeLine, c.base].map((y) => `<line x1="30" x2="482" y1="${y}" y2="${y}" stroke-dasharray="6 8"/>`).join('')}
    <line x1="${c.center - c.eyeGap / 2}" x2="${c.center + c.eyeGap / 2}" y1="${c.eyeLine - 26}" y2="${c.eyeLine - 26}"/>
    <line x1="${c.center - half}" x2="${c.center + half}" y1="494" y2="494"/>
    <line x1="${c.center - c.headWidth / 2}" x2="${c.center + c.headWidth / 2}" y1="${c.crown + 14}" y2="${c.crown + 14}"/>
  </g>
  ${label(488, c.crown + 5, 'crown')}${label(488, c.eyeLine + 5, 'eyes')}${label(488, c.bandTop + 5, 'headband')}${label(488, c.base + 5, 'base')}
  ${label(256, c.crown + 30, `hood ${c.headWidth}`, 'middle')}${label(256, c.eyeLine - 32, `eye gap ${c.eyeGap}`, 'middle')}${label(256, 510, `body ${c.width} wide · ${c.height} tall · each ear cup is the logo`, 'middle')}`;
  const inner = `<g opacity="0.92">${front({ fx: false })}</g>${g}`;
  out('mascot/construction.svg', svg(inner, { fuzz: true, title: 'Bean construction guide', viewBox: '0 0 560 520', size: 560, bg: COLOR.foam }).replace('height="560"', 'height="520"'));
}

// ---------- logo ----------
const mark = (body, crease, extra = '') => `<g transform="rotate(-18 32 32)">
  <clipPath id="mark-clip"><ellipse cx="32" cy="32" rx="20.5" ry="27"/></clipPath>
  <ellipse cx="32" cy="32" rx="20.5" ry="27" fill="${body}"/>
  <path d="M30 4C41 17 22 26 32 35C40 42 29 52 32 61" fill="none" stroke="${crease}" stroke-width="5.2" stroke-linecap="round" clip-path="url(#mark-clip)"/>${extra}
</g>`;
const markSvg = (body, crease, bg) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="64" height="64" role="img" aria-label="Coffee Bean">${bg ? `<rect width="64" height="64" rx="14" fill="${bg}"/>` : ''}${mark(body, crease)}</svg>\n`;
out('logo/mark.svg', markSvg(COLOR.espresso, COLOR.latte));
out('logo/mark-dark.svg', markSvg(COLOR.crema, COLOR.roast));
out('logo/mark-roast.svg', markSvg(COLOR.roast, COLOR.latte));
out('logo/favicon.svg', markSvg(COLOR.espresso, COLOR.latte, COLOR.crema));

const word = (style, text, size, x, baseline, fill) => {
  const w = words[style][text];
  const k = size / w.upm;
  return `<path transform="translate(${(x - w.bounds[0] * k).toFixed(2)} ${baseline}) scale(${k})" d="${w.d}" fill="${fill}"/>`;
};
const wordWidth = (style, text, size) => {
  const w = words[style][text];
  return ((w.bounds[2] - w.bounds[0]) * size) / w.upm;
};

function lockup(ink, body, crease, bg) {
  const ww = wordWidth('display', 'coffee bean', 100);
  const W = Math.ceil(88 + 22 + ww + 8);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} 120" width="${W}" height="120" role="img" aria-label="Coffee Bean">${bg ? `<rect width="${W}" height="120" fill="${bg}"/>` : ''}
<svg x="0" y="12" width="88" height="88" viewBox="0 0 64 64">${mark(body, crease)}</svg>
${word('display', 'coffee bean', 100, 110, 90, ink)}
</svg>\n`;
}
out('logo/lockup.svg', lockup(COLOR.espresso, COLOR.espresso, COLOR.latte));
out('logo/lockup-dark.svg', lockup(COLOR.crema, COLOR.crema, COLOR.roast));
{
  const ww = wordWidth('display', 'coffee bean', 100);
  const W = Math.ceil(ww + 40);
  out('logo/lockup-stacked.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} 250" width="${W}" height="250" role="img" aria-label="Coffee Bean">
<svg x="${(W - 136) / 2}" y="0" width="136" height="136" viewBox="0 0 64 64">${mark(COLOR.espresso, COLOR.latte)}</svg>
${word('display', 'coffee bean', 100, 20, 230, COLOR.espresso)}
</svg>\n`);
  out('logo/wordmark.svg', `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${Math.ceil(ww + 4)} 76" width="${Math.ceil(ww + 4)}" height="76" role="img" aria-label="coffee bean">${word('display', 'coffee bean', 100, 2, 72, COLOR.espresso)}</svg>\n`);
}

// App icon: Bean on crema, rounded square.
function appIcon(bg) {
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1024 1024" width="1024" height="1024" role="img" aria-labelledby="t"><title id="t">Coffee Bean app icon</title>
<clipPath id="icon"><rect width="1024" height="1024" rx="228"/></clipPath>
<g clip-path="url(#icon)"><rect width="1024" height="1024" fill="${bg}"/>
<svg x="0" y="40" width="1024" height="1024" viewBox="56 40 400 400">${svg(front({ fx: false }), { fuzz: true, title: 'Bean' }).replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '')}</svg></g>
</svg>\n`;
}
out('logo/app-icon.svg', appIcon(COLOR.crema));
out('logo/app-icon-tomato.svg', appIcon(COLOR.tomato));

// ---------- social ----------
function banner({ W, H, dark, bean = 'hello', taglines }) {
  const bg = dark ? COLOR.espresso : COLOR.crema;
  const ink = dark ? COLOR.crema : COLOR.espresso;
  const sub = dark ? COLOR.latte : COLOR.roastDeep;
  const pad = Math.round(H * 0.16);
  const beanSize = Math.round(H * 0.92);
  const textW = W - beanSize - pad * 1.5;
  const wsize = Math.min(150, (textW / wordWidth('display', 'coffee bean', 100)) * 100);
  const base = Math.round(H * 0.5);
  const tag = taglines.map((t, i) => word('text', t, Math.round(wsize * 0.27), pad + 4, base + Math.round(wsize * 0.48) + i * Math.round(wsize * 0.4), sub)).join('');
  const beanSvg = svg(POSES[bean].render({}), { fuzz: true, title: 'Bean' }).replace(/^<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-labelledby="t"><title id="t">Coffee Bean. ${taglines.join(' ')}</title>
<rect width="${W}" height="${H}" rx="${dark ? 0 : 0}" fill="${bg}"/>
${word('display', 'coffee bean', wsize, pad, base, ink)}
${tag}
<svg x="${W - beanSize - pad * 0.4}" y="${(H - beanSize) / 2}" width="${beanSize}" height="${beanSize}" viewBox="0 0 512 512">${beanSvg}</svg>
</svg>\n`;
}
out('social/readme-hero.svg', banner({ W: 1280, H: 440, taglines: ['Requests in. Reviewed pull requests out.'] }));
out('social/readme-hero-dark.svg', banner({ W: 1280, H: 440, dark: true, taglines: ['Requests in. Reviewed pull requests out.'] }));
out('social/og-card.svg', banner({ W: 1200, H: 630, taglines: ['Requests in. Reviewed pull requests out.', 'One-command agent factory for Claude Code and Codex.'] }));

// ---------- don'ts ----------
{
  const no = (x) => `<g transform="translate(${x + 452} 60)"><circle r="30" fill="${COLOR.tomato}"/><path d="M-11 -11L11 11M11 -11L-11 11" stroke="${COLOR.foam}" stroke-width="7" stroke-linecap="round"/></g>`;
  const cell = (i, inner) => `<svg x="${i * 512}" y="0" width="512" height="512" viewBox="0 0 512 512">${inner}</svg>${no(i * 512)}`;
  const purple = front().replaceAll('url(#fur-fill)', '#7B4FD6').replaceAll(COLOR.furLight, '#A58BEA').replaceAll(COLOR.furDeep, '#5632B0').replaceAll('url(#ear)', '#36C2F0');
  const busy = front({ props: `<rect x="196" y="132" width="52" height="32" rx="12" fill="${COLOR.espresso}"/><rect x="264" y="132" width="52" height="32" rx="12" fill="${COLOR.espresso}"/><path d="M248 146H264" stroke="${COLOR.espresso}" stroke-width="6"/><path d="M150 70Q256 -20 362 70L376 88H136Z" fill="${COLOR.leaf}"/>` });
  const inner = [
    cell(0, `<g transform="translate(256 256) scale(1.35 0.74) translate(-256 -256)">${front()}</g>`),
    cell(1, purple),
    cell(2, busy),
    cell(3, `<rect x="40" y="40" width="432" height="432" rx="40" fill="${COLOR.roast}"/>${front({ fuzz: false })}`),
  ].join('');
  out('mascot/donts.svg', svg(inner, { fuzz: true, title: 'Mascot misuse examples', viewBox: '0 0 2048 512', size: 2048 }).replace('height="2048"', 'height="512"'));
}

// ---------- tokens ----------
function luminance(hex) {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((c) => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}
const contrast = (a, b) => {
  const [x, y] = [luminance(a), luminance(b)].sort((m, n) => n - m);
  return Math.round(((x + 0.05) / (y + 0.05)) * 10) / 10;
};
const ROLES = {
  espresso: 'Ink. Text, eyes, outlines.',
  fur: 'Bean’s plush body.',
  furLight: 'Plush highlight. Illustration only.',
  furDeep: 'Plush shadow. Illustration only.',
  skin: 'Bean’s face.',
  roast: 'The coffee-bean ear cups and the logo on dark. Brand surfaces.',
  roastLight: 'Cup highlight. Illustration only.',
  roastDeep: 'Headband, cup shadow. Secondary text on crema.',
  latte: 'The bean crease. Steam, dividers on dark.',
  crema: 'Page background.',
  oat: 'Raised surfaces, table stripes.',
  foam: 'Paper, face highlight, text on dark.',
  tomato: 'The one accent. Primary actions only, plus Bean’s blush.',
  tomatoDeep: 'Accent text and links on light backgrounds.',
  blueprint: 'Illustration only. Blueprints, guides.',
  leaf: 'Status: passed.',
};
const tokens = {
  color: Object.fromEntries(Object.entries(COLOR).map(([k, v]) => [k, { value: v, role: ROLES[k], onCrema: contrast(v, COLOR.crema), onEspresso: contrast(v, COLOR.espresso) }])),
  font: {
    display: { family: 'Bricolage Grotesque', weight: 800, width: 88, opticalSize: 96, use: 'Wordmark, headlines' },
    text: { family: 'Bricolage Grotesque', weight: 450, opticalSize: 14, use: 'Body, UI' },
    mono: { family: 'JetBrains Mono', weight: 450, use: 'Commands and code only' },
  },
  radius: { ui: '6px', panel: '10px', mascot: 'none (Bean owns all the roundness)' },
  motion: { quick: '160ms cubic-bezier(.2,.8,.2,1)', settle: '420ms cubic-bezier(.34,1.56,.64,1)', loop: '3.2s ease-in-out', rule: 'Animate transform and opacity only.' },
};
out('tokens.json', JSON.stringify(tokens, null, 2) + '\n');
out('tokens.css', `/* Coffee Bean design tokens. Generated by brand/scripts/build.mjs */
:root {
${Object.entries(COLOR).map(([k, v]) => `  --cb-${k.replace(/[A-Z]/g, (m) => '-' + m.toLowerCase())}: ${v};`).join('\n')}
  --cb-font-display: "Bricolage Grotesque", ui-rounded, system-ui, sans-serif;
  --cb-font-text: "Bricolage Grotesque", ui-sans-serif, system-ui, sans-serif;
  --cb-font-mono: "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace;
  --cb-radius-ui: ${tokens.radius.ui};
  --cb-radius-panel: ${tokens.radius.panel};
  --cb-ease-quick: ${tokens.motion.quick};
  --cb-ease-settle: ${tokens.motion.settle};
}
`);

// ---------- PNG exports ----------
for (const name of Object.keys(EXPRESSIONS)) png(`mascot/heads/${name}.svg`, `emoji/bean-${name}.png`, 128);
for (const name of Object.keys(POSES)) png(`mascot/flat/pose-${name}.svg`, `emoji/bean-${name}.png`, 128);
png('mascot/turnaround/front.svg', 'png/bean-front-1024.png', 1024);
png('mascot/turnaround.svg', 'png/bean-turnaround.png', 2048, 512);
png('mascot/poses/hello.svg', 'png/bean-hello-1024.png', 1024);
png('logo/app-icon.svg', 'png/app-icon-1024.png', 1024);
png('logo/app-icon.svg', 'png/app-icon-180.png', 180);
png('logo/favicon.svg', 'png/favicon-32.png', 32);
png('social/og-card.svg', 'png/og-card.png', 1200, 630);

// ---------- kit page ----------
const img = (src, alt, cls = '') => `<img src="${src}" alt="${alt}"${cls ? ` class="${cls}"` : ''} loading="lazy">`;
const swatches = Object.entries(tokens.color).map(([k, t]) => {
  const dark = luminance(t.value) < 0.3;
  return `<li class="swatch" style="--c:${t.value}"><span class="chip${dark ? ' dark' : ''}">${k}</span><code>${t.value}</code><span class="role">${t.role}</span><span class="ratio">${t.onCrema}:1 on crema · ${t.onEspresso}:1 on espresso</span></li>`;
}).join('\n');
const html = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="theme-color" content="${COLOR.crema}">
<title>Coffee Bean brand kit</title>
<link rel="icon" href="logo/favicon.svg">
<link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wdth,wght@12..96,75..100,300..800&family=JetBrains+Mono:wght@400;600&display=swap" rel="stylesheet">
<link rel="stylesheet" href="tokens.css">
<style>
  * { box-sizing: border-box; }
  html { color-scheme: light; }
  body { margin: 0; background: var(--cb-crema); color: var(--cb-espresso); font: 400 17px/1.55 var(--cb-font-text); font-optical-sizing: auto; -webkit-font-smoothing: antialiased; }
  main { max-width: 1180px; margin: 0 auto; padding: 0 32px 120px; }
  header.top { display: flex; align-items: center; justify-content: space-between; padding: 28px 0; border-bottom: 1.5px solid var(--cb-espresso); }
  header.top img { height: 40px; }
  header.top p { margin: 0; color: var(--cb-roast-deep); }
  h1, h2, h3 { font-family: var(--cb-font-display); font-variation-settings: "wdth" 88; letter-spacing: -0.02em; text-wrap: balance; margin: 0; }
  h1 { font-size: clamp(48px, 8vw, 104px); font-weight: 800; line-height: 0.95; }
  h2 { font-size: 40px; font-weight: 800; line-height: 1.05; }
  h3 { font-size: 20px; font-weight: 700; letter-spacing: -0.01em; }
  p { max-width: 62ch; }
  section { padding: 96px 0 0; }
  section > header { display: grid; grid-template-columns: 220px 1fr; gap: 32px; align-items: baseline; margin-bottom: 40px; }
  section > header span { font-weight: 600; color: var(--cb-roast-deep); font-variant-numeric: tabular-nums; }
  .hero { display: grid; grid-template-columns: 1.1fr 1fr; gap: 48px; align-items: center; padding-top: 56px; }
  .hero img { width: 100%; max-width: 520px; justify-self: end; }
  .hero .lede { font-size: 22px; line-height: 1.45; margin-top: 24px; }
  @media (prefers-reduced-motion: no-preference) {
    .hero img { animation: hop 620ms var(--cb-ease-settle) both 120ms; transform-origin: 50% 100%; }
    @keyframes hop { from { opacity: 0; transform: translateY(28px) scale(0.94); } to { opacity: 1; transform: none; } }
  }
  dl.traits { display: grid; grid-template-columns: repeat(3, 1fr); gap: 0 32px; margin: 40px 0 0; }
  dl.traits div { border-top: 1.5px solid var(--cb-espresso); padding-top: 12px; }
  dt { font-weight: 700; } dd { margin: 4px 0 0; color: var(--cb-roast-deep); }
  .row { display: grid; gap: 8px; }
  .row.four { grid-template-columns: repeat(4, 1fr); }
  .row.six { grid-template-columns: repeat(3, 1fr); gap: 24px 8px; }
  figure { margin: 0; }
  figure img { width: 100%; display: block; }
  figcaption { font-size: 15px; padding-top: 6px; }
  figcaption b { display: block; font-weight: 700; }
  figcaption span { color: var(--cb-roast-deep); }
  .states { border-top: 1.5px solid var(--cb-espresso); }
  .states figure { display: grid; grid-template-columns: 112px 160px 1fr; align-items: center; gap: 24px; border-bottom: 1px solid var(--cb-oat); padding: 8px 0; }
  .states figure img { width: 112px; }
  .states code { font: 500 14px var(--cb-font-mono); color: var(--cb-roast-deep); }
  .wide { width: 100%; display: block; background: var(--cb-foam); border-radius: var(--cb-radius-panel); }
  .split { display: grid; grid-template-columns: 1fr 1fr; gap: 32px; align-items: start; }
  .logos { display: grid; grid-template-columns: 1fr 1fr; gap: 8px; }
  .logos > div { padding: 48px 32px; display: grid; place-items: center; min-height: 220px; border-radius: var(--cb-radius-panel); }
  .logos .light { background: var(--cb-foam); } .logos .dark { background: var(--cb-espresso); } .logos .roast { background: var(--cb-roast); }
  .logos img { max-width: 100%; max-height: 96px; }
  .logos .sizes { display: flex; align-items: end; gap: 28px; } .logos .sizes img { max-height: none; }
  ul.swatches { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: repeat(4, 1fr); gap: 24px 16px; }
  .swatch { display: grid; gap: 4px; font-size: 14px; }
  .swatch .chip { background: var(--c); height: 96px; border-radius: var(--cb-radius-ui); padding: 10px; font-weight: 700; border: 1px solid rgb(42 26 18 / 0.12); }
  .swatch .chip.dark { color: var(--cb-foam); }
  .swatch code { font: 500 13px var(--cb-font-mono); }
  .swatch .role { color: var(--cb-espresso); } .swatch .ratio { color: var(--cb-roast-deep); font-variant-numeric: tabular-nums; font-size: 13px; }
  .type .display { font-family: var(--cb-font-display); font-weight: 800; font-variation-settings: "wdth" 88; font-size: 88px; line-height: 1; letter-spacing: -0.03em; }
  .type .text { font-size: 20px; max-width: 52ch; }
  pre, code.cmd { font: 500 15px/1.6 var(--cb-font-mono); }
  pre { background: var(--cb-espresso); color: var(--cb-crema); padding: 20px 24px; border-radius: var(--cb-radius-panel); overflow-x: auto; }
  pre .p { color: var(--cb-latte); }
  .button { display: inline-flex; align-items: center; height: 44px; padding: 0 20px; border-radius: var(--cb-radius-ui); background: var(--cb-tomato); color: var(--cb-foam); font-weight: 700; text-decoration: none; transition: transform var(--cb-ease-quick); }
  .button:hover { transform: translateY(-2px); } .button:focus-visible { outline: 3px solid var(--cb-espresso); outline-offset: 3px; }
  .button.ghost { background: transparent; color: var(--cb-espresso); box-shadow: inset 0 0 0 1.5px var(--cb-espresso); }
  .emoji { display: flex; flex-wrap: wrap; gap: 12px; } .emoji img { width: 72px; height: 72px; }
  .rules { display: grid; grid-template-columns: 1fr 1fr; gap: 32px; }
  .rules ul { margin: 0; padding-left: 20px; } .rules li { margin: 6px 0; }
  table { border-collapse: collapse; width: 100%; font-size: 15px; } th, td { text-align: left; padding: 10px 12px 10px 0; border-bottom: 1px solid var(--cb-oat); vertical-align: top; } th { border-bottom: 1.5px solid var(--cb-espresso); }
  td code { font: 500 13px var(--cb-font-mono); }
  a { color: var(--cb-tomato-deep); text-underline-offset: 3px; }
  footer { margin-top: 120px; padding-top: 24px; border-top: 1.5px solid var(--cb-espresso); color: var(--cb-roast-deep); font-size: 15px; }
  @media (max-width: 860px) {
    .hero, .split, .rules, .logos { grid-template-columns: 1fr; } .hero img { justify-self: center; }
    section > header { grid-template-columns: 1fr; gap: 8px; }
    .row.four, ul.swatches { grid-template-columns: repeat(2, 1fr); } .row.six { grid-template-columns: repeat(2, 1fr); }
    dl.traits { grid-template-columns: 1fr; gap: 16px; } .states figure { grid-template-columns: 72px 1fr; } .states figure p { grid-column: 1 / -1; margin: 0; }
    .type .display { font-size: 56px; }
  }
</style>
</head>
<body>
<main>
<header class="top"><img src="logo/lockup.svg" alt="Coffee Bean"><p>Brand kit, version 1</p></header>

<div class="hero">
  <div>
    <h1>Meet Bean.</h1>
    <p class="lede">Bean is the calm craftsperson behind Coffee Bean: a cream plush who wears coffee-bean headphones. You hand over a request and Bean plans it, builds it, tests it and comes back with a reviewed pull request.</p>
    <dl class="traits">
      <div><dt>Calm</dt><dd>Never rushes and never panics. A failed check gets a shrug and a fix.</dd></div>
      <div><dt>Capable</dt><dd>Does the boring parts so you don’t have to. The factory runs while you rest.</dd></div>
      <div><dt>Honest</dt><dd>Says what it checked and what it didn’t. Asks when only you can decide.</dd></div>
    </dl>
  </div>
  ${img('mascot/poses/hello.svg', 'Bean waving hello')}
</div>

<section id="turnaround">
  <header><span>01 Turnaround</span><div><h2>One bean, four angles</h2><p>Every view shares the same crown, headband, eye line and base. Build new art from these, not from memory.</p></div></header>
  ${img('mascot/turnaround.svg', 'Bean from the front, three-quarter, side and back', 'wide')}
  <div class="split" style="margin-top:32px">
    ${img('mascot/construction.svg', 'Construction guide with proportions', 'wide')}
    <div>
      <h3>Proportions</h3>
      <table>
        <tr><th>Part</th><th>Rule</th></tr>
        <tr><td>Silhouette</td><td>A tall dome hood that runs almost straight down into a softly flared torso. The hood is about 0.85 of the torso width. No neck.</td></tr>
        <tr><td>Face</td><td>A wide squircle set flush in the hood, with warm skin and a soft shadow from the hood. Small dot eyes set wide apart and low, a small mouth, and soft pink blush.</td></tr>
        <tr><td>Arms</td><td>Long, thick sausages that hang clear of the body from the shoulders to the hips. No fingers.</td></tr>
        <tr><td>Legs</td><td>Two short, thick, separate legs with flat soles and a gap between them.</td></tr>
        <tr><td>Headphones</td><td>A roast headband over the hood, with two roasted coffee beans as ear cups. Each cup shows the latte S-crease facing out. Each cup is the logo mark.</td></tr>
        <tr><td>Fur</td><td>Dense, short cream plush, lit softly from the upper left. A smooth version with the same shapes is used for icons and emoji.</td></tr>
        <tr><td>Accessories</td><td>Only the headphones. Bean never takes them off and never adds anything else.</td></tr>
      </table>
    </div>
  </div>
</section>

<section id="expressions">
  <header><span>02 Expressions</span><div><h2>Every face is a product state</h2><p>Use the face that matches what Coffee Bean is doing. Don’t pick one because it looks cute.</p></div></header>
  <div class="states">
  ${Object.entries(EXPRESSIONS).map(([k, e]) => `<figure>${img(`mascot/heads/${k}.svg`, `Bean ${k}`)}<figcaption><b>${e.state}</b><code>${k}</code></figcaption><p>${e.note}</p></figure>`).join('\n  ')}
  </div>
</section>

<section id="poses">
  <header><span>03 Poses</span><div><h2>What Bean does</h2><p>Each pose stands for a Coffee Bean capability. Put it next to the feature it names.</p></div></header>
  <div class="row six">
  ${Object.entries(POSES).map(([k, p]) => `<figure>${img(`mascot/poses/${k}.svg`, `Bean, ${p.label} pose`)}<figcaption><b>${p.label}</b><span>${p.use}</span></figcaption></figure>`).join('\n  ')}
  </div>
</section>

<section id="logo">
  <header><span>04 Logo</span><div><h2>The mark is Bean’s ear cup</h2><p>The logo is one of Bean’s headphone cups: a roasted coffee bean with its S-shaped crease. It works at 16 pixels, where a face could not, and it ties the logo to the character without putting Bean in the logo.</p></div></header>
  <div class="logos">
    <div class="light">${img('logo/lockup.svg', 'Coffee Bean lockup on light')}</div>
    <div class="dark">${img('logo/lockup-dark.svg', 'Coffee Bean lockup on dark')}</div>
    <div class="light">${img('logo/lockup-stacked.svg', 'Stacked lockup')}</div>
    <div class="light"><div class="sizes">${img('logo/mark.svg', '64 pixel mark')}<img src="logo/mark.svg" alt="32 pixel mark" width="32"><img src="logo/mark.svg" alt="16 pixel mark" width="16">${img('png/app-icon-180.png', 'App icon')}</div></div>
  </div>
  <div class="rules" style="margin-top:32px">
    <div><h3>Clear space and size</h3><ul><li>Leave clear space equal to the mark’s width on every side of the lockup.</li><li>Use the lockup at 24px tall or larger. Below that, use the mark by itself. The mark works down to 16px.</li><li>The wordmark is always lowercase: <b>coffee bean</b>. In sentences, write Coffee Bean.</li></ul></div>
    <div><h3>Colour</h3><ul><li>Espresso on light backgrounds, crema on dark ones.</li><li>The mark can sit on roast in branded surfaces.</li><li>Never put the logo on tomato. That colour is for actions.</li></ul></div>
  </div>
</section>

<section id="color">
  <header><span>05 Colour</span><div><h2>Roasted, not burnt</h2><p>Coffee Bean’s colours are warm neutrals with one loud accent. Tomato appears at most once per view, as the primary action. Bean itself only carries it as a blush. The contrast ratios below are calculated, not estimated.</p></div></header>
  <ul class="swatches">
${swatches}
  </ul>
</section>

<section id="type" class="type">
  <header><span>06 Type</span><div><h2>One family, two moods</h2><p>Bricolage Grotesque at 800 weight and 88 width for headlines. The same family, upright and plain, for body text. JetBrains Mono only for things you type.</p></div></header>
  <div class="display">Requests in. Reviewed PRs out.</div>
  <p class="text">Bean reads the repo, asks about the decisions only you can make, then plans, builds, tests and opens the pull request. You review one diff instead of babysitting a chat.</p>
  <pre><span class="p">$</span> curl -fsSL https://raw.githubusercontent.com/0xroylee/coffee-bean/main/install.sh | sh</pre>
  <p><a class="button" href="#">Install Coffee Bean</a> &nbsp; <a class="button ghost" href="#">Read the handbook</a></p>
  <table>
    <tr><th>Role</th><th>Settings</th><th>Use</th></tr>
    <tr><td>Display</td><td><code>800 · wdth 88 · opsz 96 · −2% tracking</code></td><td>Headlines, the wordmark</td></tr>
    <tr><td>Text</td><td><code>400–600 · opsz auto · 1.55 leading</code></td><td>Body, UI labels, buttons</td></tr>
    <tr><td>Mono</td><td><code>JetBrains Mono 400–600</code></td><td>Commands, code, file paths. Never for decoration.</td></tr>
  </table>
</section>

<section id="small">
  <header><span>07 Small sizes</span><div><h2>Emoji and status icons</h2><p>128-pixel PNGs ready to upload as custom emoji in Lark, Slack or GitHub. They use the smooth head crops in <code>mascot/heads/</code>, which keep the face readable at small sizes. Use the flat SVGs in <code>mascot/flat/</code> where the plush texture would turn to noise.</p></div></header>
  <div class="emoji">${[...Object.keys(EXPRESSIONS), ...Object.keys(POSES)].map((k) => `<img src="emoji/bean-${k}.png" alt=":bean-${k}:" title=":bean-${k}:">`).join('')}</div>
</section>

<section id="rules">
  <header><span>08 Usage</span><div><h2>Keep Bean on model</h2><p>Bean is warm but never filler. If removing Bean from a screen loses nothing, remove it.</p></div></header>
  ${img('mascot/donts.svg', 'Four misuses: stretched, recoloured, extra accessories, boxed into an icon tile', 'wide')}
  <div class="rules" style="margin-top:32px">
    <div><h3>Do</h3><ul><li>Match the expression to the real state of the run.</li><li>Use one Bean per view.</li><li>Use the smooth head crops for icons and emoji.</li><li>Keep generous space around Bean. It is round, so let it breathe.</li></ul></div>
    <div><h3>Don’t</h3><ul><li>Stretch, squash or rotate Bean beyond a 10° tilt.</li><li>Recolour Bean or add gradients behind it.</li><li>Remove the headphones, or add clothes, hats or glasses.</li><li>Use Bean on billing, security or error-detail screens, or as the logo.</li></ul></div>
  </div>
</section>

<section id="files">
  <header><span>09 Files</span><div><h2>Everything in this kit</h2><p>Edit <code>brand/scripts/bean.mjs</code> and run <code>node brand/scripts/build.mjs</code> to regenerate it all. For 3D plush renders, follow the <a href="3d-prompt-pack.md">3D prompt pack</a>.</p></div></header>
  <table>
    <tr><th>Folder</th><th>Contents</th></tr>
    <tr><td><code>logo/</code></td><td>Mark, lockups (light, dark, stacked), wordmark, favicon, app icons</td></tr>
    <tr><td><code>mascot/turnaround/</code></td><td>Front, three-quarter, side, back</td></tr>
    <tr><td><code>mascot/expressions/</code></td><td>Eight plush expressions, one per product state</td></tr>
    <tr><td><code>mascot/heads/</code></td><td>Smooth head-and-shoulders crops for emoji and status icons</td></tr>
    <tr><td><code>mascot/flat/</code></td><td>The same expressions without texture, for small sizes</td></tr>
    <tr><td><code>mascot/poses/</code></td><td>Hello, Benchmark, Blueprint, Automation, Review, Shipped</td></tr>
    <tr><td><code>social/</code></td><td>README hero (light and dark), Open Graph card</td></tr>
    <tr><td><code>emoji/</code></td><td>128px PNG custom emoji</td></tr>
    <tr><td><code>png/</code></td><td>Raster exports for tools that can’t take SVG</td></tr>
    <tr><td><code>tokens.css</code>, <code>tokens.json</code></td><td>Colour, type, radius and motion tokens</td></tr>
  </table>
</section>

<footer>Coffee Bean brand kit. Wordmark set in Bricolage Grotesque (SIL Open Font License) and converted to outlines.</footer>
</main>
</body>
</html>
`;
out('index.html', html);
console.log(`Wrote ${written.length} files under brand/`);
