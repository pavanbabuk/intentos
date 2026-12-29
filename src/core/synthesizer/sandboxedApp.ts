import type { SandboxedToolSpec } from '../types';
import { slugifyBranchKey } from '../layout';
import { composeLocalParametricSpec } from './parametricComposer';

export const SANDBOX_CSP =
  "default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data: blob:; connect-src 'none';";

export const SANDBOX_IFRAME_ATTRS = 'allow-scripts';

/**
 * Detects intents that benefit from a custom Tier B sandboxed interactive micro-app
 * rather than Tier A parametric sliders/curves alone.
 */
export function isVisualWidgetIntent(query: string): boolean {
  return /\b(oklch|contrast checker|color contrast|wcag|regex|regular expression|visual tester|swatch|palette picker|hue wheel|cron parser|json formatter)\b/i.test(
    query
  );
}

/**
 * Strips any external script/link tags or meta CSP overrides before wrapping
 * inside the mandatory strict-CSP sandbox document.
 */
export function sanitizeSandboxMarkup(html: string): string {
  return html
    .replace(/<meta[^>]*http-equiv=["']?Content-Security-Policy["']?[^>]*>/gi, '')
    .replace(/<script[^>]*\bsrc=[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<link[^>]*href=["']?https?:[^>]*>/gi, '');
}

/**
 * Builds the complete self-contained srcDoc HTML with mandatory strict CSP
 * and a typed postMessage bridge (intentos:ready, intentos:init, intentos:theme,
 * intentos:state-update, intentos:error).
 */
export function buildSandboxedSrcDoc(spec: SandboxedToolSpec): string {
  const safeBody = sanitizeSandboxMarkup(spec.htmlBody);
  const safeCss = spec.css.replace(/<\/style/gi, '');
  const safeJs = spec.js.replace(/<\/script/gi, '');

  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta http-equiv="Content-Security-Policy" content="${SANDBOX_CSP}" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>${spec.name.replace(/</g, '&lt;')}</title>
<style>
:root {
  --bg: #f7f6f2;
  --card: #ffffff;
  --subtle: #f0eee8;
  --border: #e6e4dd;
  --ink: #1a1918;
  --muted: #5c5852;
  --teal: #1c6b69;
  --teal-soft: #e6f2f1;
}
* { box-sizing: border-box; }
body {
  margin: 0;
  padding: 14px;
  font-family: Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
  background: var(--bg);
  color: var(--ink);
  font-size: 13px;
}
input, textarea, select, button { font: inherit; color: inherit; }
.mono { font-family: 'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace; font-variant-numeric: tabular-nums; }
${safeCss}
</style>
</head>
<body>
${safeBody}
<script>
(function() {
  var applyTheme = function(tokens) {
    if (!tokens || typeof tokens !== 'object') return;
    var root = document.documentElement;
    Object.keys(tokens).forEach(function(k) {
      root.style.setProperty(k, String(tokens[k]));
    });
  };

  window.IntentOSBridge = {
    emitState: function(state) {
      parent.postMessage({ type: 'intentos:state-update', payload: state }, '*');
    },
    onInit: null
  };

  window.addEventListener('error', function(ev) {
    parent.postMessage({ type: 'intentos:error', payload: { message: ev.message || 'Sandbox runtime error' } }, '*');
  });
  window.addEventListener('unhandledrejection', function(ev) {
    parent.postMessage({ type: 'intentos:error', payload: { message: String(ev.reason || 'Unhandled rejection') } }, '*');
  });

  window.addEventListener('message', function(ev) {
    var data = ev.data;
    if (!data || typeof data !== 'object') return;
    if (data.type === 'intentos:init' || data.type === 'intentos:theme') {
      if (data.theme) applyTheme(data.theme);
      if (data.type === 'intentos:init' && typeof window.IntentOSBridge.onInit === 'function') {
        window.IntentOSBridge.onInit(data.state || {});
      }
    }
  });

  try {
    ${safeJs}
    parent.postMessage({ type: 'intentos:ready', payload: { id: ${JSON.stringify(spec.id)} } }, '*');
  } catch (err) {
    parent.postMessage({ type: 'intentos:error', payload: { message: err && err.message ? err.message : String(err) } }, '*');
  }
})();
</script>
</body>
</html>`;
}

/**
 * Built-in Tier B Sandboxed Micro-App: OKLCH Contrast Checker (offline, zero deps).
 */
export function buildOklchContrastSpec(query: string): SandboxedToolSpec {
  const slug = slugifyBranchKey(query) || 'oklch-contrast';
  return {
    schemaVersion: 1,
    id: `gen.sandbox-oklch-${slug.slice(0, 18)}`,
    name: 'OKLCH Contrast Checker',
    subtitle: 'Interactive WCAG 2.1 contrast & perceptual lightness tester running inside a strict CSP iframe.',
    triggers: ['oklch', 'contrast checker', 'color contrast', 'wcag', 'contrast'],
    defaultTier: 'canvas',
    fallbackBrief: composeLocalParametricSpec('contrast checker weighted decision'),
    htmlBody: `
<div class="wrap">
  <div id="preview" class="preview">
    <div class="ratio mono" id="ratioVal">8.4:1</div>
    <div class="sample">The quiet editorial canvas keeps reading effortless.</div>
    <div class="badges">
      <span id="badgeAA" class="badge">AA Pass</span>
      <span id="badgeAAA" class="badge">AAA Pass</span>
    </div>
  </div>
  <div class="grid">
    <div class="panel">
      <div class="hd">Foreground (OKLCH)</div>
      <label><span class="lbl-row">Lightness <span class="mono" id="fgLv">0.20</span></span><input id="fgL" type="range" min="0" max="1" step="0.01" value="0.20" /></label>
      <label><span class="lbl-row">Chroma <span class="mono" id="fgCv">0.08</span></span><input id="fgC" type="range" min="0" max="0.30" step="0.01" value="0.08" /></label>
      <label><span class="lbl-row">Hue <span class="mono" id="fgHv">190°</span></span><input id="fgH" type="range" min="0" max="360" step="1" value="190" /></label>
    </div>
    <div class="panel">
      <div class="hd">Background (OKLCH)</div>
      <label><span class="lbl-row">Lightness <span class="mono" id="bgLv">0.97</span></span><input id="bgL" type="range" min="0" max="1" step="0.01" value="0.97" /></label>
      <label><span class="lbl-row">Chroma <span class="mono" id="bgCv">0.01</span></span><input id="bgC" type="range" min="0" max="0.20" step="0.01" value="0.01" /></label>
      <label><span class="lbl-row">Hue <span class="mono" id="bgHv">85°</span></span><input id="bgH" type="range" min="0" max="360" step="1" value="85" /></label>
    </div>
  </div>
</div>`,
    css: `
.wrap { display: flex; flex-direction: column; gap: 10px; }
.preview { border: 1px solid var(--border); border-radius: 12px; padding: 14px 16px; transition: background 120ms, color 120ms; }
.ratio { font-size: 28px; font-weight: 600; letter-spacing: -0.02em; }
.sample { margin-top: 4px; font-size: 13.5px; font-weight: 500; }
.badges { margin-top: 8px; display: flex; gap: 6px; }
.badge { padding: 2px 8px; border-radius: 999px; font-size: 11px; font-weight: 600; border: 1px solid currentColor; opacity: 0.9; }
.grid { display: grid; grid-template-columns: repeat(auto-fit, minmax(210px, 1fr)); gap: 10px; }
.panel { background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 11px 12px; display: flex; flex-direction: column; gap: 7px; }
.hd { font-size: 10.5px; text-transform: uppercase; letter-spacing: 0.05em; color: var(--muted); font-weight: 600; }
label { display: flex; flex-direction: column; gap: 2px; font-size: 11.5px; color: var(--muted); }
.lbl-row { display: flex; justify-content: space-between; align-items: baseline; }
.lbl-row .mono { color: var(--ink); font-weight: 500; }
input[type=range] { accent-color: var(--teal); width: 100%; margin: 0; }`,
    js: `
function oklchToSrgb(L, C, hDeg) {
  var h = (hDeg * Math.PI) / 180;
  var a = C * Math.cos(h);
  var b = C * Math.sin(h);
  var l_ = L + 0.3963377774 * a + 0.2158037573 * b;
  var m_ = L - 0.1055613458 * a - 0.0638541728 * b;
  var s_ = L - 0.0894841775 * a - 1.2914855480 * b;
  var l = l_*l_*l_, m = m_*m_*m_, s = s_*s_*s_;
  var lin = function(v) { return Math.max(0, Math.min(1, v)); };
  var R = lin(4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s);
  var G = lin(-1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s);
  var B = lin(-0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s);
  return { r: R, g: G, b: B };
}
function lum(c) { return 0.2126 * c.r + 0.7152 * c.g + 0.0722 * c.b; }
function toHex(v) { var n = Math.round(Math.pow(v, 1/2.2) * 255); return ('0' + n.toString(16)).slice(-2); }
var ids = ['fgL','fgC','fgH','bgL','bgC','bgH'];
function update(emit) {
  var fg = oklchToSrgb(+fgL.value, +fgC.value, +fgH.value);
  var bg = oklchToSrgb(+bgL.value, +bgC.value, +bgH.value);
  fgLv.textContent = (+fgL.value).toFixed(2);
  fgCv.textContent = (+fgC.value).toFixed(2);
  fgHv.textContent = fgH.value + '°';
  bgLv.textContent = (+bgL.value).toFixed(2);
  bgCv.textContent = (+bgC.value).toFixed(2);
  bgHv.textContent = bgH.value + '°';
  var L1 = Math.max(lum(fg), lum(bg)), L2 = Math.min(lum(fg), lum(bg));
  var ratio = (L1 + 0.05) / (L2 + 0.05);
  var fgHex = '#' + toHex(fg.r) + toHex(fg.g) + toHex(fg.b);
  var bgHex = '#' + toHex(bg.r) + toHex(bg.g) + toHex(bg.b);
  preview.style.color = fgHex;
  preview.style.background = bgHex;
  ratioVal.textContent = ratio.toFixed(2) + ':1';
  badgeAA.textContent = ratio >= 4.5 ? 'AA Pass' : 'AA Fail';
  badgeAAA.textContent = ratio >= 7.0 ? 'AAA Pass' : 'AAA Fail';
  if (emit) window.IntentOSBridge.emitState({ fgL: +fgL.value, fgC: +fgC.value, fgH: +fgH.value, bgL: +bgL.value, bgC: +bgC.value, bgH: +bgH.value, ratio: +ratio.toFixed(2) });
}
ids.forEach(function(id) { document.getElementById(id).addEventListener('input', function() { update(true); }); });
window.IntentOSBridge.onInit = function(st) {
  ids.forEach(function(id) { if (typeof st[id] === 'number') document.getElementById(id).value = String(st[id]); });
  update(false);
};
update(false);`,
  };
}

/**
 * Built-in Tier B Sandboxed Micro-App: Regex Visual Tester (offline, zero deps).
 */
export function buildRegexTesterSpec(query: string): SandboxedToolSpec {
  const slug = slugifyBranchKey(query) || 'regex-tester';
  return {
    schemaVersion: 1,
    id: `gen.sandbox-regex-${slug.slice(0, 18)}`,
    name: 'Regex Visual Tester',
    subtitle: 'Live pattern matching, flag toggles, and capture group inspection inside a strict CSP iframe.',
    triggers: ['regex', 'regular expression', 'regex tester', 'visual tester', 'pattern match'],
    defaultTier: 'canvas',
    fallbackBrief: composeLocalParametricSpec('regex validation checklist'),
    htmlBody: `
<div class="wrap">
  <div class="row">
    <input id="pat" class="mono" type="text" value="(\\w+):\\s*(\\d+)" placeholder="Regex pattern" aria-label="Regex pattern" />
    <input id="flg" class="mono flags" type="text" value="gi" placeholder="flags" aria-label="Regex flags" />
  </div>
  <textarea id="txt" rows="3" aria-label="Sample text">H100: 2990, A100: 1450, LFP: 185, Solid: 310</textarea>
  <div id="err" class="err" hidden></div>
  <div class="panel">
    <div class="hd">Highlighted Matches (<span id="cnt" class="mono">0</span>)</div>
    <div id="out" class="out mono"></div>
  </div>
</div>`,
    css: `
.wrap { display: flex; flex-direction: column; gap: 10px; }
.row { display: flex; gap: 8px; }
input, textarea { width: 100%; background: var(--card); border: 1px solid var(--border); border-radius: 10px; padding: 8px 10px; }
.flags { width: 72px; flex-shrink: 0; text-align: center; }
.panel { background: var(--card); border: 1px solid var(--border); border-radius: 12px; padding: 12px; }
.hd { font-size: 11px; text-transform: uppercase; letter-spacing: 0.05em; color: var(--muted); font-weight: 600; margin-bottom: 6px; }
.out { line-height: 1.7; white-space: pre-wrap; word-break: break-word; }
mark { background: var(--teal-soft); color: var(--teal); padding: 1px 4px; border-radius: 4px; border: 1px solid var(--teal); }
.err { color: #9c4221; background: #fcf5e6; border: 1px solid #e5ca9b; border-radius: 8px; padding: 6px 10px; font-size: 12px; }`,
    js: `
function esc(s) { return s.replace(/[&<>]/g, function(c) { return c==='&'?'&amp;':c==='<'?'&lt;':'&gt;'; }); }
function run(emit) {
  err.hidden = true;
  var p = pat.value, f = flg.value.replace(/[^gimsuy]/g, '');
  var text = txt.value;
  if (!p) { out.innerHTML = esc(text); cnt.textContent = '0'; return; }
  try {
    var re = new RegExp(p, f.indexOf('g') >= 0 ? f : f + 'g');
    var matches = [], html = '', last = 0, m;
    var guard = 0;
    while ((m = re.exec(text)) !== null && guard++ < 60) {
      if (m[0].length === 0) { re.lastIndex++; continue; }
      html += esc(text.slice(last, m.index)) + '<mark>' + esc(m[0]) + '</mark>';
      last = m.index + m[0].length;
      matches.push(m[0]);
    }
    html += esc(text.slice(last));
    out.innerHTML = html;
    cnt.textContent = String(matches.length);
    if (emit) window.IntentOSBridge.emitState({ pattern: p, flags: f, text: text, count: matches.length });
  } catch (e) {
    err.hidden = false;
    err.textContent = e.message;
    out.innerHTML = esc(text);
    cnt.textContent = '0';
  }
}
['pat','flg','txt'].forEach(function(id) { document.getElementById(id).addEventListener('input', function() { run(true); }); });
window.IntentOSBridge.onInit = function(st) {
  if (typeof st.pattern === 'string') pat.value = st.pattern;
  if (typeof st.flags === 'string') flg.value = st.flags;
  if (typeof st.text === 'string') txt.value = st.text;
  run(false);
};
run(false);`,
  };
}

export function composeLocalSandboxedSpec(query: string): SandboxedToolSpec {
  if (/\b(regex|regular expression|pattern)\b/i.test(query)) {
    return buildRegexTesterSpec(query);
  }
  return buildOklchContrastSpec(query);
}
