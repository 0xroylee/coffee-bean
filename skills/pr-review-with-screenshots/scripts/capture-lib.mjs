// Pure helpers for capture.mjs: arguments, manifest validation, shot planning,
// pass-to-pass diffing and the markdown summary. No Playwright and no file I/O,
// so tests run without a browser. `layoutProbe` runs inside the page.

export const usage = 'node capture.mjs --manifest FILE.json --project DIR --out DIR [--only ID,ID] [--timeout SECONDS]';

const ACTIONS = { click: [], fill: ['value'], select: ['value'], press: ['key'], waitFor: [], wait: [] };
const SAFE_NAME = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;
const MAX_LISTED = 5;

export function parseCliArgs(argv) {
  const opts = { only: null, timeout: 300 };
  for (let i = 0; i < argv.length; i++) {
    const flag = argv[i];
    const value = argv[i + 1];
    if (!['--manifest', '--project', '--out', '--only', '--timeout'].includes(flag)) throw new Error('Unknown argument: ' + flag);
    if (value === undefined || value.startsWith('--')) throw new Error('Missing value for ' + flag);
    i++;
    if (flag === '--only') opts.only = value.split(',').map(s => s.trim()).filter(Boolean);
    else if (flag === '--timeout') {
      opts.timeout = Number(value);
      if (!Number.isFinite(opts.timeout) || opts.timeout <= 0) throw new Error('--timeout must be a positive number of seconds');
    } else opts[flag.slice(2)] = value;
  }
  for (const key of ['manifest', 'project', 'out']) if (!opts[key]) throw new Error('Missing --' + key);
  return opts;
}

