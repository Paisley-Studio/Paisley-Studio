/* =========================================================
   LIGHT AND DARK for the Studio Desk and its sister pages
   ---------------------------------------------------------
   Load in <head>, before any other script, so the page never flashes the wrong colours.

   DeskTheme.get()  'light' | 'dark' | 'auto'      (kept on this device: localStorage deskTheme)
   DeskTheme.set(v), DeskTheme.dark(), DeskTheme.toggle(), DeskTheme.onChange(fn)

   About sixty scripts draw the admin's pages with their own fixed colours. Rather than a second set of
   styles in every one, each fixed colour in a <style> or a style="" is swapped, as it arrives, for
   var(--dk-…, the same colour). In light mode nothing defines the variable, so the page is exactly as
   written. In dark mode html[data-theme=dark] defines it, by what the colour is used for:
     background  light ones become dark surfaces; strong colours stay
     text        dark ones become light; white stays
     border      light or ink lines become faint light lines
   The colours of the page itself (--paper, --ink …) are in css/desk.css.
   Papers, boards and anything else that must stay white: PAPER below, or add data-paper to the element.
========================================================= */
(function (g) {
  'use strict';
  var D = document, R = D.documentElement, KEY = 'deskTheme', subs = [], mq = g.matchMedia ? g.matchMedia('(prefers-color-scheme: dark)') : null;
  var PAPER = ['[data-paper]', '.cl-shell', '.ibp-stage > canvas', '.ib-thumb', '.ibp-card canvas', '.ibp-dot', '.ib-sw', '.xa-sw', '.rc-paperwrap', '.rc-dot', '.bp-fig', '.lp-pg', '.lp-fig', '.ws-preview'];
  var SKIP = /\.cl-|data-theme/, VSKIP = /^--(k|t|dk)-/;

  /* ---------- what each colour becomes ---------- */
  function rgb(t) {
    t = t.toLowerCase(); if (t === 'white') return [255, 255, 255, 1]; if (t === 'black') return [0, 0, 0, 1];
    if (t[0] === '#') { var h = t.slice(1); if (h.length < 5) h = h.replace(/./g, '$&$&'); if (h.length !== 6 && h.length !== 8) return null; var n = [0, 2, 4, 6].map(function (i) { return parseInt(h.substr(i, 2) || 'ff', 16); }); n[3] = Math.round(n[3] / 2.55) / 100; return n; }
    var m = t.match(/[\d.]+%?/g); if (!m || m.length < 3) return null; m = m.map(function (x, i) { var v = parseFloat(x); return /%/.test(x) ? (i === 3 ? v / 100 : v * 2.55) : v; }); if (m.length < 4) m[3] = 1; return m.some(isNaN) ? null : m;
  }
  function hsl(c) { var r = c[0] / 255, q = c[1] / 255, b = c[2] / 255, M = Math.max(r, q, b), m = Math.min(r, q, b), d = M - m, l = (M + m) / 2, h = 0; if (d) { h = M === r ? (q - b) / d % 6 : M === q ? (b - r) / d + 2 : (r - q) / d + 4; h *= 60; if (h < 0) h += 360; } return [h, d ? d / (1 - Math.abs(2 * l - 1)) : 0, l]; }
  function out(h, s, l, a) { return 'hsla(' + Math.round(h) + ',' + Math.round(s * 100) + '%,' + Math.round(l * 100) + '%,' + a + ')'; }
  function grey(c) { return Math.max(c[0], c[1], c[2]) - Math.min(c[0], c[1], c[2]) < 34; }
  function onDark(role, c) {
    var H = hsl(c), h = H[0], s = H[1], l = H[2], a = c[3], g0 = grey(c);
    if (role === 'b') {
      if (a < .35) return l < .3 && g0 ? 'rgba(228,241,238,' + a + ')' : null;
      if (a < 1) return l > .8 ? 'rgba(20,33,30,' + a + ')' : null;
      if (l > .995) return '#14211E';
      if (l > .8) return g0 ? (l > .955 ? '#101C19' : '#1B2D29') : out(h, Math.min(s, .42), .16, 1);
      if (l > .6 && s < .4) return out(h, s * .5, .27, 1);
      return null;
    }
    if (role === 't') {
      if (l >= .6) return null;
      if (c[0] === 36 && c[1] === 95 && c[2] === 90) return 'rgba(95,196,184,' + a + ')';
      return g0 && s < .35 ? 'rgba(' + (l < .3 ? '228,241,238,' : '155,180,174,') + a + ')' : out(h, Math.min(s, .72), .7, a);
    }
    if (l > .6) return g0 ? 'rgba(228,241,238,.14)' : s > .6 && l < .72 ? null : out(h, Math.min(s, .45), .32, a);
    if (g0) return 'rgba(228,241,238,' + Math.min(1, a < 1 ? a * 1.15 : .3) + ')';
    return l < .35 ? out(h, Math.min(s, .5), .42, a) : null;
  }

  /* ---------- swapping them in ---------- */
  var LIT = /#[0-9a-f]{3,8}\b|rgba?\([\d.,%\s/]+\)|(?<![-\w])(?:white|black)(?![-\w(])/gi, seen = {}, night = null, paper = null, wait = [];
  function define(k, v) { if (!night) { wait.push([k, v]); return; } night.style.setProperty(k, v); paper.style.setProperty(k, 'initial'); }
  function swap(role, t) { var c = rgb(t); if (!c) return t; var k = '--dk-' + role + '-' + t.toLowerCase().replace(/[^0-9a-z]+/g, '_'), v = seen[k]; if (v === undefined) { v = seen[k] = onDark(role, c); if (v) define(k, v); } return v ? 'var(' + k + ',' + t + ')' : t; }
  function roleOf(p, v) {
    if (/^(background|background-color|background-image)$/.test(p)) return 'b';
    if (/^(color|fill|stroke|caret-color|-webkit-text-fill-color|text-decoration|text-decoration-color|accent-color)$/.test(p)) return 't';
    if (/^(border|outline|column-rule)/.test(p) && !/radius|image/.test(p)) return 'l';
    if (p.slice(0, 2) === '--' && !VSKIP.test(p)) { if (/ink|text|mut|deep|fg/.test(p)) return 't'; if (/line|border|bd/.test(p)) return 'l'; var m = v.match(LIT), c = m && rgb(m[0]); return c && hsl(c)[2] > .8 ? 'b' : ''; }
    return '';
  }
  function split(body) { var L = [], d = 0, q = '', a = 0, i, c; for (i = 0; i < body.length; i++) { c = body[i]; if (q) { if (c === q && body[i - 1] !== '\\') q = ''; } else if (c === '"' || c === "'") q = c; else if (c === '(') d++; else if (c === ')') d--; else if (c === ';' && d <= 0) { L.push(body.slice(a, i)); a = i + 1; } } L.push(body.slice(a)); return L; }
  /* text written on a fill that stays bright (gold, mint) keeps its own dark colour */
  function bright(L) { return L.some(function (d) { var m = d.match(/^\s*background(?:-color)?\s*:\s*([\s\S]+)$/i); if (!m) return false; if (/^\s*var\(--(gold|brand|brand-soft|brand-2|warn|success|pa-gold|pa-brand|cf-gold)\b/.test(m[1])) return true; var c = (m[1].match(LIT) || []).map(rgb)[0]; return !!c && c[3] > .8 && !onDark('b', c) && hsl(c)[2] > .42 && (c[0] * 2 + c[1] * 5 + c[2]) / 8 > 140; }); }
  function decls(body) {
    if (body.indexOf(':') < 0) return body; var L = split(body), own = bright(L);
    return L.map(function (d) {
      var i = d.indexOf(':'); if (i < 0) return d; var raw = d.slice(0, i), v = d.slice(i + 1), p = raw.replace(/\/\*[\s\S]*?\*\//g, '').trim().toLowerCase(), r = roleOf(p, v); if (!r || v.indexOf('--dk-') >= 0 || /url\(/i.test(v)) return d;
      if (r === 't' && own) return raw + ':' + v.replace(/var\(--(?:[a-z]+-)?ink\b[^()]*\)/g, '#263331').replace(/var\(--(?:[a-z]+-)?deep\b[^()]*\)/g, '#1B4B47');
      v = v.replace(LIT, function (t) { return swap(r, t); });
      /* a deep green or ink used as a fill stays deep; paper used as a text colour stays white */
      if (r === 'b') v = v.replace(/var\(--(?:[a-z]+-)*(?:deep|ink)(?:,[^()]*)?\)/g, 'var(--dk-fill,$&)');
      else if (r === 't') v = v.replace(/var\(--(?:[a-z]+-)*(?:surface|paper|bg)(?:,[^()]*)?\)/g, 'var(--dk-white,$&)');
      return raw + ':' + v;
    }).join(';');
  }
  function sheet(css) { return css.replace(/([^{}]*)\{([^{}]*)\}/g, function (all, sel, body) { return SKIP.test(sel) ? all : sel + '{' + decls(body) + '}'; }); }
  var done = new WeakMap(), late = [];
  /* a <style> the browser is still reading is left until the next thing arrives after it */
  function style(el, sure) { if (el.hasAttribute('data-dk')) return; if (!sure && D.readyState === 'loading' && !el.nextSibling) { if (late.indexOf(el) < 0) late.push(el); return; } var t = el.textContent; if (!t || done.get(el) === t) return; var n = sheet(t); done.set(el, n); if (n !== t) el.textContent = n; }
  /* our own .css files: the same, rule by rule, once the file has arrived */
  function rules(L) { [].forEach.call(L, function (x) { if (x.style && x.selectorText !== undefined) { if (!SKIP.test(x.selectorText)) { var t = x.style.cssText, n = decls(t); if (n !== t) x.style.cssText = n; } } if (x.cssRules && x.cssRules.length) rules(x.cssRules); }); }
  function file(el) { if (!/stylesheet/.test(el.rel) || el.href.indexOf(location.origin) !== 0 || /\/desk\.css/.test(el.href) || done.has(el)) return; done.set(el, 1); var f = function () { try { rules(el.sheet.cssRules); } catch (e) { /* stays as written */ } }; if (el.sheet) f(); else el.addEventListener('load', f, { once: true }); }
  function inline(el) { var t = el.getAttribute('style'); if (!t || !/#|rgb|white|black|deep|ink|surface|paper/i.test(t)) return; if (el.closest('.cl-shell')) return; var n = decls(t); if (n !== t) el.setAttribute('style', n); }
  function walk(n) { if (n.nodeType !== 1) return; if (n.tagName === 'STYLE') return style(n); if (n.tagName === 'LINK') return file(n); if (n.hasAttribute('style')) inline(n); if (!n.firstElementChild) return; n.querySelectorAll('style').forEach(function (x) { style(x); }); n.querySelectorAll('link').forEach(file); n.querySelectorAll('[style]').forEach(inline); }
  function rest(all) { late = late.filter(function (e) { if (!all && !e.nextSibling && D.readyState === 'loading') return true; style(e, true); return false; }); }
  D.addEventListener('DOMContentLoaded', function () { rest(true); });
  new MutationObserver(function (L) { if (late.length) rest(); L.forEach(function (m) { if (m.type === 'attributes') return inline(m.target); if (m.target.tagName === 'STYLE') return style(m.target); m.addedNodes.forEach(walk); }); }).observe(R, { childList: true, subtree: true, attributes: true, attributeFilter: ['style'] });

  var el = D.createElement('style'); el.setAttribute('data-dk', ''); el.textContent = '@media screen{html[data-theme=dark]{color-scheme:dark;--dk-fill:#245F5A;--dk-white:#fff;--brand:#55BFB3;--brand-deep:#5FC4B8;--brand-soft:#7BCBC2;--paper:#0D1715;--surface:#14211E;--sage:#1B2D29;--ink:#E4F1EE;--muted:#9BB4AE;--line:rgba(228,241,238,.13);--line-soft:rgba(228,241,238,.07);--dark:#08100E}' +
    'html[data-theme=dark] :is(' + PAPER.join(',') + '){--dk-fill:initial;--dk-white:initial;--brand-deep:#245F5A;--paper:#F1F9F7;--surface:#fff;--sage:#E5F2EF;--ink:#263331;--muted:#5A6E6A;--line:rgba(38,51,49,.12);--line-soft:rgba(38,51,49,.06)}' +
    'html[data-theme=dark] :where(' + PAPER.join(',') + '){color:#263331;color-scheme:light}html[data-theme=dark] :is(.ibp-card canvas,.lp-fig canvas,canvas[data-fig],.bp-fig){background:#fff;border-radius:6px}' +
    ':where(html[data-theme=dark]) :where(select,textarea,input:not([type=checkbox],[type=radio],[type=range],[type=color],[type=file])){background-color:#192824}html[data-theme=dark] :is(input,select,textarea)::placeholder{color:#8FA8A2}html[data-theme=dark] ::-webkit-calendar-picker-indicator{filter:none}}' +
    'html.dk-turn *,html.dk-turn *::before,html.dk-turn *::after{transition:background-color .3s ease,border-color .3s ease,color .3s ease!important}'; (D.head || R).appendChild(el);
  night = el.sheet.cssRules[0].cssRules[0]; paper = el.sheet.cssRules[0].cssRules[1]; wait.forEach(function (w) { define(w[0], w[1]); });

  /* ---------- the choice ---------- */
  function get() { try { var v = localStorage.getItem(KEY); return v === 'dark' || v === 'auto' ? v : 'light'; } catch (e) { return 'light'; } }
  function dark() { var v = get(); return v === 'dark' || (v === 'auto' && !!mq && mq.matches); }
  function paint(soft) {
    var d = dark(); if (soft) { R.classList.add('dk-turn'); clearTimeout(paint.t); paint.t = setTimeout(function () { R.classList.remove('dk-turn'); }, 380); }
    if (d) R.setAttribute('data-theme', 'dark'); else R.removeAttribute('data-theme');
    var m = D.querySelector('meta[name=theme-color]'); if (m) m.content = d ? '#0D1715' : '#FFFFFF'; subs.forEach(function (f) { f(d); });
  }
  function set(v) { try { localStorage.setItem(KEY, v); } catch (e) { /* this visit only */ } paint(true); }
  if (mq && mq.addEventListener) mq.addEventListener('change', function () { if (get() === 'auto') paint(true); });
  g.addEventListener('storage', function (e) { if (e.key === KEY) paint(true); });
  paint();
  g.DeskTheme = { get: get, set: set, dark: dark, toggle: function () { set(dark() ? 'light' : 'dark'); }, onChange: function (f) { subs.push(f); }, _: { sheet: sheet, decls: decls, onDark: onDark, rgb: rgb } };
})(window);
