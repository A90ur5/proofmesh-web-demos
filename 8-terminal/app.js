(() => {
  'use strict';
  const PM = window.PM, S = PM.site, L = PM.live;
  const { byId, childrenOf, leaves, nodes } = PM.tree;
  /* 名称来自输入时必须走这里：直接查对象会命中 constructor 之类的原型属性 */
  const nodeOf = (id) => (Object.hasOwn(byId, id) ? byId[id] : undefined);
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  /* 说明文字里的上标字符太小，改用 <sup> 放大显示；隐藏的 ^ 供朗读和复制 */
  const rich = (v) => esc(v).replace(/[⁰¹²³⁴-⁹]+/g, (m) => `<sup><span class="vh">^</span>${[...m].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c)).join('')}</sup>`);
  /* 中文按词换行：词内不断开。浏览器不支持分词时保持默认换行 */
  const seg = window.Intl?.Segmenter ? new Intl.Segmenter('zh', { granularity: 'word' }) : null;
  const PROSE = '.notices p>span,.steps p,.roles p,.sub>p:not(.lb),.als p,.note,.noproof>span:last-child';
  function phrase(box) {
    if (!seg) return;
    $$(PROSE, box).forEach((el) => {
      if (el.dataset.ph) return; el.dataset.ph = 1; const w = document.createTreeWalker(el, 4), ts = []; while (w.nextNode()) ts.push(w.currentNode);
      ts.forEach((t) => {
        const f = document.createDocumentFragment();
        const xs = []; for (const { segment: x } of seg.segment(t.data)) (xs.at(-1) === '弱' || (xs.at(-1) === '接' && x === '入') ? (xs[xs.length - 1] += x) : xs.push(x));
        for (const x of xs) f.append(/^[\u4e00-\u9fff]{2,}$/.test(x) ? Object.assign(document.createElement('span'), { className: 'w', textContent: x }) : x);
        t.replaceWith(f);
      });
    });
  }
  const fmt = (n) => n.toLocaleString('en-US');
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const phone = matchMedia('(max-width:767px)');
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* 隐私模式下忽略 */ } },
  };
  const KEY = 'pm-demo-8-terminal-';
  const root = document.documentElement;
  const NOOP = '演示版：操作未提交', NOPAGE = '演示版未包含此页';

  /* ---------- 状态记号：形状加文字，颜色只是补充 ---------- */
  const MARK = { VERIFIED: '✓', LEASED: '▶', OPEN: '○', DECOMPOSED: '⑂', NEEDS_REPLAN: '✗' };
  const mark = (s) => `<span class="mk s-${s}" aria-hidden="true">${MARK[s]}</span>`;
  const tag = (s) => `<span class="tag s-${s}">${mark(s)}${esc(PM.status[s])}</span>`;
  const isLeaf = (n) => n.status !== 'DECOMPOSED';
  const depth = (n) => (n.parent ? depth(byId[n.parent]) + 1 : 1);
  const under = (n) => { const c = childrenOf(n.id); return c.length ? c.flatMap(under) : [n]; };
  const okOf = (n) => { const l = under(n); return [l.filter((x) => x.status === 'VERIFIED').length, l.length]; };
  /* 公告与告警共用的等级标记：红 ✗ 只给需要人处理的告警，其余不用状态色 */
  const LEVEL = { act: ['✗', 're'], note: ['!', 'fgc'], info: ['*', 'fgc'] };
  const level = (kind, name) => `<b class="lv ${LEVEL[kind][1]}"><span aria-hidden="true">[${LEVEL[kind][0]}]</span> ${esc(name)}</b>`;
  const kbd = (k) => `<kbd aria-hidden="true">${esc(k)}</kbd>`;

  /* ---------- 分段计量条 ---------- */
  function meter(v, max, { n = 20, kind = 'ok', label = '' } = {}) {
    let lit = Math.round((v / max) * n); if (v > 0) lit = Math.max(1, lit); if (v < max) lit = Math.min(n - 1, lit);
    const cells = Array.from({ length: n }, (_, i) => `<i${i < lit ? ` class="on" style="--k:${Math.round((i / (n - 1)) * 100)}%${kind === 'load' ? `;--a:var(--${i / (n - 1) < 0.5 ? 'g' : 'yf'});--b:var(--${i / (n - 1) < 0.5 ? 'yf' : 'r'});--k:${Math.round(((i / (n - 1)) % 0.5001) * 200)}%` : ''}"` : ''}></i>`).join('');
    return `<span class="mt mt-${kind}" ${label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"'}>${cells}</span>`;
  }

  /* ---------- Lean 高亮 ---------- */
  const KW = new Set(['theorem', 'by', 'have', 'obtain', 'exact', 'rcases', 'with', 'omega', 'grind']);
  const TOK = /(⟨|⟩|[∣⊢∨∧¬∃∀=:^*+\-/%|·,()]+)|(\d+)|([\p{L}_][\p{L}\p{N}_']*)|(\s+)|(.)/gu;
  function hl(line, self) {
    let out = '';
    for (const [t, op, num, id] of line.matchAll(TOK)) {
      if (op) out += `<span class="op">${esc(t)}</span>`;
      else if (num) out += `<span class="nu">${t}</span>`;
      else if (id && KW.has(t)) out += `<span class="kw">${t}</span>`;
      else if (id && t === self) out += `<span class="dc">${esc(t)}</span>`;
      else if (id && nodeOf(t)) out += `<a class="rf" href="#/workbench" data-node="${esc(t)}">${esc(t)}</a>`;
      else if (t === 'Int') out += '<span class="ty">Int</span>';
      else out += esc(t);
    }
    return out;
  }
  const source = (n) => n.statement + (n.proof ? ' ' + n.proof : '');
  const codeHTML = (n, label, hit) => `<ol class="code" aria-label="${esc(label || `${n.id} 的 Lean 代码`)}">${source(n).split('\n').map((l, i) =>
    `<li${hit && l.split(/[^\w]+/).includes(hit) ? ' class="hit"' : ''}><span class="ln" aria-hidden="true">${i + 1}</span><code style="--i:${l.match(/^ */)[0].length + 2}">${hl(l, n.id)}</code></li>`).join('')}</ol>`;
  const emptyProof = (n) => {
    const say = { OPEN: '还没有证明。认领后，让你的 Agent 补上这部分。', LEASED: `还没有证明，${n.by} 的 Agent 正在写。`, NEEDS_REPLAN: '还没有证明，需要先重新规划。' }[n.status];
    return say ? `<p class="noproof">${mark(n.status)}<span>${esc(say)}</span></p>` : '';
  };

  /* 上一层的代码里用到这个节点的那一行 */
  const usageHTML = (n) => (n.parent ? `<div class="use"><p class="lb">上一层 <a href="#/workbench" data-node="${n.parent}">${n.parent}</a> 中的用法</p>${codeHTML(byId[n.parent], `${n.parent} 的 Lean 代码，标出用到 ${n.id} 的一行`, n.id)}</div>` : '');

  /* ---------- 面板：标题嵌在边框线上 ---------- */
  const pane = (id, title, body, { ctl = '', foot = '', cls = '', h = 'h2', attr = '' } = {}) => `
    <section class="pane p-${id} ${cls}" id="p-${id}" aria-labelledby="t-${id}" ${attr}>
      <div class="ph"><${h} class="pt" id="t-${id}" ${h === 'h1' || id === 'join' ? 'tabindex="-1"' : ''}>${title}</${h}>${ctl ? `<div class="pc">${ctl}</div>` : ''}</div>
      <div class="pb">${body}</div>${foot ? `<div class="pf">${foot}</div>` : ''}
    </section>`;
  const key = (act, k, label, extra = '') => `<button type="button" class="key" data-act="${act}" ${extra}>${k ? kbd(k) : ''}<span>${label}</span></button>`;

  /* ---------- 提示、复制 ---------- */
  let toastT;
  function toast(msg) {
    const el = $('#toast'); clearTimeout(toastT);
    try { if (el.matches(':popover-open')) el.hidePopover(); el.showPopover(); } catch { el.classList.add('on'); }
    el.textContent = ''; requestAnimationFrame(() => { el.textContent = msg; });
    toastT = setTimeout(() => { try { el.hidePopover(); } catch { el.classList.remove('on'); } }, 3200);
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* 走后备方案 */ }
    const back = document.activeElement, host = $('dialog[open]') || document.body;
    const ta = Object.assign(document.createElement('textarea'), { value: text, readOnly: true });
    ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0'; host.append(ta); ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch { /* 忽略 */ }
    ta.remove(); back?.focus?.({ preventScroll: true }); return ok;
  }

  /* ---------- 点阵图：每一格代表一次验证，上为通过，下为未通过 ---------- */
  const rgb = (name) => { const v = getComputedStyle(root).getPropertyValue(name).trim(); return [1, 3, 5].map((i) => parseInt(v.slice(i, i + 2), 16)); };
  const mix = (a, b, k) => `rgb(${a.map((x, i) => Math.round(x + (b[i] - x) * k)).join(' ')})`;
  const solid = (name) => mix(rgb(name), [0, 0, 0], 0);
  const H = L.hourly, UP = Math.max(...H.map((x) => x[0])), DN = Math.max(...H.map((x) => x[1])), N = H.length;
  function graph(cv, { big = false, at = -1, upto = 1 } = {}) {
    const W = cv.clientWidth, Ht = cv.clientHeight; if (!W || !Ht) return;
    const d = Math.min(3, devicePixelRatio || 1); cv.width = Math.round(W * d); cv.height = Math.round(Ht * d);
    const c = cv.getContext('2d'); c.scale(d, d);
    const left = big ? 26 : 0, slot = (W - left) / N, nums = big && slot >= 17, top = nums ? 19 : big ? 9 : 3, bot = nums ? 18 : 3, gap = 4;
    const pitch = Math.min(big ? 5 : 4, slot / 3.4), r = Math.max(1, Math.floor((Ht - top - bot - gap) / ((UP + DN) * pitch))), py = (Ht - top - bot - gap) / ((UP + DN) * r);
    const per = Math.max(3, Math.round(slot / py)), px = slot / per, w = Math.min(px, py) * 0.66;
    const y0 = top + UP * r * py, y1 = y0 + gap;
    const g0 = rgb('--g-lo'), g1 = rgb('--g'), red = solid('--r'), ln = solid('--off'), dim = solid('--dim');
    c.font = `500 ${slot > 30 ? 14 : 13}px "PM Mono"`; c.textBaseline = 'middle';
    const dot = (x, y) => c.fillRect(x + (px - w) / 2, y + (py - w) / 2, w, w);
    if (big) {
      [UP, UP / 2, 0].forEach((v) => { c.fillStyle = dim; c.textAlign = 'right'; c.fillText(String(v), left - 6, v ? y0 - v * r * py + (py / 2) : y0 + gap / 2); });
      c.fillText(String(DN), left - 6, y1 + DN * r * py - py / 2);
      c.fillStyle = ln; [UP, UP / 2].forEach((v) => { for (let x = 0; x < N * per; x++) dot(left + x * px, y0 - v * r * py); });
      for (let x = 0; x < N * per; x++) dot(left + x * px, y1 + (DN * r - 1) * py);
    }
    if (at >= 0) { c.fillStyle = solid('--sel'); c.fillRect(left + at * slot, 0, slot, Ht); }
    H.forEach(([p, f], i) => {
      const x0 = left + i * slot;
      c.fillStyle = ln; for (let k = 0; k < per - 1; k++) { dot(x0 + (k + .5) * px, y0 - py); if (!f) dot(x0 + (k + .5) * px, y1); }
      if (i / N > upto) return;
      for (let j = 0; j < p * r; j++) { c.fillStyle = mix(g0, g1, Math.min(1, 0.15 + j / (UP * r * 0.7))); for (let k = 0; k < per - 1; k++) dot(x0 + (k + .5) * px, y0 - (j + 1) * py); }
      for (let j = 0; j < f * r; j++) { c.fillStyle = red; for (let k = 0; k < per - 1; k++) dot(x0 + (k + .5) * px, y1 + j * py); }
      if (nums) {
        c.textAlign = 'center'; const lab = (v, y, col) => { c.fillStyle = solid('--pane'); c.fillRect(x0 + slot / 2 - 9, y - 7, 18, 13); c.fillStyle = col; c.fillText(String(v), x0 + slot / 2, y); };
        if (p) lab(p, y0 - p * r * py - 8, solid('--g'));
        if (f) lab(f, y1 + f * r * py + 9, red);
      }
    });
  }
  let drawn = false;
  function liveGraph(cv, opt = {}) {
    const st = { ...opt }; const paint = () => cv.isConnected && graph(cv, st);
    if (!drawn && !reduced.matches && opt.big) {
      drawn = true; const t0 = performance.now(); st.upto = 0;
      const step = (t) => { st.upto = Math.min(1, (t - t0) / 700); paint(); if (st.upto < 1 && cv.isConnected) requestAnimationFrame(step); };
      requestAnimationFrame(step);
    }
    new ResizeObserver(paint).observe(cv); cv.addEventListener('repaint', paint); document.fonts?.ready.then(paint);
    return { set(i) { st.at = i; paint(); } };
  }

  /* ---------- 标志字符画：由标志的几何形状算出，字符取自这个定理的 Lean 源码 ---------- */
  const EMB = '<div class="emb" aria-hidden="true"><canvas></canvas></div>';
  function paintEmblem(cv) {
    const seg = [[15, 48, 32, 16], [32, 16, 49, 48], [49, 48, 15, 48], [15, 48, 40, 31.6], [22, 35.5, 49, 48]], dots = [[32, 16], [15, 48], [49, 48]];
    const dist = (x, y) => Math.min(...seg.map(([a, b, c, d]) => {
      const t = Math.max(0, Math.min(1, ((x - a) * (c - a) + (y - b) * (d - b)) / ((c - a) ** 2 + (d - b) ** 2)));
      return Math.hypot(x - a - t * (c - a), y - b - t * (d - b)) - 1.7;
    }), ...dots.map(([a, b]) => Math.hypot(x - a, y - b) - 5.1));
    const W = cv.clientWidth, Ht = cv.clientHeight; if (!W || !Ht) return;
    const d = Math.min(3, devicePixelRatio || 1); cv.width = W * d; cv.height = Ht * d; const c = cv.getContext('2d'); c.scale(d, d);
    /* 以标志的 64 格坐标为准：横 2–62，纵 7–57 */
    const k = Math.min(W / 60, Ht / 50), ox = (W - 60 * k) / 2 - 2 * k, oy = (Ht - 50 * k) / 2 - 7 * k;
    const cols = 78, rows = 42, cw = (60 * k) / cols, ch = (50 * k) / rows, text = nodes.filter((n) => n.proof).map(source).join('').replace(/\s+/g, '');
    let seed = 11, i = 0; const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    const silver = c.createLinearGradient(ox + 14 * k, oy + 10 * k, ox + 46 * k, oy + 54 * k);
    ['--s1', '--s2', '--s3', '--s4'].forEach((v, n) => silver.addColorStop([0, .42, .62, 1][n], solid(v)));
    const blood = solid('--blood'), deep = solid('--deep');
    const ink = solid('--pane');
    const body = () => { c.fillStyle = c.strokeStyle = silver; c.lineWidth = 3.4 * k; c.lineJoin = 'round';
    c.beginPath(); seg.forEach(([a, b, e, f]) => { c.moveTo(ox + a * k, oy + b * k); c.lineTo(ox + e * k, oy + f * k); }); c.stroke();
      c.beginPath(); dots.forEach(([a, b]) => { c.moveTo(ox + (a + 5.1) * k, oy + b * k); c.arc(ox + a * k, oy + b * k, 5.1 * k, 0, 7); }); c.fill(); };
    c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = `800 ${ch * 1.12}px "PM Mono","PM Julia",monospace`;
    /* 先画后方的红色字符，再画银色标志，最后把代码刻在标志上 */
    const cut = [];
    for (let r = 0; r < rows; r++) for (let q = 0; q < cols; q++) {
      const x = 2 + ((q + .5) / cols) * 60, y = 7 + ((r + .5) / rows) * 50, e = dist(x, y), g = text[i++ % text.length], px = ox + x * k, py = oy + y * k, z = rnd(), z2 = rnd();
      if (e < .5) { if (e < -.2) cut.push([g, px, py]); continue; }
      const n = Math.sin(x * .5 + y * .23) * Math.cos(y * .43 - x * .17) + .6 * Math.sin(x * .21 - y * .37), inside = y < 48 && y > 16 + Math.abs(x - 32) * 1.88;
      const edge = Math.min(1, (x - 2) / 5, (62 - x) / 5, (y - 7) / 4, (57 - y) / 3.4);
      if (e > 1.2 && z < Math.exp(-e / 5) * (.42 + n * .8) * (inside ? .45 : 1.05) * edge) { c.fillStyle = e < 3.6 && z2 < .75 ? blood : deep; c.fillText(e < 5 ? g : '.:*+'[Math.floor(z2 * 4)], px, py); }
    }
    body(); c.fillStyle = ink; c.globalAlpha = .5; cut.forEach((a) => c.fillText(...a)); c.globalAlpha = 1;
  }

  /* ---------- 证明树 ---------- */
  const st = { sel: 'five_mod3', filter: 'ALL', q: '', shut: new Set() };
  function treeRows({ filter = 'ALL', q = '', shut = new Set() } = {}) {
    const k = q.trim().toLowerCase(), out = [];
    const match = (n) => (filter === 'ALL' || n.status === filter) && (!k || n.id.toLowerCase().includes(k) || n.title.toLowerCase().includes(k) || n.title.replace(/⁵/g, '^5').includes(k));
    const any = (n) => match(n) || childrenOf(n.id).some(any);
    const walk = (n, trail) => {
      const kids = childrenOf(n.id).filter(any), closed = filter === 'ALL' && !k && shut.has(n.id);
      out.push({ n, trail, kids: kids.length, closed, ctx: !match(n) });
      if (!closed) kids.forEach((c, i) => walk(c, [...trail, i === kids.length - 1]));
    };
    const r = byId[PM.tree.root]; if (any(r)) walk(r, []); return out;
  }
  const lines = (trail) => trail.map((last, i) => `<i class="${i < trail.length - 1 ? (last ? 'tl' : 'tl v') : last ? 'tl e' : 'tl t'}"></i>`).join('');
  function rowHTML({ n, trail, kids, closed, ctx }, { fold = false, on = false } = {}) {
    const [a, b] = okOf(n);
    return `<div class="row${ctx ? ' ctx' : ''}" role="treeitem" data-id="${n.id}" aria-level="${trail.length + 1}" aria-selected="${on}" ${kids ? `aria-expanded="${!closed}"` : ''} tabindex="${on ? 0 : -1}">
      <span class="tls" aria-hidden="true">${lines(trail)}</span>${mark(n.status)}<span class="nm"><span class="id s-${n.status}">${n.id}</span> <span class="ti">${rich(n.title)}</span></span>
      <span class="ss s-${n.status}">${esc(PM.status[n.status])}${isLeaf(n) ? '' : `<span class="fr"><span class="vh">，叶子已验证 </span>${a}/${b}</span>`}</span>${fold ? (childrenOf(n.id).length && kids ? `<span class="fold" data-fold aria-hidden="true">${closed ? '[+]' : '[-]'}</span>` : '<span class="fold"></span>') : ''}</div>`;
  }
  /* 树的键盘操作，首页与工作台共用 */
  function bindTree(el, { select, enter, fold }) {
    el.addEventListener('click', (e) => {
      const r = e.target.closest('.row'); if (!r) return;
      if (fold && e.target.closest('[data-fold]')) return fold(r.dataset.id);
      select(r.dataset.id); r.isConnected && r.focus({ preventScroll: true }); enter?.(r.dataset.id, true);
    });
    el.addEventListener('keydown', (e) => {
      const r = e.target.closest('.row'); if (!r || e.ctrlKey || e.metaKey || e.altKey) return;
      const all = $$('.row', el), i = all.indexOf(r), ex = r.getAttribute('aria-expanded');
      let to = { ArrowDown: all[i + 1], ArrowUp: all[i - 1], Home: all[0], End: all.at(-1) }[e.key];
      if (e.key === 'ArrowRight' && ex) { if (ex === 'false') { e.preventDefault(); return fold?.(r.dataset.id); } to = all[i + 1]; }
      if (e.key === 'ArrowLeft') { if (ex === 'true' && fold && st.filter === 'ALL' && !st.q) { e.preventDefault(); return fold(r.dataset.id); } to = all.find((x) => x.dataset.id === byId[r.dataset.id].parent); }
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); select(r.dataset.id); return enter?.(r.dataset.id, false); }
      if (to) { e.preventDefault(); select(to.dataset.id); $(`.row[data-id="${to.dataset.id}"]`, el)?.focus(); }
    });
  }
  function paintSel(el) {
    let has = false;
    $$('.row', el).forEach((r) => { const on = r.dataset.id === st.sel; has ||= on; r.setAttribute('aria-selected', on); r.tabIndex = on ? 0 : -1; });
    if (!has) { const f = $('.row', el); if (f) f.tabIndex = 0; }
  }
  /* 只在面板内部滚动，不带动整页 */
  function keepInView(row) {
    const box = row?.closest('.scroll'); if (!box) return; const a = row.getBoundingClientRect(), b = box.getBoundingClientRect();
    if (a.top < b.top + 4) box.scrollTop -= b.top + 4 - a.top; else if (a.bottom > b.bottom - 4) box.scrollTop += a.bottom - b.bottom + 4;
  }

  /* ---------- 节点详情 ---------- */
  const ACT = { OPEN: ['认领节点', '提交证明', '提出拆分'], LEASED: ['提交证明', '续租', '释放租约'], NEEDS_REPLAN: ['重规划', '查看失败记录'], VERIFIED: [], DECOMPOSED: [] };
  const actions = (n) => ACT[n.status].map((l, i) => `<button type="button" class="btn${i ? '' : ' pri'}" data-toast="${NOOP}">${l}</button>`).join('');
  function detailHTML(n, { code = false, link = false, hid = '' } = {}) {
    const kv = (k, v, c = '') => `<div><dt>${k}</dt><dd${c ? ` class="${c}"` : ''}>${v}</dd></div>`, kids = childrenOf(n.id), [a, b] = okOf(n);
    return `<h3 class="nt" ${hid ? `id="${hid}"` : ''} tabindex="-1">${rich(n.title)}</h3>
      <dl class="kv">${kv('节点', n.id, 'cy')}${kv('状态', tag(n.status))}${kv('层级', `第 ${depth(n)} 层`)}${kv('档位', esc(n.tier))}
        ${n.status === 'VERIFIED' ? kv('证明者', esc(n.by)) + kv('验证用时', `${n.ms} ms`) : ''}${n.status === 'LEASED' ? kv('认领者', esc(n.by)) + kv('租约剩余', `${n.leaseMin} 分钟`, 'ye') : ''}
        ${n.failures ? kv('失败次数', `${n.failures} 次`, 're') : ''}</dl>
      ${kids.length ? `<div class="sub"><p class="lb">叶子已验证 ${a} / ${b}</p>${meter(a, b, { n: b })}</div>` : ''}
      ${n.guidance ? `<div class="sub"><p class="lb">指引</p><p>${rich(n.guidance)}</p></div>` : ''}
      ${code ? `<div class="sub"><p class="lb">Lean</p>${codeHTML(n)}${emptyProof(n)}</div>` : ''}
      ${kids.length && !link ? `<div class="sub near"><p class="lb">子节点</p><ul class="kids">${kids.map((k) => `<li><a href="#/workbench" data-node="${k.id}">${mark(k.status)}<span class="id">${k.id}</span></a><span class="s-${k.status}">${esc(PM.status[k.status])}</span></li>`).join('')}</ul></div>` : ''}
      ${n.parent && !link ? `<div class="sub near"><p class="lb">上一层</p><ul class="kids"><li><a href="#/workbench" data-node="${n.parent}">${mark('DECOMPOSED')}<span class="id">${n.parent}</span></a><span class="s-DECOMPOSED">${esc(PM.status.DECOMPOSED)}</span></li></ul></div>` : ''}
      <div class="acts">${actions(n)}${code && n.proof ? `<button type="button" class="btn" data-copy="${esc(source(n))}" data-done="已复制代码">复制代码</button>` : ''}${link ? `<a class="btn" href="#/workbench" data-node="${n.id}">在工作台打开</a>` : ''}</div>`;
  }
  /* 宽屏工作台：节点的关系，以及每个分支下各片叶子的状态 */
  function relHTML(n) {
    const path = []; for (let p = n; p; p = byId[p.parent]) path.unshift(p);
    const name = (k) => (k === n ? `<span class="me" aria-current="true">${k.id}</span>` : `<a href="#/workbench" data-node="${k.id}">${k.id}</a>`);
    const list = (l, a) => (a.length ? `<div><p class="lb">${l}</p><ul class="rl">${a.map((k) => `<li${k === n ? ' class="on"' : ''}>${mark(k.status)}${name(k)}<span class="ti">${rich(k.title)}</span><span class="s-${k.status}">${esc(PM.status[k.status])}</span></li>`).join('')}</ul></div>` : '');
    const kids = childrenOf(n.id);
    return `<p class="lb">从根到这里</p><p class="path">${path.map(name).join('<i aria-hidden="true">›</i>')}</p><div class="relg${n.parent && kids.length ? ' two2' : ''}">${n.parent ? list('同层节点', childrenOf(n.parent)) : ''}${list('子节点', kids)}</div>`;
  }
  const branchHTML = () => `<ul class="br">${treeRows().filter(({ n }) => !isLeaf(n)).map(({ n }) => {
    const l = under(n), [a, b] = okOf(n), say = Object.keys(PM.status).map((s) => [PM.status[s], l.filter((x) => x.status === s).length]).filter((x) => x[1]).map((x) => x.join(' ')).join('，');
    return `<li><span class="bn"><a href="#/workbench" data-node="${n.id}">${n.id}</a><span class="ti">${rich(n.title)}</span></span><b>${a} / ${b}</b><span class="lf" role="img" aria-label="${esc(say)}">${l.map((x) => `<i class="s-${x.status}"></i>`).join('')}</span></li>`; }).join('')}</ul>`;
  /* 手机上的详情页：可用返回键关闭 */
  const sheet = $('#sheet');
  function openSheet(id, push = true) {
    const n = nodeOf(id); if (!n) return;
    sheet.innerHTML = `<div class="sh"><p class="lb">节点</p><button type="button" class="btn" data-act="close-sheet">关闭</button></div><div class="sbody" tabindex="-1">${detailHTML(n, { code: true, hid: 'sheet-t' })}</div>`;
    if (!sheet.open) { sheet.showModal(); if (push) history.pushState({ sheet: id }, ''); }
    else if (push) history.replaceState({ sheet: id }, '');
    phrase(sheet); $('.sbody', sheet).scrollTop = 0; $('.nt', sheet).focus({ preventScroll: true });
  }
  function closeSheet() { if (!sheet.open) return; if (history.state?.sheet) history.back(); else sheetGone(); }
  function sheetGone() { if (!sheet.open) return; sheet.close(); const r = $(`#main .row[data-id="${st.sel}"]`); if (r) { r.focus({ preventScroll: true }); r.scrollIntoView({ block: 'nearest' }); } }
  sheet.addEventListener('cancel', (e) => { e.preventDefault(); closeSheet(); });
  sheet.addEventListener('click', (e) => { if (e.target === sheet) closeSheet(); });
  phone.addEventListener('change', () => { if (!phone.matches) closeSheet(); });

  /* ---------- 首页 ---------- */
  let platform = (() => { const u = navigator.userAgent; return /Windows/.test(u) ? 'windows' : /Mac|iPhone|iPad/.test(u) ? 'macos' : /Linux|Android/.test(u) ? 'linux' : 'windows'; })();
  const PROMPT = '<span class="ps"><span class="pu">guest</span>@proofmesh:<span class="pd">~</span>$</span>';
  const V = L.verify, SL = L.slots, T = L.tasks, O = L.outcomes, failed = V.runs - V.passed;
  const CMDS = [
    { n: 'help', a: '帮助', d: '列出可用命令' }, { n: 'tree', a: '证明树', d: '打印证明树' }, { n: 'status', a: '状态', d: '查看当前状态' }, { n: 'top', a: '监控', d: '打开监控' },
    { n: 'open', a: '打开', d: '在工作台打开一个节点', arg: '<节点>' }, { n: 'theme', a: '主题', d: '切换深色与浅色', arg: '[dark|light]' }, { n: 'join', a: '接入', d: '查看安装命令' }, { n: 'clear', a: '清屏', d: '清除输出' },
  ];
  const facts = () => [
    ['在线', `<b>${L.online.total}</b> 人<span class="ex">示例数据</span>`], ['任务', `<b>${T.total}</b><span class="ex">进行中 ${T.active}</span>`],
    ['已验证叶子', `<b>${O.verifiedLeaves}</b>`], ['验证通过率', `<b>${V.passRate}%</b><span class="ex">近 24 小时</span>`],
    ['编译槽位', `<b>${SL.busy} / ${SL.total}</b><span class="ex">排队 ${SL.queued}</span>`], ['客户端要求', `<b>${esc(S.requires)}</b>`],
  ];
  const outEl = document.createElement('div'); outEl.className = 'out'; outEl.setAttribute('role', 'log'); outEl.setAttribute('aria-label', '命令输出');
  const hist = []; let histAt = 0, draft = '';

  function homeHTML() {
    const [a, b] = okOf(byId[PM.tree.root]);
    const term = `<div class="scroll tscroll"><div class="nf">${EMB}<div class="nfr">
        <h1 tabindex="-1" id="t-term">${esc(S.name)}</h1><p class="tagl">${esc(S.tagline).replace(/小引理，|汇聚社区 AI 算力|并行求解的|Lean 4 协作证明网络。/g, '<span class="nb">$&</span>')}</p>
        <dl class="facts">${facts().map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>
        <p class="legend" aria-label="节点状态图例">${['VERIFIED', 'LEASED', 'OPEN', 'NEEDS_REPLAN', 'DECOMPOSED'].map(tag).join('')}</p></div></div></div>
      <form class="cli" autocomplete="off"><label class="vh" for="cli">命令行（可选）</label>${PROMPT}<span class="ci"><span class="gh" aria-hidden="true"></span><input id="cli" type="text" autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="go" aria-describedby="cli-h"><span class="caret" aria-hidden="true"></span></span></form>
      <div class="chips" id="cli-h" role="group" aria-label="可用命令"></div>`;
    const tree = `<div class="tree" role="tree" aria-label="${esc(byId[PM.tree.root].title)} 的证明树">${treeRows().map((r) => rowHTML(r, { on: r.n.id === st.sel })).join('')}</div>`;
    const stat = `<div class="cs"><div class="cs1"><p class="lb">编译槽位<b>${SL.busy} / ${SL.total}</b></p>${meter(SL.busy, SL.total, { n: 24, kind: 'load', label: `编译槽位占用 ${SL.busy} / ${SL.total}` })}
        <p class="lb">验证通过率<b>${V.passRate}%</b></p><span class="two" role="img" aria-label="通过 ${V.passed} 次，未通过 ${failed} 次"><i class="p" style="flex:${V.passed}"></i><i class="f" style="flex:${failed}"></i></span>
        <p class="pf2"><span class="s-VERIFIED">▲ 通过 ${V.passed}</span><span class="s-NEEDS_REPLAN">▼ 未通过 ${failed}</span></p>
        <dl class="q4"><div><dt>排队</dt><dd>${SL.queued}</dd></div><div><dt>运行</dt><dd class="ye">${SL.running}</dd></div><div><dt>完成</dt><dd class="gr">${SL.done}</dd></div><div><dt>失败</dt><dd class="re">${SL.failed}</dd></div></dl></div>
      <div class="cs2"><p class="lb">近 24 小时每小时验证</p><canvas class="spark" role="img" aria-label="近 24 小时每小时通过与未通过的验证次数，最高一小时通过 ${UP} 次"></canvas></div></div>`;
    return `<div class="home">
      <div class="deck">
        <div class="lcol">
          <section class="pane p-term" aria-labelledby="t-term"><div class="ph"><p class="pt">终端</p><div class="pc">${key('cli', '/', '命令行')}</div></div><div class="pb">${term}</div></section>
          ${pane('join', '接入', '<div id="inst"></div>', { ctl: `<div class="tabs" role="tablist" aria-label="操作系统">${PM.platforms.map((p) => `<button type="button" role="tab" id="os-${p.id}" aria-controls="cmd" data-os="${p.id}">${esc(p.label)}</button>`).join('')}</div>` })}
          ${pane('stat', '集群', stat, { ctl: '<a class="key" href="#/monitor">打开监控</a>' })}
        </div>
        <div class="rcol">
          ${pane('tree', '证明树', tree, { ctl: `<span class="cnt" id="cnt">已验证 ${a}/${b}</span>${key('replay', 'r', '重播')}` })}
          ${pane('node', '节点', '<div id="hn"></div>')}
        </div>
      </div>
      <div class="deck2">
        ${pane('steps', '三步开始', `<ol class="steps">${PM.steps.map((x, i) => `<li><span class="no" aria-hidden="true">${i + 1}</span><div><h3>${esc(x.title)}</h3><p>${esc(x.text)}</p></div></li>`).join('')}</ol>`)}
        ${pane('roles', '选择你的角色', `<div class="roles">${PM.roles.map((r) => `<article><h3>${esc(r.name)}</h3><p class="rt">${esc(r.title)}</p><p>${esc(r.text)}</p><p class="ro"><span class="units" aria-hidden="true">${'<i></i>'.repeat(L.online[r.name])}</span>在线 ${L.online[r.name]}</p></article>`).join('')}</div>`)}
        ${pane('qq', 'QQ 群', `<div class="qq"><span class="qr"><img src="${esc(S.qr)}" width="148" height="148" alt="ProofMesh QQ 群二维码"></span><div><p class="lb">群号</p><p class="qn">${esc(S.qq)}</p><div class="acts"><button type="button" class="btn" data-copy="${esc(S.qq)}" data-done="已复制群号">复制群号</button><a class="btn" href="${esc(S.qqUrl)}" target="_blank" rel="noopener">在 QQ 中打开</a></div></div></div>`)}
      </div></div>`;
  }
  function pickOS(id, focus) {
    platform = id; const p = PM.platforms.find((x) => x.id === id);
    $$('[data-os]').forEach((t) => { const on = t.dataset.os === id; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; if (on && focus) t.focus(); });
    $('#inst').innerHTML = `<div class="cmd" id="cmd" role="tabpanel" aria-labelledby="os-${id}"><p class="cl"><span class="pr" aria-hidden="true">${esc(p.prompt)}</span><code>${esc(p.command).replace(/(\w)\/(?=\w)/g, '$1/<wbr>').replace(/\| \w+$/, '<span class="w">$&</span>')}</code></p>
      <button type="button" class="btn pri" data-copy="${esc(p.command)}" data-done="已复制安装命令" data-flip="复制">复制</button></div>
      <p class="note">${esc(p.hint)}需要 ${esc(S.requires)}。${esc(S.installNote)}</p>`; phrase($('#inst'));
  }
  /* 证明树逐条得出结果：先叶子后合并，约两秒，可跳过 */
  let play = null, played = false;
  const post = (id) => [...childrenOf(id).flatMap((c) => post(c.id)), id];
  function stopPlay() {
    if (!play) return; clearTimeout(play); play = null; $$('.p-tree .row').forEach((r) => r.classList.remove('wait')); count(post(PM.tree.root)); playBtn('重播');
  }
  const playBtn = (t) => { const b = $('[data-act=replay] span'); if (b) b.textContent = t; };
  const count = (done) => { const c = $('#cnt'); if (c) c.textContent = `已验证 ${done.filter((i) => byId[i].status === 'VERIFIED').length}/${leaves.length}`; };
  function startPlay() {
    if (reduced.matches) return; const order = post(PM.tree.root); let i = 0; played = true; clearTimeout(play);
    $$('.p-tree .row').forEach((r) => r.classList.add('wait')); count([]); playBtn('跳过');
    const tick = () => { if (!$('.p-tree')) { play = null; return; } $(`.p-tree .row[data-id="${order[i]}"]`).classList.remove('wait'); i++; count(order.slice(0, i)); if (i < order.length) play = setTimeout(tick, 105); else { play = null; playBtn('重播'); } };
    play = setTimeout(tick, 260);
  }
  const tint = (sel, id) => { const p = $(sel); if (p) p.dataset.s = byId[id].status; };
  function homeSelect(id) { st.sel = id; tint('.p-node', id); paintSel($('.p-tree')); $('#hn').innerHTML = detailHTML(byId[id], { code: true, link: true }); phrase($('#hn')); }

  /* ---------- 命令行 ---------- */
  const findCmd = (w) => CMDS.find((c) => c.n === w.toLowerCase() || c.a === w);
  const plain = (w) => (/^[\x21-\x7e]+$/.test(w) ? w.toLowerCase() : w);
  function candidates(v) {
    const m = v.match(/^\s*(\S+)\s+(.*)$/);
    if (m) {
      const c = findCmd(m[1]), a = m[2].trim().toLowerCase();
      const pool = c?.n === 'open' ? nodes.map((n) => n.id) : c?.n === 'theme' ? ['dark', 'light'] : [];
      return pool.filter((x) => x.startsWith(a)).map((x) => ({ label: x, full: `${plain(m[1])} ${x}` }));
    }
    const w = v.trim().toLowerCase();
    return CMDS.flatMap((c) => [c.n, c.a]).filter((x) => (w ? x.startsWith(w) : /^[a-z]/.test(x))).map((x) => ({ label: x, full: x + (findCmd(x).n === 'open' ? ' ' : '') }));
  }
  /* 返回可补全成的整行。比对不分大小写，补全后一律用标准写法 */
  function cliHint() {
    const i = $('#cli'); if (!i) return ''; const v = i.value, c = candidates(v), full = v.trim() && c.length ? c[0].full : '';
    const g = full.toLowerCase().startsWith(v.toLowerCase()) ? full.slice(v.length) : '';
    i.closest('.ci').classList.toggle('empty', !v);
    $('.gh').innerHTML = g ? `<span class="inv">${esc(v)}</span>${esc(g)}` : '';
    const show = c.slice(0, 8);
    $('#cli-h').innerHTML = show.map((x) => `<button type="button" class="chip" data-cli="${esc(x.full)}">${esc(x.label)}</button>`).join('') + (c.length > 8 ? `<span class="ex">另有 ${c.length - 8} 个，继续输入可缩小范围</span>` : '');
    return full === v ? '' : full;
  }
  /* 编辑距离：增、删、改各算一步，相邻两个字母对调也只算一步 */
  function distance(a, b) {
    const d = Array.from({ length: a.length + 1 }, (_, i) => [i]); for (let j = 1; j <= b.length; j++) d[0][j] = j;
    for (let i = 1; i <= a.length; i++) for (let j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  }
  function near(raw, pool) {
    const w = raw.toLowerCase(), pre = w.length > 1 && pool.find((x) => x.startsWith(w)); if (pre) return pre;
    const [n, best] = pool.map((x) => [distance(w, x), x]).sort((a, b) => a[0] - b[0])[0]; return n <= Math.max(1, Math.floor(w.length / 3)) ? best : '';
  }
  const chip = (c) => `<button type="button" class="chip" data-cli="${esc(c)}">${esc(c)}</button>`;
  function print(cmd, html) {
    const sc = $('.tscroll'), d = document.createElement('div'); d.className = 'ent'; d.innerHTML = `<p class="echo">${PROMPT} ${esc(cmd)}</p>${html}`;
    outEl.append(d); if (!outEl.isConnected) sc?.append(outEl); while (outEl.children.length > 30) outEl.firstChild.remove();
    const box = phone.matches ? outEl : sc; if (!box) return;
    /* 放得下就停在末尾，放不下就从这一条的开头看起 */
    box.scrollTop = d.offsetHeight + 16 > box.clientHeight ? box.scrollTop + d.getBoundingClientRect().top - box.getBoundingClientRect().top - 8 : box.scrollHeight;
    if (phone.matches) $('.cli').scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }
  function run(raw) {
    const cmd = raw.trim(); if (!cmd) return; hist.push(cmd); histAt = hist.length;
    const [w, ...rest] = cmd.split(/\s+/), typed = rest.join(' '), arg = plain(typed), c = findCmd(w);
    if (!c) { const n = near(w, CMDS.map((x) => x.n)); return print(cmd, `<p><span class="re">✗ 未找到命令：${esc(w)}</span></p><p>${n ? `是否想输入 ${chip(n)}？` : ''}输入 ${chip('help')} 查看可用命令。</p>`); }
    const theme = new Map([['dark', 'dark'], ['light', 'light'], ['深色', 'dark'], ['浅色', 'light']]);
    ({
      help: () => print(cmd, `<dl class="cmds">${CMDS.map((x) => `<div><dt><button type="button" class="chip" data-cli="${x.n}${x.n === 'open' ? ' ' : ''}">${x.n}</button>${x.arg ? ` <span class="ex">${esc(x.arg)}</span>` : ''}</dt><dd>${x.d}<span class="ex">也可输入「${x.a}」</span></dd></div>`).join('')}</dl><p class="ex">Tab 补全，上下方向键翻看历史。</p>`),
      tree: () => print(cmd, `<div class="ptree">${treeRows().map(({ n, trail }) => `<div class="prow"><span class="tls" aria-hidden="true">${lines(trail)}</span>${mark(n.status)}<button type="button" class="lk" data-pick="${n.id}">${n.id}</button><span class="s-${n.status}">${esc(PM.status[n.status])}</span></div>`).join('')}</div>`),
      status: () => print(cmd, `<dl class="facts">${[...facts(), ['验证', `通过 ${V.passed}，未通过 ${failed}`], ['更新时间', esc(L.updated)]].map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>`),
      top: () => { print(cmd, '<p>已打开监控。</p>'); location.hash = '#/monitor'; },
      join: () => { print(cmd, '<p>安装命令在「接入」面板。</p>'); location.hash === '#/join' ? toJoin() : (location.hash = '#/join'); },
      theme: () => { if (arg && !theme.has(arg)) return print(cmd, `<p><span class="re">✗ 没有这个主题：${esc(typed)}</span></p><p>可以输入 ${chip('theme dark')} 或 ${chip('theme light')}。</p>`); setTheme(theme.get(arg) || (isDark() ? 'light' : 'dark')); print(cmd, `<p>已切换到${isDark() ? '深色' : '浅色'}主题。</p>`); },
      clear: () => { outEl.replaceChildren(); outEl.remove(); $('.tscroll').scrollTop = 0; },
      open: () => {
        if (!arg) return print(cmd, `<p><span class="re">✗ 缺少节点名</span></p><p>例如 ${chip('open five_mod3')}。输入 ${chip('tree')} 查看全部节点。</p>`);
        const n = nodeOf(arg) || nodes.find((x) => x.title === typed); if (!n) { const m = near(arg, nodes.map((x) => x.id)); return print(cmd, `<p><span class="re">✗ 没有这个节点：${esc(typed)}</span></p><p>${m ? `是否想输入 ${chip('open ' + m)}？` : ''}输入 ${chip('tree')} 查看全部节点。</p>`); }
        print(cmd, `<p>已在工作台打开 ${n.id}。</p>`); gotoNode(n.id);
      },
    })[c.n]();
  }
  function mountHome() {
    /* 输出区随面板伸缩，但不小于介绍部分的高度 */
    const sc = $('.tscroll'), info = $('.nfr'), art = $('.emb'), fit = () => info.isConnected && sc.style.setProperty('--nf', `${Math.ceil(Math.max(info.offsetHeight, art.offsetHeight))}px`);
    fit(); new ResizeObserver(fit).observe(info);
    if (outEl.children.length) sc.append(outEl);
    $('.p-join .tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-os]'); if (b) pickOS(b.dataset.os); });
    $('.p-join .tabs').addEventListener('keydown', (e) => { const ids = PM.platforms.map((p) => p.id), i = ids.indexOf(platform), to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: ids.length - 1 }[e.key]; if (to === undefined) return; e.preventDefault(); pickOS(ids[(to + ids.length) % ids.length], true); });
    const em = $('.emb canvas'), pe = () => em.isConnected && paintEmblem(em); new ResizeObserver(pe).observe(em); em.addEventListener('repaint', pe); document.fonts?.ready.then(pe);
    pickOS(platform); homeSelect(st.sel); liveGraph($('.spark'));
    bindTree($('.p-tree .tree'), { select: (id) => { stopPlay(); homeSelect(id); }, enter: (id, click) => { if (phone.matches) openSheet(id); else if (!click) gotoNode(id); } });
    $('.p-tree').addEventListener('pointerdown', (e) => { if (!e.target.closest('button')) stopPlay(); });
    const inp = $('#cli'); cliHint();
    inp.addEventListener('input', cliHint);
    inp.addEventListener('keydown', (e) => {
      if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
      if ((e.key === 'Tab' && !e.shiftKey) || (e.key === 'ArrowRight' && inp.selectionStart === inp.value.length)) { const f = cliHint(); if (f) { e.preventDefault(); inp.value = f; inp.setSelectionRange(f.length, f.length); cliHint(); } }
      else if (e.key === 'ArrowUp' || e.key === 'ArrowDown') { e.preventDefault(); if (!hist.length) return; if (histAt === hist.length) draft = inp.value; histAt = Math.max(0, Math.min(hist.length, histAt + (e.key === 'ArrowUp' ? -1 : 1))); inp.value = histAt === hist.length ? draft : hist[histAt]; inp.setSelectionRange(inp.value.length, inp.value.length); cliHint(); }
      else if (e.key === 'Escape') { if (inp.value) { inp.value = ''; cliHint(); } else inp.blur(); }
    });
    $('.cli').addEventListener('submit', (e) => { e.preventDefault(); const v = inp.value; inp.value = ''; run(v); cliHint(); });
    if (!played && route().id !== 'join') startPlay();
  }

  /* ---------- 监控 ---------- */
  const COLS = [['id', '任务'], ['module', '模块'], ['owner', '负责人'], ['priority', '优先级'], ['progress', '进度'], ['status', '状态']];
  const ts = { key: 'priority', dir: -1, sel: PM.tree.task };
  const hourName = (i) => (i === N - 1 ? '最近 1 小时' : `${N - i - 1} 至 ${N - i} 小时前`);
  function monitorHTML() {
    const on = L.online, al = L.alerts, max = Math.max(...PM.leaderboard.map((m) => m.score));
    const conky = (k, v, c = '') => `<div><dt>${k}</dt><i aria-hidden="true"></i><dd class="${c}">${v}</dd></div>`;
    const actS = { 验证通过: 'VERIFIED', 认领: 'LEASED', 采纳拆分: 'DECOMPOSED' };
    const linkNode = (t) => esc(t).replace(/[a-z]+_[a-z0-9_]+/g, (m) => (nodeOf(m) ? `<a href="#/workbench" data-node="${m}">${m}</a>` : m));
    const alerts = `<ul class="als">${al.map((a) => `<li>${level(a.level === '注意' ? 'act' : 'info', a.level)}<p>${linkNode(a.text)}</p></li>`).join('')}</ul>`;
    const verify = `<div class="vf" id="vf"><div class="gw" id="gw" tabindex="0" role="group" aria-label="近 24 小时每小时验证次数。左右方向键逐小时查看，面板右上角可打开数据表。"><canvas class="big"></canvas><div class="xa" aria-hidden="true">${[24, 18, 12, 6, 0].map((h) => `<span style="--at:${(N - h) / N}"><b>${h === N ? '24<span class="u"> 小时前</span>' : h || '现在'}</b></span>`).join('')}</div></div>
      <div class="dtw" id="dt" tabindex="0" role="region" aria-label="每小时数据表" hidden><table role="table"><thead class="vh" role="rowgroup"><tr role="row"><th role="columnheader">时段</th><th role="columnheader">通过</th><th role="columnheader">未通过</th></tr></thead><tbody role="rowgroup">${H.map(([p, f], i) => `<tr role="row"><th role="rowheader">${hourName(i)}</th><td role="cell" class="${p ? 'gr' : 'di'}"><span aria-hidden="true">▲</span> ${p}</td><td role="cell" class="${f ? 're' : 'di'}"><span aria-hidden="true">▼</span> ${f}</td></tr>`).join('')}</tbody></table></div>
      <div class="ro2"><p class="hr" id="hr" aria-live="polite"></p>
        <dl><div class="s-VERIFIED"><dt>▲ 通过</dt><dd>${V.passed}</dd></div><div class="sm"><dt>单小时最高</dt><dd>${UP}</dd></div><div class="s-NEEDS_REPLAN"><dt>▼ 未通过</dt><dd>${failed}</dd></div><div class="sm"><dt>单小时最高</dt><dd>${DN}</dd></div><div><dt>通过率</dt><dd>${V.passRate}%</dd></div><div><dt>编译用时</dt><dd>${fmt(V.compileSeconds)} 秒</dd></div></dl></div></div>`;
    const slots = `<div class="sum">${meter(SL.busy, SL.total, { n: 30, kind: 'load', label: `占用 ${SL.busy} / ${SL.total}` })}<b>${SL.busy} / ${SL.total}</b></div>
      <ul class="cores">${Array.from({ length: SL.total }, (_, i) => { const b = i < SL.busy; return `<li><span>槽位 ${i + 1}</span><span class="core${b ? ' on' : ''}" aria-hidden="true"></span><span class="${b ? 's-LEASED' : 's-DECOMPOSED'}"><span aria-hidden="true">${b ? '▶' : '○'}</span> ${b ? '占用' : '空闲'}</span></li>`; }).join('')}</ul>
      <dl class="q4"><div><dt>排队</dt><dd>${SL.queued}</dd></div><div><dt>运行</dt><dd class="ye">${SL.running}</dd></div><div><dt>完成</dt><dd class="gr">${SL.done}</dd></div><div><dt>失败</dt><dd class="re">${SL.failed}</dd></div></dl>`;
    const online = `<ul class="onl">${PM.roles.map((r) => `<li><span>${r.name}</span><span class="units" aria-hidden="true">${'<i></i>'.repeat(on[r.name])}${'<i class="z"></i>'.repeat(Math.max(0, 6 - on[r.name]))}</span><b>${on[r.name]}</b></li>`).join('')}</ul>`;
    const out = `<dl class="conky">${conky('已验证叶子', O.verifiedLeaves, 'gr')}${conky('采纳拆分', O.acceptedDecompositions)}${conky('已验证代码', `${fmt(O.verifiedLines)} 行`)}${conky('协助交接', O.assistedHandoffs)}</dl>`;
    const tasks = `<div class="tsum"><span class="tw1"><b>${T.total}</b> 个任务</span><span class="two" role="img" aria-label="进行中 ${T.active}，已合并 ${T.merged}"><i class="y" style="flex:${T.active}"></i><i class="p" style="flex:${T.merged}"></i></span><span class="s-LEASED">▶ 进行中 ${T.active}</span><span class="s-VERIFIED">✓ 已合并 ${T.merged}</span><span class="sp">开放节点 <b>${T.openNodes}</b></span><span>证明中节点 <b>${T.leasedNodes}</b></span></div><div id="tt"></div>`;
    const swatch = { 已验证叶子: 'p', 采纳拆分: 'm', 协助交接: 'h' };
    const board = `<p class="key2">${esc(PM.scoring).replace(/已验证叶子|采纳拆分|协助交接/g, (m) => `<span><i class="${swatch[m]}"></i>${m}</span>`)}</p>
      <table class="bd"><thead><tr><th scope="col">成员</th><th scope="col"><span class="vh">积分构成</span></th><th scope="col">积分</th><th scope="col">叶子</th><th scope="col">拆分</th></tr></thead><tbody>${PM.leaderboard.map((m) => { const l = 4 * m.leaves, s = 2 * m.splits, h = m.score - l - s; return `<tr><th scope="row"><span class="${m.online ? 'gr' : 'di'}" aria-hidden="true">${m.online ? '●' : '○'}</span> ${esc(m.member)}<span class="vh">，${m.online ? '在线' : '离线'}</span></th><td><span class="stk" aria-hidden="true" style="width:${(m.score / max) * 100}%"><i class="p" style="flex:${l}"></i><i class="m" style="flex:${s}"></i><i class="h" style="flex:${h}"></i></span></td><td><b>${m.score}</b></td><td>${m.leaves}</td><td>${m.splits}</td></tr>`; }).join('')}</tbody></table>`;
    const acts = `<ul class="actv">${PM.activity.map((a) => `<li>${mark(actS[a.what])}<span class="aw"><b>${esc(a.who)}</b> ${esc(a.what)} <a href="#/workbench" data-node="${esc(a.node)}">${esc(a.node)}</a></span><time>${esc(a.when)}</time></li>`).join('')}</ul>`;
    return `<div class="mon"><div class="mh"><h1 tabindex="-1">监控</h1><p>示例数据，截至 ${esc(L.updated)}，不会自动变化。</p></div>
      ${pane('alert', '告警', alerts)}
      <div class="mcl">${pane('verify', '验证', verify, { ctl: '<span class="cnt">近 24 小时</span>' + key('table', '', '每小时数据表', 'aria-expanded="false" aria-controls="dt"') })}
        ${pane('tasks', '任务', tasks, { ctl: key('sort', 's', '<span id="sk"></span>', 'aria-label="换一列排序"') + key('rev', 'r', '反向'), foot: `<span class="cnt">列出 ${PM.taskList.length} / ${T.total}</span>${key('task-open', '↵', '打开')}` })}
        <div class="mrow">${pane('out', '成果', out)}${pane('acts', '最近动态', acts)}</div></div>
      <div class="mcr">${pane('slots', '编译槽位', slots)}${pane('online', '在线', online, { ctl: `<span class="cnt">${on.total} 人，近 ${L.windowMin} 分钟</span>` })}
        ${pane('board', '贡献榜', board, { ctl: '<span class="cnt" aria-hidden="true"><span class="gr">●</span> 在线　○ 离线</span>' })}</div></div>`;
  }
  function tasksHTML() {
    return `<table class="tt" role="grid" aria-label="任务"><thead role="rowgroup"><tr role="row">${COLS.map(([k, l]) => `<th role="columnheader" scope="col" class="c-${k}"><button type="button" data-sort="${k}">${l}<span aria-hidden="true"></span></button></th>`).join('')}</tr></thead>
      <tbody role="rowgroup">${PM.taskList.map((t) => { const on = t.id === ts.sel, m = t.status === '已合并'; return `<tr role="row" data-task="${esc(t.id)}" aria-selected="${on}" tabindex="${on ? 0 : -1}"><td role="gridcell" class="c-id">${esc(t.id)}</td><td role="gridcell" class="c-module">${esc(t.module).replace(/\./g, '.<wbr>')}</td><td role="gridcell" class="c-owner">${esc(t.owner)}</td><td role="gridcell" class="c-priority">${t.priority}</td>
        <td role="gridcell" class="c-progress"><span>${meter(t.done, t.total, { n: 16 })}<span class="fx">${t.done}/${t.total}</span></span></td><td role="gridcell" class="c-status"><span class="${m ? 's-VERIFIED' : 's-LEASED'}"><span aria-hidden="true">${m ? '✓' : '▶'}</span> ${esc(t.status)}</span></td></tr>`; }).join('')}</tbody></table>`;
  }
  /* 排序只移动已有的行。移动会让行失去焦点，所以随后还给它 */
  function orderTasks() {
    const val = (t) => (ts.key === 'progress' ? t.done / t.total : t[ts.key]), had = document.activeElement;
    const ids = PM.taskList.slice().sort((a, b) => ((val(a) > val(b)) - (val(a) < val(b))) * ts.dir).map((t) => t.id);
    $('.tt tbody').append(...$$('[data-task]').sort((a, b) => ids.indexOf(a.dataset.task) - ids.indexOf(b.dataset.task)));
    $$('[data-sort]').forEach((b) => {
      const on = b.dataset.sort === ts.key, th = b.parentElement; $('span', b).textContent = on ? (ts.dir > 0 ? '▲' : '▼') : '';
      if (on) th.setAttribute('aria-sort', ts.dir > 0 ? 'ascending' : 'descending'); else th.removeAttribute('aria-sort');
    });
    $('#sk').textContent = `排序：${COLS.find((c) => c[0] === ts.key)[1]}`;
    if (had !== document.activeElement && had.matches('[data-task]')) { had.focus({ preventScroll: true }); had.scrollIntoView({ block: 'nearest' }); }
  }
  function sortBy(k) { if (ts.key === k) ts.dir *= -1; else { ts.key = k; ts.dir = k === 'priority' || k === 'progress' ? -1 : 1; } orderTasks(); }
  function moveTask(d) { const r = $$('[data-task]'), i = r.findIndex((x) => x.dataset.task === ts.sel), t = r[Math.max(0, Math.min(r.length - 1, d === 'a' ? 0 : d === 'z' ? r.length - 1 : i + d))]; pickTask(t.dataset.task); t.focus(); }
  function pickTask(id) { ts.sel = id; $$('[data-task]').forEach((r) => { const on = r.dataset.task === id; r.setAttribute('aria-selected', on); r.tabIndex = on ? 0 : -1; }); }
  function openTask() { if (ts.sel === PM.tree.task) location.hash = '#/workbench'; else toast('演示版只含 PowFive 的证明树'); }
  function mountMonitor() {
    $('#tt').innerHTML = tasksHTML(); orderTasks(); const g = liveGraph($('canvas.big'), { big: true }), gw = $('#gw'), hr = $('#hr'); let at = -1;
    const show = (i) => { at = i; g.set(i); hr.innerHTML = i < 0 ? '<span class="ex">指向或点按图表，查看某一小时</span>' : `<b>${hourName(i)}</b><span class="s-VERIFIED">▲ ${H[i][0]}</span><span class="s-NEEDS_REPLAN">▼ ${H[i][1]}</span>`; };
    show(-1);
    const hit = (e) => { const b = $('canvas.big').getBoundingClientRect(), i = Math.floor(((e.clientX - b.left - 26) / (b.width - 26)) * N); if (i >= 0 && i < N && i !== at) show(i); };
    gw.addEventListener('pointermove', hit); gw.addEventListener('pointerdown', hit);
    gw.addEventListener('pointerleave', (e) => { if (e.pointerType === 'mouse' && document.activeElement !== gw) show(-1); });
    gw.addEventListener('focus', () => { if (at < 0) show(N - 1); }); gw.addEventListener('blur', () => show(-1));
    gw.addEventListener('keydown', (e) => { const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: N - 1 }[e.key]; if (to === undefined) return; e.preventDefault(); show(Math.max(0, Math.min(N - 1, to))); });
    $('#tt').addEventListener('click', (e) => { const b = e.target.closest('[data-sort]'); if (b) return sortBy(b.dataset.sort); const r = e.target.closest('[data-task]'); if (r) { pickTask(r.dataset.task); r.focus({ preventScroll: true }); } });
    $('#tt').addEventListener('dblclick', (e) => { if (e.target.closest('[data-task]')) openTask(); });
    $('#tt').addEventListener('keydown', (e) => {
      if (!e.target.closest('[data-task]') || e.ctrlKey || e.metaKey || e.altKey) return; const d = { ArrowDown: 1, ArrowUp: -1, Home: 'a', End: 'z' }[e.key];
      if (d) { e.preventDefault(); moveTask(d); } else if (e.key === 'Enter') { e.preventDefault(); openTask(); }
    });
  }

  /* ---------- 工作台 ---------- */
  const FILTERS = ['ALL', ...Object.keys(PM.status)];
  function workbenchHTML() {
    const t = PM.taskList.find((x) => x.id === PM.tree.task), c = (s) => (s === 'ALL' ? nodes : nodes.filter((n) => n.status === s)).length;
    return `<div class="wb"><div class="wh"><h1 tabindex="-1">工作台</h1><p class="wm"><span class="cy">${esc(t.id)}</span><span>${esc(t.module)}</span><span>负责人 ${esc(t.owner)}</span><span class="ex">示例数据</span></p><p class="wp"><span>叶子已验证 ${t.done} / ${t.total}</span>${meter(t.done, t.total, { n: t.total })}</p></div>
      <div class="flt" role="group" aria-label="按状态筛选">${FILTERS.map((f) => `<button type="button" data-f="${f}" aria-pressed="${f === st.filter}">${f === 'ALL' ? '全部' : mark(f) + esc(PM.status[f])}<b>${c(f)}</b></button>`).join('')}</div>
      <div class="tri">
        ${pane('wtree', '证明树', `<form class="sr" role="search"><label for="q">${kbd('/')}<span>搜索</span></label><input id="q" type="search" autocomplete="off" spellcheck="false" placeholder="节点名或标题" value="${esc(st.q)}"></form><div class="scroll"><div class="tree" role="tree" aria-label="证明树"></div></div>`, { ctl: '<span class="cnt" id="wc" aria-live="polite"></span>' })}
        ${pane('wnode', '节点', '<div class="scroll" id="wn"></div>', { cls: 'nophone' })}
        ${pane('wrel', '关系', '<div class="scroll" id="wr"></div>', { cls: 'wide1' })}
        ${pane('wcode', 'Lean', '<div class="scroll" id="wl"></div>', { cls: 'nophone', ctl: key('yank', 'y', '复制代码') })}
        ${pane('wbr', '分支进度', `<div class="scroll">${branchHTML()}</div>`, { cls: 'wide2' })}
      </div></div>`;
  }
  function renderTree() {
    const el = $('.p-wtree .tree'), rs = treeRows(st), hits = rs.filter((r) => !r.ctx).length; el.style.setProperty('--deep', Math.max(0, ...rs.map((r) => r.trail.length)));
    el.classList.toggle('deep', rs.some((r) => r.trail.length > 4));
    el.innerHTML = rs.length ? rs.map((r) => rowHTML(r, { fold: true, on: r.n.id === st.sel })).join('') : '<p class="none">没有匹配的节点。换个关键词，或按 Esc 清除搜索。</p>';
    paintSel(el); $('#wc').textContent = st.filter === 'ALL' && !st.q ? `${nodes.length} 个节点` : `匹配 ${hits} / ${nodes.length}`;
    $$('[data-f]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.f === st.filter));
  }
  function renderNode() {
    const n = byId[st.sel]; tint('.p-wnode', n.id); $('#wn').innerHTML = detailHTML(n); $('#wr').innerHTML = relHTML(n); $('#wl').innerHTML = `${codeHTML(n)}${emptyProof(n)}${usageHTML(n)}<div class="tilde" aria-hidden="true">${'<i>~</i>'.repeat(40)}</div>`;
    phrase($('.tri')); $('#wn').scrollTop = $('#wl').scrollTop = 0;
  }
  function wbSelect(id, { focus = false } = {}) {
    st.sel = id; const n = byId[id];
    if (!$(`.p-wtree .row[data-id="${id}"]`)) { st.filter = 'ALL'; st.q = ''; $('#q').value = ''; for (let p = byId[n.parent]; p; p = byId[p.parent]) st.shut.delete(p.id); renderTree(); }
    paintSel($('.p-wtree')); renderNode(); const r = $(`.p-wtree .row[data-id="${id}"]`); if (focus) r.focus({ preventScroll: true }); keepInView(r);
  }
  function applyFilter() {
    renderTree(); const hit = treeRows(st).filter((r) => !r.ctx);
    if (hit.length && !hit.some((r) => r.n.id === st.sel)) { st.sel = hit[0].n.id; paintSel($('.p-wtree')); renderNode(); }
    keepInView($(`.p-wtree .row[data-id="${st.sel}"]`));
  }
  function foldNode(id) { st.shut.has(id) ? st.shut.delete(id) : st.shut.add(id); if (st.filter !== 'ALL' || st.q) return; let hid = false; for (let p = byId[byId[st.sel].parent]; p; p = byId[p.parent]) hid ||= p.id === id && st.shut.has(id); if (hid) { st.sel = id; renderNode(); } renderTree(); $(`.row[data-id="${id}"]`)?.focus({ preventScroll: true }); }
  function step(d) {
    const el = $('.p-wtree') || $('.p-tree'); if (!el) return; const rs = $$('.row:not(.ctx)', el); if (!rs.length) return; const i = rs.findIndex((r) => r.dataset.id === st.sel), t = rs[Math.max(0, Math.min(rs.length - 1, i + d))];
    if (el.matches('.p-wtree')) wbSelect(t.dataset.id, { focus: true }); else { stopPlay(); homeSelect(t.dataset.id); t.focus({ preventScroll: true }); t.scrollIntoView({ block: 'nearest' }); }
  }
  function mountWorkbench() {
    const see = () => keepInView($('.p-wtree .row[aria-selected=true]')); renderTree(); renderNode(); see(); document.fonts?.ready.then(see);
    bindTree($('.p-wtree .tree'), { select: (id) => wbSelect(id), enter: enterNode, fold: foldNode });
    $('.flt').addEventListener('click', (e) => { const b = e.target.closest('[data-f]'); if (b) { st.filter = b.dataset.f; applyFilter(); } });
    $('#q').addEventListener('input', (e) => { st.q = e.target.value; applyFilter(); });
    $('#q').addEventListener('keydown', (e) => { if (e.isComposing) return; if (e.key === 'Escape') { e.preventDefault(); if (st.q) { e.target.value = st.q = ''; applyFilter(); } else $('.p-wtree .row[tabindex="0"]')?.focus(); } if (e.key === 'ArrowDown') { e.preventDefault(); $('.p-wtree .row[tabindex="0"]')?.focus(); } });
    $('.sr').addEventListener('submit', (e) => { e.preventDefault(); const r = $('.p-wtree .row[aria-selected=true]'); r?.focus(); });
  }
  function enterNode(id, click) { if (phone.matches) openSheet(id); else if (!click) $('#wn .nt').focus({ preventScroll: true }); }
  function gotoNode(id) {
    st.sel = id; if (st.filter !== 'ALL' && byId[id].status !== st.filter) st.filter = 'ALL'; st.q = ''; for (let p = byId[byId[id].parent]; p; p = byId[p.parent]) st.shut.delete(p.id);
    if (shown === 'workbench') { $('#q').value = ''; renderTree(); wbSelect(id, { focus: !phone.matches }); } else location.hash = '#/workbench';
  }

  /* ---------- 顶栏、公告、底栏 ---------- */
  const isDark = () => root.dataset.theme === 'dark';
  function setTheme(t) { if (t !== 'dark' && t !== 'light') return; root.dataset.theme = t; store.set(KEY + 'theme', t); paintTheme(); $$('canvas').forEach((c) => c.dispatchEvent(new Event('repaint'))); }
  function paintTheme() { const b = $('#theme'); b.setAttribute('aria-label', isDark() ? '切换到浅色主题' : '切换到深色主题'); $('span', b).textContent = isDark() ? '浅色' : '深色'; $('meta[name=theme-color]').content = isDark() ? '#060808' : '#d5dcde'; }
  let notices = PM.notices.slice();
  function renderNotices(focus) {
    const el = $('#notices'); el.hidden = !notices.length;
    el.innerHTML = notices.map((n, i) => `<p>${level(n.level === '注意' ? 'note' : 'info', n.level)}<span>${esc(n.text)}</span><button type="button" data-dismiss="${i}" aria-label="关闭这条${esc(n.level)}"><span aria-hidden="true">×</span></button></p>`).join('');
    phrase(document); if (focus) ($('[data-dismiss]') || $('#main')).focus({ preventScroll: true });
  }
  function renderBar() {
    $('#bar').innerHTML = `<a class="brand" href="#/" aria-label="${esc(S.name)} 首页"><img src="../shared/favicon.svg" alt="" width="24" height="24"><span>${esc(S.name)}</span></a>
      <nav id="nav" aria-label="主导航">${PM.nav.map((n, i) => (n.href ? `<a href="${esc(n.href)}">${kbd(i + 1)}${esc(n.label)}</a>` : `<button type="button" data-toast="${NOPAGE}">${kbd(i + 1)}${esc(n.label)}</button>`)).join('')}
        <span class="nx"><a href="${esc(S.repo)}" target="_blank" rel="noopener">GitHub</a><a href="${esc(S.feedback)}" target="_blank" rel="noopener">反馈</a><button type="button" data-toast="演示版：未接入登录">登录</button></span></nav>
      <div class="tray"><span class="onl-s"><span class="gr" aria-hidden="true">●</span> 在线 ${L.online.total}<span class="ex">示例数据</span></span>
        <button type="button" id="theme" data-act="theme">${kbd('t')}<span></span></button><a class="wide" href="${esc(S.repo)}" target="_blank" rel="noopener">GitHub</a><button type="button" class="wide" data-toast="演示版：未接入登录">登录</button>
        <button type="button" id="menu" data-act="menu" aria-expanded="false" aria-controls="nav">菜单</button></div>`;
    paintTheme();
  }
  function setMenu(open) { $('#bar').classList.toggle('open', open); const b = $('#menu'); b.setAttribute('aria-expanded', open); b.textContent = open ? '收起' : '菜单'; }
  const HINTS = {
    home: [['down', 'j', '下一个节点'], ['up', 'k', '上一个节点'], ['cli', '/', '命令行'], ['replay', 'r', '重播']],
    monitor: [['down', 'j', '下一个任务'], ['up', 'k', '上一个任务'], ['sort', 's', '换列排序'], ['rev', 'r', '反向']],
    workbench: [['down', 'j', '下移'], ['up', 'k', '上移'], ['enter', '↵', '详情'], ['search', '/', '搜索'], ['filter', 'f', '筛选'], ['yank', 'y', '复制代码']],
  };
  function renderFoot() {
    $('#foot').innerHTML = `<div class="hints" role="group" aria-label="快捷键">${HINTS[shown].map(([a, k, l]) => key(a, k, l)).join('')}${key('help', '?', '快捷键')}</div>
      ${shown === 'workbench' ? '' : `<p>${shown === 'home' ? '成员、任务与数字均为示例数据。' : ''}<a href="${esc(S.repo)}" target="_blank" rel="noopener">GitHub 仓库</a><a href="${esc(S.feedback)}" target="_blank" rel="noopener">用户反馈</a></p>`}`;
  }

  /* ---------- 快捷键 ---------- */
  let single = store.get(KEY + 'keys') !== 'off';
  const help = $('#help');
  function openHelp() {
    const row = (k, l) => `<div><dt>${k.map((x) => `<kbd>${x}</kbd>`).join(' ')}</dt><dd>${l}</dd></div>`;
    help.innerHTML = `<div class="sh"><h2 id="help-t">快捷键</h2><button type="button" class="btn" data-act="close-help">关闭</button></div><div class="hb"><dl class="hk">${row(['1–6'], '切换顶栏的六个入口')}${row(['j', 'k'], '下移、上移')}${row(['↑', '↓', '←', '→'], '在树、表格和图表内移动')}${row(['↵'], '打开当前项')}${row(['/'], '首页进命令行，工作台进搜索')}${row(['f'], '工作台：切换状态筛选')}${row(['y'], '工作台：复制代码')}${row(['s', 'r'], '监控：换列排序、反向')}${row(['r'], '首页：重播证明树')}${row(['t'], '切换主题')}${row(['?'], '打开这个列表')}</dl>
      <label class="tg"><input type="checkbox" id="single" ${single ? 'checked' : ''}><span>启用单键快捷键</span></label></div>`;
    if (!help.open) help.showModal();
  }
  help.addEventListener('click', (e) => { if (e.target === help) help.close(); });
  help.addEventListener('change', (e) => { if (e.target.id === 'single') { single = e.target.checked; store.set(KEY + 'keys', single ? 'on' : 'off'); root.classList.toggle('nokeys', !single); } });
  root.classList.toggle('nokeys', !single);
  function act(a, src) {
    ({
      table: () => { const d = $('#dt'), on = d.hidden; d.hidden = !on; $('#gw').hidden = on; $('#hr').hidden = on; src.setAttribute('aria-expanded', on); $('span', src).textContent = on ? '返回图表' : '每小时数据表'; }, theme: () => setTheme(isDark() ? 'light' : 'dark'), menu: () => setMenu(!$('#bar').classList.contains('open')), help: openHelp, 'close-help': () => help.close(), 'close-sheet': closeSheet,
      cli: () => { const i = $('#cli'); i.focus({ preventScroll: true }); i.scrollIntoView({ block: 'nearest' }); }, replay: () => (play ? stopPlay() : reduced.matches ? toast('已按系统设置减少动态效果') : startPlay()),
      down: () => (shown === 'monitor' ? moveTask(1) : step(1)), up: () => (shown === 'monitor' ? moveTask(-1) : step(-1)),
      sort: () => { const k = COLS.map((c) => c[0]); sortBy(k[(k.indexOf(ts.key) + 1) % k.length]); }, rev: () => { ts.dir *= -1; orderTasks(); }, 'task-open': openTask,
      enter: () => enterNode(st.sel, false), search: () => { const q = $('#q'); q.focus(); q.select(); }, filter: () => { st.filter = FILTERS[(FILTERS.indexOf(st.filter) + 1) % FILTERS.length]; applyFilter(); },
      yank: async () => toast((await copy(source(byId[st.sel]))) ? '已复制代码' : '复制失败，请手动选择文本'),
    })[a]?.();
  }
  document.addEventListener('keydown', (e) => {
    if (play && !['Tab', 'Shift', 'Control', 'Alt', 'Meta'].includes(e.key)) { stopPlay(); if (e.key === 'r' && !e.target.closest('input')) e.preventDefault(); }
    if (e.defaultPrevented) return;
    if (e.key === 'Escape' && $('#bar').classList.contains('open')) { setMenu(false); return $('#menu').focus(); }
    if (!single || e.ctrlKey || e.metaKey || e.altKey || e.isComposing || $('dialog[open]') || e.target.closest('input,textarea,select,[contenteditable]')) return;
    const k = e.key;
    if (/^[1-6]$/.test(k)) { e.preventDefault(); const n = PM.nav[k - 1]; return n.href ? (location.hash || '#/') === n.href ? go(false) : (location.hash = n.href) : toast(NOPAGE); }
    const m = { t: 'theme', '?': 'help', j: 'down', k: 'up', ...{ home: { '/': 'cli', r: 'replay' }, monitor: { s: 'sort', r: 'rev' }, workbench: { '/': 'search', f: 'filter', y: 'yank' } }[shown] };
    if (k === 'Enter' && shown === 'workbench' && (e.target === document.body || e.target.id === 'main' || e.target.matches('h1'))) return enterNode(st.sel, false);
    if (m[k]) { e.preventDefault(); act(m[k]); }
  });

  /* ---------- 路由 ---------- */
  const ROUTES = {
    '#/': { id: 'home', title: 'ProofMesh：Lean 4 协作证明网络' }, '#/join': { id: 'join', title: '接入 - ProofMesh' },
    '#/monitor': { id: 'monitor', title: '监控 - ProofMesh' }, '#/workbench': { id: 'workbench', title: '工作台 - ProofMesh' },
  };
  const VIEWS = { home: [homeHTML, mountHome], monitor: [monitorHTML, mountMonitor], workbench: [workbenchHTML, mountWorkbench] };
  const route = () => ROUTES[location.hash] || ROUTES['#/'];
  let shown = null;
  function go(first) {
    if (location.hash && !ROUTES[location.hash]) history.replaceState(null, '', '#/');
    const r = route(), v = r.id === 'join' ? 'home' : r.id; document.title = r.title; setMenu(false); if (sheet.open) sheet.close(); if (help.open) help.close();
    if (shown !== v) {
      if (play) { clearTimeout(play); play = null; }
      const old = $('#main'), main = old.cloneNode(false); shown = v; document.body.dataset.view = v; main.innerHTML = VIEWS[v][0](); old.replaceWith(main); renderFoot(); VIEWS[v][1](); phrase(main);
    }
    const cur = location.hash || '#/';
    $$('#nav > a').forEach((a) => (a.getAttribute('href') === cur ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    if (r.id === 'join') { toJoin(); if (first) document.fonts?.ready.then(() => route().id === 'join' && toJoin()); }
    else if (!first) { scrollTo({ top: 0, behavior: 'instant' }); $('#main h1')?.focus({ preventScroll: true }); }
  }
  function toJoin() { stopPlay(); $('#p-join').scrollIntoView({ behavior: 'instant', block: 'start' }); $('#t-join').focus({ preventScroll: true }); }

  document.addEventListener('click', async (e) => {
    const q = (s) => e.target.closest(s); let t;
    if ((t = q('[data-toast]'))) { setMenu(false); return toast(t.dataset.toast); }
    if ((t = q('[data-act]'))) return act(t.dataset.act, t);
    if ((t = q('[data-dismiss]'))) { notices.splice(+t.dataset.dismiss, 1); return renderNotices(true); }
    if ((t = q('[data-pick]'))) { homeSelect(t.dataset.pick); if (phone.matches) openSheet(t.dataset.pick); return; }
    if ((t = q('[data-cli]'))) { const i = $('#cli'), v = t.dataset.cli; if (/\s$/.test(v)) { i.value = v; cliHint(); i.focus(); } else { i.value = ''; run(v); cliHint(); if (shown === 'home' && !t.isConnected && !phone.matches) $('#cli').focus({ preventScroll: true }); } return; }
    if ((t = q('[data-copy]'))) {
      const ok = await copy(t.dataset.copy); toast(ok ? t.dataset.done : '复制失败，请手动选择文本');
      if (ok && t.dataset.flip) { t.textContent = '已复制'; setTimeout(() => { t.textContent = t.dataset.flip; }, 2000); } return;
    }
    if (!(t = q('a[href^="#"]'))) return;
    if (t.classList.contains('skip')) { e.preventDefault(); return $('#main').focus(); }
    if (t.dataset.node) { e.preventDefault(); const id = t.dataset.node; if (sheet.open && shown === 'workbench') { gotoNode(id); return openSheet(id); } if (sheet.open && shown === 'home') { homeSelect(id); return openSheet(id); } return gotoNode(id); }
    if (t.getAttribute('href') === (location.hash || '#/')) { e.preventDefault(); go(false); }
  });
  addEventListener('hashchange', () => go(false));
  addEventListener('popstate', (e) => { const id = e.state?.sheet; if (id && phone.matches) openSheet(id, false); else sheetGone(); });
  history.scrollRestoration = 'manual'; if (history.state?.sheet) history.replaceState(null, '');
  renderBar(); renderNotices(); go(true);
})();
