// Idioma de la app (español / inglés). Traduce el texto de la ventana al vuelo, así funciona con todo,
// también con las ventanas y mensajes que se arman después. En español no hace nada.
(function () {
  let lang = 'es';
  try { lang = localStorage.getItem('dzts-lang') || ((navigator.language || 'es').toLowerCase().startsWith('es') ? 'es' : 'en'); } catch (_) { }
  if (lang !== 'en') lang = 'es';
  const DICT = window.I18N_EN || {};
  const EXACT = new Map(), PATS = [];
  const norm = s => s.replace(/\s+/g, ' ').trim();
  const esc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const [es, en] of Object.entries(DICT)) {
    const k = norm(es);
    if (!k.includes('{}')) { EXACT.set(k, en); continue; }
    const chunks = k.split('{}');
    const anchor = chunks.reduce((a, c) => (c.trim().length > a.length ? c.trim() : a), '');
    if (anchor.length < 3) continue; // muy genérico: mejor no arriesgar
    PATS.push({ re: new RegExp('^' + chunks.map(esc).join('([\\s\\S]*?)') + '$'), en, anchor, n: chunks.length - 1, dot: k.includes('·') });
  }
  // también sin el ícono del principio ("📍 {} lugares" → "{} lugares"), por si el ícono va en otro lado
  for (const [es, en] of Object.entries(DICT)) {
    const a = norm(es).match(/^([^\p{L}\p{N}{"«¿¡(]+)\s*([\s\S]+)$/u), b = String(en).match(/^([^\p{L}\p{N}{"«¿¡(]+)\s*([\s\S]+)$/u);
    if (!a || !b || EXACT.has(a[2])) continue;
    if (!a[2].includes('{}')) { EXACT.set(a[2], b[2]); continue; }
    const chunks = a[2].split('{}'), anchor = chunks.reduce((x, c) => (c.trim().length > x.length ? c.trim() : x), '');
    if (anchor.length >= 3) PATS.push({ re: new RegExp('^' + chunks.map(esc).join('([\\s\\S]*?)') + '$'), en: b[2], anchor, n: chunks.length - 1, dot: a[2].includes('·') });
  }
  PATS.sort((a, b) => b.anchor.length - a.anchor.length);
  const cache = new Map();
  function tr(core, depth = 0) {
    if (EXACT.has(core)) return EXACT.get(core);
    if (cache.has(core)) return cache.get(core);
    let out = null;
    if (depth < 3 && /[a-záéíóúñ]{2,}/i.test(core)) {
      for (const p of PATS) {
        if (!core.includes(p.anchor)) continue;
        const m = core.match(p.re); if (!m) continue;
        if (!p.dot && m.slice(1).some(c => c && c.includes(' · '))) continue; // no mezclar partes separadas por ·
        let i = 0;
        out = p.en.replace(/\{\}/g, () => { const v = m[++i] || ''; const t = v.trim() ? tr(norm(v), depth + 1) : null; return t == null ? v : (v.match(/^\s*/)[0] + t + v.match(/\s*$/)[0]); });
        break;
      }
    }
    if (out == null && depth < 3 && core.includes(' · ')) { // varias partes juntas: "11 archivos · 61 eventos"
      const parts = core.split(' · '); let any = false;
      const tp = parts.map(x => { const r = tr(x.trim(), depth + 1) ?? symTr(x.trim(), depth + 1); if (r != null) any = true; return r ?? x; });
      if (any) out = tp.join(' · ');
    }
    if (cache.size < 20000) cache.set(core, out);
    return out;
  }
  // con un ícono o símbolo delante (⚠, ✔, 🧩…) o detrás (▾, →), o un punto/dos puntos al final
  function symTr(core, depth) {
    const pm = core.match(/^((?:[^\p{L}\p{N}"«(¿¡{]|ℹ)*)([\s\S]*?[\p{L}\p{N})"»%])((?:[^\p{L}\p{N}"»)%]|ℹ)*)$/u);
    if (pm && (pm[1] || pm[3])) { const r = tr(pm[2], depth) ?? trTail(pm[2]); if (r != null) return pm[1] + r + pm[3]; }
    return trTail(core);
  }
  function trTail(c) { const mm = c.match(/^([\s\S]+?)([.:…!?]+)$/); if (!mm) return null; const r = tr(mm[1]); return r == null ? null : r + mm[2]; }
  function t(s) {
    if (lang === 'es' || s == null) return s;
    const str = String(s), m = str.match(/^(\s*)([\s\S]*?)(\s*)$/), core = norm(m[2]);
    if (!core) return str;
    const r = tr(core) ?? symTr(core, 0);
    return r == null ? str : m[1] + r + m[3];
  }
  window.I18N = {
    lang, t,
    set(l) { try { localStorage.setItem('dzts-lang', l); } catch (_) { } location.reload(); },
    locale: () => (lang === 'en' ? 'en-US' : 'es')
  };
  if (lang === 'es') return;

  // ---- traducir la ventana ----
  const SKIP = new Set(['SCRIPT', 'STYLE', 'CODE', 'PRE', 'TEXTAREA', 'KBD', 'SAMP']);
  const ATTRS = ['placeholder', 'title', 'aria-label'];
  const ORIG = new WeakMap(); // texto original en español de cada nodo
  let busy = false;
  const skipEl = el => { for (let e = el; e && e.nodeType === 1; e = e.parentElement) { if (SKIP.has(e.tagName) || e.hasAttribute('data-noi18n') || e.isContentEditable) return true; if (e.classList && (e.classList.contains('diff') || e.classList.contains('xmlview'))) return true; } return false; };
  function doText(n) {
    if (!n.parentElement || skipEl(n.parentElement)) return;
    const cur = n.nodeValue; const prev = ORIG.get(n);
    // si el código cambió el texto, ese es el nuevo original
    const src = prev && prev.out === cur ? prev.src : cur;
    const out = t(src);
    if (out !== cur) { ORIG.set(n, { src, out }); n.nodeValue = out; }
    else ORIG.set(n, { src, out: cur });
  }
  function doAttrs(el) {
    if (el.nodeType !== 1 || skipEl(el)) return;
    for (const a of ATTRS) {
      if (!el.hasAttribute(a)) continue;
      const v = el.getAttribute(a), key = 'i18n' + a, done = el[key];
      if (done && done.out === v) continue;
      const src = done && done.out === v ? done.src : v, out = t(src);
      el[key] = { src, out };
      if (out !== v) el.setAttribute(a, out);
    }
  }
  function walk(root) {
    if (root.nodeType === 3) return doText(root);
    if (root.nodeType !== 1 || SKIP.has(root.tagName)) return;
    doAttrs(root);
    const tw = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT | NodeFilter.SHOW_TEXT);
    for (let n = tw.nextNode(); n; n = tw.nextNode()) { if (n.nodeType === 3) doText(n); else doAttrs(n); }
  }
  const obs = new MutationObserver(list => {
    if (busy) return; busy = true;
    try {
      for (const m of list) {
        if (m.type === 'characterData') doText(m.target);
        else if (m.type === 'attributes') doAttrs(m.target);
        else for (const n of m.addedNodes) walk(n);
      }
    } finally { obs.takeRecords(); busy = false; }
  });
  function start() {
    document.documentElement.lang = 'en';
    document.title = t(document.title);
    walk(document.body);
    obs.observe(document.body, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ATTRS });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
