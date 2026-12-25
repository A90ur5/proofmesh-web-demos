(() => {
  'use strict';
  const PM = window.PM, T = PM.tree, N = T.byId, kids = T.childrenOf, L = PM.live, S = PM.site;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /* 指数改用 <sup> / tspan，小号 ⁵ 字形看不清 */
  const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹', POW = new RegExp(`([${SUP}]+)([^<${SUP}]*)`, 'g'), digits = (s) => [...s].map((c) => SUP.indexOf(c)).join('');
  const tex = (s) => esc(s).replace(POW, (_, p, r) => `<sup>${digits(p)}</sup>${r}`);
  const texSVG = (s) => esc(s).replace(POW, (_, p, r) => `<tspan class="sup" dy="-.5em">${digits(p)}</tspan>${r ? `<tspan dy=".35em">${r}</tspan>` : ''}`);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const wide = matchMedia('(min-width: 900px)'), broad = matchMedia('(min-width: 1180px)'), roomy = matchMedia('(min-width: 1280px)');
  const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* 存储不可用时仅本次有效 */ } } };

  /* 中文按词换行，标点跟随前一个词 */
  const seg = (text) => {
    if (!window.Intl || !Intl.Segmenter) return esc(text);
    const out = [], words = new Intl.Segmenter('zh', { granularity: 'word' });
    for (const part of text.split(/([小子]?引理|[大原]?定理|招牌|楼顶|灯管|Lean 4)/)) {
      for (const w of /^([小子]?引理|[大原]?定理|招牌|楼顶|灯管|Lean 4)$/.test(part) ? [part] : [...words.segment(part)].map((s) => s.segment)) {
        if (/^[，。、；：？！）」”]/.test(w) && out.length) out[out.length - 1] += w; else if (/[「（“]$/.test(out[out.length - 1] || '')) out[out.length - 1] += w; else out.push(w);
      }
    }
    return out.map((w) => (w.trim() ? `<span class="nw">${esc(w)}</span>` : ' ')).join('');
  };

  let toastTimer;
  const toast = (msg) => {
    const t = $('#toast'), d = $('#sheet'), host = d.open ? d : document.body;
    if (t.parentNode !== host) host.append(t);
    t.textContent = msg; t.classList.add('show'); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('show'), 2600);
  };
  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* 改用后备方案 */ }
    const a = document.activeElement, t = document.createElement('textarea'); t.value = text; t.setAttribute('readonly', ''); t.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    ($('#sheet').open ? $('#sheet') : document.body).append(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { /* 交给用户手动复制 */ }
    t.remove(); a?.focus?.({ preventScroll: true }); return ok;
  };

  /* ---------- 电路：叶子通过验证才通电，上级要等全部下级通电 ---------- */
  const treeOf = (list) => { const by = Object.fromEntries(list.map((n) => [n.id, n])); return { by, ch: (id) => list.filter((n) => n.parent === id), root: list.find((n) => !n.parent) }; };
  const REAL = { by: N, ch: kids, root: N[T.root], hits: (s) => T.nodes.filter((n) => n.status === s).length };
  const leavesOf = (id, t = REAL) => { const c = t.ch(id); return c.length ? c.flatMap((k) => leavesOf(k.id, t)) : [t.by[id]]; };
  const live = (n, t = REAL) => leavesOf(n.id, t).every((l) => l.status === 'VERIFIED');
  const tally = (n, t = REAL) => { const l = leavesOf(n.id, t); return [l.filter((k) => k.status === 'VERIFIED').length, l.length]; };
  const chain = (n) => { const r = []; for (let k = n; k; k = N[k.parent]) r.push(k); return r; };
  /* 色相 = 属于哪个因数：2 青、3 品红、5 钠橙；合并用的引理为翠绿 */
  const WING = { dvd_two: '2', dvd_three: '3', dvd_five: '5' };
  const hue = (id) => { for (let n = N[id]; n; n = N[n.parent]) if (WING[n.id]) return WING[n.id]; return 'g'; };

  /* ---------- 状态图标：一截灯管 ---------- */
  const ICON = {
    VERIFIED: '<rect x="1" y="5" width="22" height="14" rx="7" fill="currentColor"/><path d="m7.5 12 3.2 3.2 6-6.4" class="cut"/>',
    LEASED: '<rect x="2" y="6" width="20" height="12" rx="6" class="ln"/><path d="M12 6H8a6 6 0 0 0 0 12h4Z" fill="currentColor"/>',
    OPEN: '<rect x="2" y="6" width="20" height="12" rx="6" class="ln"/>',
    NEEDS_REPLAN: '<path d="M9.5 5H8a6 6 0 0 0-2 11.6h2.2M14.5 19H16a6 6 0 0 0 2-11.6h-2.2" class="ln"/><path d="m14 2-5.2 10.4h6L10 22" class="ln"/>',
    DECOMPOSED: '<path d="M1 4h22v5H1Z" fill="currentColor"/><path d="M4 9v13M20 9v13M12 9v7" class="ln"/>',
  };
  const icon = (st) => `<svg class="ico" viewBox="0 0 24 24" aria-hidden="true">${ICON[st]}</svg>`;
  const plate = (st) => `<span class="plate p-${st}">${icon(st)}${PM.status[st]}</span>`;
  const WARN = '<svg class="tri" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 1.5 23.5 22H.5Z" fill="currentColor"/><path d="M12 8.5v7M12 17.4v2.2" class="cut"/></svg>';
  const INFO = '<svg class="tri" viewBox="0 0 24 24" aria-hidden="true"><rect x="1" y="1" width="22" height="22" fill="currentColor"/><path d="M12 10.5v8M12 5.2v2.4" class="cut"/></svg>';
  const CLOSE = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4 4 12 12M16 4 4 16" stroke="currentColor" stroke-width="2.4"/></svg>';

  /* ---------- 招牌 ---------- */
  const f = (n) => +n.toFixed(1);
  const cjk = (c) => c.charCodeAt(0) > 0x2e80;
  const tw = (s, fs) => [...s].reduce((a, c) => a + (cjk(c) ? 0.765 : c === ' ' ? 0.27 : 0.6), 0) * fs;
  const cells = (s) => s.match(/\d+|[^\s\d]/g) || [];
  const cellH = (c) => (c === '、' ? 0.5 : 1);
  const vText = (s, cx, y0, h, max) => {
    const cs = cells(s), u = cs.reduce((a, c) => a + cellH(c), 0), fs = Math.min(max, h / u / 1.02), step = Math.min(h / u, fs * 1.1); let y = y0 + (h - step * u) / 2;
    return { fs, body: cs.map((c) => { const k = cellH(c) * step, by = c === '、' ? y + fs * 0.42 : y + k / 2 + fs * 0.35, x = c === '、' ? cx + fs * 0.3 : cx; y += k; return `<tspan x="${f(x)}" y="${f(by)}">${esc(c)}</tspan>`; }).join('') };
  };
  const hText = (s, cx, cy, w, max) => { const fs = Math.min(max, max * w / tw(s, max)); return { fs, body: `<tspan x="${f(cx)}" y="${f(cy + fs * 0.35)}">${texSVG(s)}</tspan>` }; };
  const tag = (n, cx, y, st, demo, k = 1) => {
    const rows = { VERIFIED: [n.by && !demo ? n.by : PM.status.VERIFIED], LEASED: [n.by, PM.status.LEASED], OPEN: [PM.status.OPEN], NEEDS_REPLAN: [PM.status.NEEDS_REPLAN] }[st], tick = st === 'VERIFIED' ? 15 : 0;
    const w = Math.max(...rows.map((r) => [...r].reduce((a, c) => a + (cjk(c) ? 15 : 9.6), 0))) + 13 + tick, h = rows.length * 19 + 4, x = -w / 2;
    return `<g class="tag t-${st}" transform="translate(${f(cx)} ${f(y)}) scale(${k})"><rect x="${f(x)}" y="0" width="${f(w)}" height="${h}"/>${tick ? `<path class="tk" d="M${f(x + 6)} 12l3.4 3.6 6-7.4"/>` : ''}${rows.map((r, i) => `<text x="${f(tick / 2)}" y="${16.5 + i * 19}">${esc(r)}</text>`).join('')}</g>`;
  };
  const signG = (n, g, geo, st, demo) => {
    const { x, y, w, h } = g, cx = x + w / 2, cy = y + h / 2, v = g.dir === 'v', r = g.r ?? 10, uid = `${geo.name}-${n.id}`;
    const bad = st === 'NEEDS_REPLAN', t = v ? vText(n.title, cx, y + 9, (bad ? h * 0.86 : h) - 18, w * 0.76) : hText(n.title, bad ? x + w * 0.42 : cx, cy, (bad ? w * 0.84 : w) - 34, h * 0.62);
    const text = (c) => `<text class="${c}" font-size="${f(t.fs)}">${t.body}</text>`;
    const bx = (c, i = 0) => `<rect class="${c}" x="${x + i}" y="${y + i}" width="${w - 2 * i}" height="${h - 2 * i}" rx="${Math.max(2, r - i)}"/>`;
    const lit = g.kind === 'box' ? `${bx('bd-box')}${bx('box-in', 5)}${text('tx-box')}` : `${bx('bd-tube')}${bx('tb-h', 4)}${bx('tb-k', 4)}${text('tx-h')}${text('tx-k')}`;
    const off = `${bx('bd-off')}${bx('gl-o', 4)}${bx('gl-i', 4)}${text('tx-off')}`;
    const halo = (o, [a, b, c, d] = [x, y, w, h]) => `<rect class="halo" x="${a - 70}" y="${b - 60}" width="${c + 140}" height="${d + 120}" fill="url(#${geo.name}-h${hue(n.id)})" opacity="${o}"/>`;
    const arms = v ? `<path class="arm" d="M${x + 10} ${y}v-9M${x + w - 10} ${y}v-9"/>` : `<path class="arm" d="M${x + 16} ${y}v-9M${x + w - 16} ${y}v-9"/>`;
    const at = `style="--d:${f((geo.ground - y - h) / geo.ground * 2.1)}s"`;
    let body;
    if (st === 'VERIFIED') body = `${off}<g class="lit" ${at}>${halo(1)}${lit}</g>`;
    else if (st === 'LEASED') {
      const c = v ? `<rect x="${x - 80}" y="${f(cy)}" width="${w + 160}" height="${h}"/>` : `<rect x="${x - 80}" y="${y - 70}" width="${f(w / 2 + 80)}" height="${h + 140}"/>`;
      body = `${off}<clipPath id="${uid}">${c}</clipPath><g class="lit" ${at}>${v ? halo(0.8, [x, y + h / 2, w, h / 2]) : halo(0.8, [x, y, w / 2, h])}<g clip-path="url(#${uid})" class="flk">${lit}</g></g>`;
    } else if (st === 'NEEDS_REPLAN') {
      /* 断管：边框缺一段，板面有裂口，裂口处短路一次 */
      const q = v ? [[x + 2, y + h * 0.885], [x + w * 0.3, y + h * 0.85], [x + w * 0.52, y + h * 0.895], [x + w * 0.74, y + h * 0.85], [x + w - 2, y + h * 0.885]] : [[x + w * 0.89, y - 2], [x + w * 0.86, y + h * 0.32], [x + w * 0.905, y + h * 0.5], [x + w * 0.855, y + h * 0.72], [x + w * 0.885, y + h + 2]];
      const p = 'M' + q.map((a) => a.map(f).join(' ')).join('L'), [sx, sy] = q[v ? 4 : 0];
      body = `${off}<path class="crack-o" d="${p}"/><path class="crack" d="${p}"/><g class="spark" ${at}><path d="M${f(sx)} ${f(sy - 24)}l5 15 14-9-8 14 17 5-17 5 7 14-13-8-6 16-4-17-14 7 8-13-16-6 17-3-7-14 13 9Z"/></g>`;
    } else body = off;
    const turn = g.rot && st === 'NEEDS_REPLAN' ? `transform="rotate(${g.rot} ${x + (v ? w / 2 : 16)} ${y})"` : '';
    return `<g class="sg h${hue(n.id)} st-${st}" data-id="${n.id}" role="button" tabindex="-1" aria-pressed="false" aria-label="${esc(describe(n, st, demo))}"><g ${turn}>${arms}${body}<rect class="pick" x="${x - 6}" y="${y - 6}" width="${w + 12}" height="${h + 12}" rx="${r + 5}"/>${tag(n, g.tx ?? cx, g.ty ?? y + h + 5, st, demo, geo.tagK)}</g></g>`;
  };
  const lamps = (ls, x, y, w, stat) => { const u = w / ls.length; return ls.map((l, i) => { const o = stat(l) === 'VERIFIED', r = `x="${f(x + i * u + 2)}" y="${y}" width="${f(u - 4)}" height="7" rx="3.5"`; return `<rect class="lp" ${r}/>${o ? `<rect class="lp-on lit h${hue(l.id)}" style="--d:${f(1 + i * 0.12)}s" ${r}/>` : ''}`; }).join(''); };
  const describe = (n, st = n.status, demo) => `${n.title}，${st === 'DECOMPOSED' ? `${PM.status.DECOMPOSED}，底层引理 ${demo ? tally(n)[1] : tally(n)[0]} / ${tally(n)[1]} 已验证` : PM.status[st]}${n.by && !demo ? `，${n.by}` : ''}`;
  const lintelG = (n, g, stat, demo) => {
    const { x, y, w, h } = g, ls = leavesOf(n.id), ok = ls.filter((l) => stat(l) === 'VERIFIED').length, num = `${ok}/${ls.length}`, on = ok === ls.length;
    const max = g.fs || 24, slim = w < 172, fs = Math.min(max, max * (w - (slim ? 22 : 34) - num.length * (slim ? 9.5 : 12)) / tw(n.title, max)), ty = y + (h - 11) / 2 + fs * 0.35;
    return `<g class="sg fr h${hue(n.id)}${on ? ' full' : ''}" data-id="${n.id}" role="button" tabindex="-1" aria-pressed="false" aria-label="${esc(describe(n, n.status, demo))}">
      <rect class="beam" x="${x}" y="${y}" width="${w}" height="${h}"/><path class="flange" d="M${x - 4} ${y}h${w + 8}M${x - 4} ${y + h}h${w + 8}"/>${on ? `<g class="lit" style="--d:1.7s"><rect class="beam-on" x="${x}" y="${y}" width="${w}" height="${h}"/><path class="flange-on" d="M${x - 4} ${y}h${w + 8}M${x - 4} ${y + h}h${w + 8}"/></g>` : ''}
      <text class="fr-t" x="${x + (slim ? 8 : 12)}" y="${f(ty)}" font-size="${f(fs)}">${texSVG(n.title)}</text><text class="fr-n${slim ? ' slim' : ''}" x="${x + w - (slim ? 7 : 10)}" y="${f(ty)}">${num}</text>
      ${lamps(ls, x + 8, y + h - 11, w - 16, stat)}<rect class="pick" x="${x - 6}" y="${y - 6}" width="${w + 12}" height="${h + 12}" rx="3"/></g>`;
  };
  const crownG = (n, g, geo, stat, demo) => {
    const { x, y, w, h } = g, ls = leavesOf(n.id), ok = ls.filter((l) => stat(l) === 'VERIFIED').length, on = ok === ls.length, fs = g.fs, cx = x + w / 2, by = y + (h - 42) / 2 + 7 + fs * 0.35;
    const word = (c) => `<text class="${c}" x="${cx}" y="${f(by)}" font-size="${fs}"><tspan class="h5">30 </tspan><tspan class="hg" font-size="${f(fs * 0.8)}" dy="${f(-fs * 0.07)}">|</tspan><tspan class="h3" dy="${f(fs * 0.07)}"> n</tspan><tspan class="h3 sup" dy="-.5em">5</tspan><tspan class="h2" dy="${f(fs * 0.31)}"> − n</tspan></text>`;
    let truss = ''; for (let i = 0, u = h / 2; i * u < w - 2; i++) truss += `M${f(x + i * u)} ${i % 2 ? y : y + h}L${f(Math.min(x + w, x + (i + 1) * u))} ${i % 2 ? y + h : y}`;
    return `<g class="sg cr${on ? ' full' : ''}" data-id="${n.id}" role="button" tabindex="-1" aria-pressed="false" aria-label="${esc(describe(n, n.status, demo))}">
      <path class="truss" d="${truss}M${x} ${y}v${h + g.leg}M${x + w} ${y}v${h + g.leg}M${cx} ${y + h}v${g.leg}"/><rect class="cr-bd" x="${x}" y="${y}" width="${w}" height="${h}"/>
      ${word('cr-g')}${word('cr-o')}${on ? `<g class="lit" style="--d:1.9s"><rect class="halo" x="${x - 90}" y="${y - 70}" width="${w + 180}" height="${h + 140}" fill="url(#${geo.name}-h5)"/>${word('cr-h')}${word('cr-k')}</g>` : ''}
      <text class="fr-t" x="${x + 14}" y="${y + h - 21}" font-size="${g.cap}">${texSVG(n.title)}</text><text class="fr-n" x="${x + w - 12}" y="${y + h - 21}">${ok}/${ls.length}</text>
      ${lamps(ls, x + 8, y + h - 13, w - 16, stat)}<rect class="pick" x="${x - 6}" y="${y - 6}" width="${w + 12}" height="${h + 12}" rx="3"/></g>`;
  };

  /* ---------- 楼面与街景：按桶合并路径，节点数量小 ---------- */
  const rng = (s) => () => { s |= 0; s = s + 0x6d2b79f5 | 0; let t = Math.imul(s ^ s >>> 15, 1 | s); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
  const R = (x, y, w, h) => `M${f(x)} ${f(y)}h${f(w)}v${f(h)}h${f(-w)}z`;
  const bucket = () => { const b = {}; return { add: (k, d) => { b[k] = (b[k] || '') + d; }, out: (attr = () => '') => Object.entries(b).map(([k, d]) => `<path class="${k.split('@')[0]}" ${attr(k)} d="${d}"/>`).join('') }; };
  const facade = (x, y, w, h, o) => {
    const b = bucket(), r = rng(o.seed), fh = o.fh || 36, n = Math.max(1, Math.round((w - 12) / (o.bw || 46))), bw = (w - 12) / n;
    let s = `<rect class="${o.wall}" x="${x}" y="${y}" width="${w}" height="${h}"/>`;
    for (let yy = y + 8; yy + fh <= y + h + 1; yy += fh) {
      b.add('slab', R(x, yy + fh - 5, w, 3));
      for (let i = 0; i < n; i++) {
        const bx = x + 6 + i * bw, k = r(), l = o.lit(bx + bw / 2, yy + fh / 2, r()), wx = bx + 5, ww = bw - 10, wh = fh - 14;
        b.add('glass', R(wx, yy, ww, wh));
        if (l) b.add(l, k < 0.35 ? R(wx + 1.5, yy + 1.5, ww / 2 - 2.5, wh - 3) : R(wx + 1.5, yy + 1.5, ww / 2 - 2.5, wh - 3) + R(wx + ww / 2 + 1, yy + 1.5, ww / 2 - 2.5, wh - 3));
        if (k > 0.72) { b.add('rail', R(bx + 2, yy + wh - 8, bw - 4, 1.6)); for (let q = 0; q < 6; q++) b.add('rail', R(bx + 3 + q * (bw - 7) / 5, yy + wh - 8, 1.2, 9)); }
        else if (k < 0.3) { b.add('ac', R(wx + ww - 15, yy + wh - 4, 15, 10)); b.add('acd', R(wx + ww - 12.5, yy + wh - 1.5, 6.5, 5)); }
      }
    }
    for (let i = 1; i < n; i++) if (r() > 0.62) b.add('pipe', R(x + 6 + i * bw - 1.5, y + 4, 3, h - 8));
    return s + b.out((k) => (k.includes('@') ? `style="--d:${k.split('@')[1]}s"` : '')) + (o.side ? `<path class="side" d="M${x + w} ${y}l${o.side} 10V${y + h}h${-o.side}z"/>` : '');
  };
  const skyline = (seed, x0, x1, top, base, wmin, wmax, cls, win) => {
    const r = rng(seed); let d = '', a = '', c = '', x = x0;
    while (x < x1) {
      const w = wmin + r() * (wmax - wmin), y = top(x + w / 2) + (r() - 0.5) * 70; d += R(x, y, w, base - y);
      if (r() > 0.5) d += R(x + w * 0.3, y - 14, w * 0.3, 14); if (r() > 0.55) d += R(x + w * 0.6, y - 34, 2, 34);
      for (let yy = y + 12; yy < base - 30; yy += win.dy) for (let xx = x + 8; xx < x + w - win.w - 4; xx += win.dx) { const q = r(); if (q < win.p) q < win.p * 0.62 ? a += R(xx, yy, win.w, win.h) : c += R(xx, yy, win.w, win.h); }
      if (win.sign && r() > 0.42) { const sy = y + 40 + r() * 60, k = r() > 0.5; k ? a += R(x + w - 5, sy, 9, 60 + r() * 50) : c += R(x + w - 5, sy, 9, 60 + r() * 50); }
      x += w + r() * 8 - 2;
    }
    return `<path class="${cls}" d="${d}"/><path class="${cls}-a" d="${a}"/><path class="${cls}-c" d="${c}"/>`;
  };
  const shops = (x, w, g, seed) => {
    const r = rng(seed), n = Math.round(w / 84), u = w / n; let s = `<rect class="shopwall" x="${x}" y="${g - 74}" width="${w}" height="74"/>`;
    for (let i = 0; i < n; i++) {
      const a = x + i * u + 5, ww = u - 10, open = r() > 0.36, hc = ['2', '3', '5', 'g'][(r() * 4) | 0];
      if (open) { s += `<rect class="shop-in" x="${f(a)}" y="${g - 56}" width="${f(ww)}" height="56"/><path class="shelf" d="${R(a, g - 38, ww, 2) + R(a, g - 21, ww, 2) + Array.from({ length: 9 }, (_, q) => { const hh = 5 + r() * 8; return R(a + 4 + q * (ww - 8) / 9, g - (q % 2 ? 38 : 21) - hh, 5, hh); }).join('')}"/><path class="awn h${hc}" d="M${f(a - 3)} ${g - 66}h${f(ww + 6)}l5 15h${f(-ww - 16)}z"/><path class="awn2" d="${Array.from({ length: Math.floor(ww / 18) }, (_, q) => `M${f(a + 4 + q * 18)} ${g - 66}h8l1 15h-9z`).join('')}"/>`; }
      else { s += `<rect class="shut" x="${f(a)}" y="${g - 60}" width="${f(ww)}" height="60"/><path class="shutl" d="${Array.from({ length: 9 }, (_, q) => R(a, g - 55 + q * 6, ww, 1.4)).join('')}"/>`; }
    }
    return s;
  };
  const person = (x, g, k, hc) => `<g class="man" transform="translate(${x} ${g}) scale(${k} 1)"><path d="M-5-33q5-5 10 0l2 19h-3l-1 14h-3l-.6-13-1.6 13h-3l-1-14h-2z"/><circle cx="0" cy="-39" r="4.6"/>${hc ? `<path d="M5-30V-52" class="stem"/><path class="um h${hc}" d="M-15-48C-13-62 21-63 24-48q-5-4-9.7 0-5-4-9.8 0-5-4-9.8 0-5-4-9.7 0z"/>` : ''}</g>`;
  const taxi = (x, g) => `<g class="taxi" transform="translate(${x} ${g})"><path class="tx1" d="M0-14q0-9 9-10l17-2 14-14q3-3 8-3h32q5 0 8 4l11 14 13 3q5 1 5 7v9H0z"/><path class="tx2" d="M33-27 44-38h16v11zM64-38h14q4 0 6 3l7 8H64z"/><rect class="tx3" x="55" y="-49" width="16" height="6"/><path class="tx3" d="M113-20h5v5h-5z"/><circle cx="24" cy="-6" r="8.5"/><circle cx="92" cy="-6" r="8.5"/><circle class="hub" cx="24" cy="-6" r="3.5"/><circle class="hub" cx="92" cy="-6" r="3.5"/></g>`;
  const wet = (seed, list, g, h) => { const r = rng(seed); return list.map(({ x, w, c, o = 1, d = 1.6 }) => { let p = ''; for (let y = 4; y < h - 4; y += 4.4) { const k = 1 - y / h, ww = w * (0.35 + r() * 0.75) * (0.7 + k * 0.4); if (r() > 0.12) p += R(x + (w - ww) / 2 + (r() - 0.5) * w * 0.4, g + y, ww, 1.4 + r() * 1.8); } return `<path class="wet ${c} lit" style="--o:${o};--d:${d}s" d="${p}"/>`; }).join(''); };
  const tank = (x, y) => `<path class="roof" d="${R(x, y - 24, 34, 18)}M${x + 4} ${y - 6}v6h3v-6zM${x + 27} ${y - 6}v6h3v-6z"/>`;
  const mast = (x, y, h) => `<path class="mast" d="M${x} ${y}v${-h}M${x - 9} ${y - h + 5}h18M${x - 6} ${y - h + 12}h12"/>`;
  const swing = (a, b, sag) => `M${a[0]} ${a[1]}Q${(a[0] + b[0]) / 2} ${Math.max(a[1], b[1]) + sag} ${b[0]} ${b[1]}`;

  /* 楼面窗户的灯跟着最近的招牌：该引理已验证，那一片才亮 */
  const zoneLit = (geo, ids, stat) => (x, y, r) => {
    let best, bd = 1e9; ids.forEach((id) => { const s = geo.signs[id], dx = Math.max(s.x - x, 0, x - s.x - s.w), dy = Math.max(s.y - y, 0, y - s.y - s.h), q = Math.hypot(dx, dy); if (q < bd) { bd = q; best = id; } });
    const st = stat(N[best]), d = f((geo.ground - y) / geo.ground * 2.1);
    if (st === 'VERIFIED' && r < 0.8) return `${r < 0.5 ? 'win-w' : r < 0.68 ? 'win-c' : 'win-r'} lit@${d}`;
    if (st === 'LEASED' && r < 0.2) return `win-w lit@${d}`;
    return null;
  };

  /* ---------- 三种构图：宽幅街景、手机直楼、工作台结构剖面 ---------- */
  const V = (x, y, w, h, kind = 'tube', o = {}) => ({ x, y, w, h, dir: 'v', kind, ...o }), H = (x, y, w, h, kind = 'tube', o = {}) => ({ x, y, w, h, dir: 'h', kind, ...o });
  const wideGeo = (() => {
    const signs = {
      pow_five_sub_self: { x: 726, y: 18, w: 446, h: 148, fs: 84, cap: 23, leg: 34 },
      dvd_six: { x: 40, y: 324, w: 600, h: 40, fs: 26 }, dvd_two: { x: 44, y: 392, w: 238, h: 38 }, dvd_three: { x: 346, y: 392, w: 294, h: 38 }, dvd_five: { x: 712, y: 200, w: 474, h: 42, fs: 28 },
      two_even: V(58, 446, 58, 150, 'box'), two_odd: H(134, 456, 138, 56, 'tube', { r: 28 }),
      glue_six: V(292, 402, 44, 222, 'tube', { r: 6, tx: 306 }),
      three_mod0: V(356, 448, 54, 168, 'tube', { r: 26 }), three_mod1: H(424, 448, 142, 50, 'box', { r: 4 }), three_mod2: V(580, 448, 54, 160),
      glue_thirty: V(654, 268, 46, 290, 'box', { r: 4 }),
      five_mod0: V(724, 264, 64, 240, 'box', { r: 6 }), five_mod1: H(812, 266, 268, 76, 'tube', { r: 38 }), five_mod2: V(1112, 264, 62, 254, 'tube', { r: 8 }),
      five_mod3: H(822, 398, 248, 60, 'tube', { r: 6 }), five_mod4: H(816, 500, 250, 58, 'tube', { r: 6, rot: 6, tx: 890 }),
    };
    const edges = {
      two_even: ['M87 446V430'], two_odd: ['M203 456V430'], three_mod0: ['M383 448V430'], three_mod1: ['M495 448V430'], three_mod2: ['M607 448V430'],
      five_mod0: ['M756 264V242'], five_mod1: ['M946 266V242'], five_mod2: ['M1143 264V242'], five_mod3: ['M1070 428H1096V242'], five_mod4: ['M816 520H800V242'],
      dvd_two: ['M163 392V364', [163, 378]], glue_six: ['M314 402V364'], dvd_three: ['M493 392V364', [493, 378]],
      dvd_six: ['M622 324V66H726', [622, 236]], glue_thirty: ['M677 268V130H726'], dvd_five: ['M946 200V166', [946, 183]],
    };
    return { name: 'wide', W: 1360, H: 712, ground: 646, signs, edges };
  })();
  const wideArt = (geo, stat) => {
    const g = geo.ground, x0 = -640, x1 = 2000, five = ['five_mod0', 'five_mod1', 'five_mod2', 'five_mod3', 'five_mod4'], amb = (p) => (x, y, r) => (r < p ? (r < p * 0.6 ? 'amb-w' : 'amb-c') : null);
    const back = `${skyline(7, x0, x1, (x) => (x < 640 ? 440 : 330) - Math.abs(x - 640) * 0.03, g, 46, 120, 'far', { dy: 13, dx: 11, w: 4, h: 5, p: 0.16 })}
      ${skyline(23, x0, x1, (x) => (x < 660 ? 470 : 300), g, 90, 170, 'mid', { dy: 21, dx: 18, w: 9, h: 9, p: 0.2, sign: true })}
      ${facade(1216, 96, 190, g - 96, { seed: 5, wall: 'wall-n', lit: amb(0.3) })}${facade(1406, 230, 240, g - 230, { seed: 15, wall: 'wall-m', lit: amb(0.26) })}${facade(1650, 60, 260, g - 60, { seed: 25, wall: 'wall-n', lit: amb(0.26) })}
      ${facade(-196, 286, 214, g - 286, { seed: 35, wall: 'wall-n', lit: amb(0.3) })}${facade(-440, 180, 240, g - 180, { seed: 45, wall: 'wall-m', lit: amb(0.26) })}${tank(-90, 286)}${mast(1290, 96, 60)}${tank(1330, 96)}`;
    const main = `${tank(70, 326)}${mast(150, 326, 22)}${tank(500, 326)}<path class="mast" d="M610 326V52M634 326V52M610 52H634${Array.from({ length: 11 }, (_, i) => `M610 ${326 - i * 25}L634 ${301 - i * 25}M634 ${326 - i * 25}L610 ${301 - i * 25}`).join('')}"/>
      ${facade(286, 384, 60, g - 384, { seed: 3, wall: 'wall-g', bw: 60, lit: () => null })}
      ${facade(44, 356, 242, g - 356 - 40, { seed: 4, wall: 'wall-2', lit: zoneLit(geo, ['two_even', 'two_odd'], stat) })}
      ${facade(346, 356, 294, g - 356 - 40, { seed: 8, wall: 'wall-3', side: 14, lit: zoneLit(geo, ['three_mod0', 'three_mod1', 'three_mod2'], stat) })}
      ${facade(712, 206, 474, g - 206 - 40, { seed: 12, wall: 'wall-5', side: 20, lit: zoneLit(geo, five, stat) })}
      ${tank(1130, 200)}<rect class="shopwall" x="654" y="${g - 74}" width="58" height="74"/>${shops(44, 596, g, 6)}${shops(712, 474, g, 9)}`;
    const on = (id) => stat(N[id]) === 'VERIFIED';
    const glow = five.concat(['two_even', 'two_odd', 'three_mod0', 'three_mod1', 'three_mod2', 'glue_six', 'glue_thirty']).filter(on).map((id) => { const s = geo.signs[id]; return { x: s.x, w: s.w, c: 'h' + hue(id), o: 0.75 - (g - s.y - s.h) / 900, d: f((g - s.y - s.h) / g * 2.1) }; });
    const spill = [[60, 80], [240, 60], [420, 70], [560, 60], [770, 90], [980, 70], [1110, 60], [1250, 50], [-120, 60], [1480, 60]].map(([x, w]) => ({ x, w, c: 'spill', o: 0.4, d: 0 }));
    const street = `<rect class="kerb" x="${x0}" y="${g}" width="${x1 - x0}" height="7"/><rect class="road" x="${x0}" y="${g + 7}" width="${x1 - x0}" height="${geo.H - g + 40}"/>${wet(31, spill.concat(glow), g + 7, geo.H - g - 6)}<rect class="fade" x="${x0}" y="${g + 7}" width="${x1 - x0}" height="${geo.H - g - 7}" fill="url(#${geo.name}-road)"/>
      ${person(150, g + 3, 1, '3')}${person(338, g + 3, -1)}${person(536, g + 3, -1, '2')}${person(686, g + 3, 1, 'g')}${person(900, g + 3, 1)}${person(1210, g + 3, -1, '5')}${taxi(1020, g + 20)}`;
    const wires = `<path class="wire" d="${swing([1206, 236], [1420, 150], 26)}${swing([1206, 250], [1420, 170], 34)}${swing([640, 344], [712, 330], 16)}${swing([-20, 330], [40, 338], 8)}"/>`;
    return { back, main: main + wires, street };
  };

  const tallGeo = (() => {
    const sx = (i) => 32 + i * 68, signs = {
      pow_five_sub_self: { x: 20, y: 16, w: 350, h: 108, fs: 58, cap: 20, leg: 30 },
      dvd_five: { x: 24, y: 154, w: 342, h: 42, fs: 24 }, dvd_six: { x: 24, y: 520, w: 342, h: 40, fs: 24 }, dvd_two: { x: 20, y: 588, w: 138, h: 40, fs: 20 }, dvd_three: { x: 168, y: 588, w: 200, h: 40, fs: 22 },
      five_mod0: V(sx(0), 218, 50, 196, 'box', { r: 4 }), five_mod1: V(sx(1), 226, 50, 196, 'tube', { r: 24 }), five_mod2: V(sx(2), 216, 50, 188), five_mod3: V(sx(3), 224, 50, 196, 'tube', { r: 6 }), five_mod4: V(sx(4), 222, 50, 186, 'tube', { r: 6, rot: 3, tx: 342 }),
      glue_thirty: H(24, 460, 272, 40, 'box', { r: 4, tx: 332, ty: 468 }), glue_six: H(24, 836, 272, 40, 'tube', { r: 6, tx: 332, ty: 844 }),
      two_even: V(30, 646, 50, 150, 'box', { r: 4 }), two_odd: V(94, 652, 50, 150, 'tube', { r: 24 }), three_mod0: V(170, 646, 50, 158), three_mod1: V(240, 650, 50, 152, 'box', { r: 4 }), three_mod2: V(310, 646, 50, 146),
    };
    const up = (id, y) => { const s = signs[id]; return [`M${s.x + s.w / 2} ${s.y}V${y}`]; };
    const edges = { five_mod0: up('five_mod0', 196), five_mod1: up('five_mod1', 196), five_mod2: up('five_mod2', 196), five_mod3: up('five_mod3', 196), five_mod4: up('five_mod4', 196), two_even: up('two_even', 628), two_odd: up('two_odd', 628), three_mod0: up('three_mod0', 628), three_mod1: up('three_mod1', 628), three_mod2: up('three_mod2', 628),
      dvd_two: ['M89 588V560', [89, 574]], dvd_three: ['M268 588V560', [268, 574]], dvd_five: ['M195 154V124', [195, 139]], dvd_six: ['M24 540H14V70H20', [14, 502]], glue_thirty: ['M296 480H380V70H370'], glue_six: ['M296 856H380V540H366'] };
    return { name: 'tall', W: 390, H: 1010, ground: 944, signs, edges };
  })();
  const tallArt = (geo, stat) => {
    const g = geo.ground, five = ['five_mod0', 'five_mod1', 'five_mod2', 'five_mod3', 'five_mod4'];
    const back = `${skyline(7, -420, 820, () => 330, g, 46, 110, 'far', { dy: 13, dx: 11, w: 4, h: 5, p: 0.16 })}${skyline(29, -420, 820, () => 420, g, 80, 150, 'mid', { dy: 21, dx: 18, w: 9, h: 9, p: 0.2, sign: true })}`;
    const main = `${facade(24, 160, 342, 350, { seed: 12, wall: 'wall-5', lit: zoneLit(geo, five, stat) })}${facade(24, 526, 126, 350, { seed: 4, wall: 'wall-2', lit: zoneLit(geo, ['two_even', 'two_odd'], stat) })}${facade(150, 526, 216, 350, { seed: 8, wall: 'wall-3', lit: zoneLit(geo, ['three_mod0', 'three_mod1', 'three_mod2'], stat) })}${shops(24, 342, g, 7)}`;
    const glow = [['two_even', 1], ['two_odd', 1], ['three_mod0', 1], ['three_mod1', 1], ['five_mod0', 0.7], ['glue_six', 0.6]].filter(([id]) => stat(N[id]) === 'VERIFIED').map(([id, o]) => { const s = geo.signs[id]; return { x: s.x, w: s.w, c: 'h' + hue(id), o: o * 0.7, d: 0.6 }; });
    const street = `<rect class="kerb" x="-420" y="${g}" width="1240" height="7"/><rect class="road" x="-420" y="${g + 7}" width="1240" height="110"/>${wet(31, [{ x: 210, w: 60, c: 'spill', o: 0.4, d: 0 }].concat(glow), g + 7, geo.H - g - 6)}${person(120, g + 3, 1, '2')}${person(226, g + 3, -1, '3')}${person(330, g + 3, -1)}`;
    return { back, main, street };
  };

  /* 工作台剖面：自动排布，任意深度。每个已拆解节点是一层钢架，下级挂在横梁上，楼体一直落到地面 */
  const sectionGeo = (t = REAL) => {
    const signs = {}, edges = {}, walls = [], LW = 46, GAP = 15, PAD = 9, LH = 42, DROP = 26, LEAF = 326, CROWN = 134, SHOP = 74, kindOf = (i) => (i % 2 ? 'tube' : 'box');
    const broken = (n) => n.status === 'NEEDS_REPLAN';
    const size = (n, d) => {
      const c = t.ch(n.id); if (!c.length) return { n, w: LW + (broken(n) ? 26 : 0), h: LEAF + 60 };
      const s = c.map((k) => size(k, d + 1)), min = tw(n.title, 20) + 58, w = Math.max(min, s.reduce((a, k) => a + k.w, 0) + GAP * (s.length - 1) + PAD * 2);
      return { n, w, s, h: (d ? LH : CROWN + 10) + DROP + Math.max(...s.map((k) => k.h)) };
    };
    const b = size(t.root, 0), ground = Math.round(10 + b.h + SHOP);
    const put = (b, x, y, d, i) => {
      const { n } = b;
      /* 相邻两块长短相差 30，挂在下面的名牌错开，不会相撞；断管朝空的一侧歪 */
      if (!b.s) { signs[n.id] = V(x, y + (i % 2) * 8, LW, LEAF - (i % 2) * 38, kindOf(i), { r: [4, 23, 10][i % 3], rot: broken(n) ? -4 : 0 }); return; }
      const h = d ? LH : CROWN; signs[n.id] = d ? { x, y, w: b.w, h, fs: 22 } : { x, y, w: b.w, h, fs: 84, cap: 22, leg: 40 };
      if (d) walls.push({ x, y, w: b.w, h: ground - y, c: hue(n.id), d, ids: b.s.filter((k) => !k.s).map((k) => k.n.id) });
      const inner = b.s.reduce((a, k) => a + k.w, 0) + GAP * (b.s.length - 1); let cx = x + (b.w - inner) / 2; const cy = y + h + DROP + (d ? 0 : 10);
      b.s.forEach((k, q) => { put(k, cx, cy, d + 1, q); const s = signs[k.n.id], mx = f(s.x + s.w / 2); edges[k.n.id] = [`M${mx} ${s.y}V${y + h}`, k.s ? [mx, f((s.y + y + h) / 2)] : null]; cx += k.w + GAP; });
    };
    put(b, 10, 10, 0, 0);
    return { name: 'section', W: Math.round(b.w + 20), H: ground + 62, ground, signs, edges, walls, tagK: 1.05 };
  };
  const secGeo = sectionGeo();
  const sectionArt = (geo, stat) => {
    const g = geo.ground, w = geo.W, x0 = -700, x1 = w + 700, outer = geo.walls.filter((o) => o.d === 1);
    const main = geo.walls.map((o, i) => `${facade(o.x, o.y, o.w, o.h - 40, { seed: 4 + i * 5, wall: 'wall-' + o.c, bw: 44, lit: o.ids.length > 1 ? zoneLit(geo, o.ids, stat) : () => null })}<path class="leg" d="M${f(o.x + 2)} ${o.y}V${g}M${f(o.x + o.w - 2)} ${o.y}V${g}"/>`).join('') + outer.map((o, i) => shops(o.x, o.w, g, 6 + i * 3)).join('');
    const glow = T.nodes.filter((n) => stat(n) === 'VERIFIED').map((n) => { const s = geo.signs[n.id]; return { x: s.x, w: s.w, c: 'h' + hue(n.id), o: 0.55, d: 1 }; });
    const spill = outer.flatMap((o) => [0.2, 0.55, 0.85].map((k) => ({ x: o.x + o.w * k - 30, w: 60, c: 'spill', o: 0.36, d: 0 })));
    const end = outer[outer.length - 1], street = `<rect class="kerb" x="${x0}" y="${g}" width="${x1 - x0}" height="7"/><rect class="road" x="${x0}" y="${g + 7}" width="${x1 - x0}" height="600"/>${wet(31, spill.concat(glow), g + 7, geo.H - g - 6)}<rect class="fade" x="${x0}" y="${g + 7}" width="${x1 - x0}" height="${geo.H - g - 7}" fill="url(#${geo.name}-road)"/>
      ${person(120, g + 3, 1, '3')}${person(330, g + 3, -1)}${person(f(outer[0].x + outer[0].w + 8), g + 3, 1, 'g')}${person(f(end.x + end.w + 30), g + 3, -1, '2')}${taxi(f(end.x + end.w * 0.42), g + 22)}`;
    return { back: `${skyline(7, x0, x1, () => g * 0.42, g, 46, 110, 'far', { dy: 13, dx: 11, w: 4, h: 5, p: 0.16 })}${skyline(41, x0, x1, () => g * 0.58, g, 80, 150, 'mid', { dy: 21, dx: 18, w: 9, h: 9, p: 0.22, sign: true })}`, main, street };
  };

  const breaker = (x, y, on) => `<g class="brk${on ? ' on' : ''}" transform="translate(${x} ${y})"><rect x="-13" y="-10" width="26" height="20"/><path d="${on ? 'M0-7V7' : 'M0-7v2M0 5v2M0 5 7-4'}"/></g>`;
  const sceneSVG = (geo, art, o = {}) => {
    const stat = (n) => (o.after && n.status !== 'DECOMPOSED' ? 'VERIFIED' : n.status), a = art(geo, stat), lv = (n) => leavesOf(n.id).every((l) => stat(l) === 'VERIFIED');
    const grads = ['2', '3', '5', 'g'].map((h) => `<radialGradient id="${geo.name}-h${h}" class="h${h}"><stop class="g0" offset="0"/><stop class="g1" offset=".45"/><stop class="g2" offset="1"/></radialGradient>`).join('');
    let cable = '', sw = '';
    T.nodes.forEach((n) => { const e = geo.edges[n.id]; if (!e) return; const on = lv(n), s = geo.signs[n.id]; cable += `<g class="cb h${hue(n.id)}" data-id="${n.id}"><path class="cb-o" d="${e[0]}"/><path class="cb-i" d="${e[0]}"/>${on ? `<g class="lit" style="--d:${f((geo.ground - s.y) / geo.ground * 2.1 + 0.15)}s"><path class="cb-h" d="${e[0]}"/><path class="cb-k" d="${e[0]}"/></g>` : ''}</g>`; if (e[1]) sw += breaker(...e[1], on); });
    const order = [...T.nodes].sort((p, q) => (q.status === 'DECOMPOSED') - (p.status === 'DECOMPOSED'));
    const body = order.map((n) => { const g = geo.signs[n.id]; return n.id === T.root ? crownG(n, g, geo, stat, o.after) : n.status === 'DECOMPOSED' ? lintelG(n, g, stat, o.after) : signG(n, g, geo, stat(n), o.after); }).join('');
    return `<svg class="scene ${geo.name}${o.boot && !calm.matches ? ' boot' : ''}" viewBox="0 0 ${geo.W} ${geo.H}" role="group" aria-label="证明树招牌，用方向键移动，回车选中"><defs>${grads}<linearGradient id="${geo.name}-road" x2="0" y2="1"><stop class="r0" offset=".1"/><stop class="r1" offset="1"/></linearGradient></defs><g aria-hidden="true">${a.back}${a.main}${a.street}${cable}</g><g class="route" aria-hidden="true"></g><g aria-hidden="true">${sw}</g>${body}</svg>`;
  };
  const bindScene = (svg, geo, pick) => {
    const focus = (id) => { $$('.sg', svg).forEach((g) => g.setAttribute('tabindex', g.dataset.id === id ? 0 : -1)); $(`.sg[data-id="${id}"]`, svg).focus(); };
    svg.addEventListener('click', (e) => { const g = e.target.closest('.sg'); if (g) pick(g.dataset.id); });
    svg.addEventListener('keydown', (e) => {
      const g = e.target.closest('.sg'); if (!g) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(g.dataset.id); return; }
      const v = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key]; if (!v) return; e.preventDefault();
      const c = (s) => [s.x + s.w / 2, s.y + s.h / 2], a = c(geo.signs[g.dataset.id]); let best = null, bd = Infinity;
      Object.entries(geo.signs).forEach(([id, s]) => { const p = c(s), dx = p[0] - a[0], dy = p[1] - a[1], al = dx * v[0] + dy * v[1], off = Math.abs(dx * v[1]) + Math.abs(dy * v[0]); if (al <= 4) return; const k = al + off * 1.8; if (k < bd) { bd = k; best = id; } });
      if (best) focus(best);
    });
  };
  const paint = (svg, geo, id, after) => {
    const path = chain(N[id]), ids = path.map((n) => n.id);
    $$('.sg', svg).forEach((g) => { const on = g.dataset.id === id; g.classList.toggle('on', on); g.classList.toggle('via', !on && ids.includes(g.dataset.id)); g.setAttribute('aria-pressed', on); g.setAttribute('tabindex', on ? 0 : -1); });
    $('.route', svg).innerHTML = path.filter((n) => geo.edges[n.id]).map((n) => `<path class="${after || live(n) ? 'rt-on' : 'rt-off'}" d="${geo.edges[n.id][0]}"/>`).join('');
  };
  const markRows = (r, id) => $$('.row', r).forEach((b) => { const o = b.dataset.id === id; b.classList.toggle('on', o); b.setAttribute('aria-pressed', o); });

  /* ---------- 线路表：逐层缩进，8 层以内都放得下 ---------- */
  const CHEV = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 8 5 5 5-5" fill="none" stroke="currentColor" stroke-width="2.6"/></svg>';
  const circuit = (t, o = {}) => {
    const shut = o.collapsed || new Set();
    const row = (n, top) => {
      if (o.show && !o.show.has(n.id)) return '';
      const c = t.ch(n.id), [a, b] = tally(n, t), who = n.status === 'DECOMPOSED' ? `${a} / ${b}` : n.by || (o.inert ? '' : '无人认领'), Tg = o.inert ? 'div' : 'button';
      return `<li class="h${o.inert ? 'g' : hue(n.id)}${live(n, t) ? ' live' : ''}${o.show && n.status !== o.hit ? ' ctx' : ''}"><div class="rowx"><${Tg} class="row${o.sel === n.id ? ' on' : ''}" ${o.inert ? '' : `type="button" data-id="${n.id}" aria-pressed="${o.sel === n.id}"`}>${icon(n.status)}<span class="r-t"><b>${tex(n.title)}</b>${o.inert ? '' : `<code>${n.id}</code>`}</span><span class="r-w">${who}</span><span class="r-s">${PM.status[n.status]}</span></${Tg}>${c.length && !top && !o.inert ? `<button type="button" class="fold" data-fold="${n.id}" aria-expanded="${!shut.has(n.id)}" aria-label="${shut.has(n.id) ? '展开' : '收起'}${esc(n.title)}的子引理">${CHEV}</button>` : '<span class="fold"></span>'}</div>${c.length && !shut.has(n.id) ? `<ul>${c.map((k) => row(k)).join('')}</ul>` : ''}</li>`;
    };
    return `${o.show ? `<p class="ctx-n">${PM.status[o.hit]} ${t.hits(o.hit)} 个，灰色行是所属上级</p>` : ''}<ul class="circ">${row(t.root, true)}</ul>`;
  };

  /* ---------- 供电说明、票券、工单 ---------- */
  const power = (n) => {
    const q = (k) => `「${k.title}」`, up = N[n.parent];
    if (n.status === 'OPEN') return `还没有人认领。验证通过后，电流会接到${q(up)}。`;
    if (n.status === 'LEASED') return `${n.by} 正在证明。验证通过后，电流会接到${q(up)}。`;
    if (n.status === 'NEEDS_REPLAN') return `已连续失败 ${n.failures} 次，需要 Planner 复核拆解。`;
    const cut = chain(n).find((k) => !live(k)); if (!cut) return '';
    const [a, b] = tally(cut);
    return cut === n ? `底层引理已验证 ${a} / ${b}，还差 ${b - a} 个才能通电。` : `电流已通到${q(cut)}，那里还差 ${b - a} 个引理。`;
  };
  const KW = /\b(theorem|by|have|obtain|exact|rcases|with)\b/g, lean = (s) => esc(s).replace(KW, '<b>$1</b>');
  const who = (n) => (n.status === 'VERIFIED' ? ['证明者', n.by] : n.status === 'LEASED' ? ['认领者', n.by] : null);
  const ticket = (id, demo) => {
    const n = N[id], w = who(n), [a, b] = tally(n), d = chain(n).length, split = n.status === 'DECOMPOSED', st = demo && !split ? 'VERIFIED' : n.status;
    /* 假设全部验证后：状态跟着招牌走，真实进度单独写在“目前”一栏 */
    const facts = demo ? [split && ['底层引理', `${b} / ${b}`], ['目前', split ? `${a} / ${b}` : PM.status[n.status]], ['层级', `第 ${d} 层`], ['难度档', n.tier]].filter(Boolean).slice(0, 3) : [w, n.leaseMin && ['租约剩余', `${n.leaseMin} 分钟`], n.failures && ['失败', `${n.failures} 次`], n.status === 'DECOMPOSED' && ['底层引理', `${a} / ${b}`], ['层级', `第 ${d} 层`], ['难度档', n.tier]].filter(Boolean).slice(0, 3);
    return `<div class="tkt"><div class="tkt-a"><h2 class="tkt-t" tabindex="-1">${tex(n.title)}</h2><p>${plate(st)}<code>${n.id}</code></p></div><dl>${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl><p class="tkt-p">${demo ? '假设全部验证后：电流已接到楼顶。' : tex(power(n))}</p><a class="btn ink" href="#/workbench">在工作台查看</a></div>`;
  };
  const sheetHTML = (id, tg = 'h2') => {
    const n = N[id], c = kids(id), up = chain(n), w = who(n), [a, b] = tally(n);
    const facts = [w, n.leaseMin && ['租约剩余', `${n.leaseMin} 分钟`], n.status === 'OPEN' && ['认领者', '无人认领'], n.failures && ['失败', `${n.failures} 次`], n.status === 'DECOMPOSED' && ['底层引理', `${a} / ${b} 已验证`], ['层级', `第 ${up.length} 层`], ['难度档', n.tier], n.ms && ['验证耗时', `${n.ms} ms`]].filter(Boolean);
    const acts = { OPEN: ['认领节点', '提交证明', '提出拆分'], LEASED: ['提交证明', '报告失败'], NEEDS_REPLAN: ['重新拆解', '添加指引'], DECOMPOSED: ['重新拆解'], VERIFIED: [] }[n.status];
    return `<article class="wo"><header><${tg} class="wo-t" tabindex="-1">${tex(n.title)}</${tg}><p>${plate(n.status)}<code>${n.id}</code></p></header>
      ${n.status === 'NEEDS_REPLAN' ? `<p class="haz">${WARN}<span>已连续失败 ${n.failures} 次，需要 Planner 复核拆解。</span></p>` : ''}
      <dl class="form">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      <div class="acts">${acts.map((x, i) => `<button type="button" class="btn ${i ? 'oln' : 'ink'}" data-demo>${x}</button>`).join('')}<button type="button" class="btn oln" data-copy="${esc(n.id)}" data-what="节点 ID">复制节点 ID</button></div>
      ${n.guidance ? `<section><h3>指引</h3><p>${tex(n.guidance)}</p></section>` : ''}
      <section><h3>供电线路</h3><ol class="feed">${up.map((k, i) => `<li class="${live(k) ? 'live' : ''}">${i ? `<button type="button" data-go="${k.id}">${tex(k.title)}</button>` : `<b>${tex(k.title)}</b>`}<span>${live(k) ? '已通电' : '未通电'}</span></li>`).join('')}</ol>${n.status === 'VERIFIED' || n.status === 'DECOMPOSED' ? `<p class="sm">${tex(power(n))}</p>` : ''}</section>
      <section><h3>Lean 命题</h3><pre tabindex="0">${lean(n.statement)}</pre></section>
      <section><h3>证明代码</h3>${n.proof ? `<pre tabindex="0">${lean(n.proof)}</pre>` : '<p class="sm">还没有提交证明。</p>'}</section>
      ${c.length ? `<section><h3>子引理</h3><ul class="subs">${c.map((k) => `<li><button type="button" data-go="${k.id}">${icon(k.status)}<span>${tex(k.title)}</span><em>${PM.status[k.status]}</em></button></li>`).join('')}</ul></section>` : ''}</article>`;
  };

  /* ---------- 状态 ---------- */
  let sel = 'two_odd', wsel = 'five_mod3', filter = 'ALL', mode = 'map', after = false, booted = false, current = null; const collapsed = new Set();
  const homeGeo = () => (wide.matches ? [broad.matches ? wideGeo : { ...wideGeo, tagK: 1.25 }, wideArt] : [tallGeo, tallArt]);

  /* ---------- 首页 ---------- */
  const home = $('#v-home'), on = L.online;
  const MEAN = [['VERIFIED', '灯管常亮，挂着证明者的名字'], ['LEASED', '亮一半，挂着认领者的名字'], ['OPEN', '灯管未通电，等人认领'], ['NEEDS_REPLAN', '灯管断裂短路，要改拆法'], ['DECOMPOSED', '钢架横梁，边灯数出已亮的底层引理']];
  home.innerHTML = `
    <section class="hero" aria-label="证明街区"><div class="hero-in">
      <div class="copy"><h1 tabindex="-1">${S.name}</h1><p class="lead">${seg(S.tagline)}</p>
        <div class="cta"><a class="btn go" href="#/join">接入</a><a class="btn line" href="#/monitor">查看监控</a><a class="tl" href="${S.feedback}" target="_blank" rel="noopener">反馈问题</a></div>
        <p class="online"><b>${on.total}</b> 人在线，近 ${L.windowMin} 分钟活跃<span class="tagx">示例数据</span></p></div>
      <div class="street" id="homeScene"></div>
      <div class="swap"><p id="swapL">招牌供电</p><div class="seg" role="group" aria-labelledby="swapL"><button type="button" data-after="0">当前进度</button><button type="button" data-after="1">全部验证后</button></div></div></div></section>
    <section class="pave"><div class="wrap">
      <div id="homeTicket" aria-live="polite"></div></div>
      <div class="wrap mean"><p>${seg('每块招牌是一个引理。下面的招牌全部亮起，电流才能接到上一层，最后点亮楼顶的原定理。')}</p><ul>${MEAN.map(([s, t]) => `<li>${plate(s)}<span>${seg(t)}</span></li>`).join('')}</ul></div></section>
    <section class="dir wrap"><h2>角色</h2><ul>${PM.roles.map((r) => `<li><h3>${r.name}</h3><div><b>${r.title}</b><p>${seg(r.text)}</p></div><span class="d-n"><b>${on[r.name]}</b> 人在线</span></li>`).join('')}</ul></section>
    <section class="join" id="join"><div class="wrap"><h2 tabindex="-1">接入</h2>
      <ol class="plug">${PM.steps.map((s, i) => `<li><i>${i + 1}</i><div><h3>${esc(s.title)}</h3><p>${seg(s.text)}</p></div></li>`).join('')}</ol>
      <div class="inst"><div class="tabs" role="tablist" aria-label="操作系统">${PM.platforms.map((p) => `<button type="button" role="tab" id="tab-${p.id}" aria-controls="panel" data-os="${p.id}">${p.label}</button>`).join('')}</div><div id="panel" role="tabpanel"></div><p class="note">${esc(S.installNote)}</p></div>
      <div class="qq"><img src="${S.qr}" width="150" height="150" alt="ProofMesh QQ 群二维码"><div><h3>QQ 群</h3><p class="qqn">${S.qq}</p><div class="acts"><button type="button" class="btn ink" data-copy="${S.qq}" data-what="群号">复制群号</button><a class="btn oln" href="${S.qqUrl}" target="_blank" rel="noopener">打开加群链接</a></div></div></div>
    </div></section>`;
  let boots = 0;
  const renderHome = (boot) => {
    const [geo, art] = homeGeo(), box = $('#homeScene'); box.innerHTML = sceneSVG(geo, art, { after, boot });
    const svg = $('svg', box); bindScene(svg, geo, pickHome); paint(svg, geo, sel, after); $('#homeTicket').innerHTML = ticket(sel, after);
    $$('[data-after]').forEach((b) => b.setAttribute('aria-pressed', (b.dataset.after === '1') === after));
    if (boot) { const me = ++boots; setTimeout(() => me === boots && svg.classList.remove('boot'), 4900); }
  };
  const spark = (svg, id) => { if (calm.matches || !svg) return; const g = $(`.sg[data-id="${id}"] .spark`, svg); if (!g) return; g.classList.remove('zap'); g.getBoundingClientRect(); g.classList.add('zap'); };
  const pickHome = (id) => { sel = wsel = id; const [geo] = homeGeo(), svg = $('#homeScene svg'); paint(svg, geo, id, after); if (!after) spark(svg, id); $('#homeTicket').innerHTML = ticket(id, after); if (!wide.matches) openSheet(ticket(id, after)); };

  const guess = /Win/i.test(navigator.platform || '') ? 'windows' : /Mac/i.test(navigator.platform || '') ? 'macos' : 'linux';
  const setOS = (id, foc) => {
    const p = PM.platforms.find((x) => x.id === id);
    $$('[data-os]').forEach((b) => { const o = b.dataset.os === id; b.setAttribute('aria-selected', o); b.tabIndex = o ? 0 : -1; if (o && foc) b.focus(); });
    $('#panel').setAttribute('aria-labelledby', 'tab-' + id);
    $('#panel').innerHTML = `<div class="cmd"><code tabindex="0"><span aria-hidden="true">${esc(p.prompt)} </span>${esc(p.command).replace(/([^:/]\/)(?=\w)/g, '$1<wbr>')}</code><button type="button" class="btn go" data-copy="${esc(p.command)}" data-what="安装命令">复制命令</button></div><p>${esc(p.hint)}需要 ${esc(S.requires)}。</p>`;
  };
  setOS(guess);
  $('.tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-os]'); if (b) setOS(b.dataset.os); });
  $('.tabs').addEventListener('keydown', (e) => { const l = PM.platforms.map((p) => p.id), i = l.indexOf(e.target.dataset.os), k = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: l.length - 1 }[e.key]; if (k === undefined) return; e.preventDefault(); setOS(l[(k + l.length) % l.length], true); });

  /* ---------- 监控 ---------- */
  const mon = $('#v-monitor'), times = (n, s) => s.repeat(n), fmt = (n) => n.toLocaleString('en-US');
  /* 楼的窗子一样大，总数多的楼就更宽更高；窗光统一，只有已合并的楼换成绿光并亮起楼顶招牌 */
  const cols = (n) => (n > 26 ? 5 : n > 9 ? 4 : 3), PED = { 0: '3', 2: '2', 3: '', 5: '5' };
  const tower = (t, i) => {
    const merged = t.done === t.total, bg = skyline(11 + i * 6, -60, 360, () => 176, 300, 44, 84, 'mid', { dy: 21, dx: 18, w: 9, h: 9, p: 0.2, sign: true });
    return `<li class="${merged ? 'merged' : ''}"><div class="lot"><svg class="lot-bg" viewBox="0 0 300 300" preserveAspectRatio="xMidYMax slice" aria-hidden="true">${bg}</svg>
        <p class="sgn"><b>${t.done}</b> / ${t.total}</p>
        <div class="blk w${i % 3}" style="--c:${cols(t.total)}" role="img" aria-label="${t.total} 个引理中已验证 ${t.done} 个"><div class="wins">${Array.from({ length: t.total }, (_, k) => `<i class="${k < t.done ? 'p' : ''}"></i>`).join('')}</div><div class="shopf s${i % 2}"></div></div>
        <div class="refl" aria-hidden="true"><i style="--c:${cols(t.total)};--o:${f(0.25 + t.done / t.total * 0.55)}"></i></div>${i in PED ? `<svg class="ped" viewBox="-20 -64 48 66" aria-hidden="true">${person(0, 0, 1, PED[i])}</svg>` : ''}${i === 4 ? `<svg class="cab" viewBox="-2 -51 122 56" aria-hidden="true">${taxi(0, 0)}</svg>` : ''}</div>
      <div class="cap"><button type="button" data-task="${t.id}">${esc(t.module).replace(/\./g, '.<wbr>')}</button><code>${t.id}</code><p>${t.owner} 负责，优先级 ${t.priority}</p><p class="tst">${icon(merged ? 'VERIFIED' : 'LEASED')}${t.status}</p></div></li>`;
  };
  /* 数字用电表的滚轮字格，读屏读完整数字 */
  const reel = (v) => `<span class="vh">${v}</span><span class="reel" aria-hidden="true">${[...String(v)].map((c) => (c === ',' ? '<u>,</u>' : `<i>${c}</i>`)).join('')}</span>`;
  const knife = (on) => `<svg class="knife" viewBox="0 0 44 92" aria-hidden="true"><path class="wr${on ? ' hot' : ''}" d="M22 0V14"/><path class="wr${on ? ' hot' : ''}" d="M22 74V92"/><path class="jaw" d="M13 10h5v14h-5zM26 10h5v14h-5zM12 64h20v12H12z"/><path class="blade${on ? ' hot' : ''}" d="${on ? 'M22 70V12' : 'M22 70 40 26'}"/><path class="grip" d="${on ? 'M16 40h12' : 'M26 45l11 5'}"/><circle class="piv" cx="22" cy="70" r="3.4"/></svg>`;
  const when = (i) => (i === 23 ? '最近 1 小时' : `${23 - i} 小时前`), U = 18;
  const kv = (o) => o.map(([k, v]) => `<div><dt>${k}</dt><dd>${reel(v)}</dd></div>`).join('');
  mon.innerHTML = `<div class="wrap">
    <div class="ph"><h1 tabindex="-1">监控</h1><p>数据截至 ${L.updated}，不会变化<span class="tagx">示例数据</span></p></div>
    <section class="alerts" aria-label="告警">${L.alerts.map((a) => `<div class="${a.level === '注意' ? 'hz' : 'nt'}">${a.level === '注意' ? WARN : INFO}<p><b>${a.level}</b>${seg(a.text)}</p>${a.text.startsWith('five_mod4') ? '<button type="button" class="btn ink" data-open="five_mod4">查看节点</button>' : ''}</div>`).join('')}</section>
    </div>
    <section class="city" aria-labelledby="h-ct"><div class="city-bg" aria-hidden="true"><svg viewBox="0 0 1360 380" preserveAspectRatio="xMidYMax">${skyline(7, -1300, 2660, (x) => 120 + Math.abs(x - 900) * 0.06, 380, 46, 110, 'far', { dy: 13, dx: 11, w: 4, h: 5, p: 0.16 })}${skyline(23, -1300, 2660, (x) => 190 - Math.abs(x - 500) * 0.05, 380, 80, 150, 'mid', { dy: 21, dx: 18, w: 9, h: 9, p: 0.22, sign: true })}</svg></div>
      <div class="wrap"><div class="sh"><h2 id="h-ct">任务进度</h2><p>一扇窗是一个引理，亮窗为已验证。列出 ${PM.taskList.length} 个任务，共 ${L.tasks.total} 个。</p></div><ul>${PM.taskList.map(tower).join('')}</ul></div></section>
    <div class="wrap"><div class="board">
      <section class="b-sl" aria-labelledby="h-sl"><h2 id="h-sl">编译槽位 <b>${L.slots.busy}/${L.slots.total}</b></h2><div class="bus" aria-hidden="true"></div>
        <div class="b-in"><ol>${Array.from({ length: L.slots.total }, (_, i) => `<li class="${i < L.slots.busy ? 'busy' : ''}">${knife(i < L.slots.busy)}<em>${i < L.slots.busy ? '编译中' : '空闲'}</em><b>${i + 1}</b></li>`).join('')}</ol><dl class="row3">${kv([['排队', L.slots.queued], ['已完成', L.slots.done], ['失败', L.slots.failed]])}</dl></div></section>
      <section class="b-on" aria-labelledby="h-on"><h2 id="h-on">在线 <b>${on.total}</b></h2><div class="bus" aria-hidden="true"></div>
        <div class="b-in"><ul>${PM.roles.map((r) => `<li><span>${r.name}</span><b>${on[r.name]}</b><span class="tubes" aria-hidden="true">${times(on[r.name], '<i></i>')}</span></li>`).join('')}</ul></div></section>
      <section class="b-tk" aria-labelledby="h-tk"><h2 id="h-tk">任务 <b>${L.tasks.total}</b></h2><div class="bus" aria-hidden="true"></div><div class="b-in"><dl>${kv([['进行中', L.tasks.active], ['已合并', L.tasks.merged], ['开放节点', L.tasks.openNodes], ['证明中节点', L.tasks.leasedNodes]])}</dl></div></section>
      <section class="b-oc" aria-labelledby="h-oc"><h2 id="h-oc">成果</h2><div class="bus" aria-hidden="true"></div><div class="b-in"><dl>${kv([['验证代码行数', fmt(L.outcomes.verifiedLines)], ['已验证叶子', L.outcomes.verifiedLeaves], ['采纳拆分', L.outcomes.acceptedDecompositions], ['协助交接', L.outcomes.assistedHandoffs]])}</dl></div></section></div>
    <section class="load" aria-labelledby="h-ld"><div class="sh"><h2 id="h-ld">验证通过率 <b>${L.verify.passRate}%</b></h2><p>近 24 小时验证 ${L.verify.runs} 次，编译 ${fmt(L.verify.compileSeconds)} 秒</p></div>
        <div class="key"><span><i class="ok"></i>通过 ${L.verify.passed}</span><span><i class="no"></i>未通过 ${L.verify.runs - L.verify.passed}</span><output id="read"></output></div>
        <div class="chart" id="chart" tabindex="0" role="group" aria-label="每小时验证次数，一格为一次。用左右方向键逐小时查看"><div class="ax" aria-hidden="true">${[0, 5, 10].map((v) => `<span style="bottom:${v * U}px">${v}</span>`).join('')}</div>
          <div class="plot" style="height:${11 * U + 8}px">${[5, 10].map((v) => `<s style="bottom:${v * U}px"></s>`).join('')}${L.hourly.map(([a, b], i) => `<div class="col" data-i="${i}">${times(a, '<i class="ok"></i>')}${times(b, '<i class="no"></i>')}</div>`).join('')}</div>
          <div class="xt" aria-hidden="true">${[0, 5, 11, 17, 23].map((i) => `<span style="left:${(i + 0.5) / 24 * 100}%">${i === 23 ? '最近' : 23 - i + ' 小时前'}</span>`).join('')}</div></div>
        <details><summary>以表格查看每小时数据</summary><div class="tw" tabindex="0" role="region" aria-label="每小时数据表"><table><thead><tr><th scope="col">时间</th><th scope="col">通过</th><th scope="col">未通过</th></tr></thead><tbody>${L.hourly.map(([a, b], i) => `<tr><th scope="row">${when(i)}</th><td>${a}</td><td>${b}</td></tr>`).join('')}</tbody></table></div></details></section>
    <div class="duo"><section class="rank" aria-labelledby="h-lb"><div class="sh"><h2 id="h-lb">贡献排行</h2><p>${esc(PM.scoring)}</p></div><table><thead><tr><th scope="col">名次</th><th scope="col">成员</th><th scope="col" class="bar"><span class="vh">积分条</span></th><th scope="col" class="n">积分</th><th scope="col" class="n">叶子</th><th scope="col" class="n">拆分</th></tr></thead><tbody>${PM.leaderboard.map((m, i) => `<tr><td>${i + 1}</td><th scope="row">${m.member}<small>${m.online ? '在线' : '离线'}</small></th><td class="bar"><i class="${m.online ? '' : 'dim'}" style="width:${m.score / PM.leaderboard[0].score * 100}%"></i></td><td class="n"><b>${m.score}</b></td><td class="n">${m.leaves}</td><td class="n">${m.splits}</td></tr>`).join('')}</tbody></table></section>
      <section class="log" aria-labelledby="h-ac"><div class="sh"><h2 id="h-ac">最近动态</h2></div><ol>${PM.activity.map((a) => `<li><time>${a.when}</time><p><b>${a.who}</b> ${a.what}</p><button type="button" data-open="${a.node}"><code>${a.node}</code></button></li>`).join('')}</ol></section></div></div>`;
  const chart = $('#chart'); let ci = 23;
  const setCol = (i, say) => { ci = Math.max(0, Math.min(23, i)); $$('.col', chart).forEach((c, k) => c.classList.toggle('on', k === ci)); const [a, b] = L.hourly[ci], o = $('#read'); o.setAttribute('aria-live', say ? 'polite' : 'off'); o.textContent = `${when(ci)}：通过 ${a}，未通过 ${b}`; };
  setCol(23);
  ['pointerover', 'pointerdown'].forEach((t) => chart.addEventListener(t, (e) => { const c = e.target.closest('.col'); if (c) setCol(+c.dataset.i); }));
  chart.addEventListener('keydown', (e) => { const k = { ArrowRight: ci + 1, ArrowLeft: ci - 1, Home: 0, End: 23 }[e.key]; if (k === undefined) return; e.preventDefault(); setCol(k, true); });

  /* ---------- 工作台 ---------- */
  const work = $('#v-workbench'), task = PM.taskList.find((t) => t.id === T.task), cnt = (s) => T.nodes.filter((n) => n.status === s).length;
  const deep = [];
  for (let d = 0; d < 8; d++) { deep.push({ id: `d${d}`, parent: d ? `d${d - 1}` : null, status: d === 7 ? 'OPEN' : 'DECOMPOSED', title: `第 ${d + 1} 层` }); const s = { 1: 'VERIFIED', 3: 'VERIFIED', 5: 'LEASED', 6: 'NEEDS_REPLAN' }[d]; if (s) deep.push({ id: `s${d}`, parent: `d${d}`, status: s, title: `第 ${d + 2} 层旁支` }); }
  const [dn, dt] = tally(N[T.root]);
  work.innerHTML = `<div class="wrap">
    <div class="ph"><h1 tabindex="-1">${esc(T.module)}</h1><p><code>${T.task}</code> ${T.owner} 负责，优先级 ${task.priority}<span class="tagx">示例数据</span></p><p class="dn"><b>${dn} / ${dt}</b> 个底层引理已验证</p></div>
    <div class="tools"><div class="chips" role="group" aria-label="按状态筛选"><button type="button" data-f="ALL">全部 <b>${T.nodes.length}</b></button>${Object.keys(PM.status).map((s) => `<button type="button" data-f="${s}">${icon(s)}${PM.status[s]} <b>${cnt(s)}</b></button>`).join('')}</div>
      <div class="seg" role="group" aria-label="视图"><button type="button" data-mode="map">楼体图</button><button type="button" data-mode="list">线路表</button></div></div>
    <div class="desk"><div id="stage"></div><aside id="insp" aria-label="引理工单"></aside></div>
    <details class="deep"><summary>8 层深的证明树怎么看</summary><p>${seg('线路表每深一层只缩进一小格，已拆解的节点可以收起。下面是版式示例，不是真实任务。')}</p>${circuit(treeOf(deep), { inert: true })}</details></div>`;
  const workGeo = () => (roomy.matches ? [secGeo, sectionArt] : [tallGeo, tallArt]);
  const showSet = () => { if (filter === 'ALL') return null; const s = new Set(); T.nodes.filter((n) => n.status === filter).forEach((n) => chain(n).forEach((k) => s.add(k.id))); return s; };
  const renderStage = () => {
    const st = $('#stage'), map = mode === 'map'; st.className = map ? 'is-map' : 'is-list';
    if (map) { const [geo, art] = workGeo(); st.innerHTML = sceneSVG(geo, art); const svg = $('svg', st); bindScene(svg, geo, pickWork); paint(svg, geo, wsel); if (filter !== 'ALL') { svg.classList.add('filt'); $$('.sg, .cb', svg).forEach((g) => g.classList.add(N[g.dataset.id].status === filter ? 'hit' : 'off')); }; }
    else st.innerHTML = circuit(REAL, { sel: wsel, collapsed, show: showSet(), hit: filter });
    $$('[data-f]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.f === filter)); $$('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === mode));
  };
  const renderInsp = () => { $('#insp').innerHTML = sheetHTML(wsel); };
  const openSheet = (html) => { const d = $('#sheet'); $('#sheetIn').innerHTML = `<button type="button" class="ibtn x" data-x aria-label="关闭">${CLOSE}</button>${html}`; if (!d.open) d.showModal(); d.scrollTop = 0; };
  $('#sheet').addEventListener('close', () => document.body.append($('#toast')));
  const pickWork = (id) => {
    wsel = id; renderInsp(); const hid = chain(N[id]).slice(1).filter((k) => collapsed.delete(k.id)).length, miss = filter !== 'ALL' && N[id].status !== filter && mode === 'list' && !$(`#stage [data-id="${id}"]`);
    if (miss) filter = 'ALL'; if (hid || miss) renderStage();
    const svg = $('#stage svg.scene'); if (svg) { paint(svg, workGeo()[0], id); spark(svg, id); } else markRows($('#stage'), id); if (!wide.matches) openSheet(sheetHTML(id));
  };

  /* ---------- 公告 ---------- */
  let notes = PM.notices.filter((n) => !(store.get('pm-cyberpunk-notes') || '').includes(n.text));
  const renderNotes = () => {
    const box = $('#notices'), pos = PM.notices.filter((n) => notes.includes(n)).indexOf(notes[0]) + 1; box.hidden = !notes.length;
    box.innerHTML = `<div class="wrap">${notes.map((n, i) => `<div class="notice"><b class="${n.level === '注意' ? 'w' : ''}">${n.level}</b><span>${esc(n.text)}</span><button type="button" class="ibtn" data-note="${i}" aria-label="关闭这条${n.level}">${CLOSE}</button></div>`).join('')}${notes.length > 1 ? `<button type="button" class="nextn" data-nextn aria-label="下一条公告，当前第 ${pos} 条，共 ${notes.length} 条">${pos}/${notes.length}<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m7 4 6 6-6 6" fill="none" stroke="currentColor" stroke-width="2.4"/></svg></button>` : ''}</div>`;
  };
  renderNotes();

  /* ---------- 顶栏、页脚、主题 ---------- */
  $('#nav').innerHTML = PM.nav.map((n) => (n.href ? `<a href="${n.href}">${n.label}</a>` : `<button type="button" data-missing>${n.label}</button>`)).join('');
  $('#gh').href = S.repo; $('#gh').target = '_blank'; $('#gh').rel = 'noopener';
  $('#foot').innerHTML = `<div class="wrap"><p>${S.name} 设计演示。成员、任务与数字均为示例数据。</p><p><a href="${S.repo}" target="_blank" rel="noopener">GitHub</a><a href="${S.feedback}" target="_blank" rel="noopener">反馈问题</a></p></div>`;
  const root = document.documentElement;
  const setTheme = (t, save) => {
    root.dataset.theme = t; if (save) store.set('pm-cyberpunk-theme', t); const b = $('#theme'), d = t === 'dark', lab = d ? '切换到浅色' : '切换到深色'; b.setAttribute('aria-label', lab); b.title = lab;
    b.innerHTML = d ? '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="3.8" fill="currentColor"/><path d="M10 1v3M10 16v3M1 10h3M16 10h3M3.6 3.6l2.1 2.1M14.3 14.3l2.1 2.1M16.4 3.6l-2.1 2.1M5.7 14.3l-2.1 2.1" stroke="currentColor" stroke-width="2"/></svg>' : '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M16.8 12.3A7.4 7.4 0 0 1 7.7 3.2a7.4 7.4 0 1 0 9.1 9.1Z" fill="currentColor"/></svg>';
  };
  setTheme(root.dataset.theme, false);
  const menu = (open) => { $('.top').classList.toggle('open', open); $('#menu').setAttribute('aria-expanded', open); };

  document.addEventListener('click', async (e) => {
    const q = (s) => e.target.closest(s); let b;
    if (q('.skip')) { e.preventDefault(); $('#main').focus(); return; }
    if (q('#theme')) return setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark', true);
    if (q('#menu')) return menu(!$('.top').classList.contains('open'));
    if (q('#nav a')) menu(false);
    /* 已在当前地址时 hashchange 不会触发，直接重走路由 */
    if ((b = q('a[href^="#/"]')) && b.getAttribute('href') === location.hash && !(e.ctrlKey || e.metaKey || e.shiftKey)) { e.preventDefault(); return route(false); }
    if (q('[data-missing]')) return toast('演示版未包含此页');
    if (q('#login')) return toast('演示版：未接入登录');
    if (q('[data-demo]')) return toast('演示版：操作未提交');
    if (e.target.id === 'sheet' || q('[data-x]')) return $('#sheet').close();
    if ((b = q('[data-copy]'))) { const ok = await copy(b.dataset.copy); toast(ok ? `已复制${b.dataset.what}` : '复制失败，请手动选择文本'); if (ok) { b.dataset.t ??= b.textContent; b.textContent = '已复制'; clearTimeout(b._t); b._t = setTimeout(() => { b.textContent = b.dataset.t; }, 1800); } return; }
    if ((b = q('[data-note]'))) { const i = +b.dataset.note, n = notes.splice(i, 1)[0]; store.set('pm-cyberpunk-notes', (store.get('pm-cyberpunk-notes') || '') + n.text); renderNotes(); const l = $$('[data-note]').filter((x) => x.offsetParent); (l[Math.min(i, l.length - 1)] || $('#main')).focus({ preventScroll: true }); return; }
    if (q('[data-nextn]')) { notes.push(notes.shift()); renderNotes(); $('[data-nextn]').focus(); return; }
    if ((b = q('[data-after]'))) { const v = b.dataset.after === '1'; if (v !== after) { after = v; renderHome(true); } return; }
    if ((b = q('[data-task]'))) { if (b.dataset.task === T.task) location.hash = '#/workbench'; else toast('演示版未包含此任务'); return; }
    if ((b = q('[data-open]'))) { sel = wsel = b.dataset.open; filter = 'ALL'; location.hash = '#/workbench'; return; }
    if ((b = q('[data-go]'))) { const inS = $('#sheet').open; pickWork(b.dataset.go); $(inS ? '#sheet .wo-t' : '#insp .wo-t')?.focus({ preventScroll: !inS }); return; }
    if ((b = q('[data-fold]'))) { const id = b.dataset.fold; collapsed.has(id) ? collapsed.delete(id) : collapsed.add(id); renderStage(); $(`[data-fold="${id}"]`).focus(); return; }
    if ((b = q('button.row'))) return pickWork(b.dataset.id);
    if ((b = q('[data-f]'))) { filter = b.dataset.f; collapsed.clear(); const first = T.nodes.find((n) => n.status === filter); if (first && N[wsel].status !== filter) { wsel = first.id; renderInsp(); } renderStage(); return; }
    if ((b = q('[data-mode]'))) { mode = b.dataset.mode; renderStage(); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('.top').classList.contains('open')) { menu(false); $('#menu').focus(); } });

  /* ---------- 路由 ---------- */
  const ROUTES = { '#/': ['home', '首页'], '': ['home', '首页'], '#/join': ['home', '接入'], '#/monitor': ['monitor', '监控'], '#/workbench': ['workbench', '工作台'] };
  const jump = (y) => scrollTo({ top: y, behavior: 'instant' });
  /* 阅读位置记在各自的历史记录里，后退、前进时还原；点导航进入则从头看 */
  let saveT; const save = () => { clearTimeout(saveT); try { history.replaceState({ y: Math.round(scrollY) }, ''); } catch { /* 写入过于频繁时忽略 */ } };
  addEventListener('scroll', () => { clearTimeout(saveT); saveT = setTimeout(save, 120); }, { passive: true });
  document.addEventListener('click', (e) => { if (e.target.closest('a,button')) save(); }, true);
  addEventListener('popstate', () => clearTimeout(saveT));
  const route = (keep) => {
    if ($('#sheet').open) $('#sheet').close(); menu(false);
    clearTimeout(saveT); const back = keep !== false && history.state ? history.state.y : null;
    let h = location.hash; if (!ROUTES[h]) { history.replaceState(null, '', '#/'); h = '#/'; }
    const [v, t] = ROUTES[h], fresh = current !== v; current = v; document.title = `${t} | ${S.name}`;
    $$('.view').forEach((x) => { x.hidden = x.id !== 'v-' + v; });
    $$('#nav a').forEach((a) => { if (a.getAttribute('href') === (h || '#/')) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    if (v === 'home' && fresh) renderHome(!booted);
    if (v === 'workbench') { renderStage(); renderInsp(); }
    if (back != null) { jump(back); if (booted) $('h1', $('#v-' + v)).focus({ preventScroll: true }); }
    else if (h === '#/join') { const j = $('#join'); jump(j.getBoundingClientRect().top + scrollY - $('.top').offsetHeight); if (booted) $('h2', j).focus({ preventScroll: true }); }
    else { jump(0); if (booted) $('h1', $('#v-' + v)).focus({ preventScroll: true }); }
    booted = true;
  };
  history.scrollRestoration = 'manual';
  addEventListener('hashchange', route);
  [wide, broad, roomy].forEach((m) => m.addEventListener('change', () => { if ($('#sheet').open) $('#sheet').close(); menu(false); current === 'home' ? renderHome() : current === 'workbench' && renderStage(); }));
  route();
  document.fonts?.ready.then(() => { if (history.state?.y == null && location.hash === '#/join' && document.activeElement === document.body) { const j = $('#join'); jump(j.getBoundingClientRect().top + scrollY - $('.top').offsetHeight); } });
})();
