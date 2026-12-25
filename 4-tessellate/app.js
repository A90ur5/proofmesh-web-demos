/* 三角剖分：一个定理是一个三角形，拆解就是继续剖分，每条通过验证的引理填满一块。 */
(() => {
  'use strict';
  const PM = window.PM, T = PM.tree, L = PM.live;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const tt = (s) => esc(s).replace(/⁵/g, '<sup>5</sup>'); // 得意黑与思源黑体没有 ⁵
  /* 中文按词换行：标点和“的”跟着前一个词，配合 CSS 的 keep-all */
  const segmenter = window.Intl && Intl.Segmenter ? new Intl.Segmenter('zh', { granularity: 'word' }) : null;
  const words = (s) => (segmenter ? [...segmenter.segment(s)].map((x) => x.segment) : [...s]).reduce((o, x) => { if (o.length && /^[\s，。、的]+$/.test(x)) o[o.length - 1] += x; else o.push(x); return o; }, []);
  const phrases = (s) => s.split(/(?<=[，。])/).map((x) => `<span class="ph-r">${words(x).map((w, i, a) => (i && /[\u4e00-\u9fff]$/.test(a[i - 1]) ? '<wbr>' : '') + tt(w)).join('')}</span>`).join('');
  const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
  const fmt = (n) => n.toLocaleString('en-US');

  /* ---------- 树 ---------- */
  const kids = {}, depthOf = {}, leavesOf = {};
  T.nodes.forEach((n) => { kids[n.id] = T.childrenOf(n.id).map((c) => c.id); });
  const walk = (id, d = 0) => { depthOf[id] = d; const k = kids[id]; leavesOf[id] = k.length ? k.flatMap((c) => walk(c, d + 1)) : [id]; return leavesOf[id]; };
  walk(T.root);
  const node = (id) => T.byId[id];
  const chain = (id) => { const out = []; for (let n = node(id); n; n = n.parent && node(n.parent)) out.unshift(n.id); return out; };
  const inside = (id, root) => chain(id).includes(root);
  const maxDepth = Math.max(...Object.values(depthOf));
  const doneIn = (id) => leavesOf[id].filter((l) => node(l).status === 'VERIFIED').length;
  const count = (s) => T.nodes.filter((n) => n.status === s).length;

  /* ---------- 几何：按叶子数加权，沿长边递归二分，面积严格成比例 ---------- */
  const RATIO = Math.sqrt(3) / 2, UNIT = [[0.5, 0], [0, RATIO], [1, RATIO]];
  const len = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
  const area2 = ([a, b, c]) => (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
  const quality = (t) => { const p = len(t[0], t[1]) + len(t[1], t[2]) + len(t[2], t[0]); return (Math.abs(area2(t)) * 6 * Math.sqrt(3)) / (p * p); };
  const lerp = (a, b, r) => [a[0] + (b[0] - a[0]) * r, a[1] + (b[1] - a[1]) * r];
  const options = (t) => { // 只切最长边，避免细长碎片；等长时都试
    const longest = Math.max(len(t[0], t[1]), len(t[1], t[2]), len(t[2], t[0])), out = [];
    for (let v = 0; v < 3; v++) { const A = t[v], B = t[(v + 1) % 3], C = t[(v + 2) % 3]; if (len(B, C) > longest * 0.999) out.push([A, B, C], [A, C, B]); }
    return out;
  };
  const wt = (id) => leavesOf[id].length;
  const greedy = leavesOf[T.root].length > 40; // 大树不搜索，直接取均衡切分
  function divide(tri, ids, floor, owner) {
    if (ids.length === 1) {
      const id = ids[0], k = kids[id];
      if (!k.length) return { q: quality(tri), cells: { [id]: tri }, cuts: [] };
      const r = divide(tri, k, floor, id);
      return r && { q: r.q, cells: { ...r.cells, [id]: tri }, cuts: r.cuts };
    }
    const total = ids.reduce((s, i) => s + wt(i), 0); let best = null, acc = 0, ks = [];
    for (let k = 1; k < ids.length; k++) { acc += wt(ids[k - 1]); ks.push([k, acc / total]); }
    if (greedy) ks = [ks.reduce((a, b) => (Math.abs(b[1] - 0.5) < Math.abs(a[1] - 0.5) ? b : a))];
    for (const [k, r] of ks) for (const [A, B, C] of greedy ? options(tri).slice(0, 1) : options(tri)) {
      const D = lerp(B, C, r), f = greedy ? -1 : Math.max(floor, best ? best.q : 0);
      const l = divide([A, B, D], ids.slice(0, k), f, owner); if (!l || l.q <= f) continue;
      const m = divide([A, D, C], ids.slice(k), f, owner); if (!m || m.q <= f) continue;
      best = { q: Math.min(l.q, m.q), cells: { ...l.cells, ...m.cells }, cuts: [{ owner, a: A, b: D }, ...l.cuts, ...m.cuts] };
    }
    return best;
  }
  const PLAN = divide(UNIT, [T.root], 0, null);
  /* 等分成 n 块，用于任务进度 */
  const slice = (tri, n) => { if (n === 1) return [tri]; const [A, B, C] = options(tri)[0], k = Math.floor(n / 2), D = lerp(B, C, k / n); return [...slice([A, B, D], k), ...slice([A, D, C], n - k)]; };

  /* 仿射：P → Q */
  const affine = (P, Q) => {
    const d = area2(P), [p, q, r] = P, row = (i) => {
      const u = Q[1][i] - Q[0][i], v = Q[2][i] - Q[0][i];
      const a = (u * (r[1] - p[1]) - v * (q[1] - p[1])) / d, c = (v * (q[0] - p[0]) - u * (r[0] - p[0])) / d;
      return [a, c, Q[0][i] - a * p[0] - c * p[1]];
    };
    const x = row(0), y = row(1); return [x[0], y[0], x[1], y[1], x[2], y[2]];
  };
  const apply = (m, p) => [m[0] * p[0] + m[2] * p[1] + m[4], m[1] * p[0] + m[3] * p[1] + m[5]];
  const upright = (t) => { // 选旋转最小的顶点对应，放大时不翻面
    const s = Math.sign(area2(t)) === Math.sign(area2(UNIT)) ? t : [t[0], t[2], t[1]];
    return [0, 1, 2].map((i) => [s[i], s[(i + 1) % 3], s[(i + 2) % 3]]).map((c) => { const m = affine(c, UNIT); return [Math.atan2(m[1] - m[2], m[0] + m[3]), c]; })
      .sort((a, b) => Math.abs(a[0]) - Math.abs(b[0]))[0][1];
  };
  const inset = (t, d) => { const a = len(t[1], t[2]), b = len(t[2], t[0]), c = len(t[0], t[1]), p = a + b + c, r = Math.abs(area2(t)) / p;
    const I = [0, 1].map((i) => (a * t[0][i] + b * t[1][i] + c * t[2][i]) / p), k = Math.max(0, (r - d) / r); return t.map((v) => lerp(I, v, k)); };
  const pts = (t) => t.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');

  /* 在三角形里放一组矩形（图标与各行文字，坐标相对中心）：返回四周最大余量与中心 */
  const seat = (t, boxes) => {
    const A = Math.abs(area2(t)), P = boxes.flatMap(([x0, y0, x1, y1]) => [[x0, y0], [x1, y0], [x0, y1], [x1, y1]]);
    const e = [0, 1, 2].map((i) => { const p = t[(i + 1) % 3], q = t[(i + 2) % 3], l = len(p, q); let nx = (q[1] - p[1]) / l, ny = (p[0] - q[0]) / l;
      if ((t[i][0] - p[0]) * nx + (t[i][1] - p[1]) * ny > 0) { nx = -nx; ny = -ny; } return { l, s: Math.max(...P.map((v) => v[0] * nx + v[1] * ny)) }; });
    const L3 = e[0].l + e[1].l + e[2].l, room = (A - e.reduce((s, x) => s + x.l * x.s, 0)) / L3, b = e.map((x) => (x.l * (x.s + room)) / A);
    return { room, at: [0, 1].map((i) => b[0] * t[0][i] + b[1] * t[1][i] + b[2] * t[2][i]) };
  };
  const hull = (p) => { const s = [...p].sort((a, b) => a[0] - b[0] || a[1] - b[1]), half = (q) => q.reduce((o, v) => { while (o.length > 1 && area2([o[o.length - 2], o[o.length - 1], v]) <= 0) o.pop(); o.push(v); return o; }, []).slice(0, -1); return [...half(s), ...half(s.reverse())]; };
  const pen = document.createElement('canvas').getContext('2d');
  const supSize = (size) => Math.max(size * 0.62, 10);
  const measure = (s, size) => { pen.font = `${size}px Smiley, "PingFang SC", "Microsoft YaHei", sans-serif`; return pen.measureText(s).width; };
  const widthOf = (s, size) => measure(s.replace(/⁵/g, ''), size) + (s.split('⁵').length - 1) * measure('5', supSize(size));
  const tokens = (s) => s.replace(/ − /g, '\u00a0−\u00a0').replace(/^n /, 'n\u00a0').split(/(?<= )/).flatMap((c) => (segmenter && c.length > 3 && !/[−、\u00a0]/.test(c) ? [...segmenter.segment(c)].map((x) => x.segment) : [c]))
    .reduce((o, x) => { if (/^[\s，。、]+$/.test(x) && o.length) o[o.length - 1] += x; else o.push(x); return o; }, []);
  const wrap = (s, n, size) => { // 分成 n 行，使最长行最短
    const t = tokens(s); if (n > t.length) return null; let best = null;
    const go = (i, left, acc) => { if (left === 1) { const lines = [...acc, t.slice(i).join('').trim()], w = Math.max(...lines.map((x) => widthOf(x, size))); if (!best || w < best.w) best = { lines, w }; return; }
      for (let j = i + 1; j <= t.length - left + 1; j++) go(j, left - 1, [...acc, t.slice(i, j).join('').trim()]); };
    go(0, n, []); return best;
  };

  /* ---------- 图标 ---------- */
  const svg = (body, vb = '0 0 24 24', cls = 'ico') => `<svg class="${cls}" viewBox="${vb}" aria-hidden="true" focusable="false">${body}</svg>`;
  const TRI = 'M12 2 1 21h22z';
  const MARK = {
    OPEN: '', VERIFIED: '<path class="k" d="m7.4 15.4 3.3 3 5.6-6.6"/>', LEASED: '<path class="f" d="M6.2 12h11.6L23 21H1z"/>',
    DECOMPOSED: '<path class="s" d="M12 2v19M12 12 1 21m11-9 5.8 0"/>', NEEDS_REPLAN: '<path class="s" d="M12 9v5.2M12 17v1.6"/>',
  };
  const glyph = (st, attrs = '') => `<svg class="gl gl-${st}" viewBox="-1 0 26 23" aria-hidden="true" ${attrs}><path class="b" d="${TRI}"/>${MARK[st]}</svg>`;
  const badge = (st) => `<span class="st">${glyph(st)}${esc(PM.status[st])}</span>`;
  const I = {
    logo: svg('<path d="M12 2 1 21h22z"/><path d="M1 21 17.8 10.9M4.9 13.3 23 21"/>', '-1 0 26 23', 'ico logo'),
    sun: svg('<circle cx="12" cy="12" r="4.5"/><path d="M12 2v3m0 14v3M2 12h3m14 0h3M5 5l2 2m10 10 2 2M19 5l-2 2M7 17l-2 2"/>'), moon: svg('<path d="M20 14.5A8.5 8.5 0 0 1 9.5 4 8.5 8.5 0 1 0 20 14.5z"/>'),
    x: svg('<path d="m6 6 12 12M18 6 6 18"/>'), menu: svg('<path d="M3 7h18M3 12h18M3 17h18"/>'), up: svg('<path d="M12 19V6m-6 6 6-6 6 6"/>'),
    gh: '<svg class="ico solid" viewBox="0 0 16 16" aria-hidden="true"><path d="M8 0a8 8 0 0 0-2.53 15.59c.4.07.55-.170.55-.380v-1.34c-2.23.49-2.7-1.07-2.7-1.07-.360-.920-.890-1.17-.890-1.17-.730-.500.05-.490.05-.490.81.06 1.23.83 1.23.83.72 1.23 1.88.87 2.34.67.07-.520.28-.870.51-1.07-1.78-.200-3.64-.890-3.64-3.95 0-.870.31-1.59.82-2.15-.080-.200-.360-1.02.08-2.12 0 0 .670-.210 2.2.82a7.6 7.6 0 0 1 4 0c1.53-1.04 2.2-.820 2.2-.820.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48v2.19c0 .210.15.46.55.38A8 8 0 0 0 8 0z"/></svg>',
  };

  /* ---------- 剖分图 ---------- */
  const SEAM = [9, 5.5, 3.2, 2.2];
  const SHORT = { five_mod0: 'n÷5 余 0', glue_six: '合并为 6', glue_thirty: '合并为 30' }; // 小屏放不下全名时用，完整标题仍在提示与朗读标签里
  const patterns = (p) => `<defs>
    <pattern id="${p}l" width="13" height="13" patternUnits="userSpaceOnUse" patternTransform="rotate(30)"><path d="M0 0V13" class="hatch"/></pattern>
    <pattern id="${p}r" width="18" height="15.588" patternUnits="userSpaceOnUse"><path d="M0 0H18M0 7.794H18M0 0 9 15.588 18 0M-4.5 7.794 0 15.588M18 15.588 22.5 7.794M4.5 7.794 0 15.588M13.5 7.794 18 15.588" class="hatch"/></pattern></defs>`;
  class Mesh {
    constructor(host, opt) { Object.assign(this, { host, focus: T.root, depth: 2, sel: null, filter: null, detail: false, max: 30, min: 13 }, opt); this.id = host.id; this.bind(); this.ro = new ResizeObserver(() => { const w = Math.round(host.clientWidth); if (w && w !== this.w) { this.w = w; this.draw(); } }); this.ro.observe(host); }
    world(f = this.focus) { const s = this.w - 12; return affine(upright(PLAN.cells[f]), UNIT.map((p) => [p[0] * s + 6, p[1] * s + 6])); }
    pieces() { const out = [], go = (id, d) => { if (!kids[id].length || d === this.depth) out.push(id); else kids[id].forEach((c) => go(c, d + 1)); }; go(this.focus, 0); return out; }
    label(id, t) {
      const n = node(id), region = kids[id].length > 0, small = this.w < 520, gs = small ? 12 : 18, sub = region && this.detail && !small ? `已验证 ${doneIn(id)} / ${wt(id)}` : '';
      const cap = Math.min(this.max * (region ? 1.2 : 1), Math.sqrt(Math.abs(area2(t))) / 6.4), low = small ? 12 : this.min, gap = small ? 3 : 5, seam = (SEAM[0] / 2) * Math.min(1, 0.45 + this.w / 1500);
      const lay = (lines, size, side) => { // 以内容中心为原点，列出图标与每行的外框；side：图标放在首行左侧，省出一行高度
        const lh = size * 1.16, on = lines.length > 0, dx = side ? (gs + 3) / 2 : 0, head = side ? 0 : gs + (on ? gap : 0), h = head + lines.length * lh + (sub && on ? 20 : 0), y0 = -h / 2, g = gs / 2 + 1;
        const ws = lines.map((s) => widthOf(s, size) / 2 + 1), ix = side ? -ws[0] - 1.5 : 0, iy = side ? y0 + (lh - gs) / 2 : y0;
        const boxes = [[ix - g, iy, ix + g, iy + gs], ...ws.map((w, i) => { const c = i ? 0 : dx, y = y0 + head + i * lh; return [c - w, y + 0.03 * lh, c + w, y + lh * 0.97]; })];
        if (sub && on) { const w = widthOf(sub, 14) / 2 + 2; boxes.push([-w, y0 + h - 17, w, y0 + h]); } return { boxes, h, head, dx, ix, iy };
      };
      const find = (title, pad) => { for (let size = Math.max(low, cap); size > low - 0.99; size -= 1) { const z = Math.max(low, size); let pick = null;
        for (const side of small ? [0, 1] : [0]) { for (const k of [1, 2, 3, 4]) { const l = wrap(title, k, z); if (!l) continue; const o = lay(l.lines, z, side), s = seat(t, o.boxes); if (s.room > pad && (!pick || s.room > pick.room * 1.15)) pick = { ...s, ...o, lines: l.lines, size: z }; } if (pick) return pick; } } return null; };
      const roomy = seam + (small ? 6 : 9), tight = seam + (small ? 4 : 6);
      const pick = find(n.title, roomy) || find(n.title, tight) || (SHORT[id] && (find(SHORT[id], roomy) || find(SHORT[id], tight))) || (() => { const o = lay([], 0); return { ...seat(t, o.boxes), ...o, lines: [], size: 0 }; })();
      const [x, y] = pick.at, top = y - pick.h / 2, up = supSize(pick.size), rise = pick.size * 0.36;
      const text = pick.lines.map((s, i) => `<text x="${(x + (i ? 0 : pick.dx)).toFixed(1)}" y="${(top + pick.head + (i + 0.86) * pick.size * 1.16).toFixed(1)}" font-size="${pick.size.toFixed(1)}">${esc(s).replace(/⁵/g, `<tspan dy="${-rise.toFixed(1)}" font-size="${up.toFixed(1)}">5</tspan><tspan dy="${rise.toFixed(1)}">\u200b</tspan>`)}</text>`).join('')
        + (sub && pick.lines.length ? `<text class="sub" x="${x.toFixed(1)}" y="${(top + pick.h - 4).toFixed(1)}" font-size="14">${sub}</text>` : '');
      const mark = glyph(n.status, `x="${(x + pick.ix - gs / 2 - 1).toFixed(1)}" y="${(y + pick.iy).toFixed(1)}" width="${gs + 2}" height="${gs}"`);
      // 有网纹的块先沿字形轮廓铺一层同色描边；区域块用文字凸包让示意线整齐断开
      return `<g class="lb">${region || n.status === 'LEASED' || n.status === 'NEEDS_REPLAN' ? `<g class="halo" stroke-width="${small ? 5 : 8}">${region ? `<polygon points="${pts(hull(pick.boxes.flatMap(([a, b, c, d]) => [[x + a, y + b], [x + c, y + b], [x + c, y + d], [x + a, y + d]])))}"/>` : ''}${mark}${text}</g>` : ''}${mark}${text}</g>`;
    }
    body(fresh) {
      const m = this.world(), at = (id) => PLAN.cells[id].map((p) => apply(m, p)), fd = depthOf[this.focus], list = this.pieces();
      const newIds = fresh === undefined ? [] : list.filter((id) => depthOf[id] - fd === fresh);
      const g = list.map((id) => {
        const n = node(id), t = at(id), region = kids[id].length > 0, off = this.filter && n.status !== this.filter && !(region && leavesOf[id].concat(T.nodes.filter((x) => inside(x.id, id)).map((x) => x.id)).some((l) => node(l).status === this.filter));
        const i = newIds.indexOf(id), dl = i < 0 ? '' : ` style="--d:${(0.4 + i * 0.05).toFixed(2)}s"`;
        const hint = region ? PLAN.cuts.filter((c) => inside(c.owner, id)).map((c) => { const a = apply(m, c.a), b = apply(m, c.b); return `<path class="hint" d="M${a.map((v) => v.toFixed(1))}L${b.map((v) => v.toFixed(1))}"/>`; }).join('') : '';
        const over = n.status === 'LEASED' ? 'l' : n.status === 'NEEDS_REPLAN' ? 'r' : '', d = Math.min(SEAM[0], 4 + this.w / 200) / 2;
        const extra = n.by ? `，${n.status === 'LEASED' ? '认领者' : '证明者'} ${n.by}` : '';
        return `<g class="pc pc-${n.status}${off ? ' off' : ''}${i < 0 ? '' : ' new'}" data-id="${esc(id)}" role="button" tabindex="-1" aria-label="${esc(`${n.title}，${PM.status[n.status]}${extra}${region ? `，已验证 ${doneIn(id)} / ${wt(id)}` : ''}`)}"${dl}>
          <polygon class="base" points="${pts(t)}"/>${over ? `<polygon class="over" points="${pts(t)}" fill="url(#${this.id}${over})"/>` : ''}${hint}
          <polygon class="ring" points="${pts(inset(t, d + 5))}"/><title>${esc(n.title)}</title>${this.label(id, t)}<polygon class="edge" points="${pts(inset(t, d + (this.w < 520 ? 0.3 : 1.5)))}"/></g>`;
      }).join('');
      const k = Math.min(1, 0.45 + this.w / 1500);
      const cuts = PLAN.cuts.filter((c) => inside(c.owner, this.focus) && depthOf[c.owner] - fd < this.depth).sort((a, b) => depthOf[b.owner] - depthOf[a.owner]).map((c) => {
        const a = apply(m, c.a), b = apply(m, c.b), d = depthOf[c.owner] - fd, l = len(a, b);
        return `<path class="cut${fresh === d + 1 ? ' new' : ''}" d="M${a.map((v) => v.toFixed(1))}L${b.map((v) => v.toFixed(1))}" stroke-width="${((SEAM[d] || 2) * k).toFixed(1)}" style="--l:${l.toFixed(0)}"/>`;
      }).join('');
      return `<g class="pcs">${g}</g><g class="cuts">${cuts}</g><g class="trace"></g>`;
    }
    draw(fresh) {
      if (!this.w) return; const h = Math.ceil((this.w - 12) * RATIO + 12);
      const had = this.host.contains(document.activeElement);
      this.host.innerHTML = `<svg class="mesh" viewBox="0 0 ${this.w} ${h}" width="${this.w}" height="${h}" role="group" aria-label="${esc(this.name)}">${patterns(this.id)}<g class="world">${this.body(fresh)}</g></svg>`;
      this.mark(); if (had) this.tab()?.focus({ preventScroll: true });
    }
    tab() { return $('.pc[tabindex="0"]', this.host); }
    mark() {
      const list = $$('.pc', this.host), on = list.find((p) => p.dataset.id === this.sel) || null;
      list.forEach((p) => { p.setAttribute('tabindex', p === (on || list[0]) ? '0' : '-1'); p.setAttribute('aria-pressed', String(p === on)); p.classList.toggle('on', p === on); });
      const g = $('.trace', this.host); if (!g) return; const m = this.world();
      const shown = this.sel ? chain(this.sel).filter((id) => inside(id, this.focus)) : [];
      g.innerHTML = shown.map((id) => `<polygon points="${pts(PLAN.cells[id].map((p) => apply(m, p)))}" class="${id === this.sel ? 'self' : ''}"/>`).join('');
    }
    bind() {
      const id = (e) => e.target.closest && e.target.closest('.pc')?.dataset.id;
      this.host.addEventListener('click', (e) => { const i = id(e); if (i) this.onpick?.(i); });
      if (this.onhover) { this.host.addEventListener('pointerover', (e) => { const i = id(e); if (i && e.pointerType === 'mouse') this.onhover(i); }); this.host.addEventListener('focusin', (e) => { const i = id(e); if (i) this.onhover(i); }); }
      this.host.addEventListener('keydown', (e) => {
        const list = $$('.pc', this.host), i = list.indexOf(document.activeElement); if (i < 0) return;
        const step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
        if (step) { const n = list[(i + step + list.length) % list.length]; list.forEach((p) => p.setAttribute('tabindex', p === n ? '0' : '-1')); n.focus(); }
        else if (e.key === 'Enter' || e.key === ' ') this.onpick?.(list[i].dataset.id);
        else if (e.key === 'Escape' && this.onup) this.onup(); else return;
        e.preventDefault();
      });
    }
    zoom(to) { // 旧图与新图用同一仿射一起移动，块不会“跳”
      const from = this.focus; this.focus = to; if (from === to || !this.w || calm()) return this.draw();
      const old = $('.world', this.host), ghost = old && old.cloneNode(true); if (ghost) { ghost.querySelectorAll('[tabindex]').forEach((n) => n.removeAttribute('tabindex')); ghost.setAttribute('aria-hidden', 'true'); }
      const A = this.world(from), B = this.world(to), inv = (m) => { const d = m[0] * m[3] - m[1] * m[2]; return [m[3] / d, -m[1] / d, -m[2] / d, m[0] / d, (m[2] * m[5] - m[3] * m[4]) / d, (m[1] * m[4] - m[0] * m[5]) / d]; };
      const mul = (a, b) => { const o = apply(a, [b[4], b[5]]); return [a[0] * b[0] + a[2] * b[1], a[1] * b[0] + a[3] * b[1], a[0] * b[2] + a[2] * b[3], a[1] * b[2] + a[3] * b[3], o[0], o[1]]; };
      const E = [1, 0, 0, 1, 0, 0], start = mul(A, inv(B)), end = mul(B, inv(A)), into = inside(to, from);
      this.draw(); const s = $('svg', this.host), w = $('.world', this.host); if (!ghost) return;
      s.classList.add('moving'); into ? s.insertBefore(ghost, w) : s.append(ghost);
      const t0 = performance.now(), mix = (a, b, k) => `matrix(${a.map((v, i) => v + (b[i] - v) * k).join(' ')})`;
      const tick = (now) => { const p = Math.min(1, (now - t0) / 480), k = 1 - (1 - p) ** 3; w.setAttribute('transform', mix(start, E, k)); ghost.setAttribute('transform', mix(E, end, k)); if (!into) ghost.style.opacity = 1 - k;
        if (p < 1 && s.isConnected) requestAnimationFrame(tick); else { ghost.remove(); w.removeAttribute('transform'); s.classList.remove('moving'); } };
      tick(t0);
    }
    stop() { this.ro.disconnect(); }
  }
  /* 小号剖分：任务进度、步骤 */
  const chip = (n, done, cls = '') => `<svg class="chip ${cls}" viewBox="-2 -2 104 90.6" aria-hidden="true">${slice(UNIT.map((p) => [p[0] * 100, p[1] * 100]), n).map((t) => [t, t[0][1] + t[1][1] + t[2][1]]).sort((a, b) => b[1] - a[1]).map(([t], i) => `<polygon points="${pts(t)}" class="${i < done ? 'y' : 'n'}"/>`).join('')}</svg>`;
  /* 三角条：▲▼▲▼ */
  const strip = (n, done, cls = '') => { const s = 24, h = s * RATIO, g = 3; return `<svg class="strip ${cls}" viewBox="-2 -2 ${(n + 1) * (s / 2 + g) + 2} ${h + 4}" style="aspect-ratio:${(n + 1) * (s / 2 + g) + 2}/${h + 4}" aria-hidden="true">${Array.from({ length: n }, (_, i) => { const x = i * (s / 2 + g); return `<path class="${i < done ? 'y' : 'n'}" d="${i % 2 ? `M${x} 0h${s}l${-s / 2} ${h}z` : `M${x} ${h}h${s}l${-s / 2} ${-h}z`}"/>`; }).join('')}</svg>`; };

  /* ---------- 公用 ---------- */
  let toastTimer;
  const toast = (s) => { const t = $('#toast'); t.innerHTML = `<span>${esc(s)}</span>`; t.className = 'show'; clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.className = ''; }, 2800); };
  const DEMO = '演示版：操作未提交';
  async function copy(text, btn) {
    let ok = false; try { await navigator.clipboard.writeText(text); ok = true; } catch (e) {
      const a = document.createElement('textarea'); a.value = text; a.style.cssText = 'position:fixed;opacity:0'; document.body.append(a); a.select(); try { ok = document.execCommand('copy'); } catch (_) { /* 不支持 */ } a.remove(); btn.focus();
    }
    const l = $('.t', btn) || btn; btn.dataset.label ||= l.textContent; l.textContent = ok ? '已复制' : '请手动复制'; toast(ok ? '已复制到剪贴板' : '浏览器未允许复制，请手动选中复制');
    clearTimeout(btn._t); btn._t = setTimeout(() => { l.textContent = btn.dataset.label; }, 2000);
  }
  /* Lean 着色：关键字与战术两类，保持克制 */
  const lean = (s) => esc(s).replace(/(^|[^\w.])(theorem|by|have|obtain|exact|rcases|with|omega|grind)(?![\w.])/g, '$1<b>$2</b>');
  const cmd = (s) => s.split(/(?<= )|(?<=\w\/)(?=\w)/).map((x) => `<span>${esc(x)}</span>`).join('<wbr>');
  const btn = (label, attrs = '', cls = '') => `<button type="button" class="btn ${cls}" ${attrs}><span class="t">${esc(label)}</span></button>`;
  const link = (label, href, cls = '', ext) => `<a class="btn ${cls}" href="${esc(href)}"${ext ? ' target="_blank" rel="noopener"' : ''}><span class="t">${esc(label)}</span></a>`;

  function header() {
    $('#top').innerHTML = `<div class="bar"><a class="brand" href="#/" aria-label="ProofMesh 首页">${I.logo}<span>${esc(PM.site.name)}</span></a><span class="sample">示例数据</span>
      <button type="button" class="icon menu" aria-expanded="false" aria-controls="nav" aria-label="菜单">${I.menu}</button>
      <nav id="nav" aria-label="主导航">${PM.nav.map((n) => (n.href ? `<a href="${n.href}">${esc(n.label)}</a>` : `<button type="button" data-none>${esc(n.label)}</button>`)).join('')}<button type="button" class="in-menu" data-login>登录</button></nav>
      <div class="tools"><a class="icon" href="${PM.site.repo}" target="_blank" rel="noopener" aria-label="GitHub 仓库">${I.gh}</a><button type="button" class="icon theme"></button>${btn('登录', 'data-login', 'small')}</div></div>`;
    const menu = $('.menu'), nav = $('#nav'), set = (o) => { menu.setAttribute('aria-expanded', o); $('#top').classList.toggle('open', o); };
    menu.onclick = () => set(menu.getAttribute('aria-expanded') !== 'true');
    nav.addEventListener('click', (e) => { if (e.target.closest('[data-none]')) toast('演示版未包含此页'); if (e.target.closest('a')) set(false); });
    document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && menu.getAttribute('aria-expanded') === 'true') { set(false); menu.focus(); } });
    document.addEventListener('click', (e) => { if (!e.target.closest('#top')) set(false); });
    $$('[data-login]').forEach((b) => { b.onclick = () => toast('演示版：登录未启用'); });
    const th = $('.theme'), root = document.documentElement, paint = () => { const d = root.dataset.theme === 'dark'; th.innerHTML = d ? I.sun : I.moon; th.setAttribute('aria-label', d ? '切换到浅色' : '切换到深色'); $('meta[name=theme-color]').content = d ? '#21155e' : '#d9e5f6'; };
    th.onclick = () => { root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark'; try { localStorage.setItem('pm-demo-tessellate-theme', root.dataset.theme); } catch (e) { /* 隐私模式 */ } paint(); };
    paint();
  }
  function notices() {
    const el = $('#notice'), list = [...PM.notices]; let i = 0;
    const paint = () => { if (!list.length) { el.remove(); return; } i %= list.length; const n = list[i];
      el.innerHTML = `<div class="bar"><p aria-live="polite"><b>${esc(n.level)}</b>${esc(n.text)}</p>${list.length > 1 ? `<button type="button" class="nx" aria-label="下一条，当前第 ${i + 1} 条，共 ${list.length} 条">${i + 1} / ${list.length}</button>` : ''}<button type="button" class="icon cl" aria-label="关闭这条公告">${I.x}</button></div>`;
      const nx = $('.nx', el); if (nx) nx.onclick = () => { i++; paint(); $('.nx', el).focus(); };
      $('.cl', el).onclick = () => { list.splice(i, 1); paint(); (el.isConnected ? $('.cl', el) : $('#main')).focus({ preventScroll: true }); }; };
    paint();
  }
  function footer() {
    $('#foot').innerHTML = `<div class="wrap"><span class="brand">${I.logo}<span>${esc(PM.site.name)}</span></span><p>本页为设计演示，成员、任务与数字均为示例数据。</p><div><a href="${PM.site.repo}" target="_blank" rel="noopener">GitHub</a><a href="${PM.site.feedback}" target="_blank" rel="noopener">用户反馈</a></div></div>`;
  }

  /* ---------- 首页 ---------- */
  const PICT = (() => { const o = 'M50 3 3 84h94z', mid = 'M26.5 43.5h47L50 84z'; return {
    Prover: `<path class="ln" d="${o}${mid}"/><path class="fi" d="${mid}"/>`,
    Researcher: `<path class="ln" d="${o}"/><path class="ln da" d="${mid}M50 84V43.5"/>`,
    Verifier: `<path class="so" d="${o}"/><path class="ck" d="m33 60 13 12 22-27"/>`,
    Planner: `<path class="so" d="${o}"/><path class="cu" d="M50 0v90M50 45 0 86M50 45l27 0"/>`,
  }; })();
  let live = null; // 当前页的清理函数
  function home() {
    const s = PM.site, lv = Array.from({ length: maxDepth + 1 }, (_, d) => T.nodes.filter((n) => depthOf[n.id] === d || (depthOf[n.id] < d && !kids[n.id].length)).length);
    $('#main').innerHTML = `
    <section class="hero" aria-labelledby="h1"><div class="wrap">
      <div class="lead"><h1 id="h1" tabindex="-1">${esc(s.name)}</h1><p class="tag">${phrases(s.tagline)}</p>
        <div class="acts">${link('接入', '#/join', 'pri')}${link('查看监控', '#/monitor')}${link('用户反馈', s.feedback, '', 1)}</div>
        <p class="online">${strip(L.online.total, L.online.total)}<span><b>${L.online.total}</b> 人在线，近 ${L.windowMin} 分钟活跃</span></p></div>
      <div id="hm" class="tri"></div>
      <ul class="legend" aria-label="图例">${['VERIFIED', 'LEASED', 'OPEN', 'NEEDS_REPLAN', 'DECOMPOSED'].map((k) => `<li>${badge(k)}<b>${count(k)}</b></li>`).join('')}</ul>
      <div class="lv-w"><p>指向或点选任意一块，查看对应的引理。</p><div class="levels" role="group" aria-label="拆分到第几层"><span>拆成</span>${lv.map((n, d) => `<button type="button" data-d="${d}" aria-pressed="false"><span>${n} 块</span></button>`).join('')}</div></div>
    </div></section>
    <section class="read" aria-label="选中的引理"><div class="wrap" id="read"></div></section>
    <section class="join" id="join" aria-labelledby="h-join"><div class="wrap">
      <div class="steps"><h2 id="h-join" tabindex="-1">接入</h2><ol>${PM.steps.map((x, i) => `<li>${chip(3, i + 1)}<div><h3>${esc(x.title)}</h3><p>${esc(x.text)}</p></div></li>`).join('')}</ol></div>
      <div class="inst"><div class="tabs" role="tablist" aria-label="操作系统">${PM.platforms.map((p) => `<button type="button" role="tab" id="t-${p.id}" aria-controls="cmd" data-p="${p.id}"><span>${esc(p.label)}</span></button>`).join('')}</div>
        <div class="cmd" id="cmd" role="tabpanel"></div>
        <p>${esc(s.installNote)}</p><p>需要 ${esc(s.requires)}</p></div>
    </div></section>
    <section class="roles" aria-labelledby="h-roles"><div class="wrap"><h2 id="h-roles">选择角色</h2><ul>${PM.roles.map((r) => `<li><svg class="pict" viewBox="-3 -2 106 92" aria-hidden="true">${PICT[r.name]}</svg><h3>${esc(r.name)}</h3><p class="rt">${esc(r.title)}</p><p>${esc(r.text)}</p></li>`).join('')}</ul></div></section>
    <section class="qq" aria-labelledby="h-qq"><div class="wrap"><div><h2 id="h-qq">加入 QQ 群</h2><p class="num">${s.qq}</p><div class="acts">${link('打开 QQ 群', s.qqUrl, 'pri', 1)}${btn('复制群号', 'data-qq')}</div></div><figure><img src="${s.qr}" width="200" height="200" alt="ProofMesh QQ 群二维码"><figcaption>用 QQ 扫码加入</figcaption></figure></div></section>`;

    const read = (id) => { const n = node(id), c = chain(id).slice(0, -1);
      $('#read').innerHTML = `<div class="rd-t">${badge(n.status)}<p class="ti">${tt(n.title)}</p></div><div class="rd-c"><code>${lean(n.statement)}</code>
        <p>${n.by ? `<span>${n.status === 'LEASED' ? '认领者' : '证明者'} ${esc(n.by)}</span>` : ''}${n.leaseMin ? `<span>租约剩余 ${n.leaseMin} 分钟</span>` : ''}${kids[id].length ? `<span>已验证 ${doneIn(id)} / ${wt(id)} 块</span>` : ''}${n.failures ? `<span>连续失败 ${n.failures} 次</span>` : ''}${c.length ? `<span>属于 ${c.map((x) => tt(node(x).title)).join('，')}</span>` : ''}</p></div>${id === T.root ? '' : btn('在工作台打开', `data-open="${esc(id)}"`, 'small inv')}`; };
    const mesh = new Mesh($('#hm'), { name: `${node(T.root).title}的剖分，方向键在各块之间移动`, depth: 0, max: 27, min: 12,
      onhover(id) { if (id === mesh.sel) return; halt(); mesh.sel = id; mesh.mark(); read(id); }, onpick(id) { halt(); if (kids[id].length && mesh.depth < maxDepth) { const k = kids[id][0]; go(mesh.depth + 1); mesh.sel = k; mesh.mark(); read(k); } else { mesh.sel = id; mesh.mark(); read(id); } } });
    const lvb = $$('.levels button'), go = (d) => { const fresh = d > mesh.depth ? d : undefined; mesh.depth = d; mesh.sel = null; mesh.draw(fresh); lvb.forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.d === d))); };
    let timer; const halt = () => { clearTimeout(timer); timer = 0; };
    lvb.forEach((b) => { b.onclick = () => { halt(); go(+b.dataset.d); read(T.root); }; });
    read(T.root); go(calm() ? maxDepth : 0);
    const next = () => { if (mesh.depth < maxDepth) { go(mesh.depth + 1); timer = setTimeout(next, 1050); } };
    if (!calm()) timer = setTimeout(next, 800);
    $('#read').onclick = (e) => { const b = e.target.closest('[data-open]'); if (b) { wb.sel = b.dataset.open; wb.focus = node(wb.sel).parent; wb.filter = null; location.hash = '#/workbench'; } };

    const tabs = $$('[role=tab]'), pick = (i, f) => { const p = PM.platforms[i]; tabs.forEach((t, j) => { t.setAttribute('aria-selected', String(i === j)); t.tabIndex = i === j ? 0 : -1; }); if (f) tabs[i].focus();
      $('#cmd').setAttribute('aria-labelledby', tabs[i].id); $('#cmd').innerHTML = `<pre tabindex="0"><code><i>${esc(p.prompt)}</i> ${cmd(p.command)}</code></pre><div><span>${esc(p.hint)}</span>${btn('复制命令', '', 'small inv')}</div>`; $('#cmd .btn').onclick = (e) => copy(p.command, e.currentTarget); };
    tabs.forEach((t, i) => { t.onclick = () => pick(i); t.onkeydown = (e) => { const k = { ArrowRight: (i + 1) % 3, ArrowLeft: (i + 2) % 3, Home: 0, End: 2 }[e.key]; if (k !== undefined) { e.preventDefault(); pick(k, true); } }; });
    const ua = navigator.userAgent; pick(/Mac|iPhone|iPad/.test(ua) ? 2 : /Linux|Android/.test(ua) ? 1 : 0);
    $('[data-qq]').onclick = (e) => copy(s.qq, e.currentTarget);
    return () => { halt(); mesh.stop(); };
  }

  /* ---------- 监控 ---------- */
  const ago = (i) => (i === 23 ? '最近 1 小时' : `${23 - i} 小时前`);
  function chart(host, out) {
    const H = L.hourly, up = Math.max(...H.map((h) => h[0])), down = Math.max(...H.map((h) => h[1])); let w = 0, cur = -1;
    const draw = () => { const l = 30, r = 6, t = 12, u = w < 560 ? 15 : 21, base = t + up * u, h = base + down * u + 34, bw = (w - l - r) / 24, y = (v) => base - v * u;
      host.innerHTML = `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" aria-hidden="true">
        ${[0, 5, 10].map((v) => `<path class="grid${v ? '' : ' zero'}" d="M${l} ${y(v)}H${w - r}"/><text class="ax" x="${l - 8}" y="${y(v) + 4}" text-anchor="end">${v}</text>`).join('')}<path class="grid" d="M${l} ${y(-2)}H${w - r}"/><text class="ax" x="${l - 8}" y="${y(-2) + 4}" text-anchor="end">2</text>
        <rect class="cur" x="0" y="${t}" width="${bw}" height="${base + down * u - t}" visibility="hidden"/>
        ${H.map(([p, f], i) => { const x = l + i * bw, g = Math.min(2, bw * 0.08); return (p ? `<path class="ok" d="M${x + g} ${base}h${bw - 2 * g}L${x + bw / 2} ${y(p)}z"/>` : '') + (f ? `<path class="no" d="M${x + g} ${base + 1.5}h${bw - 2 * g}L${x + bw / 2} ${y(-f)}z"/>` : ''); }).join('')}
        ${[0, 6, 12, 18, 23].map((i) => `<text class="ax" x="${i === 23 ? w - r : l + (i + 0.5) * bw}" y="${h - 6}" text-anchor="${i === 23 ? 'end' : i ? 'middle' : 'start'}">${i === 23 ? '现在' : w < 560 ? `−${23 - i} 时` : ago(i)}</text>`).join('')}</svg>`;
      show(cur); };
    const show = (i) => { cur = i; const c = $('.cur', host); if (!c) return; if (i < 0) { c.setAttribute('visibility', 'hidden'); out.textContent = '指向图表或用方向键查看每小时数值'; return; }
      const bw = (w - 36) / 24; c.setAttribute('x', 30 + i * bw); c.setAttribute('visibility', 'visible'); out.innerHTML = `<b>${ago(i)}</b> 通过 ${H[i][0]}，未通过 ${H[i][1]}`; };
    const at = (e) => { const x = e.clientX - host.getBoundingClientRect().left; return Math.max(0, Math.min(23, Math.floor((x - 30) / ((w - 36) / 24)))); };
    host.onpointermove = (e) => show(at(e)); host.onpointerdown = (e) => show(at(e)); host.onpointerleave = (e) => { if (e.pointerType === 'mouse' && document.activeElement !== host) show(-1); };
    host.onfocus = () => { if (cur < 0) show(23); }; host.onblur = () => show(-1);
    host.onkeydown = (e) => { const k = { ArrowLeft: Math.max(0, cur - 1), ArrowRight: Math.min(23, cur + 1), Home: 0, End: 23 }[e.key]; if (k !== undefined) { e.preventDefault(); show(k); } };
    const ro = new ResizeObserver(() => { const n = Math.round(host.clientWidth); if (n && n !== w) { w = n; draw(); } }); ro.observe(host); return () => ro.disconnect();
  }
  function monitor() {
    const o = L.online, k = L.tasks, c = L.outcomes, v = L.verify, sl = L.slots, dl = (a) => `<dl>${a.map(([x, y]) => `<div><dt>${x}</dt><dd>${fmt(y)}</dd></div>`).join('')}</dl>`;
    const hex = Array.from({ length: sl.total }, (_, i) => { const p = (a, r = 50) => { const q = (Math.PI / 180) * (a - 90); return [r * Math.cos(q), r * Math.sin(q)]; }; return `<polygon class="${i < sl.busy ? 'y' : 'n'}" points="${pts(inset([[0, 0], p(i * 60), p(i * 60 + 60)], 2))}"/>`; }).join('');
    $('#main').innerHTML = `<div class="page mon">
      <div class="wrap ph"><h1 tabindex="-1">监控</h1><p>示例数据，更新于 ${L.updated}，数值不会变化</p></div>
      <section class="top"><div class="wrap">
        <div class="alert"><h2>需要处理</h2>${L.alerts.map((a, i) => `<p class="${i ? 'min' : 'maj'}"><span class="lv">${glyph(i ? 'OPEN' : 'NEEDS_REPLAN')}${esc(a.level)}</span>${phrases(a.text)}</p>`).join('')}${btn('查看待重规划节点', 'data-replan', 'pri')}</div>
        <div class="onl"><h2><b>${o.total}</b> 人在线</h2><ul>${['Prover', 'Verifier', 'Planner', 'Researcher'].map((r) => `<li><span>${r}</span><b>${o[r]}</b>${strip(o[r], o[r])}</li>`).join('')}</ul></div>
      </div></section>
      <section class="wrap ver"><div class="vch"><div class="vh"><h2>验证通过率</h2><p class="big">${v.passRate}%</p><p class="vs">${phrases(`近 24 小时共 ${v.runs} 次，通过 ${v.passed} 次，未通过 ${v.runs - v.passed} 次。编译用时 ${fmt(v.compileSeconds)} 秒。`)}</p></div>
          <div class="lg"><span><i class="u"></i>通过</span><span><i class="d"></i>未通过</span><output id="hr" aria-live="polite"></output></div>
          <div id="ch" class="ch" tabindex="0" role="group" aria-label="近 24 小时每小时通过与未通过的验证次数，用左右方向键查看"></div>
          <details><summary>以表格查看</summary><div class="tw"><table><thead><tr><th scope="col">时间</th><th scope="col">通过</th><th scope="col">未通过</th></tr></thead><tbody>${L.hourly.map((h, i) => `<tr><th scope="row">${ago(i)}</th><td>${h[0]}</td><td>${h[1]}</td></tr>`).join('')}</tbody></table></div></details></div>
        <div class="slo"><h2>验证槽位</h2><div class="hx"><svg viewBox="-52 -52 104 104" role="img" aria-label="共 ${sl.total} 个槽位，占用 ${sl.busy} 个">${hex}</svg><p><b>${sl.busy} / ${sl.total}</b>占用</p></div>${dl([['排队', sl.queued], ['运行', sl.running], ['完成', sl.done], ['失败', sl.failed]])}</div></section>
      <section class="nums"><div class="wrap"><div><h2>任务</h2>${dl([['总数', k.total], ['进行中', k.active], ['已合并', k.merged], ['开放节点', k.openNodes], ['证明中节点', k.leasedNodes]])}</div><div><h2>成果</h2>${dl([['已验证叶子', c.verifiedLeaves], ['采纳拆分', c.acceptedDecompositions], ['已验证行数', c.verifiedLines], ['协助交接', c.assistedHandoffs]])}</div></div></section>
      <div class="wrap low"><section class="tasks"><h2>任务进度</h2><ul>${PM.taskList.map((t) => `<li><button type="button" data-task="${esc(t.id)}">${chip(t.total, t.done)}<span class="tn"><b>${esc(t.module)}</b><span><code>${esc(t.id)}</code>负责人 ${esc(t.owner)}</span></span><span class="tp"><b>${t.done} / ${t.total}</b><span>${Math.round((t.done / t.total) * 100)}%</span></span><span class="ts">${glyph(t.status === '已合并' ? 'VERIFIED' : 'LEASED')}${esc(t.status)}</span><span class="pr">优先级 ${t.priority}</span></button></li>`).join('')}</ul></section>
        <div class="side"><section><h2>贡献榜</h2><div class="tw"><table class="lb-t"><thead><tr><th scope="col">成员</th><th scope="col">积分</th><th scope="col">叶子</th><th scope="col">拆分</th><th scope="col">状态</th></tr></thead><tbody>${PM.leaderboard.map((m) => `<tr><th scope="row">${esc(m.member)}</th><td class="sc">${m.score}</td><td>${m.leaves}</td><td>${m.splits}</td><td class="${m.online ? 'in' : 'ou'}">${svg(`<path d="${TRI}"/>`, '-1 0 26 23', 'dot')}${m.online ? '在线' : '离线'}</td></tr>`).join('')}</tbody></table></div><p class="fine">${esc(PM.scoring)}</p></section>
        <section><h2>最近动态</h2><ul class="act">${PM.activity.map((a) => `<li><button type="button" data-node="${esc(a.node)}">${glyph(a.what === '认领' ? 'LEASED' : a.what === '采纳拆分' ? 'DECOMPOSED' : 'VERIFIED')}<span><b>${esc(a.who)}</b> ${esc(a.what)}<code>${esc(a.node)}</code></span><time>${esc(a.when)}</time></button></li>`).join('')}</ul></section></div></div></div>`;
    $('.mon').onclick = (e) => { const b = e.target.closest('button'); if (!b) return;
      if ('replan' in b.dataset) { const n = T.nodes.find((x) => x.status === 'NEEDS_REPLAN'); Object.assign(wb, { sel: n.id, focus: n.parent, filter: 'NEEDS_REPLAN' }); location.hash = '#/workbench'; }
      else if (b.dataset.node) { Object.assign(wb, { sel: b.dataset.node, focus: kids[b.dataset.node].length ? b.dataset.node : node(b.dataset.node).parent, filter: null }); location.hash = '#/workbench'; }
      else if (b.dataset.task === T.task) location.hash = '#/workbench'; else if (b.dataset.task) toast('演示版只包含 Examples.PowFive 的证明树'); };
    return chart($('#ch'), $('#hr'));
  }

  /* ---------- 工作台 ---------- */
  const wb = { sel: 'five_mod3', focus: T.root, depth: 2, filter: null, shut: new Set() };
  function workbench() {
    const task = PM.taskList.find((t) => t.id === T.task), F = [[null, '全部', T.nodes.length], ...['OPEN', 'LEASED', 'NEEDS_REPLAN', 'VERIFIED', 'DECOMPOSED'].map((s) => [s, PM.status[s], count(s)])];
    $('#main').innerHTML = `<div class="page wbp"><div class="wrap">
      <div class="wh"><div><h1 tabindex="-1">工作台</h1><p><b>${esc(T.module)}</b><code>${esc(T.task)}</code><span>负责人 ${esc(T.owner)}</span></p></div><div class="pg">${strip(task.total, task.done)}<p><b>${task.done} / ${task.total}</b> 块已验证</p></div></div>
      <div class="flt" role="group" aria-label="按状态筛选">${F.map(([s, l, n]) => `<button type="button" data-f="${s || ''}">${s ? glyph(s) : ''}<span>${l}</span><b>${n}</b></button>`).join('')}</div>
      <div class="grid3">
        <section class="tree" aria-label="节点列表"><h2>证明树</h2><ul role="tree" aria-label="证明树" id="tr"></ul></section>
        <section class="map" aria-label="剖分图"><div class="mb"><nav aria-label="所在区域" id="bc"></nav></div>
          <div id="wm" class="tri"></div><div class="mf"><p class="fine" id="mh"></p><div class="dep" role="group" aria-label="每次展开几层"><span>展开</span>${[[1, '1 层'], [2, '2 层'], [99, '全部']].map(([d, l]) => `<button type="button" data-dep="${d}"><span>${l}</span></button>`).join('')}</div></div></section>
        <section class="ins" id="ins" aria-label="节点详情" tabindex="-1"></section>
      </div></div></div>`;
    const mesh = new Mesh($('#wm'), { name: '证明树剖分图，方向键移动，回车选中或放大，Esc 返回上一层', focus: wb.focus, depth: wb.depth, sel: wb.sel, filter: wb.filter, detail: true, max: 30, min: 13,
      onpick: (id) => select(id, true), onup: () => up() });
    const up = () => { const p = node(wb.focus).parent; if (p) select(p, true); };
    const phone = () => matchMedia('(max-width: 900px)').matches;
    function select(id, fromMap) {
      wb.sel = id; let f = wb.focus; chain(id).forEach((x) => { if (x !== id) wb.shut.delete(x); });
      if (kids[id].length) f = id; else if (!inside(id, f) || depthOf[id] - depthOf[f] > wb.depth) f = node(id).parent || id;
      mesh.sel = id; if (f !== wb.focus) { wb.focus = f; mesh.zoom(f); } else mesh.mark();
      crumbs(); list(); inspect();
      if (!fromMap && phone()) { $('#ins').scrollIntoView({ behavior: calm() ? 'auto' : 'smooth', block: 'start' }); $('#ins').focus({ preventScroll: true }); }
    }
    function crumbs() { const all = chain(wb.focus), keep = phone() ? 2 : 3, c = all.length > keep ? [...(keep > 2 ? all.slice(0, 1) : []), null, ...all.slice(-2)] : all; // 深树只留根、上一层和当前层
      $('#bc').innerHTML = `${all.length > 1 ? `<button type="button" class="icon" data-up aria-label="返回上一层">${I.up}</button>` : ''}<ol>${c.map((id, i) => id === null ? '<li><span aria-hidden="true">…</span></li>' : `<li>${i === c.length - 1 ? `<span aria-current="true">${tt(node(id).title)}</span>` : `<button type="button" data-id="${esc(id)}">${tt(node(id).title)}</button>`}</li>`).join('')}</ol>`;
      const reg = mesh.pieces().some((i) => kids[i].length); $('#mh').textContent = reg ? '面积按叶子数分配。点已拆解的区域可放大查看。' : '面积按叶子数分配。'; }
    $('#bc').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; 'up' in b.dataset ? up() : select(b.dataset.id, true); $('#bc button')?.focus(); };
    const visible = () => { const out = [], go = (id) => { const n = node(id), m = !wb.filter || T.nodes.some((x) => x.status === wb.filter && inside(x.id, id)); if (!m) return; out.push(id); if (!wb.shut.has(id)) kids[id].forEach(go); }; go(T.root); return out; };
    function list() {
      const el = $('#tr'), had = el.contains(document.activeElement), vis = visible(), cur = vis.includes(wb.sel) ? wb.sel : vis[0];
      el.innerHTML = vis.map((id) => { const n = node(id), k = kids[id], d = depthOf[id], sib = n.parent ? kids[n.parent].filter((x) => vis.includes(x)) : [id];
        return `<li role="treeitem" data-id="${esc(id)}" aria-level="${d + 1}" aria-setsize="${sib.length}" aria-posinset="${sib.indexOf(id) + 1}" aria-selected="${id === wb.sel}"${k.length ? ` aria-expanded="${!wb.shut.has(id)}"` : ''} tabindex="${id === cur ? 0 : -1}" class="${wb.filter && n.status !== wb.filter ? 'dim' : ''}${inside(id, wb.focus) ? ' in' : ''}" style="--v:${Math.min(d, 4) + Math.max(0, d - 4) * 0.4}">
          ${k.length ? `<span class="tw-b" data-tog>${svg('<path d="M8 5v14l10-7z"/>')}</span>` : '<span class="tw-b"></span>'}${glyph(n.status)}<span class="nm">${tt(n.title)}</span><span class="vh-only">，${PM.status[n.status]}</span>${n.status === 'LEASED' ? `<span class="who">${esc(n.by)}</span>` : k.length ? `<span class="who">${doneIn(id)} / ${wt(id)}</span>` : ''}</li>`; }).join('');
      if (had) $('[tabindex="0"]', el).focus({ preventScroll: true });
    }
    const toggle = (id) => { wb.shut.has(id) ? wb.shut.delete(id) : wb.shut.add(id); list(); };
    $('#tr').onclick = (e) => { const li = e.target.closest('li'); if (!li) return; e.target.closest('[data-tog]') ? toggle(li.dataset.id) : select(li.dataset.id); };
    $('#tr').onkeydown = (e) => { const li = e.target.closest('li'); if (!li) return; const all = $$('#tr li'), i = all.indexOf(li), id = li.dataset.id, k = kids[id];
      const to = (n) => { if (!n) return; all.forEach((x) => { x.tabIndex = -1; }); n.tabIndex = 0; n.focus(); };
      if (e.key === 'ArrowDown') to(all[i + 1]); else if (e.key === 'ArrowUp') to(all[i - 1]); else if (e.key === 'Home') to(all[0]); else if (e.key === 'End') to(all[all.length - 1]);
      else if (e.key === 'ArrowRight' && k.length) wb.shut.has(id) ? toggleKeep(id) : to(all[i + 1]);
      else if (e.key === 'ArrowLeft') k.length && !wb.shut.has(id) ? toggleKeep(id) : to(all.find((x) => x.dataset.id === node(id).parent));
      else if (e.key === 'Enter' || e.key === ' ') select(id); else return; e.preventDefault(); };
    const toggleKeep = (id) => { toggle(id); const n = $(`#tr li[data-id="${CSS.escape(id)}"]`); $$('#tr li').forEach((x) => { x.tabIndex = x === n ? 0 : -1; }); n.focus(); };
    function inspect() {
      const n = node(wb.sel), k = kids[n.id], a = { OPEN: [['认领节点', 1], ['拆解节点']], LEASED: [['提交证明', 1], ['延长租约']], NEEDS_REPLAN: [['重新规划', 1], ['认领节点']], VERIFIED: [], DECOMPOSED: [['提出新拆解']] }[n.status];
      const meta = [['难度档', n.tier], n.by && [n.status === 'LEASED' ? '认领者' : '证明者', n.by], n.leaseMin && ['租约剩余', `${n.leaseMin} 分钟`], n.ms && ['验证用时', `${n.ms} 毫秒`], n.failures && ['连续失败', `${n.failures} 次`], k.length && ['已验证', `${doneIn(n.id)} / ${wt(n.id)} 块`], ['深度', `第 ${depthOf[n.id] + 1} 层`]].filter(Boolean);
      $('#ins').innerHTML = `<div class="ih s-${n.status}">${badge(n.status)}<h2>${tt(n.title)}</h2><p><code>${esc(n.id)}</code></p></div>
        <div class="ib"><div class="acts">${a.map(([l, p]) => btn(l, 'data-act', p ? 'pri' : '')).join('')}${n.proof ? btn('复制证明', 'data-cp') : ''}</div>
        <dl class="meta">${meta.map(([x, y]) => `<div><dt>${x}</dt><dd>${esc(y)}</dd></div>`).join('')}</dl>
        ${n.guidance ? `<h3>思路</h3><p>${tt(n.guidance)}</p>` : ''}<h3>命题</h3><pre class="wr"><code>${lean(n.statement)}</code></pre>${n.proof ? `<h3>${k.length ? '合并证明' : '证明'}</h3><pre tabindex="0"><code>${lean(n.proof)}</code></pre>` : ''}
        ${k.length ? `<h3>子引理</h3><ul class="ch-l">${k.map((c) => `<li><button type="button" data-go="${esc(c)}">${glyph(node(c).status)}<span>${tt(node(c).title)}</span><span class="who">${PM.status[node(c).status]}</span></button></li>`).join('')}</ul>` : ''}</div>`;
    }
    $('#ins').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; if ('act' in b.dataset) toast(DEMO); else if ('cp' in b.dataset) { const n = node(wb.sel); copy(`${n.statement} ${n.proof}`, b); } else if (b.dataset.go) { select(b.dataset.go, true); $('#ins').focus({ preventScroll: true }); } };
    const press = () => { $$('.flt button').forEach((b) => b.setAttribute('aria-pressed', String((b.dataset.f || null) === wb.filter))); $$('.dep button').forEach((b) => b.setAttribute('aria-pressed', String(+b.dataset.dep === wb.depth))); };
    $('.flt').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; wb.filter = b.dataset.f || null; if (wb.filter) wb.shut.clear(); mesh.filter = wb.filter; mesh.draw(); press();
      const hit = (id) => node(id).status === wb.filter; if (!wb.filter || hit(wb.sel)) return list();
      select(hit(wb.focus) ? wb.focus : mesh.pieces().find(hit) || T.nodes.find((n) => hit(n.id)).id, true); }; // 先选图中已经看得见的，少移动画面
    $('.dep').onclick = (e) => { const b = e.target.closest('button'); if (!b) return; wb.depth = +b.dataset.dep; const f = kids[wb.sel].length || depthOf[wb.sel] - depthOf[wb.focus] <= wb.depth; mesh.depth = wb.depth; if (!f) { wb.focus = node(wb.sel).parent; mesh.focus = wb.focus; } mesh.draw(); press(); crumbs(); };
    press(); crumbs(); list(); inspect();
    return () => mesh.stop();
  }

  /* ---------- 路由 ---------- */
  const R = { '#/': ['首页', home], '#/monitor': ['监控', monitor], '#/workbench': ['工作台', workbench], '#/join': ['接入', home] };
  let shown = null, first = true;
  function route() {
    const h = location.hash; if (h === '#main') return;
    if (!R[h]) { if (h && h !== '#') { location.replace('#/'); return; } }
    const key = R[h] ? h : '#/', [title, view] = R[key];
    if (shown !== view || (key === '#/' && first)) { live && live(); shown = view; live = view(); }
    document.title = key === '#/' ? 'ProofMesh' : `${title} - ProofMesh`;
    $$('#nav a').forEach((a) => (a.getAttribute('href') === key ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    if (key === '#/join') { const t = $('#h-join'); requestAnimationFrame(() => { $('#join').scrollIntoView({ block: 'start' }); t.focus({ preventScroll: true }); }); }
    else if (!first) { scrollTo(0, 0); $('#main h1').focus({ preventScroll: true }); }
    first = false;
  }
  $('.skip').onclick = (e) => { e.preventDefault(); $('#main').focus(); };
  if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
  header(); notices(); footer();
  addEventListener('hashchange', route);
  document.addEventListener('click', (e) => { const a = e.target.closest('a[href^="#/"]'); if (a && a.getAttribute('href') === location.hash) { e.preventDefault(); route(); } });
  const boot = () => { route(); };
  // 标签排版依赖得意黑的字宽，先等字体，最多等 1.5 秒
  Promise.race([document.fonts ? document.fonts.load('20px Smiley', '整除n⁵') : 0, new Promise((r) => setTimeout(r, 1500))]).then(boot, boot);
})();