// Returns { manifest, errors }. `resolvePath` turns a manifest-relative path into an absolute one.
export function validateManifest(raw, resolvePath = p => p) {
  const errors = [];
  const err = (where, msg) => errors.push(where + ': ' + msg);
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return { manifest: null, errors: ['manifest: must be a JSON object'] };

  if (typeof raw.baseUrl !== 'string' || !/^(https?|file):\/\//.test(raw.baseUrl)) err('baseUrl', 'must be an http(s):// or file:// URL');

  let storageState = null;
  if (raw.storageState === undefined || raw.storageState === null) storageState = null;
  else if (typeof raw.storageState === 'string') storageState = resolvePath(raw.storageState);
  else if (typeof raw.storageState === 'object' && !Array.isArray(raw.storageState)) {
    storageState = {};
    for (const [role, file] of Object.entries(raw.storageState)) {
      if (typeof file !== 'string' || !file) err('storageState.' + role, 'must be a file path');
      else storageState[role] = resolvePath(file);
    }
  } else err('storageState', 'must be a path or a { role: path } map');

  if (raw.contextOptions !== undefined && (typeof raw.contextOptions !== 'object' || Array.isArray(raw.contextOptions) || raw.contextOptions === null))
    err('contextOptions', 'must be an object');

  const viewports = [];
  if (!Array.isArray(raw.viewports) || raw.viewports.length === 0) err('viewports', 'must be a non-empty array');
  else raw.viewports.forEach((v, i) => {
    const where = 'viewports[' + i + ']';
    if (!v || typeof v.name !== 'string' || !SAFE_NAME.test(v.name)) return err(where, 'name must match ' + SAFE_NAME);
    if (viewports.some(o => o.name === v.name)) return err(where, 'duplicate name ' + v.name);
    for (const dim of ['width', 'height'])
      if (!Number.isInteger(v[dim]) || v[dim] <= 0) return err(where, dim + ' must be a positive integer');
    viewports.push({ name: v.name, width: v.width, height: v.height });
  });
  const viewportNames = new Set(viewports.map(v => v.name));

  const screens = [];
  const seenIds = new Set();
  if (!Array.isArray(raw.screens) || raw.screens.length === 0) err('screens', 'must be a non-empty array');
  else raw.screens.forEach((s, i) => {
    const where = 'screens[' + i + ']';
    if (!s || typeof s.id !== 'string' || !SAFE_NAME.test(s.id) || s.id.includes('__'))
      return err(where, 'id must match ' + SAFE_NAME + ' without "__"');
    if (seenIds.has(s.id)) return err(where, 'duplicate id ' + s.id);
    seenIds.add(s.id);
    if (typeof s.path !== 'string') return err(where, 'path must be a string');
    if (s.role !== undefined) {
      if (typeof s.role !== 'string') return err(where, 'role must be a string');
      if (!storageState || typeof storageState === 'string' || !(s.role in storageState))
        return err(where, 'role "' + s.role + '" needs an entry in the storageState map');
    }
    if (s.waitFor !== undefined && (typeof s.waitFor !== 'string' || !s.waitFor)) return err(where, 'waitFor must be a selector or "networkidle"');
    if (s.fullPage !== undefined && typeof s.fullPage !== 'boolean') return err(where, 'fullPage must be a boolean');
    let only = null;
    if (s.viewports !== undefined) {
      if (!Array.isArray(s.viewports) || s.viewports.length === 0) return err(where, 'viewports must be a non-empty array of names');
      const unknown = s.viewports.filter(n => !viewportNames.has(n));
      if (unknown.length) return err(where, 'unknown viewports ' + unknown.join(', '));
      only = s.viewports;
    }
    const actions = [];
    if (s.actions !== undefined && !Array.isArray(s.actions)) return err(where, 'actions must be an array');
    for (const [j, a] of (s.actions ?? []).entries()) {
      const aw = where + '.actions[' + j + ']';
      const kinds = a && typeof a === 'object' ? Object.keys(a).filter(k => k in ACTIONS) : [];
      if (kinds.length !== 1) { err(aw, 'needs exactly one of ' + Object.keys(ACTIONS).join('/')); continue; }
      const type = kinds[0];
      if (type === 'wait') {
        if (!Number.isInteger(a.wait) || a.wait < 0 || a.wait > 10000) { err(aw, 'wait must be 0..10000 ms'); continue; }
      } else if (typeof a[type] !== 'string' || !a[type]) { err(aw, type + ' needs a selector'); continue; }
      const missing = ACTIONS[type].filter(k => typeof a[k] !== 'string');
      if (missing.length) { err(aw, type + ' needs string ' + missing.join(', ')); continue; }
      actions.push({ type, target: a[type], value: a.value, key: a.key });
    }
    screens.push({
      id: s.id, path: s.path, role: s.role ?? null, waitFor: s.waitFor ?? null,
      fullPage: s.fullPage ?? true, viewports: only, actions,
    });
  });

  if (errors.length) return { manifest: null, errors };
  return {
    manifest: { baseUrl: raw.baseUrl, storageState, contextOptions: raw.contextOptions ?? {}, viewports, screens },
    errors,
  };
}

export const shotKey = (id, viewport) => id + '__' + viewport;

export function screenUrl(baseUrl, screenPath) {
  if (/^[a-z][a-z0-9+.-]*:\/\//i.test(screenPath)) return screenPath;
  if (!screenPath) return baseUrl;
  return baseUrl.replace(/\/+$/, '') + '/' + screenPath.replace(/^\/+/, '');
}

export function storageStateFor(manifest, screen) {
  if (!manifest.storageState) return null;
  if (typeof manifest.storageState === 'string') return manifest.storageState;
  return screen.role ? manifest.storageState[screen.role] : null;
}

// Shots to capture this pass, in manifest order. Throws on an unknown --only id.
export function planShots(manifest, only = null) {
  if (only) {
    const unknown = only.filter(id => !manifest.screens.some(s => s.id === id));
    if (unknown.length) throw new Error('--only names unknown screens: ' + unknown.join(', '));
  }
  const shots = [];
  for (const screen of manifest.screens) {
    if (only && !only.includes(screen.id)) continue;
    for (const v of manifest.viewports) {
      if (screen.viewports && !screen.viewports.includes(v.name)) continue;
      shots.push({ id: screen.id, viewport: v.name, file: shotKey(screen.id, v.name) + '.png', screen, size: v });
    }
  }
  return shots;
}

// Marks each captured shot against the previous pass and carries forward shots
// that this pass skipped (--only) but the manifest still lists.
export function mergeWithPrevious(captured, previousShots, manifest) {
  const prev = new Map((previousShots ?? []).map(s => [shotKey(s.id, s.viewport), s]));
  const shots = captured.map(s => {
    const before = prev.get(shotKey(s.id, s.viewport));
    let change;
    if (!s.sha256) change = 'error';
    else if (!before?.sha256) change = 'new';
    else change = before.sha256 === s.sha256 ? 'same' : 'changed';
    return { ...s, change, changed: change === 'new' || change === 'changed', carried: false };
  });
  const done = new Set(shots.map(s => shotKey(s.id, s.viewport)));
  const wanted = new Set(planShots(manifest).map(s => shotKey(s.id, s.viewport)));
  for (const [key, s] of prev) {
    if (done.has(key) || !wanted.has(key)) continue;
    shots.push({ ...s, change: 'same', changed: false, carried: true });
  }
  const order = [...wanted];
  shots.sort((a, b) => order.indexOf(shotKey(a.id, a.viewport)) - order.indexOf(shotKey(b.id, b.viewport)));
  return shots;
}

export function issuesOf(shot) {
  const out = [];
  if (shot.error) out.push({ kind: 'capture-error', detail: shot.error });
  if (shot.status !== null && shot.status !== undefined && shot.status >= 400) out.push({ kind: 'http-status', detail: String(shot.status) });
  for (const message of shot.consoleErrors ?? []) out.push({ kind: 'console-error', detail: message });
  for (const f of shot.findings ?? []) out.push({ kind: f.kind, detail: [f.path, f.text && JSON.stringify(f.text), f.detail].filter(Boolean).join(' ') });
  return out;
}

export function summarize(shots, { outDir = '.', hasPrevious = false } = {}) {
  const count = pred => shots.filter(pred).length;
  const flagged = shots.filter(s => issuesOf(s).length);
  const changed = shots.filter(s => s.change === 'changed');
  const added = shots.filter(s => s.change === 'new');
  const open = shots.filter(s => !s.carried && (s.changed || issuesOf(s).length) && s.sha256);
  const lines = [
    '# Capture summary', '',
    `Output: ${outDir}`,
    `Shots: ${shots.length} (captured ${count(s => !s.carried)}, carried ${count(s => s.carried)}). ` +
      `Changed ${changed.length}, new ${added.length}, same ${count(s => s.change === 'same' && !s.carried)}, errors ${count(s => s.error)}. ` +
      `Flagged ${flagged.length}.`,
  ];
  if (!hasPrevious) lines.push('No previous pass: every captured shot is new.');
  lines.push('', '## Open these PNGs');
  if (!open.length) lines.push('None: nothing changed and nothing was flagged.');
  for (const s of open) {
    const why = [s.change === 'changed' ? 'changed (previous copy in previous/)' : s.change === 'new' && hasPrevious ? 'new' : null,
      issuesOf(s).length ? issuesOf(s).length + ' finding(s)' : null].filter(Boolean).join(', ');
    lines.push(`- ${s.file}${why ? ' — ' + why : ''}`);
  }
  lines.push('', '## Findings by shot');
  if (!flagged.length) lines.push('None.');
  for (const s of flagged) {
    const issues = issuesOf(s);
    lines.push(`### ${shotKey(s.id, s.viewport)}${s.carried ? ' (carried from previous pass)' : ''}`);
    for (const i of issues.slice(0, MAX_LISTED)) lines.push(`- ${i.kind}: ${oneLine(i.detail)}`);
    if (issues.length > MAX_LISTED) lines.push(`- … ${issues.length - MAX_LISTED} more in results.json`);
  }
  return lines.join('\n') + '\n';
}

const oneLine = text => String(text).replace(/\s+/g, ' ').slice(0, 200);

// Runs in the page via page.evaluate. Must stay self-contained (no closures).
export function layoutProbe(limit = 20) {
  const findings = [];
  const root = document.documentElement;
  const viewRight = root.clientWidth;
  const add = f => { if (findings.length < limit * 4) findings.push(f); };
  const snippet = el => (el.innerText || el.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  const cssPath = el => {
    const parts = [];
    for (let n = el; n && n.nodeType === 1 && n !== root && n !== document.body && parts.length < 4; n = n.parentElement) {
      let part = n.tagName.toLowerCase();
      if (n.id && /^[A-Za-z][\w-]*$/.test(n.id)) { parts.unshift(part + '#' + n.id); break; }
      const classes = [...n.classList].filter(c => /^[A-Za-z_-][\w-]*$/.test(c)).slice(0, 2);
      if (classes.length) part += '.' + classes.join('.');
      parts.unshift(part);
    }
    return parts.join(' > ');
  };
  const visible = (el, style) => {
    if (style.display === 'none' || style.visibility === 'hidden' || style.visibility === 'collapse' || Number(style.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const clipsX = style => ['auto', 'scroll', 'hidden', 'clip'].includes(style.overflowX);

  if (root.scrollWidth > viewRight + 1)
    add({ kind: 'overflow-document', path: 'html', text: '', detail: `scrollWidth ${root.scrollWidth} > viewport ${viewRight}` });

  const elements = [...document.body.querySelectorAll('*')].slice(0, 6000);
  const reported = new Set();
  let overflowCount = 0, clipCount = 0;
  for (const el of elements) {
    if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'BR'].includes(el.tagName)) continue;
    const style = getComputedStyle(el);
    if (!visible(el, style)) continue;
    const r = el.getBoundingClientRect();

    // Crosses the right edge (fully off-screen elements are parked drawers, not overflow).
    if (overflowCount < limit && r.left < viewRight && r.right > viewRight + 1 && style.position !== 'fixed') {
      let contained = false;
      for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
        if (reported.has(p) || clipsX(getComputedStyle(p))) { contained = true; break; }
      }
      if (!contained) {
        reported.add(el); overflowCount++;
        add({ kind: 'overflow-element', path: cssPath(el), text: snippet(el), detail: `right ${Math.round(r.right)} > ${viewRight}` });
      }
    }

    // Clipped or ellipsized text in an element that owns text.
    if (clipCount < limit) {
      const ownsText = [...el.childNodes].some(n => n.nodeType === 3 && n.textContent.trim());
      if (ownsText) {
        const xClip = (clipsX(style) || style.textOverflow === 'ellipsis') && el.scrollWidth > el.clientWidth + 1;
        const yClip = ['hidden', 'clip'].includes(style.overflowY) && el.scrollHeight > el.clientHeight + 1;
        if (xClip || yClip) {
          clipCount++;
          const how = style.textOverflow === 'ellipsis' && xClip ? 'ellipsis' : yClip && !xClip ? 'clipped vertically' : 'clipped horizontally';
          add({ kind: 'text-clipped', path: cssPath(el), text: snippet(el), detail: how + (el.title ? ' (has title)' : '') });
        }
      }
    }
  }

  // CJK orphan: last line of a wrapped block holds one CJK character.
  const cjk = /[぀-ヿ㐀-䶿一-鿿豈-﫿가-힯]/;
  const blocks = new Set();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n && blocks.size < 400; n = walker.nextNode()) {
    if (!cjk.test(n.textContent)) continue;
    let b = n.parentElement;
    while (b && b !== document.body && getComputedStyle(b).display.startsWith('inline')) b = b.parentElement;
    if (b) blocks.add(b);
  }
  let orphanCount = 0;
  const range = document.createRange();
  for (const b of blocks) {
    if (orphanCount >= limit) break;
    if (!visible(b, getComputedStyle(b)) || (b.textContent || '').length > 600) continue;
    const chars = [];
    const tw = document.createTreeWalker(b, NodeFilter.SHOW_TEXT);
    for (let t = tw.nextNode(); t; t = tw.nextNode()) {
      const s = t.textContent;
      for (let i = 0; i < s.length; i++) {
        if (/\s/.test(s[i])) continue;
        range.setStart(t, i); range.setEnd(t, i + 1);
        const rect = range.getClientRects()[0];
        if (rect && rect.width > 0) chars.push({ c: s[i], top: rect.top, height: rect.height });
      }
    }
    const lineTexts = [];
    let line = null;
    for (const ch of chars) {
      if (!line || ch.top > line.top + line.height * 0.5) { line = { top: ch.top, height: ch.height, text: '' }; lineTexts.push(line); }
      line.text += ch.c;
    }
    if (lineTexts.length < 2) continue;
    const last = lineTexts[lineTexts.length - 1].text;
    const letters = last.replace(/[\p{P}\p{S}]/gu, '');
    if (letters.length === 1 && cjk.test(letters)) {
      orphanCount++;
      add({ kind: 'cjk-orphan', path: cssPath(b), text: snippet(b), detail: `${lineTexts.length} lines, last line "${last}"` });
    }
  }
  return findings;
}
