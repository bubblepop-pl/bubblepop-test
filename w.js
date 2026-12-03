/*! videopop widget v0.1.0-test — vanilla JS, bez zależności */
(function () {
  'use strict';
  if (window.VideoPop && window.VideoPop.__loaded) return;

  var VERSION = '0.1.0-test';
  var SCRIPT = document.currentScript || document.querySelector('script[data-config][src*="w.js"]');
  var SCRIPT_URL = SCRIPT && SCRIPT.src ? SCRIPT.src : location.href;
  var state = null; // aktualnie zamontowany widget

  // ---------- narzędzia ----------
  function h(tag, attrs, kids) {
    var el = document.createElement(tag);
    if (attrs) for (var k in attrs) {
      var v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'text') el.textContent = v;
      else if (k === 'html') el.innerHTML = v; // tylko statyczne ikony
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    (kids || []).forEach(function (c) { if (c) el.appendChild(typeof c === 'string' ? document.createTextNode(c) : c); });
    return el;
  }
  function abs(u, base) { try { return new URL(u, base).href; } catch (e) { return u; } }
  function isColor(c) {
    if (typeof c !== 'string' || !c) return false;
    if (/^#([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i.test(c)) return true;
    return !!(window.CSS && CSS.supports && CSS.supports('color', c));
  }
  function textOn(hex) {
    var m = /^#?([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(hex || '');
    if (!m) return '#fff';
    var s = m[1].length === 3 ? m[1].replace(/./g, '$&$&') : m[1];
    var r = parseInt(s.substr(0, 2), 16), g = parseInt(s.substr(2, 2), 16), b = parseInt(s.substr(4, 2), 16);
    return (0.299 * r + 0.587 * g + 0.114 * b) / 255 > 0.6 ? '#111' : '#fff';
  }
  function ss(op, key, val) {
    try {
      if (op === 'get') return sessionStorage.getItem(key);
      if (op === 'set') sessionStorage.setItem(key, val);
      if (op === 'del') sessionStorage.removeItem(key);
    } catch (e) { return null; }
  }
  function emit(type, detail) {
    var d = Object.assign({ type: type, ts: Date.now(), path: location.pathname }, detail || {});
    try { if (!state || state.cfg.log !== false) console.log('[videopop]', type, d); } catch (e) {}
    try { window.dispatchEvent(new CustomEvent('videopop:event', { detail: d })); } catch (e) {}
  }

  // ---------- reguły URL ----------
  function basePath(cfg) {
    var b = cfg.basePath;
    if (!b || b === 'auto') {
      try {
        var u = new URL(SCRIPT_URL);
        b = u.origin === location.origin ? u.pathname.replace(/[^\/]*$/, '') : '/';
      } catch (e) { b = '/'; }
    }
    if (b.charAt(0) !== '/') b = '/' + b;
    if (b.slice(-1) !== '/') b += '/';
    return b;
  }
  function relPath(cfg) {
    var p = location.pathname, b = basePath(cfg);
    try { p = decodeURIComponent(p); } catch (e) {}
    if (p.indexOf(b) === 0) p = '/' + p.slice(b.length);
    else if (p + '/' === b) p = '/';
    p = p.replace(/\/index\.html?$/i, '/');
    return p.toLowerCase();
  }
  function norm(p) { // do porównań "exact": bez .html i końcowego /
    p = String(p || '/').toLowerCase().replace(/\.html?$/, '');
    if (p.charAt(0) !== '/') p = '/' + p;
    if (p.length > 1) p = p.replace(/\/+$/, '');
    return p;
  }
  function ruleMatch(rule, path) {
    if (!rule) return false;
    if (typeof rule === 'string') rule = { type: 'contains', value: rule };
    var v = String(rule.value == null ? '' : rule.value).toLowerCase();
    switch (rule.type) {
      case 'all': return true;
      case 'exact': return norm(path) === norm(v);
      case 'startsWith': return path.indexOf(v.charAt(0) === '/' ? v : '/' + v) === 0;
      case 'contains': return v !== '' && path.indexOf(v) !== -1;
      case 'regex': try { return new RegExp(rule.value, 'i').test(path); } catch (e) { return false; }
    }
    return false;
  }
  function anyMatch(rules, path) { return (rules || []).some(function (r) { return ruleMatch(r, path); }); }
  function pickVideo(cfg, path) {
    if (anyMatch(cfg.exclude, path)) return null;
    var vids = cfg.videos || [];
    for (var i = 0; i < vids.length; i++) {
      var v = vids[i];
      if (v.enabled === false) continue;
      var show = v.show == null ? [{ type: 'all' }] : v.show;
      if (anyMatch(show, path) && !anyMatch(v.exclude, path)) return v;
    }
    return null;
  }

  // ---------- style ----------
  var ICON = {
    close: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"/></svg>',
    x: '<svg viewBox="0 0 24 24" width="12" height="12" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>',
    on: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16 8.5a5 5 0 010 7M18.5 6a8.5 8.5 0 010 12" stroke="currentColor" stroke-width="2" fill="none" stroke-linecap="round"/></svg>',
    off: '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path d="M4 9v6h4l5 4V5L8 9H4z" fill="currentColor"/><path d="M16.5 9.5l5 5M21.5 9.5l-5 5" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    play: '<svg viewBox="0 0 24 24" width="34" height="34" aria-hidden="true"><path d="M8 5v14l11-7z" fill="currentColor"/></svg>'
  };
  var CSS_TEXT = [
    ':host{all:initial}',
    '*{box-sizing:border-box;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;-webkit-tap-highlight-color:transparent}',
    'button{font:inherit;cursor:pointer;border:0;margin:0}',
    '.wrap{position:fixed;bottom:var(--oy);display:flex;align-items:center;gap:10px;z-index:var(--z);opacity:0;transform:translateY(12px);transition:opacity .35s,transform .35s}',
    '.wrap.in{opacity:1;transform:none}',
    '.wrap.right{right:var(--ox);flex-direction:row-reverse}.wrap.left{left:var(--ox)}',
    '.wrap.hidden{display:none}',
    '.bub{position:relative;width:var(--bs);height:var(--bs);border-radius:50%;padding:0;background:#ddd;overflow:visible;box-shadow:0 6px 22px rgba(0,0,0,.22);transition:transform .2s}',
    '.bub:hover{transform:scale(1.06)}',
    '.bub:focus-visible,.card button:focus-visible,.card a:focus-visible{outline:3px solid var(--acc);outline-offset:3px}',
    '.bub .ring{position:absolute;inset:0;border-radius:50%;overflow:hidden;border:var(--rw) solid var(--ring);background:#ddd}',
    '.bub video,.bub img{width:100%;height:100%;object-fit:cover;display:block;border-radius:50%}',
    '.dis{position:absolute;top:-4px;right:-4px;width:22px;height:22px;border-radius:50%;background:#fff;color:#111;display:flex;align-items:center;justify-content:center;box-shadow:0 2px 6px rgba(0,0,0,.25);opacity:0;transition:opacity .2s}',
    '.left .dis{right:auto;left:-4px}',
    '.wrap:hover .dis,.dis:focus-visible{opacity:1}',
    '@media (hover:none){.dis{opacity:1}}',
    '.lab{background:#fff;color:#111;font-size:14px;font-weight:600;line-height:1.25;padding:9px 14px;border-radius:999px;box-shadow:0 4px 16px rgba(0,0,0,.14);max-width:220px;cursor:pointer}',
    '.bd{position:fixed;inset:0;background:rgba(0,0,0,.28);z-index:var(--z);opacity:0;transition:opacity .25s}',
    '.bd.in{opacity:1}',
    '.card{position:fixed;bottom:var(--oy);height:min(640px,calc(100vh - 40px));aspect-ratio:9/16;max-width:calc(100vw - 32px);border-radius:18px;overflow:hidden;background:#111;color:#fff;z-index:var(--z);box-shadow:0 18px 60px rgba(0,0,0,.4);transform:translateY(20px) scale(.97);opacity:0;transition:opacity .25s,transform .25s}',
    '.card.right{right:var(--ox)}.card.left{left:var(--ox)}',
    '.card.in{transform:none;opacity:1}',
    '.card video{position:absolute;inset:0;width:100%;height:100%;object-fit:cover;background:#111}',
    '.top{position:absolute;left:0;right:0;top:0;padding:10px 10px 30px;background:linear-gradient(rgba(0,0,0,.45),transparent);display:flex;flex-direction:column;gap:10px}',
    '.prog{height:4px;border-radius:2px;background:rgba(255,255,255,.35);overflow:hidden;cursor:pointer}',
    '.prog i{display:block;height:100%;width:0;background:#fff}',
    '.btns{display:flex;justify-content:flex-end;gap:8px}',
    '.ib{width:38px;height:38px;border-radius:50%;background:rgba(0,0,0,.45);color:#fff;display:flex;align-items:center;justify-content:center}',
    '.ib:hover{background:rgba(0,0,0,.65)}',
    '.pp{position:absolute;inset:0;margin:auto;width:72px;height:72px;border-radius:50%;background:rgba(0,0,0,.45);color:#fff;display:none;align-items:center;justify-content:center}',
    '.paused .pp{display:flex}',
    '.bot{position:absolute;left:0;right:0;bottom:0;padding:60px 14px 14px;background:linear-gradient(transparent,rgba(0,0,0,.72));display:flex;flex-direction:column;gap:10px}',
    '.tt{font-size:18px;font-weight:700;line-height:1.2;margin:0}',
    '.cap{font-size:14px;line-height:1.4;margin:0;opacity:.92}',
    '.chips{display:flex;flex-wrap:wrap;gap:6px}',
    '.chip{padding:7px 12px;border-radius:999px;background:rgba(255,255,255,.18);color:#fff;font-size:13px;font-weight:600;border:1px solid rgba(255,255,255,.35)}',
    '.chip[aria-pressed=true]{background:#fff;color:#111}',
    '.code{display:flex;align-items:center;gap:8px;background:rgba(255,255,255,.95);color:#111;border-radius:12px;padding:6px 6px 6px 12px;font-size:14px}',
    '.code b{font-weight:800;letter-spacing:.04em}',
    '.code .sp{flex:1}',
    '.cpy{padding:7px 12px;border-radius:8px;background:#111;color:#fff;font-size:13px;font-weight:700;white-space:nowrap}',
    '.cpy.ok{background:#1f8a4c}',
    '.apply{color:#fff;font-size:13px;text-decoration:underline;align-self:flex-start}',
    '.ctas{display:flex;flex-direction:column;gap:8px}',
    '.cta{display:block;text-align:center;text-decoration:none;padding:13px 16px;border-radius:12px;font-size:15px;font-weight:700}',
    '.cta.primary{background:var(--acc);color:var(--acct)}',
    '.cta.secondary{background:rgba(255,255,255,.92);color:#111}',
    '.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0)}',
    '@media (max-width:640px){',
    ' .card,.card.right,.card.left{left:0;right:0;bottom:0;width:100%;max-width:none;height:calc(100vh - 12px);height:calc(100dvh - 12px);aspect-ratio:auto;border-radius:18px 18px 0 0;transform:translateY(100%)}',
    ' .card.in{transform:none}',
    ' .bd{background:rgba(0,0,0,.5)}',
    ' .lab{font-size:13px;max-width:160px}',
    '}',
    '@media (prefers-reduced-motion:reduce){.wrap,.card,.bd,.bub{transition:none}}'
  ].join('\n');

  // ---------- montowanie ----------
  function mount(cfg, baseUrl) {
    destroy();
    var path = relPath(cfg);
    var video = pickVideo(cfg, path);
    var st = { cfg: cfg, baseUrl: baseUrl, path: path, video: null, timers: [], cleanup: [] };
    state = st;
    if (!video) { emit('no_match', { relPath: path }); return null; }
    st.video = video;
    var dkey = 'videopop:dismissed:' + (video.id || video.src);
    if (cfg.rememberDismiss !== false && ss('get', dkey)) { emit('skipped_dismissed', { video: video.id }); return null; }

    var g = function (k, def) { return video[k] !== undefined ? video[k] : (cfg[k] !== undefined ? cfg[k] : def); };
    var pos = g('position', 'right') === 'left' ? 'left' : 'right';
    var ring = g('ring', null);
    var acc = isColor(g('accent', '#111111')) ? g('accent', '#111111') : '#111111';
    var bs = +g('bubbleSize', 84) || 84;

    var host = h('div', { 'data-videopop': '' });
    host.style.cssText = 'position:fixed;z-index:' + (+cfg.zIndex || 2147483000) + ';top:0;left:0;width:0;height:0';
    var root = host.attachShadow ? host.attachShadow({ mode: 'open' }) : host;
    root.appendChild(h('style', { text: CSS_TEXT }));
    var vars = h('div');
    vars.style.cssText = '--ox:' + (+g('offsetX', 20)) + 'px;--oy:' + (+g('offsetY', 20)) + 'px;--bs:' + bs + 'px;' +
      '--z:' + (+cfg.zIndex || 2147483000) + ';--acc:' + acc + ';--acct:' + textOn(acc) + ';' +
      '--ring:' + (isColor(ring) ? ring : 'transparent') + ';--rw:' + (isColor(ring) ? (+g('ringWidth', 3)) : 0) + 'px';
    root.appendChild(vars);
    st.host = host; st.root = vars;

    var src = abs(video.src, baseUrl), poster = video.poster ? abs(video.poster, baseUrl) : null;
    var bv = h('video', { src: src, poster: poster, muted: true, autoplay: true, loop: true, playsinline: true, 'webkit-playsinline': true, preload: 'auto', 'aria-hidden': 'true', tabindex: '-1' });
    bv.muted = true; bv.defaultMuted = true;
    var labelTxt = g('label', '');
    var bub = h('button', { class: 'bub', type: 'button', 'aria-label': 'Otwórz wideo: ' + (video.title || video.name || labelTxt || 'wideo'), 'aria-haspopup': 'dialog', onclick: function () { open(); } },
      [h('span', { class: 'ring' }, [bv])]);
    var dis = h('button', { class: 'dis', type: 'button', 'aria-label': 'Ukryj wideo', html: ICON.x, onclick: function (e) { e.stopPropagation(); dismiss(); } });
    bub.appendChild(dis);
    var lab = labelTxt ? h('span', { class: 'lab', text: labelTxt, onclick: function () { open(); } }) : null;
    var wrap = h('div', { class: 'wrap hidden ' + pos }, [bub, lab]);
    vars.appendChild(wrap);
    st.wrap = wrap; st.bub = bub; st.bv = bv;
    document.body.appendChild(host);

    function show() {
      wrap.classList.remove('hidden');
      requestAnimationFrame(function () { requestAnimationFrame(function () { wrap.classList.add('in'); }); });
      var p = bv.play(); if (p && p.catch) p.catch(function () {});
      emit('view', { video: video.id, relPath: path });
    }
    var delay = Math.max(0, +g('delay', 0) || 0) * 1000;
    if (delay) st.timers.push(setTimeout(show, delay)); else show();

    function dismiss() {
      st.dismissed = true;
      if (cfg.rememberDismiss !== false) ss('set', dkey, '1');
      emit('dismiss', { video: video.id });
      wrap.classList.remove('in');
      bv.pause();
      st.timers.push(setTimeout(function () { wrap.classList.add('hidden'); }, 300));
    }

    // ----- karta -----
    var card = null;
    function open(override) {
      if (card) return;
      var cur = override || video;
      st.lastFocus = document.activeElement;
      var bd = h('div', { class: 'bd', onclick: function () { close(); } });
      var cv = h('video', { playsinline: true, 'webkit-playsinline': true, loop: true, preload: 'auto', 'aria-label': 'Wideo' });
      var bar = h('i');
      var prog = h('div', { class: 'prog', role: 'progressbar', 'aria-label': 'Postęp wideo', 'aria-valuemin': '0', 'aria-valuemax': '100', 'aria-valuenow': '0' }, [bar]);
      var muteBtn = h('button', { class: 'ib', type: 'button' });
      var closeBtn = h('button', { class: 'ib', type: 'button', 'aria-label': 'Zamknij', html: ICON.close, onclick: function () { close(); } });
      var pp = h('button', { class: 'pp', type: 'button', 'aria-label': 'Odtwórz', html: ICON.play, onclick: function () { cv.play(); } });
      var bot = h('div', { class: 'bot' });
      var titleId = 'vp-t-' + Math.random().toString(36).slice(2, 8);
      var cardEl = card = h('div', { class: 'card ' + pos, role: 'dialog', 'aria-modal': 'true', 'aria-labelledby': titleId }, [
        cv, pp, h('div', { class: 'top' }, [prog, h('div', { class: 'btns' }, [muteBtn, closeBtn])]), bot,
        h('span', { class: 'sr', id: titleId + '-sr' })
      ]);
      st.card = card; st.bd = bd; st.cv = cv;
      vars.appendChild(bd); vars.appendChild(card);
      wrap.classList.add('hidden');
      bv.pause();
      st.prevOverflow = document.documentElement.style.overflow;
      if (window.matchMedia && matchMedia('(max-width:640px)').matches) document.documentElement.style.overflow = 'hidden';

      function setMute(m) {
        cv.muted = m;
        muteBtn.innerHTML = m ? ICON.off : ICON.on;
        muteBtn.setAttribute('aria-label', m ? 'Włącz dźwięk' : 'Wycisz');
        muteBtn.setAttribute('aria-pressed', m ? 'true' : 'false');
      }
      muteBtn.addEventListener('click', function () { setMute(!cv.muted); emit(cv.muted ? 'mute' : 'unmute', { video: (st.cur || {}).id }); });
      cv.addEventListener('click', function () { if (cv.paused) cv.play(); else cv.pause(); });
      cv.addEventListener('pause', function () { cardEl.classList.add('paused'); });
      cv.addEventListener('play', function () { cardEl.classList.remove('paused'); });
      prog.addEventListener('click', function (e) {
        var r = prog.getBoundingClientRect();
        if (cv.duration) cv.currentTime = Math.max(0, Math.min(1, (e.clientX - r.left) / r.width)) * cv.duration;
      });
      (function tick() {
        if (st.card !== cardEl) return;
        var pc = cv.duration ? (cv.currentTime / cv.duration) * 100 : 0;
        bar.style.width = pc + '%';
        prog.setAttribute('aria-valuenow', String(Math.round(pc)));
        st.raf = requestAnimationFrame(tick);
      })();

      function load(item, isSwitch) {
        st.cur = item;
        cv.src = abs(item.src || video.src, baseUrl);
        if (item.poster || video.poster) cv.poster = abs(item.poster || video.poster, baseUrl);
        cv.currentTime = 0;
        setMute(false);
        var p = cv.play();
        if (p && p.catch) p.catch(function () { setMute(true); var q = cv.play(); if (q && q.catch) q.catch(function () {}); });
        renderBottom(item);
        if (isSwitch) emit('choice', { video: video.id, to: item.id || item.label });
      }
      function renderBottom(item) {
        bot.textContent = '';
        var t = item.title || item.name || '';
        bot.appendChild(h('h2', { class: 'tt', id: titleId, text: t || 'Wideo' }));
        if (item.caption) bot.appendChild(h('p', { class: 'cap', text: item.caption }));
        var choices = item.choices || video.choices;
        if (choices && choices.length) {
          var chips = h('div', { class: 'chips', role: 'group', 'aria-label': 'Wybierz' });
          choices.forEach(function (ch) {
            var target = resolveChoice(ch);
            var active = target && (target === item || (target.id && target.id === item.id));
            chips.appendChild(h('button', { class: 'chip', type: 'button', 'aria-pressed': active ? 'true' : 'false', text: ch.label,
              onclick: function () { if (target) load(target, true); } }));
          });
          bot.appendChild(chips);
        }
        var dc = item.discount;
        if (dc && dc.enabled && dc.code) {
          var cpy = h('button', { class: 'cpy', type: 'button', text: 'Kopiuj', 'aria-label': 'Kopiuj kod ' + dc.code });
          cpy.addEventListener('click', function () {
            copyText(dc.code).then(function (ok) {
              cpy.textContent = ok ? 'Skopiowano ✓' : 'Zaznacz i skopiuj';
              if (ok) cpy.classList.add('ok');
              emit('code_copy', { video: item.id, code: dc.code, ok: ok });
              st.timers.push(setTimeout(function () { cpy.textContent = 'Kopiuj'; cpy.classList.remove('ok'); }, 2500));
            });
          });
          var codeBox = h('div', { class: 'code' }, [h('b', { text: dc.code }), dc.label ? h('span', { text: '· ' + dc.label }) : null, h('span', { class: 'sp' }), cpy]);
          bot.appendChild(codeBox);
          if (dc.applyUrl) {
            var au = abs(String(dc.applyUrl).replace(/\{code\}/g, encodeURIComponent(dc.code)), baseUrl);
            bot.appendChild(h('a', { class: 'apply', href: au, text: dc.applyLabel || 'Użyj kodu w sklepie →',
              onclick: function () { emit('code_apply', { video: item.id, code: dc.code }); } }));
          }
        }
        var ctas = item.cta || [];
        if (ctas.length) {
          var box = h('div', { class: 'ctas' });
          ctas.forEach(function (c, i) {
            box.appendChild(h('a', { class: 'cta ' + (c.style === 'secondary' ? 'secondary' : 'primary'), href: abs(c.url || '#', baseUrl),
              target: c.newTab ? '_blank' : null, rel: c.newTab ? 'noopener' : null, text: c.label,
              onclick: function () { emit('cta_click', { video: item.id, label: c.label, url: c.url, index: i }); } }));
          });
          bot.appendChild(box);
        }
      }
      cardEl.addEventListener('keydown', function (e) {
        if (e.key !== 'Tab') return;
        var f = Array.prototype.filter.call(cardEl.querySelectorAll('button,a[href]'), function (el) { return el.offsetParent !== null || el === closeBtn; });
        if (!f.length) return;
        var a = root.activeElement || document.activeElement, first = f[0], last = f[f.length - 1];
        if (e.shiftKey && (a === first || f.indexOf(a) === -1)) { e.preventDefault(); last.focus(); }
        else if (!e.shiftKey && (a === last || f.indexOf(a) === -1)) { e.preventDefault(); first.focus(); }
      });
      load(cur, false);
      requestAnimationFrame(function () { requestAnimationFrame(function () { bd.classList.add('in'); cardEl.classList.add('in'); }); });
      closeBtn.focus({ preventScroll: true });
      emit('open', { video: video.id });
    }
    function resolveChoice(ch) {
      if (ch.video) {
        var vs = cfg.videos || [];
        for (var i = 0; i < vs.length; i++) if (vs[i].id === ch.video) return vs[i];
        return null;
      }
      return ch.src || ch.title || ch.caption ? ch : null;
    }
    function close() {
      if (!card) return;
      var c = card, b = st.bd;
      cancelAnimationFrame(st.raf);
      st.cv.pause();
      c.classList.remove('in'); b.classList.remove('in');
      card = null; st.card = null;
      st.timers.push(setTimeout(function () { c.remove(); b.remove(); }, 260));
      document.documentElement.style.overflow = st.prevOverflow || '';
      if (!st.dismissed) {
        wrap.classList.remove('hidden');
        var p = bv.play(); if (p && p.catch) p.catch(function () {});
      }
      try { bub.focus({ preventScroll: true }); } catch (e) {}
      emit('close', { video: video.id });
    }
    function onKey(e) { if (e.key === 'Escape' && card) { e.preventDefault(); close(); } }
    document.addEventListener('keydown', onKey);
    st.cleanup.push(function () { document.removeEventListener('keydown', onKey); });
    st.open = open; st.close = close; st.dismiss = dismiss;
    return st;
  }

  function copyText(t) {
    function fallback() {
      try {
        var ta = document.createElement('textarea');
        ta.value = t; ta.setAttribute('readonly', ''); ta.style.cssText = 'position:fixed;top:-1000px;opacity:0';
        document.body.appendChild(ta); ta.select(); ta.setSelectionRange(0, t.length);
        var ok = document.execCommand('copy'); ta.remove(); return ok;
      } catch (e) { return false; }
    }
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(t).then(function () { return true; }, function () { return fallback(); });
    }
    return Promise.resolve(fallback());
  }

  function destroy() {
    if (!state) return;
    var st = state; state = null;
    st.timers.forEach(clearTimeout);
    cancelAnimationFrame(st.raf);
    st.cleanup.forEach(function (f) { try { f(); } catch (e) {} });
    if (st.card) document.documentElement.style.overflow = st.prevOverflow || '';
    if (st.host) st.host.remove();
  }

  function init(config) {
    if (typeof config === 'string') {
      var url = abs(config, SCRIPT_URL);
      return fetch(url, { credentials: 'omit' }).then(function (r) {
        if (!r.ok) throw new Error('HTTP ' + r.status);
        return r.json();
      }).then(function (cfg) { return whenReady(function () { return mount(cfg, url); }); })
        .catch(function (e) { console.warn('[videopop] nie udało się wczytać konfiguracji', url, e); });
    }
    return Promise.resolve(whenReady(function () { return mount(config || {}, config && config.baseUrl ? abs(config.baseUrl, location.href) : document.baseURI); }));
  }
  function whenReady(fn) {
    if (document.body) return fn();
    return new Promise(function (res) { document.addEventListener('DOMContentLoaded', function () { res(fn()); }); });
  }

  window.VideoPop = {
    __loaded: true,
    version: VERSION,
    init: init,
    destroy: destroy,
    open: function () { if (state && state.open) state.open(); },
    close: function () { if (state && state.close) state.close(); },
    resetDismiss: function () { try { Object.keys(sessionStorage).forEach(function (k) { if (k.indexOf('videopop:dismissed:') === 0) sessionStorage.removeItem(k); }); } catch (e) {} },
    matchPath: function (cfg) { return { relPath: relPath(cfg), basePath: basePath(cfg), video: (pickVideo(cfg, relPath(cfg)) || {}).id || null }; },
    get state() { return state ? { video: state.video && state.video.id, relPath: state.path, open: !!state.card } : null; }
  };

  var auto = SCRIPT && SCRIPT.getAttribute('data-config');
  if (auto) init(auto);
})();
