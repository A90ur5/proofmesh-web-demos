(() => {
  'use strict';
  const PM = window.PM, T = PM.tree, L = PM.live;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const DIG = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  /* 指数用真正的上标：Unicode 上标字符在小字号下会糊成一点 */
  const rich = (s) => esc(s).replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, (c) => `<sup>${DIG.indexOf(c)}</sup>`);
  const arc = (s) => esc(s).replace(/[⁰¹²³⁴⁵⁶⁷⁸⁹]/g, (c) => `<tspan class="up" dy="-.5em">${DIG.indexOf(c)}</tspan><tspan dy=".37em">&#8203;</tspan>`);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const kids = T.childrenOf, isLeaf = (n) => n.status !== 'DECOMPOSED';
  const leavesUnder = (n) => (isLeaf(n) ? [n] : kids(n.id).flatMap(leavesUnder));
  const proven = (n) => leavesUnder(n).every((l) => l.status === 'VERIFIED');
  const root = T.byId[T.root];
  const depthOf = (id) => { let d = 0, n = T.byId[id]; while (n.parent) { n = T.byId[n.parent]; d++; } return d; };
  const tally = (n) => { const l = leavesUnder(n); return l.filter((x) => x.status === 'VERIFIED').length + '/' + l.length; };
  const owner = (n) => n.status === 'LEASED' ? `${n.by} ${n.leaseMin} 分` : n.failures ? `失败 ${n.failures} 次` : n.by ?? '';

  /* ---------- 图标 ---------- */
  const I = (d, o = '') => `<svg class="i" viewBox="0 0 20 20" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" ${o}>${d}</svg>`;
  const icon = {
    github: '<svg class="i" viewBox="0 0 16 16" width="20" height="20" aria-hidden="true" fill="currentColor"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38v-1.34c-2.23.48-2.7-1.07-2.7-1.07-.36-.93-.89-1.17-.89-1.17-.73-.5.05-.49.05-.49.81.06 1.23.83 1.23.83.72 1.23 1.88.87 2.34.67.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.19c0 .21.15.46.55.38A8 8 0 0 0 16 8c0-4.42-3.58-8-8-8Z"/></svg>',
    sun: I('<circle cx="10" cy="10" r="3.4"/><path d="M10 2.2v1.6M10 16.2v1.6M2.2 10h1.6M16.2 10h1.6M4.5 4.5l1.1 1.1M14.4 14.4l1.1 1.1M4.5 15.5l1.1-1.1M14.4 5.6l1.1-1.1"/>'),
    moon: I('<path d="M16.5 12.2A7 7 0 0 1 7.8 3.5a7 7 0 1 0 8.7 8.7Z"/>'),
    menu: I('<path d="M3 6h14M3 10h14M3 14h14"/>'), close: I('<path d="m5 5 10 10M15 5 5 15"/>'),
    copy: I('<rect x="7" y="7" width="9.5" height="9.5" rx="2"/><path d="M4.5 13H4a1.5 1.5 0 0 1-1.5-1.5V4A1.5 1.5 0 0 1 4 2.5h7.5A1.5 1.5 0 0 1 13 4v.5"/>'),
    check: I('<path d="m4 10.5 4 4 8-9"/>'), chev: I('<path d="m7.5 5 5 5-5 5"/>'), search: I('<circle cx="9" cy="9" r="5.5"/><path d="m13.2 13.2 4 4"/>'),
  };
  /* 状态图形：形状本身可区分，颜色只是补充 */
  const glyph = {
    OPEN: '<circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.8" stroke-dasharray="2.9 1.81"/>',
    LEASED: '<circle cx="8" cy="8" r="6" fill="none" stroke="currentColor" stroke-width="1.8"/><path d="M8 3.7a4.3 4.3 0 0 1 0 8.6Z" fill="currentColor"/>',
    VERIFIED: '<circle cx="8" cy="8" r="7" fill="currentColor"/><path d="m4.7 8.3 2.3 2.3 4.3-4.9" fill="none" stroke="var(--gi,var(--bg))" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>',
    DECOMPOSED: '<circle cx="8" cy="8" r="6.7" fill="none" stroke="currentColor" stroke-width="1.5"/><circle cx="5.7" cy="8" r="1.9" fill="currentColor"/><circle cx="10.6" cy="8" r="1.9" fill="currentColor"/>',
    NEEDS_REPLAN: '<circle cx="8" cy="8" r="7" fill="currentColor"/><path d="M8 4.3v4.5M8 11.5v.1" fill="none" stroke="var(--gi,var(--bg))" stroke-width="2" stroke-linecap="round"/>',
  };
  const st = (s, size = 16) => `<svg class="st st-${s}" viewBox="0 0 16 16" width="${size}" height="${size}" aria-hidden="true">${glyph[s]}</svg>`;
  const status = (s) => `<span class="status s-${s}">${st(s)}<span>${PM.status[s]}</span></span>`;
  const mark = '<svg class="mark" viewBox="0 0 64 64" width="32" height="32" aria-hidden="true"><rect width="64" height="64" rx="14" fill="var(--mark-bg)"/><g fill="none" stroke="var(--mark-ink)" stroke-linecap="round" stroke-linejoin="round" stroke-width="3.4"><path d="M15 48 32 16 49 48ZM15 48 41 31M21 35 49 48"/></g><g fill="var(--mark-ink)"><circle cx="32" cy="16" r="5.1"/><circle cx="15" cy="48" r="5.1"/><circle cx="49" cy="48" r="5.1"/></g></svg>';

  /* ---------- 小工具 ---------- */
  let toastTimer;
  const toast = (msg) => { const t = $('#toast'); t.textContent = msg; t.classList.add('on'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 2600); };
  const copy = async (text, btn) => {
    let ok = false;
    try { await navigator.clipboard.writeText(text); ok = true; } catch {
      const a = document.createElement('textarea'); a.value = text; a.setAttribute('readonly', ''); a.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
      document.body.append(a); a.select(); try { ok = document.execCommand('copy'); } catch { ok = false; } a.remove(); btn?.focus({ preventScroll: true });
    }
    toast(ok ? '已复制' : '复制失败，请手动选择文本');
    if (ok && btn) { const old = btn.dataset.html ?? (btn.dataset.html = btn.innerHTML); btn.innerHTML = icon.check + '已复制'; clearTimeout(btn._t); btn._t = setTimeout(() => { btn.innerHTML = old; }, 1800); }
  };
  const KW = /\b(theorem|by|have|obtain|rcases|with|exact|omega|grind|rfl)\b/g;
  const lean = (s) => esc(s).replace(KW, '<b>$1</b>');
  const code = (s, label) => `<pre class="code${label === '命题' ? ' wrap-c' : ''}" tabindex="0" role="region" aria-label="${label}"><code>${lean(s)}</code></pre>`;

  /* ---------- 剖面图：每个节点是一条轮廓，包住它的子节点 ----------
     形状用支撑函数 h[i]=max(p·u_i) 表示：平移是加 t·u，并集凸包是取 max，外扩是加常数，旋转是数组移位。
     两形状间距 = max_u(t·u − hB(−u) − hA(u))。凸包再与正核卷积（仍为凸）并外扩，得到果实般的圆润轮廓。
     对任意任务树自动排布，不需要手工坐标。 */
  const N = 120, H = N / 2, U = Array.from({ length: N }, (_, i) => [Math.cos(i * 2 * Math.PI / N), Math.sin(i * 2 * Math.PI / N)]);
  const box = (h) => ({ x0: -h[H], x1: h[0], y0: -h[N * 3 / 4], y1: h[N / 4] });
  const shift = (h, x, y) => h.map((v, i) => v + x * U[i][0] + y * U[i][1]);
  const turn = (h, k, f) => h.map((_, i) => { const j = (i - k + N) % N; return h[f ? (H - j + N) % N : j]; });
  const turnPt = (x, y, k, f) => { if (f) x = -x; const [c, s] = U[k]; return [x * c - y * s, x * s + y * c]; };
  const join = (hs) => hs[0].map((_, i) => Math.max(...hs.map((h) => h[i])));
  const KER = Array.from({ length: 25 }, (_, i) => Math.exp(-(((i - 12) / 6.5) ** 2) / 2)), KS = KER.reduce((x, y) => x + y);
  const soften = (h, pad) => { const b = box(h), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2, c = shift(h, -cx, -cy), s = c.map((_, i) => KER.reduce((t, w, k) => t + w * c[(i + k - 12 + N) % N], 0) / KS), lift = Math.max(...c.map((v, i) => v - s[i])); return shift(s.map((v) => v + lift + pad), cx, cy); };
  const cost = (h, o, depth) => { const b = box(h), w = b.x1 - b.x0, t = b.y1 - b.y0; return h.reduce((x, y) => x + y, 0) * 2 * Math.PI / N + (depth ? 0 : 1.6 * Math.abs(w - t * o.aspect)); };
  const move = (p, k, f, x, y) => ({ h: shift(turn(p.h, k, f), x, y), items: p.items.map((i) => { const [cx, cy] = turnPt(i.x, i.y, k, f); return { ...i, x: cx + x, y: cy + y, h: shift(turn(i.h, k, f), x, y) }; }) });
  function layout(node, o, depth = 0) {
    if (isLeaf(node)) { const h = U.map(() => o.R); return { h, items: [{ node, depth, x: 0, y: 0, h }] }; }
    const parts = kids(node.id).map((k) => layout(k, o, depth + 1)).sort((a, b) => b.items.length - a.items.length), placed = [];
    for (const p of parts) {
      if (!placed.length) { placed.push(p); continue; }
      const ah = join(placed.map((q) => q.h)), b = box(ah), cx = (b.x0 + b.x1) / 2, cy = (b.y0 + b.y1) / 2; let best = null;
      for (let s = 0; s < (p.items.length > 1 ? 24 : 1); s++) {
        const k = (s % 12) * 10, f = s >= 12, hb = turn(p.h, k, f);
        for (let d = 0; d < N; d += 2) {
          const ok = (t) => placed.every((q) => { const x = cx + U[d][0] * t, y = cy + U[d][1] * t; for (let i = 0; i < N; i++) if (x * U[i][0] + y * U[i][1] - hb[(i + H) % N] - q.h[i] >= o.gap) return true; return false; });
          let lo = 0, hi = 2400; for (let n = 0; n < 13; n++) { const m = (lo + hi) / 2; if (ok(m)) hi = m; else lo = m; }
          const x = cx + U[d][0] * hi, y = cy + U[d][1] * hi, c = cost(join([ah, shift(hb, x, y)]), o, depth);
          if (!best || c < best.c - 1e-6) best = { c, k, f, x, y };
        }
      }
      placed.push(move(p, best.k, best.f, best.x, best.y));
    }
    const h = soften(join(placed.map((q) => q.h)), o.pad);
    return { h, items: [{ node, depth, x: 0, y: 0, h }, ...placed.flatMap((q) => q.items)] };
  }
  /* 边界点 p(θ)=h·u+h′·u⊥，从最低点起顺时针，文字沿它排在轮廓顶部 */
  const outline = (h, inset = 0) => Array.from({ length: N + 1 }, (_, j) => { const i = (j + N / 4) % N, v = h[i] - inset, dv = (h[(i + 1) % N] - h[(i + N - 1) % N]) * N / (4 * Math.PI), [c, s] = U[i]; return [v * c - dv * s, v * s + dv * c]; });
  const f1 = (p) => p[0].toFixed(1) + ' ' + p[1].toFixed(1), mid = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
  const dOf = (p) => 'M' + f1(mid(p[0], p[1])) + p.slice(1, -1).map((q, i) => 'Q' + f1(q) + ' ' + f1(mid(q, p[i + 2]))).join('') + 'Q' + f1(p[0]) + ' ' + f1(mid(p[0], p[1])) + 'Z';
  const topOffset = (p) => { let len = -Math.hypot(p[1][0] - p[0][0], p[1][1] - p[0][1]) / 2; for (let i = 1; i <= N / 2; i++) len += Math.hypot(p[i][0] - p[i - 1][0], p[i][1] - p[i - 1][1]); return len; };
  const cache = {};
  const PRESET = { wide: { R: 41, pad: 25, gap: 7, aspect: 1.16, fs: 13.5 }, compact: { R: 24, pad: 18, gap: 5, aspect: .98, fs: 11.5 }, bench: { R: 44, pad: 27, gap: 11, aspect: 1.12, fs: 14.5 }, mid: { R: 30, pad: 27, gap: 10, aspect: 1.12, fs: 13 }, pocket: { R: 24, pad: 23, gap: 8, aspect: 1, fs: 13 }, locator: { R: 13, pad: 6, gap: 3, aspect: 1.5 }, mini: { R: 5, pad: 3.4, gap: 2, aspect: 1.35 } };
  let uid = 0;
  function section(kind, start = T.root) {
    const o = PRESET[kind], key = kind + start, items = cache[key] ?? (cache[key] = layout(T.byId[start], o).items), b = box(items[0].h), big = kind === 'wide' || kind === 'bench', work = kind === 'bench' || kind === 'mid' || kind === 'pocket', m = kind === 'locator' ? 3 : work ? 7 : 5, id = 'c' + ++uid;
    const w = b.x1 - b.x0 + 2 * m, h = b.y1 - b.y0 + 2 * m;
    const parts = items.map(({ node: n, depth, x, y, h: hh }, i) => {
      const leaf = isLeaf(n), p = outline(hh), c = { x, y }, cls = `cell ${leaf ? 'leaf c-' + n.status : 'group' + (proven(n) ? ' done' : '')} d${Math.min(depth, 6)}`;
      let inner = (work ? `<path class="halo" d="${dOf(outline(hh, kind === 'pocket' ? -3.4 : -4.6))}"/>` : '') + `<path class="body" d="${dOf(p)}"/>`;
      if (kind !== 'locator') {
        if (!leaf) { const q = outline(hh, o.fs + (kind === 'wide' ? 5 : kind === 'compact' ? 3 : 2)); inner += `<path id="${id}-${i}" d="${dOf(q)}" fill="none"/><text class="lab" font-size="${depth ? o.fs : o.fs + 1}"><textPath href="#${id}-${i}" startOffset="${topOffset(q).toFixed(1)}">${arc(n.title)}${work ? `<tspan class="cnt" dx=".55em">${tally(n)}</tspan>` : ''}</textPath></text>`; }
        else {
          const who = kind === 'bench' ? owner(n) : '', up = big ? (who ? 34 : 28) : kind === 'mid' ? 18 : 8;
          const g = (s, cl) => `<g class="${cl}" transform="translate(${c.x - 8} ${c.y - up})">${glyph[s]}</g>`;
          inner += `<g class="ink">${g(n.status, 'g-now')}${work ? '' : g('OPEN', 'g-open') + g('VERIFIED', 'g-done')}`;
          if (big) { const [a, ...r] = n.id.split('_'), y = c.y + 34 - up; inner += `<text class="id" x="${c.x}" y="${y}">${esc(a)}_</text><text class="id" x="${c.x}" y="${y + 14}">${esc(r.join('_'))}</text>${who ? `<text class="who1" x="${c.x}" y="${y + 29}">${esc(who)}</text>` : ''}`; }
          if (kind === 'mid') inner += `<text class="id" x="${c.x}" y="${c.y + 13}">${esc(n.id.split('_').at(-1))}</text>`;
          inner += '</g>';
        }
      }
      return `<g class="${cls}" data-id="${esc(n.id)}" style="--n:${i}" ${kind === 'locator' ? '' : `role="button" tabindex="${i ? -1 : 0}" aria-label="${esc(n.title)}，${PM.status[n.status]}${work ? `，第 ${depthOf(n.id) + 1} 层` : ''}"`}>${inner}</g>`;
    }).join('');
    return `<svg class="section ${kind}" viewBox="${b.x0 - m} ${b.y0 - m} ${w} ${h}" style="--hatch:url(#${id}h);--w:${Math.round(w)}px;aspect-ratio:${w}/${h}" ${kind === 'locator' ? 'aria-hidden="true"' : `role="group" aria-label="${esc(T.byId[start].title)} 的证明剖面图，${work ? '左右键逐个移动，上键到外层，下键到内层' : '方向键在节点间移动'}"`}>
      <defs><pattern id="${id}h" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" class="h0"/><rect width="3" height="7" class="h1"/></pattern></defs>${parts}</svg>`;
  }

  /* 任务小剖面：一个细胞就是一个叶子，细胞大小固定，所以果实越大任务越大。
     示例任务按真实证明树排布；其余任务只知道叶子数，细胞按六角格紧密排在一层轮廓里。 */
  function fruit(k) {
    const o = PRESET.mini; let its;
    if (k.id === T.task) its = (cache.mini ??= layout(root, o).items).map((i) => ({ h: i.h, x: i.x, y: i.y, d: i.depth, leaf: isLeaf(i.node), on: i.node.status === 'VERIFIED' }));
    else {
      const p = 2 * o.R + o.gap, pts = [], [c, s] = U[(k.total * 7) % 20];
      for (let j = -9; j <= 9; j++) for (let i = -9; i <= 9; i++) { const x = (i + j / 2 + .3) * p, y = (j * .866 + .2) * p; pts.push([x * c - y * s, x * s + y * c]); }
      const near = pts.sort((a, b) => Math.hypot(a[0] / 1.2, a[1]) - Math.hypot(b[0] / 1.2, b[1])).slice(0, k.total).sort((a, b) => a[0] - b[0]);
      const leaf = near.map(([x, y], i) => ({ x, y, leaf: true, on: i < k.done, h: shift(U.map(() => o.R), x, y) }));
      its = [{ h: soften(join(leaf.map((l) => l.h)), o.pad), d: 0 }, ...leaf];
    }
    const b = box(its[0].h), w = b.x1 - b.x0 + 2, h = b.y1 - b.y0 + 2;
    return `<svg class="fruit" viewBox="${b.x0 - 1} ${b.y0 - 1} ${w} ${h}" width="${w.toFixed(1)}" height="${h.toFixed(1)}" aria-hidden="true">${its.map((i) => i.leaf ? `<circle class="${i.on ? 'y' : ''}" cx="${i.x.toFixed(1)}" cy="${i.y.toFixed(1)}" r="${i.on ? o.R : o.R - .5}"/>` : `<path class="d${i.d}" d="${dOf(outline(i.h))}"/>`).join('')}</svg>`;
  }

  /* ---------- 顶栏、公告、页脚 ---------- */
  const ui = { notices: [...PM.site ? PM.notices : []], nid: 0, sel: 'five_mod4', filter: 'ALL', q: '', shut: new Set(), focus: T.root, view: null, os: /Win/.test(navigator.userAgent) ? 'windows' : /Mac/.test(navigator.userAgent) ? 'macos' : 'linux' };
  const navLinks = () => PM.nav.map((n) => n.href ? `<a href="${n.href}">${esc(n.label)}</a>` : `<button type="button" data-toast="演示版未包含此页">${esc(n.label)}</button>`).join('');
  function drawNotice() {
    const el = $('#notice'), n = ui.notices[ui.nid % (ui.notices.length || 1)];
    if (!n) { el.innerHTML = ''; return; }
    el.innerHTML = `<div class="wrap notice ${n.level === '注意' ? 'attn' : ''}" role="region" aria-label="公告"><b>${n.level === '注意' ? st('NEEDS_REPLAN', 14) : ''}${esc(n.level)}</b><span>${esc(n.text)}</span>
      ${ui.notices.length > 1 ? `<button type="button" data-act="notice-next" aria-label="下一条公告"><span>下一条</span>${icon.chev}</button>` : ''}<button type="button" class="ico" data-act="notice-close" aria-label="关闭这条公告">${icon.close}</button></div>`;
  }
  function drawChrome() {
    $('#header').innerHTML = `<div class="wrap bar"><a class="brand" href="#/">${mark}<span>ProofMesh</span></a>
      <nav id="nav" aria-label="主导航">${navLinks()}<button type="button" class="in-menu" data-toast="演示版：未接入登录">令牌登录</button></nav>
      <div class="tools"><a class="ico" href="${PM.site.repo}" target="_blank" rel="noopener" aria-label="GitHub 仓库">${icon.github}</a>
      <button type="button" class="ico" data-act="theme"></button><button type="button" class="btn line login" data-toast="演示版：未接入登录">令牌登录</button>
      <button type="button" class="ico burger" data-act="menu" aria-expanded="false" aria-controls="nav" aria-label="菜单">${icon.menu}</button></div></div>`;
    $('#footer').innerHTML = `<div class="wrap foot"><p><b>示例数据</b>：成员、任务与数字均为虚构示例。</p><p><a href="${PM.site.repo}" target="_blank" rel="noopener">GitHub 仓库</a><a href="${PM.site.feedback}" target="_blank" rel="noopener">反馈问题</a></p></div>`;
    drawTheme(); drawNotice();
  }
  function drawTheme() { const dark = document.documentElement.dataset.theme === 'dark', b = $('[data-act=theme]'); b.innerHTML = dark ? icon.sun : icon.moon; b.setAttribute('aria-label', dark ? '切换到浅色' : '切换到深色'); }
  const menu = (open) => { $('#header').classList.toggle('open', open); const b = $('.burger'); b.setAttribute('aria-expanded', open); b.innerHTML = open ? icon.close : icon.menu; };

  /* ---------- 首页 ---------- */
  const count = (s) => T.leaves.filter((l) => l.status === s).length;
  const STAGES = [
    ['定理', () => `<b>${rich(root.title)}</b>`, () => '一个完整命题，还没有证明。'],
    ['拆解', () => `<b>拆成 ${T.leaves.length} 个子引理</b>`, () => '每条轮廓包住它依赖的引理，最里层可以分头证明。'],
    ['证明', () => `<b>${count('VERIFIED')} / ${T.leaves.length} 已验证</b>`, () => `<span class="key">${['VERIFIED', 'LEASED', 'OPEN', 'NEEDS_REPLAN'].map((s) => `<span>${st(s, 14)}${PM.status[s]} ${count(s)}</span>`).join('')}</span>`],
    ['合并', () => '<b>逐层合并回原命题</b>', () => '示意：子引理全部通过 Lean 验证之后的样子。'],
  ];
  const roleGlyph = {
    Prover: '<path d="M8 40C8 20 26 6 46 8s34 16 34 34-14 30-36 30S8 60 8 40Z"/><circle cx="32" cy="42" r="13" class="f"/><circle cx="60" cy="38" r="11" class="dash"/>',
    Researcher: '<path d="M8 40C8 20 26 6 46 8s34 16 34 34-14 30-36 30S8 60 8 40Z" class="dash"/><circle cx="34" cy="42" r="12" class="dash"/><circle cx="60" cy="34" r="8" class="dash"/><circle cx="56" cy="56" r="4" class="f"/>',
    Verifier: '<path d="M8 40C8 20 26 6 46 8s34 16 34 34-14 30-36 30S8 60 8 40Z"/><circle cx="44" cy="40" r="19" class="f"/><path d="m35 41 7 7 12-14" class="tick"/>',
    Planner: '<path d="M8 40C8 20 26 6 46 8s34 16 34 34-14 30-36 30S8 60 8 40Z"/><path d="M16 41c0-13 8-20 17-19s14 9 14 20-7 18-16 18-15-7-15-19Z"/><circle cx="31" cy="42" r="7"/><circle cx="62" cy="40" r="10"/>',
  };
  function home() {
    const s = PM.site;
    return `<section class="skin hero"><div class="wrap hero-grid">
      <div class="lead"><h1 tabindex="-1">${esc(s.name)}</h1><p class="tag">${esc(s.tagline)}</p>
        <div class="acts"><a class="btn main" href="#/join">接入</a><a class="btn line" href="#/monitor">查看监控</a><a class="btn line" href="${s.feedback}" target="_blank" rel="noopener">反馈问题</a></div>
        <p class="live"><strong>${L.online.total}</strong> 人在线<span>近 ${L.windowMin} 分钟活跃（示例数据）</span></p></div>
      <div class="fig"><div id="cut"></div>
        <div class="figbar"><div class="stages" role="group" aria-label="证明过程">${STAGES.map((x, i) => `<button type="button" data-stage="${i}">${x[0]}</button>`).join('')}</div>
        <div id="read" class="read" aria-live="polite"></div></div></div>
      </div></section>
    <section class="flesh" id="join"><div class="wrap join">
      <div class="inst"><h2 tabindex="-1">接入</h2>
        <div class="tabs" role="tablist" aria-label="操作系统">${PM.platforms.map((p) => `<button type="button" role="tab" id="t-${p.id}" data-os="${p.id}" aria-controls="cmd">${esc(p.label)}</button>`).join('')}</div>
        <div id="cmd" class="cmd" role="tabpanel" tabindex="-1"></div>
        <p class="note">${esc(s.installNote)}</p><p class="note">需要 ${esc(s.requires)}。</p></div>
      <ol class="steps">${PM.steps.map((x) => `<li><h3>${esc(x.title)}</h3><p>${esc(x.text)}</p></li>`).join('')}</ol>
    </div></section>
    <section class="wrap roles"><h2>角色</h2><ul>${PM.roles.map((r) => `<li><svg class="rg" viewBox="0 0 88 80" width="88" height="80" aria-hidden="true">${roleGlyph[r.name]}</svg><h3>${esc(r.name)}<span>${esc(r.title)}</span></h3><p>${esc(r.text)}</p><span class="on"><b>${L.online[r.name]}</b> 人在线</span></li>`).join('')}</ul></section>
    <section class="flesh"><div class="wrap qq"><img src="${s.qr}" width="176" height="176" alt="QQ 群 ${s.qq} 的二维码"><div><h2>QQ 交流群</h2><p class="num">${s.qq}</p><div class="acts"><button type="button" class="btn main" data-copy="${s.qq}">${icon.copy}复制群号</button><a class="btn line" href="${s.qqUrl}" target="_blank" rel="noopener">打开 QQ 加群</a></div></div></div></section>`;
  }
  function drawCmd(focus) {
    const p = PM.platforms.find((x) => x.id === ui.os);
    $$('[data-os]').forEach((b) => { const on = b.dataset.os === ui.os; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; if (on && focus) b.focus(); });
    $('#cmd').setAttribute('aria-labelledby', 't-' + p.id);
    $('#cmd').innerHTML = `<code><i aria-hidden="true">${esc(p.prompt)}</i> <span>${esc(p.command)}</span></code><div><span>${esc(p.hint)}</span><button type="button" class="btn main" data-copy="${esc(p.command)}">${icon.copy}复制命令</button></div>`;
  }
  let stage = 2, pinned = null, timers = [];
  function drawCut() {
    const kind = innerWidth < 640 ? 'compact' : 'wide', el = $('#cut'); if (!el || el.dataset.kind === kind) return;
    el.dataset.kind = kind; el.innerHTML = section(kind); setStage(stage);
  }
  function setStage(i, keep) {
    stage = i; if (!keep) pinned = null; const svg = $('#cut svg'); if (!svg) return;
    svg.dataset.stage = i; $$('[data-stage]', $('.stages')).forEach((b) => b.setAttribute('aria-pressed', +b.dataset.stage === i)); readout(pinned);
  }
  function readout(id) {
    const r = $('#read'); if (!r) return;
    $$('#cut .cell').forEach((c) => c.classList.toggle('hot', c.dataset.id === id));
    if (!id) { r.innerHTML = `<p class="r1">${STAGES[stage][1]()}</p><p class="r2">${STAGES[stage][2]()}</p>`; return; }
    const n = T.byId[id], who = n.status === 'LEASED' ? `${n.by}，租约剩余 ${n.leaseMin} 分钟` : n.status === 'VERIFIED' ? `由 ${n.by} 证明` : n.failures ? `连续失败 ${n.failures} 次` : '';
    r.innerHTML = `<p class="r1"><b>${rich(n.title)}</b>${status(n.status)}${who ? `<span>${esc(who)}</span>` : ''}</p><p class="r2"><code>${lean(n.statement.replace(/^.*?\) : /, '⊢ '))}</code><a href="#/workbench" data-open="${esc(id)}">在工作台打开</a></p>`;
  }
  function playCut() {
    timers.forEach(clearTimeout); timers = [];
    if (calm.matches) return setStage(2);
    setStage(0); timers = [setTimeout(() => setStage(1), 700), setTimeout(() => setStage(2), 1900)];
  }

  /* ---------- 监控 ---------- */
  const ago = (i) => i === 23 ? '最近 1 小时' : `${23 - i}–${24 - i} 小时前`;
  function monitor() {
    const v = L.verify, s = L.slots, t = L.tasks, o = L.outcomes, fail = v.runs - v.passed;
    const nums = (a) => `<dl class="nums">${a.map(([k, x]) => `<div><dt>${k}</dt><dd>${x.toLocaleString('en-US')}</dd></div>`).join('')}</dl>`;
    return `<div class="wrap page mon"><div class="head"><h1 tabindex="-1">监控</h1><p>示例数据，更新于 <time>${L.updated}</time></p></div>
    <ul class="alerts" aria-label="告警">${L.alerts.map((a) => `<li class="${a.level === '注意' ? 'attn' : ''}"><b>${a.level === '注意' ? st('NEEDS_REPLAN') : ''}${esc(a.level)}</b><span>${esc(a.text).replace(/[a-z]+(?:_[a-z0-9]+)+/g, (x) => T.byId[x] ? `<code>${x}</code>` : x)}</span>${a.level === '注意' ? '<a href="#/workbench" data-filter-go="NEEDS_REPLAN">查看待重规划节点</a>' : ''}</li>`).join('')}</ul>
    <section class="skin verify" aria-labelledby="h-v"><div class="rate"><h2 id="h-v">验证通过率</h2><p class="huge">${v.passRate}<small>%</small></p>
        <dl><div><dt>验证次数</dt><dd>${v.runs}</dd></div><div><dt>通过</dt><dd>${v.passed}</dd></div><div><dt>未通过</dt><dd>${fail}</dd></div><div><dt>累计编译</dt><dd>${v.compileSeconds.toLocaleString('en-US')} 秒</dd></div></dl></div>
      <div class="chartbox"><div class="legend"><h3>近 24 小时每小时验证次数</h3><span><i class="k-pass"></i>通过</span><span><i class="k-fail"></i>未通过</span></div>
        <div id="chart" class="chart" role="slider" tabindex="0" aria-label="每小时验证次数，左右方向键逐小时查看" aria-valuemin="1" aria-valuemax="24"></div>
        <details><summary>查看数据表</summary><div class="tscroll" tabindex="0" role="region" aria-label="每小时验证数据"><table><thead><tr><th scope="col">时段</th><th scope="col">通过</th><th scope="col">未通过</th></tr></thead><tbody>${L.hourly.map((h, i) => `<tr><th scope="row">${ago(i)}</th><td>${h[0]}</td><td>${h[1]}</td></tr>`).reverse().join('')}</tbody></table></div></details></div>
      <div class="slots"><h3>编译槽位</h3><span class="pods" role="img" aria-label="${s.total} 个槽位，${s.busy} 个占用">${Array.from({ length: s.total }, (_, i) => `<i class="${i < s.busy ? 'y' : ''}"></i>`).join('')}</span><p>${s.busy} / ${s.total} 占用</p><dl><div><dt>排队</dt><dd>${s.queued}</dd></div><div><dt>运行</dt><dd>${s.running}</dd></div><div><dt>完成</dt><dd>${s.done}</dd></div><div><dt>失败</dt><dd>${s.failed}</dd></div></dl></div></section>
    <div class="cols"><section aria-labelledby="h-t"><h2 id="h-t">任务</h2>${nums([['全部任务', t.total], ['进行中', t.active], ['已合并', t.merged], ['开放节点', t.openNodes], ['证明中节点', t.leasedNodes]])}
        <ul class="tasks">${[...PM.taskList].sort((a, b) => b.priority - a.priority).map((k) => { const here = k.id === T.task, name = `<b>${esc(k.module).replaceAll('.', '.<wbr>')}</b><code>${esc(k.id)}</code>`; return `<li><div class="tf">${fruit(k)}</div><div class="tn">${here ? `<a href="#/workbench">${name}</a>` : `<button type="button" data-toast="演示版只包含 ${esc(T.module)} 的证明树">${name}</button>`}</div><div class="tp"><b>${k.done} / ${k.total}</b><span>叶子已验证</span></div><div class="tm">${k.status === '已合并' ? st('VERIFIED') : st('LEASED')}${esc(k.status)}</div><div class="to">${esc(k.owner)}</div><div class="tr"><span>优先级</span> ${k.priority}</div></li>`; }).join('')}</ul></section>
      <div class="side"><section aria-labelledby="h-o"><h2 id="h-o">在线 <b>${L.online.total}</b></h2><ul class="who">${['Prover', 'Verifier', 'Planner', 'Researcher'].map((r) => `<li><span>${r}</span><span class="dots" aria-hidden="true">${'<i></i>'.repeat(L.online[r])}</span><b>${L.online[r]}</b></li>`).join('')}</ul></section>
        <section aria-labelledby="h-a"><h2 id="h-a">最近动态</h2><ul class="acty">${PM.activity.map((a) => { const n = T.byId[a.node]; return `<li>${st(a.what === '认领' ? 'LEASED' : a.what === '采纳拆分' ? 'DECOMPOSED' : 'VERIFIED')}<p><b>${esc(a.who)}</b> ${esc(a.what)} <a href="#/workbench" data-open="${esc(a.node)}">${rich(n.title)}</a></p><time>${esc(a.when)}</time></li>`; }).join('')}</ul></section></div></div></div>
    <section class="flesh"><div class="wrap board" aria-labelledby="h-b"><div><h2 id="h-b">贡献榜</h2><div class="tscroll"><table class="lb"><thead><tr><th scope="col">名次</th><th scope="col">成员</th><th scope="col" class="n">积分</th><th scope="col" class="n">已验证叶子</th><th scope="col" class="n">采纳拆分</th><th scope="col">状态</th></tr></thead><tbody>${PM.leaderboard.map((m, i) => `<tr><td>${i + 1}</td><th scope="row">${esc(m.member)}</th><td class="n"><b>${m.score}</b></td><td class="n">${m.leaves}</td><td class="n">${m.splits}</td><td><span class="pres ${m.online ? 'y' : ''}">${m.online ? '在线' : '离线'}</span></td></tr>`).join('')}</tbody></table></div><p class="note">${esc(PM.scoring)}</p></div>
      <div><h2>成果</h2>${nums([['已验证叶子', o.verifiedLeaves], ['采纳拆分', o.acceptedDecompositions], ['已验证代码行', o.verifiedLines], ['协助交接', o.assistedHandoffs]])}</div></div></section>`;
  }
  let hour = 23;
  function drawChart() {
    const el = $('#chart'); if (!el) return;
    const W = Math.max(260, el.clientWidth), H = W < 480 ? 220 : 268, l = 26, r = 4, top = 18, base = H - 74, u = (base - top) / 10, bw = (W - l - r) / 24, w = Math.min(24, bw - 2), x = (i) => l + i * bw + (bw - w) / 2;
    const bar = (i, n, dir, c) => { if (!n) return ''; const h = n * u, k = Math.min(4, w / 2, h), y = base + dir * 1, e = y + dir * h; return `<path class="${c}" d="M${x(i)} ${y}V${e - dir * k}Q${x(i)} ${e} ${x(i) + k} ${e}H${x(i) + w - k}Q${x(i) + w} ${e} ${x(i) + w} ${e - dir * k}V${y}Z"/>`; };
    const max = Math.max(...L.hourly.map((h) => h[0])), mi = L.hourly.findIndex((h) => h[0] === max);
    el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" aria-hidden="true">${[0, 5, 10].map((v) => `<line class="${v ? 'grid' : 'axis'}" x1="${l}" x2="${W - r}" y1="${base - v * u}" y2="${base - v * u}"/><text class="ax" x="${l - 8}" y="${base - v * u + 4}" text-anchor="end">${v}</text>`).join('')}
      <rect class="cur" x="0" y="${top - 6}" width="${bw}" height="${H - top - 18}" rx="5"/>${L.hourly.map((h, i) => bar(i, h[0], -1, 'pass') + bar(i, h[1], 1, 'fail') + (h[1] ? `<text class="val" x="${x(i) + w / 2}" y="${base + h[1] * u + 15}" text-anchor="middle">${h[1]}</text>` : '')).join('')}
      <text class="val" x="${x(mi) + w / 2}" y="${base - max * u - 6}" text-anchor="middle">${max}</text>
      ${[[0, '24 小时前', 'start'], [12, '12 小时前', 'middle'], [23, '现在', 'end']].map(([i, t, a]) => `<text class="ax" x="${a === 'end' ? W - r : a === 'start' ? l : l + i * bw}" y="${H - 4}" text-anchor="${a}">${t}</text>`).join('')}</svg><div class="tip" hidden></div>`;
    el._g = { l, bw, W }; setHour(hour, false);
  }
  function setHour(i, show) {
    const el = $('#chart'); hour = Math.max(0, Math.min(23, i)); const { l, bw, W } = el._g, [p, f] = L.hourly[hour], tip = $('.tip', el), cur = $('.cur', el), cx = l + (hour + .5) * bw;
    el.setAttribute('aria-valuenow', hour + 1); el.setAttribute('aria-valuetext', `${ago(hour)}：通过 ${p}，未通过 ${f}`);
    cur.setAttribute('x', l + hour * bw); cur.classList.toggle('on', show); tip.hidden = !show;
    if (show) { tip.innerHTML = `<b>${ago(hour)}</b><span><i class="k-pass"></i>通过 ${p}</span><span><i class="k-fail"></i>未通过 ${f}</span>`; const tw = tip.offsetWidth; tip.style.left = (cx > W / 2 ? cx - bw / 2 - 8 - tw : cx + bw / 2 + 8) + 'px'; }
  }

  /* ---------- 工作台 ---------- */
  const FILTERS = ['ALL', 'OPEN', 'LEASED', 'NEEDS_REPLAN', 'VERIFIED', 'DECOMPOSED'];
  function workbench() {
    const k = PM.taskList.find((x) => x.id === T.task), n = (s) => s === 'ALL' ? T.nodes.length : T.nodes.filter((x) => x.status === s).length;
    return `<div class="skin work"><div class="wrap split"><section class="treebox" aria-labelledby="h-work">
      <div class="head"><div><h1 id="h-work" tabindex="-1">${esc(T.module)}</h1><p class="meta"><code>${esc(T.task)}</code><span>${st('LEASED')}${esc(k.status)}</span><span>负责 ${esc(T.owner)}</span><span>优先级 ${k.priority}</span><span>示例数据</span></p></div>
        <p class="prog"><b>${k.done} / ${k.total}</b>叶子已验证</p></div>
      <div class="treehead"><div class="stages" role="group" aria-label="证明树视图"><button type="button" data-view="cut">剖面</button><button type="button" data-view="list">列表</button></div><label class="find">${icon.search}<input id="q" type="search" placeholder="搜索标题、节点或命题" aria-label="搜索节点" value="${esc(ui.q)}"></label></div>
      <div class="filters" role="group" aria-label="按状态筛选">${FILTERS.map((f) => `<button type="button" data-filter="${f}">${f === 'ALL' ? '全部' : st(f, 14) + PM.status[f]} <b>${n(f)}</b></button>`).join('')}</div>
      <div id="focusbar"></div>
      <div id="bench"><div id="fruit"></div><div id="peek" class="read"></div></div>
      <div id="tree" class="tree paper" role="tree" aria-label="证明树"></div></section>
      <aside id="insp" class="insp paper" aria-label="节点详情" tabindex="-1"></aside><div class="scrim" data-act="sheet-close"></div></div></div>`;
  }
  const narrow = matchMedia('(max-width: 979px)');
  const view = () => ui.view ?? (narrow.matches ? 'list' : 'cut');
  const hit = (n) => (ui.filter === 'ALL' || n.status === ui.filter) && (!ui.q || (n.title + n.id + n.statement + (n.by ?? '') + (n.guidance ?? '')).toLowerCase().includes(ui.q.toLowerCase()));
  const anyHit = (n) => hit(n) || kids(n.id).some(anyHit);
  function rows() {
    const out = [], live = ui.filter !== 'ALL' || ui.q;
    const go = (n, d, lines, pos, size) => {
      if (live && !anyHit(n)) return; const ch = kids(n.id), vis = live ? ch.filter(anyHit) : ch, open = vis.length && (live || !ui.shut.has(n.id));
      out.push({ n, d, lines, last: pos === size, pos, size, open, has: vis.length > 0, dim: live && !hit(n) });
      if (open) vis.forEach((c, i) => go(c, d + 1, [...lines, i + 1 < vis.length], i + 1, vis.length));
    };
    go(T.byId[ui.focus], 0, [], 1, 1); return out;
  }
  const maxDepth = () => Math.max(1, ...T.nodes.map((n) => depthOf(n.id)));
  const CLEAR = '没有符合条件的节点。<button type="button" class="btn line" data-act="clear">清除筛选</button>';
  /* 两种视图共用筛选、分支与选中状态；focus 是重绘后要还给它键盘焦点的节点 */
  function draw(focus) {
    if (!$('#tree')) return; const cut = view() === 'cut';
    $('#bench').hidden = !cut; $('#tree').hidden = cut;
    $$('[data-view]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === view()));
    $$('[data-filter]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.filter === ui.filter));
    $('#focusbar').innerHTML = ui.focus === T.root ? '' : `<p><span>只显示 <b>${rich(T.byId[ui.focus].title)}</b> 分支</span><button type="button" class="link" data-act="unfocus">返回整棵树</button></p>`;
    cut ? drawBench() : drawTree();
    if (focus) focusNode(focus);
  }
  const focusNode = (id) => $(`${view() === 'cut' ? '#bench .cell' : '#tree .row'}[data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: view() === 'cut' && !narrow.matches });
  /* 当前节点被筛掉时，改选第一个符合的节点 */
  const under = (n) => [n, ...kids(n.id).flatMap(under)];
  function settle() { if (hit(T.byId[ui.sel])) return; const n = under(T.byId[ui.focus]).find(hit); if (n) { ui.sel = n.id; inspector(); } }
  function drawBench() {
    const host = $('#fruit'), W = host.clientWidth, key = (W < 440 ? 'pocket ' : W < 590 ? 'mid ' : 'bench ') + ui.focus, live = ui.filter !== 'ALL' || !!ui.q;
    if (host.dataset.key !== key) { host.dataset.key = key; host.innerHTML = section(key.split(' ')[0], ui.focus); }
    $('svg', host).classList.toggle('sift', live);
    const all = $$('.cell', host), tab = all.some((c) => c.dataset.id === ui.sel) ? ui.sel : ui.focus;
    all.forEach((c) => { const n = T.byId[c.dataset.id], on = n.id === ui.sel; c.classList.toggle('sel', on); c.classList.toggle('dim', live && !hit(n)); c.setAttribute('aria-pressed', on); c.tabIndex = n.id === tab ? 0 : -1; });
    peek();
  }
  function peek(id) {
    const el = $('#peek'); if (!el || view() !== 'cut') return; const n = T.byId[id];
    if (n) { el.innerHTML = `<p class="r1"><b>${rich(n.title)}</b>${status(n.status)}${owner(n) ? `<span>${esc(owner(n))}</span>` : ''}</p><p class="r2"><code>${lean(n.statement.replace(/^.*?\) : /, '⊢ '))}</code></p>`; return; }
    const found = T.nodes.some((x) => hit(x) && under(T.byId[ui.focus]).includes(x));
    el.innerHTML = found ? `<p class="r2">${$('#bench .cell:focus-visible') ? '左右键逐个移动，上键到外层，下键到内层。' : `每个细胞是一个子引理，外圈是由它们合并出的命题。${narrow.matches ? '点按打开详情。' : ''}`}</p>` : `<p class="r2 none">${CLEAR}</p>`;
  }
  function drawTree() {
    const el = $('#tree'), rs = rows();
    /* 缩进总宽封顶：树越深，每级越窄，8 层也不会挤掉标题 */
    el.style.setProperty('--step', `min(22px, ${Math.floor(156 / maxDepth())}px)`); el.style.setProperty('--step-s', `min(16px, ${Math.floor(88 / maxDepth())}px)`);
    const tab = rs.some((r) => r.n.id === ui.sel) ? ui.sel : rs[0]?.n.id;
    el.innerHTML = rs.length ? rs.map(({ n, d, lines, pos, size, open, has, dim }) => `<div class="row ${dim ? 'dim' : ''} ${!isLeaf(n) && proven(n) ? 'ok' : ''}" role="treeitem" data-id="${esc(n.id)}" style="--d:${d}" aria-level="${d + 1}" aria-posinset="${pos}" aria-setsize="${size}" aria-selected="${n.id === ui.sel}" ${has ? `aria-expanded="${!!open}"` : ''} tabindex="${n.id === tab ? 0 : -1}">
      ${lines.map((on, i) => { const own = i === d - 1; return `<i class="g ${own ? 'own' : ''} ${on ? 'on' : ''}" style="--i:${i}"></i>`; }).join('')}
      <span class="tw ${has ? '' : 'none'}" ${has ? 'data-twist' : ''} aria-hidden="true">${icon.chev}</span>${st(n.status)}<span class="ti">${rich(n.title)}</span><code>${esc(n.id)}</code><span class="by">${n.status === 'LEASED' ? esc(n.by) + ' 剩 ' + n.leaseMin + ' 分' : n.failures ? '失败 ' + n.failures + ' 次' : esc(n.by ?? '')}</span><span class="sl s-${n.status}">${PM.status[n.status]}</span></div>`).join('')
      : `<p class="empty">${CLEAR}</p>`;
  }
  function inspector() {
    const el = $('#insp'); if (!el) return; const n = T.byId[ui.sel], ch = kids(n.id), up = []; let p = n; while (p.parent) { p = T.byId[p.parent]; up.unshift(p); }
    const demo = 'data-toast="演示版：操作未提交"', act = {
      OPEN: `<button type="button" class="btn main" ${demo}>认领节点</button><button type="button" class="btn line" ${demo}>提交拆解</button>`,
      LEASED: `<button type="button" class="btn main" ${demo}>提交证明</button><button type="button" class="btn line" ${demo}>续租</button><button type="button" class="btn line" ${demo}>释放节点</button>`,
      NEEDS_REPLAN: `<button type="button" class="btn main" ${demo}>重新拆解</button><button type="button" class="btn line" ${demo}>添加指引</button>`,
      VERIFIED: `<button type="button" class="btn main" data-copy-proof>${icon.copy}复制证明</button>`,
      DECOMPOSED: `${n.id === T.root ? '' : ui.focus === n.id ? '<button type="button" class="btn main" data-act="unfocus">返回整棵树</button>' : '<button type="button" class="btn main" data-act="focus">只看此分支</button>'}<button type="button" class="btn line" data-copy-proof>${icon.copy}复制证明</button>`,
    }[n.status];
    const facts = [['难度档', n.tier], ['层级', `第 ${up.length + 1} 层`], n.status === 'LEASED' && ['认领者', n.by], n.status === 'LEASED' && ['租约剩余', n.leaseMin + ' 分钟'], n.status === 'VERIFIED' && ['证明者', n.by], n.ms && ['验证耗时', n.ms + ' 毫秒'], ch.length && ['子引理', `${leavesUnder(n).filter((x) => x.status === 'VERIFIED').length} / ${leavesUnder(n).length} 已验证`]].filter(Boolean);
    el.innerHTML = `<div class="itop">${up.length ? `<nav class="crumb" aria-label="上级节点">${up.map((x) => `<button type="button" data-sel="${esc(x.id)}">${esc(x.id)}</button>`).join('<span aria-hidden="true">/</span>')}</nav>` : ''}<button type="button" class="ico sheet-x" data-act="sheet-close" aria-label="关闭详情">${icon.close}</button></div>
      <div class="ihead"><h2>${rich(n.title)}</h2><p class="iid">${status(n.status)}<code>${esc(n.id)}</code></p></div>
      ${view() === 'cut' && !narrow.matches ? '' : `<div class="loc">${section('locator')}</div>`}
      ${n.failures ? `<p class="fail">${st('NEEDS_REPLAN')}<span>已连续失败 <b>${n.failures}</b> 次，需要 Planner 复核拆解。</span></p>` : ''}
      <div class="iacts">${act}</div>
      <dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      ${n.guidance ? `<section><h3>指引</h3><p>${rich(n.guidance)}</p></section>` : ''}
      <section><h3>命题</h3>${code(n.statement, '命题')}</section>
      <section><h3>${ch.length ? '合并证明' : '证明'}</h3>${n.proof ? code(n.proof, '证明代码') : '<p class="mut">还没有提交证明。</p>'}</section>
      ${ch.length ? `<section><h3>子引理</h3><ul class="kids">${ch.map((c) => `<li><button type="button" data-sel="${esc(c.id)}">${st(c.status)}<span>${rich(c.title)}</span><em>${PM.status[c.status]}</em></button></li>`).join('')}</ul></section>` : ''}`;
    $$('.loc .cell', el).forEach((c) => c.classList.toggle('hot', c.dataset.id === n.id));
  }
  const sheet = (open) => {
    const s = $('.split'); if (!s) return; const was = s.classList.contains('sheet'); s.classList.toggle('sheet', open); document.body.classList.toggle('lock', open);
    const i = $('#insp'); if (open) { i.setAttribute('role', 'dialog'); i.setAttribute('aria-modal', 'true'); i.scrollTop = 0; i.focus({ preventScroll: true }); } else { i.removeAttribute('role'); i.removeAttribute('aria-modal'); if (was) focusNode(ui.sel); }
  };
  function select(id, how = '') {
    if (!T.byId[id]) return; ui.sel = id; let p = T.byId[id].parent, inside = id === ui.focus; while (p) { if (p === ui.focus) inside = true; if (how !== 'key') ui.shut.delete(p); p = T.byId[p].parent; }
    if (!inside) ui.focus = T.root;
    const desk = !narrow.matches; draw(how === 'key' || (how === 'open' && desk) ? id : ''); inspector();
    if (how === 'open' && !desk) sheet(true); else $('#insp').scrollTop = 0;
    if (how === 'pick') $('#insp').focus({ preventScroll: true });
  }

  /* ---------- 路由 ---------- */
  const ROUTES = { '#/': ['', home], '#/join': ['接入', home], '#/monitor': ['监控', monitor], '#/workbench': ['工作台', workbench] };
  let page = null, first = true;
  function route() {
    let h = location.hash || '#/'; if (h === '#main') return;
    if (!ROUTES[h]) { h = '#/'; history.replaceState(null, '', '#/'); }
    const [name, show] = ROUTES[h]; document.title = (name ? name + ' - ' : '') + 'ProofMesh'; menu(false); document.body.classList.remove('lock');
    $$('#nav a').forEach((a) => a.getAttribute('href') === h ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'));
    const fresh = page !== show;
    if (fresh) {
      page = show; $('#main').innerHTML = show(); timers.forEach(clearTimeout);
      if (show === home) { drawCmd(); drawCut(); h === '#/' ? playCut() : setStage(2); }
      if (show === monitor) drawChart();
      if (show === workbench) { draw(); inspector(); }
    }
    const go = () => { if (h === '#/join') { $('#join').scrollIntoView(); $('#join h2').focus({ preventScroll: true }); } else { scrollTo(0, 0); if (!first) $('#main h1').focus({ preventScroll: true }); } first = false; };
    go(); if (h === '#/join' && fresh) document.fonts?.ready.then(() => location.hash === '#/join' && $('#join')?.scrollIntoView());
  }

  /* ---------- 事件 ---------- */
  document.addEventListener('click', (e) => {
    const q = (s) => e.target.closest(s); let b;
    if (q('.skip')) { e.preventDefault(); $('#main').focus(); return; }
    if ((b = q('a[href^="#/"]')) && b.getAttribute('href') === location.hash && !e.ctrlKey && !e.metaKey && !e.shiftKey) { e.preventDefault(); return route(); }
    if ((b = q('[data-toast]'))) return toast(b.dataset.toast);
    if ((b = q('[data-copy]'))) return void copy(b.dataset.copy, b);
    if ((b = q('[data-copy-proof]'))) { const n = T.byId[ui.sel]; return void copy(n.statement + ' ' + n.proof, b); }
    if ((b = q('[data-open]'))) { ui.sel = b.dataset.open; ui.filter = 'ALL'; ui.q = ''; ui.focus = T.root; ui.shut.clear(); return; }
    if ((b = q('[data-filter-go]'))) { ui.filter = b.dataset.filterGo; ui.q = ''; ui.focus = T.root; ui.sel = T.nodes.find((n) => n.status === ui.filter)?.id ?? ui.sel; return; }
    if ((b = q('[data-os]'))) { ui.os = b.dataset.os; return drawCmd(); }
    if ((b = q('.stages [data-stage]'))) { timers.forEach(clearTimeout); return setStage(+b.dataset.stage); }
    if ((b = q('#cut .cell'))) { timers.forEach(clearTimeout); pinned = pinned === b.dataset.id ? null : b.dataset.id; if (stage !== 2) setStage(2, true); return readout(pinned); }
    if ((b = q('#bench .cell'))) return select(b.dataset.id, 'open');
    if ((b = q('[data-view]'))) { ui.view = b.dataset.view; settle(); draw(); return inspector(); }
    if ((b = q('.loc .cell')) || (b = q('[data-sel]'))) return select(b.dataset.id ?? b.dataset.sel, 'pick');
    if ((b = q('[data-filter]'))) { ui.filter = b.dataset.filter; settle(); return draw(); }
    if (q('[data-twist]')) { const id = q('.row').dataset.id; ui.shut.has(id) ? ui.shut.delete(id) : ui.shut.add(id); return draw(id); }
    if ((b = q('.row'))) return select(b.dataset.id, 'open');
    if ((b = q('[data-act]'))) {
      const a = b.dataset.act;
      if (a === 'theme') { const t = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark'; document.documentElement.dataset.theme = t; try { localStorage.setItem('pm-demo-1-avocado-theme', t); } catch { /* 隐私模式 */ } drawTheme(); }
      if (a === 'menu') menu(b.getAttribute('aria-expanded') !== 'true');
      if (a === 'notice-next') { ui.nid = (ui.nid + 1) % ui.notices.length; drawNotice(); $('[data-act=notice-next]').focus(); }
      if (a === 'notice-close') { ui.notices.splice(ui.nid % ui.notices.length, 1); ui.nid = 0; drawNotice(); ($('[data-act=notice-close]') ?? $('.brand')).focus(); }
      if (a === 'sheet-close') sheet(false);
      if (a === 'clear') { ui.filter = 'ALL'; ui.q = ''; $('#q').value = ''; draw(); $('#q').focus(); }
      if (a === 'focus') { ui.focus = ui.sel; ui.filter = 'ALL'; ui.q = $('#q').value = ''; draw(); inspector(); if (narrow.matches) sheet(false); else $('#insp [data-act=unfocus]')?.focus(); }
      if (a === 'unfocus') { const back = b.closest('#insp'); ui.focus = T.root; draw(); inspector(); if (narrow.matches) sheet(false); if (back && !narrow.matches) $('#insp [data-act=focus]')?.focus(); else focusNode(ui.sel); }
      return;
    }
    if (!q('#header')) menu(false);
  });
  document.addEventListener('input', (e) => { if (e.target.id === 'q') { ui.q = e.target.value.trim(); settle(); draw(); } });
  document.addEventListener('pointerover', (e) => { if (e.pointerType === 'touch' || !e.target.closest) return; if (e.target.closest('#peek')) return; if (e.target.closest('#bench')) return peek(e.target.closest('.cell')?.dataset.id); if ($('#peek b')) peek(); const c = e.target.closest('#cut .cell'); if (c) readout(c.dataset.id); else if (e.target.closest('.hero') && !e.target.closest('#read') && $('#cut .hot')) readout(pinned); });
  for (const t of ['focusin', 'focusout']) document.addEventListener(t, (e) => { if (e.target.closest?.('#bench .cell')) setTimeout(peek); });
  document.addEventListener('focusin', (e) => { const c = e.target.closest?.('#cut .cell'); if (c && c.matches(':focus-visible')) { pinned = c.dataset.id; readout(pinned); } if (e.target.id === 'chart' && e.target.matches(':focus-visible')) setHour(hour, true); });
  document.addEventListener('focusout', (e) => { if (e.target.id === 'chart') setHour(hour, false); });
  document.addEventListener('pointermove', (e) => { const c = e.target.closest?.('#chart'); if (c) setHour(Math.floor((e.clientX - c.getBoundingClientRect().left - c._g.l) / c._g.bw), true); else if ($('#chart') && document.activeElement?.id !== 'chart' && !$('#chart .tip').hidden) setHour(hour, false); });
  document.addEventListener('keydown', (e) => {
    const k = e.key, t = e.target, step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[k];
    if (k === 'Escape') { if ($('.split.sheet')) return sheet(false); if ($('#header.open')) { menu(false); $('.burger').focus(); } return; }
    if (k === 'Tab' && $('.split.sheet')) { const f = $$('button,a,pre', $('#insp')).filter((x) => x.offsetParent), a = document.activeElement; if (e.shiftKey && (a === f[0] || a.id === 'insp')) { e.preventDefault(); f.at(-1).focus(); } else if (!e.shiftKey && a === f.at(-1)) { e.preventDefault(); f[0].focus(); } return; }
    if (t.matches('[role=tab]') && (step || k === 'Home' || k === 'End')) { e.preventDefault(); const ids = PM.platforms.map((p) => p.id), i = ids.indexOf(ui.os); ui.os = ids[k === 'Home' ? 0 : k === 'End' ? ids.length - 1 : (i + step + ids.length) % ids.length]; return drawCmd(true); }
    if (t.id === 'chart' && (step || k === 'Home' || k === 'End')) { e.preventDefault(); return setHour(k === 'Home' ? 0 : k === 'End' ? 23 : hour + (k === 'ArrowUp' ? 1 : k === 'ArrowDown' ? -1 : step), true); }
    const cell = t.closest?.('#cut .cell');
    if (cell) { const all = $$('#cut .cell'), i = all.indexOf(cell); if (step) { e.preventDefault(); const n = all[(i + step + all.length) % all.length]; all.forEach((c) => { c.tabIndex = c === n ? 0 : -1; }); n.focus(); } else if (k === 'Enter' || k === ' ') { e.preventDefault(); ui.sel = cell.dataset.id; ui.filter = 'ALL'; ui.focus = T.root; location.hash = '#/workbench'; } return; }
    const pip = t.closest?.('#bench .cell');
    if (pip) {
      const id = pip.dataset.id, live = ui.filter !== 'ALL' || ui.q, seq = under(T.byId[ui.focus]), ok = seq.filter((n) => !live || hit(n) || n.id === id), i = ok.findIndex((n) => n.id === id); let to = null;
      if (k === 'ArrowRight') to = ok[(i + 1) % ok.length]; else if (k === 'ArrowLeft') to = ok[(i - 1 + ok.length) % ok.length]; else if (k === 'Home') to = ok[0]; else if (k === 'End') to = ok.at(-1);
      else if (k === 'ArrowUp') to = id === ui.focus ? null : T.byId[T.byId[id].parent]; else if (k === 'ArrowDown') to = kids(id)[0];
      else if (k === 'Enter' || k === ' ') { e.preventDefault(); return select(id, 'open'); } else return;
      e.preventDefault(); if (to) select(to.id, 'key'); return;
    }
    if (t.matches('.row')) {
      const all = $$('.row'), i = all.indexOf(t), id = t.dataset.id, ex = t.getAttribute('aria-expanded'); let to = null;
      if (k === 'ArrowDown') to = all[i + 1]; else if (k === 'ArrowUp') to = all[i - 1]; else if (k === 'Home') to = all[0]; else if (k === 'End') to = all.at(-1);
      else if (k === 'ArrowRight') { if (ex === 'false') { ui.shut.delete(id); e.preventDefault(); return draw(id); } if (ex === 'true') to = all[i + 1]; }
      else if (k === 'ArrowLeft') { if (ex === 'true' && ui.filter === 'ALL' && !ui.q) { ui.shut.add(id); e.preventDefault(); return draw(id); } to = $(`.row[data-id="${CSS.escape(T.byId[id].parent ?? '')}"]`); }
      else if (k === 'Enter' || k === ' ') { e.preventDefault(); return select(id, 'open'); } else return;
      e.preventDefault(); if (to) select(to.dataset.id, 'key');
    }
  });
  let rz; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => { drawCut(); drawChart(); draw(); if (!narrow.matches) { $('.split')?.classList.remove('sheet'); document.body.classList.remove('lock'); } }, 80); });
  narrow.addEventListener('change', () => { draw(); inspector(); });
  addEventListener('hashchange', route);
  history.scrollRestoration = 'manual';
  drawChrome(); route();
})();
