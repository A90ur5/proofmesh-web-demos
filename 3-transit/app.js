(() => {
  'use strict';
  const PM = window.PM, T = PM.tree, N = T.byId, kids = T.childrenOf;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /* 指数：小号的 ⁵ 字形看不清，正文改用 <sup>，线网图改用 tspan */
  const POW = /([⁰¹²³⁴-⁹]+)([^<⁰¹²³⁴-⁹]*)/g, digits = (s) => [...s].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c)).join('');
  const tex = (s) => esc(s).replace(POW, (_, p, rest) => `<sup>${digits(p)}</sup>${rest}`);
  const texSVG = (s) => esc(s).replace(POW, (_, p, rest) => `<tspan class="sup" dy="-.52em">${digits(p)}</tspan>${rest ? `<tspan dy=".38em">${rest}</tspan>` : ''}`);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const wideHome = matchMedia('(min-width: 1080px)'), wideWork = matchMedia('(min-width: 1180px)'), side = matchMedia('(min-width: 860px)');
  const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* 存储不可用时仅本次有效 */ } } };

  /* 中文按词换行：每个词不拆开，标点跟随前一个词 */
  const seg = (text) => {
    if (!window.Intl || !Intl.Segmenter) return esc(text);
    const out = [];
    const words = new Intl.Segmenter('zh', { granularity: 'word' });
    /* 术语先整体切出，避免分词器把“小引理”拆成“小引 / 理” */
    for (const part of text.split(/([小子]?引理|[大原]?定理|换乘站|终点站)/)) {
      for (const w of /理$|站$/.test(part) && part.length < 4 ? [part] : [...words.segment(part)].map((s) => s.segment)) {
        if (/^[，。、；：？！）」”]/.test(w) && out.length) out[out.length - 1] += w; else out.push(w);
      }
    }
    return out.map((w) => (w.trim() ? `<span class="nw">${esc(w)}</span>` : ' ')).join('');
  };

  let toastTimer;
  const toast = (msg) => { const t = $('#toast'), sheet = $('#sheet'); (sheet.open ? sheet : document.body).append(t); t.textContent = ''; requestAnimationFrame(() => { t.textContent = msg; t.classList.add('on'); }); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 3200); };
  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* 改用旧接口 */ }
    const a = document.createElement('textarea'); a.value = text; a.style.cssText = 'position:fixed;top:0;opacity:0'; ($('#sheet').open ? $('#sheet') : document.body).append(a); a.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch { ok = false; } a.remove(); return ok;
  };

  /* ---------- 线路与状态 ---------- */
  const LINES = { dvd_two: '2', dvd_three: '3', dvd_five: '5' };
  const byParent = (id, get) => { for (let n = get(id); n; n = get(n.parent)) if (LINES[n.id]) return LINES[n.id]; return null; };
  const linesOf = (id, get = (i) => N[i], ch = kids) => {
    const own = byParent(id, get); if (own) return [own];
    const sub = ch(id).flatMap((c) => linesOf(c.id, get, ch)).filter((l) => l !== 'm');
    return sub.length ? [...new Set(sub)] : ['m'];
  };
  const complete = (n, ch = kids) => (n.status === 'DECOMPOSED' ? ch(n.id).every((c) => complete(c, ch)) : n.status === 'VERIFIED');
  const trackState = (n, ch) => (n.status === 'DECOMPOSED' ? (complete(n, ch) ? 'done' : 'build') : { VERIFIED: 'done', LEASED: 'build', OPEN: 'open', NEEDS_REPLAN: 'shut' }[n.status]);
  const num = (n) => n.tag || (n.title.match(/^\d+/) || [''])[0];
  const badge = (l) => `<span class="badge l${l}">${l === 'm' ? '合' : l}</span>`;
  const lineName = (l) => (l === 'm' ? '合并线' : `${l} 号线`);

  const mark = (st, x, y) => {
    const g = {
      VERIFIED: '<circle r="10" class="mk-fill"/><path d="M-4.4.2-1.3 3.4 4.6-3.2" class="mk-tick"/>',
      LEASED: '<circle r="8.5" class="mk-ring"/><path d="M0-4.6A4.6 4.6 0 0 1 0 4.6Z" class="mk-half"/>',
      OPEN: '<circle r="8.5" class="mk-ring"/>',
      NEEDS_REPLAN: '<circle r="11.5" class="mk-stop"/><path d="M-5.6 0H5.6" class="mk-bar"/>',
      DECOMPOSED: '<rect x="-7" y="-10" width="14" height="20" rx="7" class="mk-hub"/>',
    }[st];
    return `<g transform="translate(${x} ${y})">${g}</g>`;
  };
  const icon = (st, line = 'i') => `<svg class="sico l${line}" viewBox="-13 -13 26 26" aria-hidden="true">${mark(st, 0, 0)}</svg>`;
  const plate = (st) => `<span class="plate">${icon(st)}${PM.status[st]}</span>`;
  const track = (d, line, state, extra = '') => {
    const a = `<path d="${d}" class="tk tk-${state} l${line}" ${extra}/>`;
    return state === 'build' ? a + `<path d="${d}" class="tk-rung"/>` : state === 'open' ? a + `<path d="${d}" class="tk-core"/>` : a;
  };
  const f = (n) => +n.toFixed(1);
  const rounded = (pts, r = 16) => {
    pts = pts.filter((p, i) => !i || Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]) > 0.5);
    let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
    for (let i = 1; i < pts.length - 1; i++) {
      const [a, b, c] = [pts[i - 1], pts[i], pts[i + 1]], la = Math.hypot(a[0] - b[0], a[1] - b[1]), lc = Math.hypot(c[0] - b[0], c[1] - b[1]), k = Math.min(r, la / 2, lc / 2);
      d += `L${f(b[0] + (a[0] - b[0]) * k / la)} ${f(b[1] + (a[1] - b[1]) * k / la)}Q${f(b[0])} ${f(b[1])} ${f(b[0] + (c[0] - b[0]) * k / lc)} ${f(b[1] + (c[1] - b[1]) * k / lc)}`;
    }
    const e = pts[pts.length - 1]; return d + `L${f(e[0])} ${f(e[1])}`;
  };

  /* ---------- 首页线网：手工定位 ---------- */
  const homeGeo = (() => {
    const nodes = {}, edges = [];
    const add = (id, x, y, lx, ly, ix, iy, o = {}) => { nodes[id] = { id, x, y, ports: 1, lx, ly, ix, iy, a: 'start', ...o }; };
    const run = (id, line, pts) => { const e = edges.find((k) => k.id === id); const s = { line, d: rounded(pts, 22) }; e ? e.strands.push(s) : edges.push({ id, strands: [s] }); };
    add('two_even', 610, 66, 610, 28, 610, 46, { a: 'middle' }); run('two_even', '2', [[610, 66], [610, 100], [660, 150], [860, 150]]);
    add('two_odd', 740, 66, 740, 28, 740, 46, { a: 'middle' }); run('two_odd', '2', [[740, 66], [740, 84], [790, 134], [860, 134]]);
    add('dvd_two', 860, 142, 884, 107, 884, 126, { ports: 2 }); run('dvd_two', '2', [[860, 142], [972, 142], [1028, 198], [1044, 198]]);
    add('glue_six', 690, 214, 680, 197, 680, 238); run('glue_six', 'm', [[690, 214], [1044, 214]]);
    [['three_mod0', 286, 314], ['three_mod1', 330, 330], ['three_mod2', 374, 346]].forEach(([id, y, p], i) => {
      add(id, 600, y, 592, y - 16, 700, y - 16); const xe = 838 + (i === 1 ? 0 : 7);
      run(id, '3', [[600, y], [xe - Math.abs(p - y), y], [xe, p], [860, p]]);
    });
    add('dvd_three', 860, 330, 884, 355, 884, 374, { ports: 3 }); run('dvd_three', '3', [[860, 330], [928, 330], [1028, 230], [1044, 230]]);
    add('dvd_six', 1044, 214, 1068, 156, 1068, 176, { ports: 3 });
    run('dvd_six', '2', [[1044, 206], [1108, 206], [1158, 256], [1158, 404]]); run('dvd_six', '3', [[1044, 222], [1101.4, 222], [1142, 262.6], [1142, 404]]);
    add('glue_thirty', 924, 404, 914, 430, 914, 449); run('glue_thirty', 'm', [[924, 404], [1150, 404]]);
    ['five_mod0', 'five_mod1', 'five_mod2', 'five_mod3', 'five_mod4'].forEach((id, i) => {
      const x = 88 + i * 124, y = 456 + i * 16; add(id, x, 624, x, 655, x, 674, { a: 'middle' });
      run(id, '5', [[x, 624], [x, y + 76], [x + 76, y], [748, y]]);
    });
    add('dvd_five', 748, 488, 772, 471, 880, 471, { ports: 5 }); run('dvd_five', '5', [[748, 488], [1090, 488], [1150, 428], [1150, 404]]);
    add('pow_five_sub_self', 1150, 404, 1187, 400, 1187, 422);
    return { W: 1360, H: 690, nodes, edges, name: 'home' };
  })();

  /* ---------- 工作台线网：自动排布，任意树可用。叶子按顺序占行，换乘站按高度占列。 ---------- */
  const autoGeo = () => {
    const nodes = {}, edges = [], XL = 224, GAP = 16; let row = 0;
    const h = (id) => { const c = kids(id); return c.length ? 1 + Math.max(...c.map((k) => h(k.id))) : 0; };
    const place = (id) => {
      const c = kids(id);
      if (!c.length) { nodes[id] = { id, x: XL, y: 32 + row++ * 52, ports: 1, h: 0 }; return; }
      c.forEach((k) => place(k.id));
      nodes[id] = { id, y: Math.round(c.reduce((s, k) => s + nodes[k.id].y, 0) / c.length), h: h(id), ports: c.reduce((s, k) => s + linesOf(k.id).length, 0) };
    };
    place(T.root);
    const reach = (dy) => Math.min(Math.abs(dy), 84);
    for (let lv = 1; lv <= h(T.root); lv++) {
      const here = Object.values(nodes).filter((n) => n.h === lv);
      const x = Math.max(...here.flatMap((p) => kids(p.id).map((k) => { const c = nodes[k.id]; return c.x + (c.h ? 126 : 24) + reach(p.y - c.y) + 46; })));
      here.forEach((p) => { p.x = x; });
      here.forEach((p) => {
        const strands = kids(p.id).flatMap((k) => { const ls = linesOf(k.id), c = nodes[k.id]; return ls.map((line, i) => ({ id: k.id, line, ys: c.y + (i - (ls.length - 1) / 2) * GAP, xs: c.x })); });
        const mid = (strands.length - 1) / 2;
        strands.forEach((s, i) => {
          const yp = p.y + (i - mid) * GAP, dy = yp - s.ys, sg = Math.sign(dy), ab = Math.abs(dy);
          const j = strands.filter((o, q) => (dy > 0 ? q > i && p.y + (q - mid) * GAP > o.ys : q < i && p.y + (q - mid) * GAP < o.ys)).length;
          let pts;
          if (ab <= 84) { const xe = p.x - 42 + j * 6.6; pts = [[s.xs, s.ys], [xe - ab, s.ys], [xe, yp], [p.x, yp]]; }
          else { const xv = p.x - 66 + j * GAP, d1 = 26 + j * 9.4, d2 = Math.max(8, 34 - j * 9.4); pts = [[s.xs, s.ys], [xv - d1, s.ys], [xv, s.ys + sg * d1], [xv, yp - sg * d2], [xv + d2, yp], [p.x, yp]]; }
          const e = edges.find((k) => k.id === s.id), st = { line: s.line, d: rounded(pts) }; e ? e.strands.push(st) : edges.push({ id: s.id, strands: [st] });
        });
      });
    }
    Object.values(nodes).forEach((n) => {
      if (!n.h) Object.assign(n, { lx: 198, ly: n.y - 1, ix: 198, iy: n.y + 16, a: 'end' });
      else if (n.id === T.root) Object.assign(n, { lx: n.x + 40, ly: n.y - 4, ix: n.x + 40, iy: n.y + 18, a: 'start' });
      else Object.assign(n, { lx: n.x + 22, ly: n.y - 23 - linesOf(n.id).length * 8, ix: n.x + 22, iy: n.y - 6 - linesOf(n.id).length * 8, a: 'start' });
    });
    return { W: nodes[T.root].x + 200, H: 32 + row * 52 - 16, nodes, edges, name: 'work' };
  };

  const describe = (n) => `${n.title}，${PM.status[n.status]}${n.by ? '，' + n.by : ''}`;
  const mapSVG = (geo) => {
    const tk = geo.edges.map((e) => `<g class="edge" data-e="${e.id}">${e.strands.map((s, i) => track(s.d, s.line, trackState(N[e.id]), i ? '' : `data-run="${e.id}"`)).join('')}</g>`).join('');
    const st = T.nodes.map((n) => {
      const g = geo.nodes[n.id], line = linesOf(n.id)[0], hub = n.status === 'DECOMPOSED', root = n.id === T.root, half = (g.ports - 1) * 8 + 16;
      const body = root ? `<rect class="end" x="${g.x - 30}" y="${g.y - 30}" width="60" height="60" rx="12"/><text class="endnum" x="${g.x}" y="${g.y + 9}">${num(n)}</text>`
        : hub ? `<rect class="hub" x="${g.x - 15}" y="${g.y - half}" width="30" height="${half * 2}" rx="15"/><text class="hubnum" x="${g.x}" y="${g.y + 6.5}">${num(n)}</text>` : `<g class="l${line}">${mark(n.status, g.x, g.y)}</g>`;
      return `<g class="st${root ? ' root' : ''}" data-id="${n.id}" role="button" tabindex="-1" aria-pressed="false" aria-label="${esc(describe(n))}">
        <rect class="lab" rx="4"/>${body}<g class="txt" text-anchor="${g.a}"><text class="t" x="${g.lx}" y="${g.ly}">${texSVG(n.title)}</text><text class="id" x="${g.ix}" y="${g.iy}">${n.id}</text></g></g>`;
    }).join('');
    return `<svg class="net ${geo.name}" viewBox="0 0 ${geo.W} ${geo.H}" role="group" aria-label="${esc(T.module)} 证明线网，用方向键在站点间移动，回车选中">${tk}<g class="trains"></g>${st}</svg>`;
  };
  const fitLabels = (svg) => $$('.st', svg).forEach((g) => { const b = $('.txt', g).getBBox(); if (!b.width) return; const r = $('.lab', g); r.setAttribute('x', b.x - 7); r.setAttribute('y', b.y - 3); r.setAttribute('width', b.width + 14); r.setAttribute('height', b.height + 6); });
  const bindMap = (svg, geo, pick) => {
    const focus = (id) => { $$('.st', svg).forEach((g) => g.setAttribute('tabindex', g.dataset.id === id ? 0 : -1)); $(`.st[data-id="${id}"]`, svg).focus(); };
    svg.addEventListener('click', (e) => { const g = e.target.closest('.st'); if (g) pick(g.dataset.id); });
    svg.addEventListener('keydown', (e) => {
      const g = e.target.closest('.st'); if (!g) return;
      if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(g.dataset.id); return; }
      const v = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key]; if (!v) return; e.preventDefault();
      const a = geo.nodes[g.dataset.id]; let best = null, bd = Infinity;
      Object.values(geo.nodes).forEach((b) => { const dx = b.x - a.x, dy = b.y - a.y, along = dx * v[0] + dy * v[1], off = Math.abs(dx * v[1]) + Math.abs(dy * v[0]); if (along <= 4) return; const c = along + off * 2; if (c < bd) { bd = c; best = b; } });
      if (best) focus(best.id);
    });
  };
  const paintSel = (svg, id) => { if (!svg) return; $$('.st', svg).forEach((g) => { const on = g.dataset.id === id; g.classList.toggle('on', on); g.setAttribute('aria-pressed', on); g.setAttribute('tabindex', on ? 0 : -1); }); };

  /* 列车：沿已验证的轨道开向终点，轨道未铺完就停在换乘站 */
  let trip = 0;
  const depart = (svg, from) => {
    if (!svg || calm.matches) return; const legs = [];
    for (let n = N[from]; n && n.parent && trackState(n) === 'done'; n = N[n.parent]) legs.push($(`[data-run="${n.id}"]`, svg));
    if (!legs.length) return;
    const me = ++trip, layer = $('.trains', svg), lens = legs.map((p) => p.getTotalLength()), total = lens.reduce((a, b) => a + b, 0), ms = Math.max(1400, total * 6.5);
    layer.innerHTML = '<g class="train"><rect x="-21" y="-8" width="42" height="16" rx="6"/><path d="M-13 0h6M-3 0h6M7 0h6"/></g>'; const car = layer.firstChild; let t0;
    const at = (s) => { let i = 0; while (i < legs.length - 1 && s > lens[i]) s -= lens[i++]; return legs[i].getPointAtLength(Math.min(s, lens[i])); };
    const step = (t) => {
      if (me !== trip) return; t0 ??= t; const k = Math.min(1, (t - t0) / ms), s = total * (k < 0.5 ? 2 * k * k : 1 - 2 * (1 - k) ** 2), a = at(Math.max(0, s - 9)), b = at(Math.min(total, s + 9)), p = at(s);
      car.setAttribute('transform', `translate(${p.x} ${p.y}) rotate(${Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI})`);
      car.style.opacity = Math.min(1, k * 12, (1 - k) * 14 + 0.001);
      if (k < 1) requestAnimationFrame(step); else layer.innerHTML = '';
    };
    requestAnimationFrame(step);
  };

  /* ---------- 竖向线路图：每一层只占一条窄车道，8 层以内都放得下 ---------- */
  const stripHTML = (list, o = {}) => {
    const by = Object.fromEntries(list.map((n) => [n.id, n])), ch = (id) => list.filter((n) => n.parent === id), get = (i) => by[i];
    const step = o.step || 20, H = 56, rows = [], shut = o.collapsed || new Set(), show = o.show;
    const walk = (n, d) => { if (show && !show.has(n.id)) return; rows.push({ n, d, i: rows.length }); if (!shut.has(n.id)) ch(n.id).forEach((c) => walk(c, d + 1)); };
    walk(list.find((n) => !n.parent), 0);
    const max = Math.max(...rows.map((r) => r.d)), W = 34 + max * step, X = (d) => 17 + d * step, Y = (i) => i * H + H / 2, pos = Object.fromEntries(rows.map((r) => [r.n.id, r])); let art = '', marks = '';
    rows.forEach(({ n, d, i }) => {
      const ls = linesOf(n.id, get, ch), line = ls.length === 1 ? ls[0] : 'm', cs = ch(n.id).filter((c) => pos[c.id]), x = X(d), y = Y(i);
      if (cs.length) { const last = pos[cs[cs.length - 1].id]; art = track(`M${x} ${y}V${Y(last.i) - step - 2}`, line, complete(n, ch) ? 'done' : 'build') + art; }
      if (n.parent) { const st = trackState(n, ch), px = X(d - 1); art += track(`M${px} ${y - step - 6}V${y - step}L${x} ${y}`, line, st); }
      marks += n.status !== 'DECOMPOSED' ? `<g class="l${line}">${mark(n.status, x, y)}</g>` : n.parent ? `<rect class="hub" x="${x - 10}" y="${y - 13}" width="20" height="26" rx="10"/><text class="hubnum sm" x="${x}" y="${y + 4.8}">${num(n)}</text>` : `<rect class="end" x="${x - 15}" y="${y - 15}" width="30" height="30" rx="7"/><text class="endnum sm" x="${x}" y="${y + 5.4}">${num(n)}</text>`;
    });
    return `<div class="strip${o.detail ? ' detail' : ''}" style="--gut:${W}px"><svg width="${W}" height="${rows.length * H}" aria-hidden="true">${art}${marks}</svg><ul>${rows.map(({ n, d }) => {
      const c = ch(n.id), more = o.collapse && c.length && n.parent;
      return `<li style="--in:${X(d) + 22}px"><button type="button" class="stop${o.sel === n.id ? ' on' : ''}" data-id="${n.id}" ${o.inert ? 'data-inert' : `aria-pressed="${o.sel === n.id}"`}><span class="stop-t">${tex(n.title)}</span><span class="stop-m"><code>${n.id}</code><span>${PM.status[n.status]}</span></span>${o.detail ? `<span class="stop-x">${n.tier ? n.tier + ' 档' : ''}</span><span class="stop-x">${n.by || (n.status === 'DECOMPOSED' ? '' : '无人认领')}</span><span class="stop-x">${n.leaseMin ? `租约剩 ${n.leaseMin} 分钟` : n.failures ? `失败 ${n.failures} 次` : n.ms ? `${n.ms} ms` : ''}</span>` : ''}</button>${more ? `<button type="button" class="fold" data-fold="${n.id}" aria-expanded="${!shut.has(n.id)}" aria-label="${shut.has(n.id) ? '展开' : '收起'}${esc(n.title)}的子引理">${shut.has(n.id) ? `展开 ${c.length}` : '收起'}</button>` : ''}</li>`;
    }).join('')}</ul></div>`;
  };

  /* ---------- 站牌 ---------- */
  const KW = /\b(theorem|by|have|obtain|exact|rcases|with)\b/g;
  const lean = (s) => esc(s).replace(KW, '<b>$1</b>');
  const signHTML = (id, full, tag = 'h2') => {
    const n = N[id], c = kids(id), up = N[n.parent], ls = linesOf(id);
    const facts = [['档位', n.tier && `${n.tier} 档`], [n.status === 'LEASED' ? '证明者' : '完成者', n.by], ['租约剩余', n.leaseMin && `${n.leaseMin} 分钟`], ['验证耗时', n.ms && `${n.ms} ms`], ['失败', n.failures && `${n.failures} 次`]].filter((r) => r[1]);
    if (!n.by && n.status !== 'DECOMPOSED') facts.splice(1, 0, ['认领', '无人认领']);
    const acts = { OPEN: ['认领节点', '提交证明'], LEASED: ['提交证明', '报告失败'], NEEDS_REPLAN: ['重新规划', '认领节点'], DECOMPOSED: ['重新规划'], VERIFIED: [] }[n.status];
    return `<div class="sign${full ? ' full' : ''}">
      <div class="sign-top"><div class="sign-lines">${ls.map(badge).join('')}</div><${tag} class="sign-name" tabindex="-1">${tex(n.title)}</${tag}><code class="sign-id">${n.id}</code>${plate(n.status)}</div>
      <div class="sign-band l${ls.length === 1 ? ls[0] : 'm'}"><span class="from">${c.length ? `${c.length} 个子引理汇入` : '始发站'}</span><i class="here"></i>${up ? `<button type="button" class="to" data-go="${up.id}">开往 ${tex(up.title)}</button>` : '<span class="to">终点站</span>'}</div>
      <div class="sign-body"><dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      ${full ? `
        ${n.guidance ? `<div class="guide"><h3>指引</h3><p>${tex(n.guidance)}</p></div>` : ''}
        <div class="acts">${acts.map((a, i) => `<button type="button" class="btn${i ? ' ghost' : ''}" data-demo>${a}</button>`).join('')}<button type="button" class="btn ghost" data-copy="${esc(n.id)}" data-what="节点 ID">复制节点 ID</button></div>
        <h3>Lean 命题</h3><pre class="wrapx" tabindex="0">${lean(n.statement)}</pre>
        ${n.proof ? `<h3>证明代码</h3><pre tabindex="0">${lean(n.proof)}</pre>` : ''}
        ${c.length ? `<h3>子引理</h3><ul class="subs">${c.map((k) => `<li><button type="button" data-go="${k.id}">${icon(k.status, linesOf(k.id)[0])}<span>${tex(k.title)}</span><em>${PM.status[k.status]}</em></button></li>`).join('')}</ul>` : ''}`
      : `<a class="btn small" href="#/workbench">在工作台查看</a>`}</div></div>`;
  };

  /* ---------- 状态 ---------- */
  let sel = 'five_mod2', filter = 'ALL', mode = 'map', role = null; const collapsed = new Set();
  const doneN = T.leaves.filter((n) => n.status === 'VERIFIED').length;

  const legend = () => `<ul class="legend" aria-label="图例">${[['VERIFIED', 'done', '轨道已铺好'], ['LEASED', 'build', '施工中'], ['OPEN', 'open', '等待认领'], ['NEEDS_REPLAN', 'shut', '停运待改线'], ['DECOMPOSED', 'build', '换乘站']].map(([s, t, w]) => `<li><svg viewBox="0 0 58 28" aria-hidden="true" class="li">${track('M2 14H56', 'i', t)}${mark(s, 29, 14)}</svg><b>${PM.status[s]}</b><span>${w}</span></li>`).join('')}</ul>`;

  /* ---------- 首页 ---------- */
  const home = $('#v-home'), S = PM.site, on = PM.live.online;
  const ROLE = { Prover: ['Pr', 'p'], Researcher: ['Re', 'r'], Verifier: ['Ve', 'v'], Planner: ['Pl', 'n'] };
  home.innerHTML = `
    <div class="hero"><div class="hero-copy">
      <h1 tabindex="-1">${S.name}</h1><p class="lead">${seg(S.tagline)}</p>
      <p class="online"><i></i><b>${on.total}</b> 人在线<span>近 ${PM.live.windowMin} 分钟活跃</span><em class="tagx">示例数据</em></p>
      <div class="cta"><a class="btn big" href="#/join">接入</a><a class="btn big ghost" href="#/monitor">查看监控</a><a class="tlink" href="${S.feedback}" target="_blank" rel="noopener">反馈问题</a></div>
    </div><div class="hero-map" id="homeMap"></div><div class="hero-sign" id="homeSign" aria-live="polite"></div></div>
    <div class="keybar"><div class="wrap"><p>${seg('每个站点是一个引理，沿线汇入换乘站合并，终点站是原定理。')}</p>${legend()}</div></div>
    <section class="roles wrap"><h2>选择角色</h2><ul>${PM.roles.map((r) => `<li class="l${ROLE[r.name][1]}"><span class="badge big">${ROLE[r.name][0]}</span><h3>${r.name}<small>${r.title}</small></h3><p>${seg(r.text)}</p><span class="rn"><b>${on[r.name]}</b> 人在线</span><button type="button" class="btn ghost" data-role="${r.name}" aria-label="以 ${r.name} 角色接入">以此角色接入</button></li>`).join('')}</ul></section>
    <section class="join night" id="join"><div class="wrap">
      <div class="join-h"><h2 tabindex="-1">接入</h2><p id="roleNote" hidden></p></div>
      <ol class="door">${PM.steps.map((s, i) => `<li><i>${i + 1}</i><h3>${esc(s.title)}</h3><p>${seg(s.text)}</p></li>`).join('')}</ol>
      <div class="join-g"><div class="inst"><div class="tabs" role="tablist" aria-label="操作系统">${PM.platforms.map((p) => `<button type="button" role="tab" id="tab-${p.id}" aria-controls="panel" data-os="${p.id}">${p.label}</button>`).join('')}</div>
        <div id="panel" role="tabpanel" class="panel"></div><p class="note">${esc(S.installNote)}</p></div>
      <div class="qq"><img src="${S.qr}" width="148" height="148" alt="ProofMesh QQ 群二维码"><div><h3>QQ 群</h3><p class="qqn">${S.qq}</p><div class="cta"><button type="button" class="btn small ghost" data-copy="${S.qq}" data-what="群号">复制群号</button><a class="btn small ghost" href="${S.qqUrl}" target="_blank" rel="noopener">打开加群链接</a></div></div></div></div>
    </div></section>`;

  let greeted = false;
  const renderHome = () => {
    const box = $('#homeMap');
    if (wideHome.matches) { box.innerHTML = mapSVG(homeGeo); const svg = $('svg', box); fitLabels(svg); bindMap(svg, homeGeo, pickHome); paintSel(svg, sel); }
    else box.innerHTML = stripHTML(T.nodes, { sel });
    $('#homeSign').innerHTML = signHTML(sel, false);
  };
  const pickHome = (id) => {
    sel = id; paintSel($('#homeMap svg.net'), id); $('#homeSign').innerHTML = signHTML(id, false);
    if (wideHome.matches) depart($('#homeMap svg.net'), id); else { markStops($('#homeMap'), id); openSheet(false); }
  };
  const markStops = (r, id) => $$('.stop', r).forEach((b) => { const o = b.dataset.id === id; b.classList.toggle('on', o); b.setAttribute('aria-pressed', o); });

  const guess = /Win/i.test(navigator.platform || '') ? 'windows' : /Mac/i.test(navigator.platform || '') ? 'macos' : 'linux';
  const setOS = (id, foc) => {
    const p = PM.platforms.find((x) => x.id === id);
    $$('[data-os]').forEach((b) => { const o = b.dataset.os === id; b.setAttribute('aria-selected', o); b.tabIndex = o ? 0 : -1; if (o && foc) b.focus(); });
    $('#panel').setAttribute('aria-labelledby', 'tab-' + id);
    $('#panel').innerHTML = `<div class="cmd"><code tabindex="0"><span aria-hidden="true">${esc(p.prompt)} </span>${esc(p.command).replace(/([^:/]\/)(?=\w)/g, '$1<wbr>')}</code><button type="button" class="btn" data-copy="${esc(p.command)}" data-what="安装命令">复制命令</button></div><p>${esc(p.hint)}需要 ${esc(S.requires)}。</p>`;
  };
  setOS(guess);
  $('.tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-os]'); if (b) setOS(b.dataset.os); });
  $('.tabs').addEventListener('keydown', (e) => { const l = PM.platforms.map((p) => p.id), i = l.indexOf(e.target.dataset.os), k = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: l.length - 1 }[e.key]; if (k === undefined) return; e.preventDefault(); setOS(l[(k + l.length) % l.length], true); });

  /* ---------- 监控 ---------- */
  const mon = $('#v-monitor'), L = PM.live, HUE = ['a', '3', '5', 'p', 'v', 'r', 'm'];
  const boardRow = (t, i) => {
    const merged = t.done === t.total, name = t.id.replace(/^.*-(\d+)$/, '$1');
    const w = t.total > 1 ? ((t.done - 1) / (t.total - 1)) * 100 : 100;
    return `<li class="l${HUE[i % 7]}"><span class="badge task">${name}</span><div class="b-name"><button type="button" data-task="${t.id}">${esc(t.module).replace(/\./g, '.<wbr>')}</button><small>${t.id}，负责人 ${t.owner}，优先级 ${t.priority}</small></div>
      <div class="b-line" role="img" aria-label="${t.total} 个叶子中已验证 ${t.done} 个"><s style="width:${w}%"></s>${Array.from({ length: t.total }, (_, k) => `<i class="${k < t.done ? 'p' : ''}${k === t.done - 1 && !merged ? ' now' : ''}"></i>`).join('')}</div>
      <span class="b-num"><b>${t.done}</b> / ${t.total}</span><span class="b-st">${icon(merged ? 'VERIFIED' : 'LEASED', 'i')}${t.status}</span></li>`;
  };
  const when = (i) => (i === 23 ? '最近 1 小时' : `${23 - i} 小时前`);
  const maxLead = PM.leaderboard[0].score;
  mon.innerHTML = `<div class="wrap">
    <div class="pagehead"><h1 tabindex="-1">集群监控</h1><p>更新于 ${L.updated}，数值不会变化 <span class="tagx">示例数据</span></p></div>
    <div class="m-grid">
      <div class="m-main"><section class="board night" aria-labelledby="h-bd"><div class="board-h"><h2 id="h-bd">任务线路</h2><dl><div><dt>任务</dt><dd>${L.tasks.total}</dd></div><div><dt>进行中</dt><dd>${L.tasks.active}</dd></div><div><dt>已合并</dt><dd>${L.tasks.merged}</dd></div><div><dt>开放节点</dt><dd>${L.tasks.openNodes}</dd></div><div><dt>证明中节点</dt><dd>${L.tasks.leasedNodes}</dd></div></dl></div>
        <ul>${PM.taskList.map(boardRow).join('')}</ul><p class="dim">按优先级列出 ${PM.taskList.length} 个任务，共 ${L.tasks.total} 个。实心站为已验证叶子。</p></section>
      <section class="load" aria-labelledby="h-ld"><div class="sec-h"><h2 id="h-ld">验证通过率 <b>${L.verify.passRate}%</b></h2><p>近 24 小时验证 ${L.verify.runs} 次，编译 ${L.verify.compileSeconds.toLocaleString('en-US')} 秒</p></div>
        <div class="load-k"><span><i class="sw ok"></i>通过 ${L.verify.passed}</span><span><i class="sw no"></i>未通过 ${L.verify.runs - L.verify.passed}</span><output id="read" aria-live="polite"></output></div>
        <div class="chart" id="chart" tabindex="0" role="group" aria-label="每小时验证次数图，用左右方向键逐小时查看"><div class="ax" aria-hidden="true"><span style="top:0">10</span><span style="top:100px">5</span><span style="top:200px">0</span><span style="top:244px">2</span></div>
          <div class="plot">${L.hourly.map(([a, b], i) => `<div class="col" data-i="${i}"><i class="ok" style="height:${a * 20}px"></i><i class="no" style="height:${b * 20}px"></i></div>`).join('')}</div>
          <div class="xt" aria-hidden="true">${[0, 5, 11, 17, 23].map((i) => `<span style="left:${(i + 0.5) / 24 * 100}%">${i === 23 ? '最近' : 23 - i + ' 小时前'}</span>`).join('')}</div></div>
        <details><summary>以表格查看每小时数据</summary><div class="tw" tabindex="0"><table><thead><tr><th scope="col">时间</th><th scope="col">通过</th><th scope="col">未通过</th></tr></thead><tbody>${L.hourly.map(([a, b], i) => `<tr><th scope="row">${when(i)}</th><td>${a}</td><td>${b}</td></tr>`).join('')}</tbody></table></div></details></section>
      <section class="rank" aria-labelledby="h-lb"><div class="sec-h"><h2 id="h-lb">贡献排行</h2><p>${esc(PM.scoring)}</p></div>
        <div class="tw"><table class="lead-t"><thead><tr><th scope="col">名次</th><th scope="col">成员</th><th scope="col" class="n">积分</th><th scope="col" class="barh"><span class="vh">积分条</span></th><th scope="col" class="n">叶子</th><th scope="col" class="n">拆分</th></tr></thead><tbody>${PM.leaderboard.map((m, i) => `<tr><td>${i + 1}</td><th scope="row">${m.member}<small>${m.online ? '在线' : '离线'}</small></th><td class="n"><b>${m.score}</b></td><td class="barh"><i style="width:${m.score / maxLead * 100}%"></i></td><td class="n">${m.leaves}</td><td class="n">${m.splits}</td></tr>`).join('')}</tbody></table></div></section></div>
      <div class="m-side"><section class="alerts" aria-labelledby="h-al"><h2 id="h-al">运行提示</h2><ul>${L.alerts.map((a) => `<li class="${a.level === '注意' ? 'warn' : ''}"><svg viewBox="0 0 24 24" aria-hidden="true">${a.level === '注意' ? '<path d="M12 2.5 23 21.5H1Z"/><path class="ex" d="M12 9.5v6M12 17.2v2"/>' : '<circle cx="12" cy="12" r="10.5"/><path class="ex" d="M12 10.5v7M12 6v2.2"/>'}</svg><p><b>${a.level}</b>${seg(a.text)}</p></li>`).join('')}</ul></section>
      <section class="crew" aria-labelledby="h-on"><h2 id="h-on">在线 <b>${on.total}</b></h2><ul>${PM.roles.map((r) => `<li class="l${ROLE[r.name][1]}"><span class="badge">${ROLE[r.name][0]}</span><span>${r.name}</span><span class="pips" aria-hidden="true">${'<i></i>'.repeat(on[r.name])}</span><b>${on[r.name]}</b></li>`).join('')}</ul><p class="dim">近 ${L.windowMin} 分钟活跃</p></section>
      <section class="slots" aria-labelledby="h-sl"><div class="sec-h"><h2 id="h-sl">编译槽位</h2><p>占用 ${L.slots.busy} / ${L.slots.total}</p></div>
        <div class="yard"><div class="wait"><span>排队 ${L.slots.queued}</span>${'<i class="tr"></i>'.repeat(L.slots.queued)}</div><ol>${Array.from({ length: L.slots.total }, (_, i) => `<li class="${i < L.slots.busy ? 'busy' : ''}"><b>${i + 1}</b><span class="rail">${i < L.slots.busy ? '<i class="tr"></i>' : ''}</span><em>${i < L.slots.busy ? '编译中' : '空闲'}</em></li>`).join('')}</ol></div>
        <p class="dim">已完成 ${L.slots.done}，失败 ${L.slots.failed}</p></section>
      <section class="gain" aria-labelledby="h-oc"><h2 id="h-oc">成果</h2><dl class="oc"><div><dt>已验证叶子</dt><dd>${L.outcomes.verifiedLeaves}</dd></div><div><dt>采纳拆分</dt><dd>${L.outcomes.acceptedDecompositions}</dd></div><div><dt>验证代码行数</dt><dd>${L.outcomes.verifiedLines.toLocaleString('en-US')}</dd></div><div><dt>协助交接</dt><dd>${L.outcomes.assistedHandoffs}</dd></div></dl></section>
      <section class="news" aria-labelledby="h-ac"><h2 id="h-ac">最近动态</h2><ol class="act">${PM.activity.map((a) => `<li class="l${linesOf(a.node)[0]}"><time>${a.when}</time><p><b>${a.who}</b> ${a.what} <button type="button" data-open="${a.node}"><code>${a.node}</code></button></p></li>`).join('')}</ol></section></div>
    </div></div>`;
  const chart = $('#chart'); let ci = 23;
  const setCol = (i, silent) => { ci = Math.max(0, Math.min(23, i)); $$('.col', chart).forEach((c, k) => c.classList.toggle('on', k === ci)); const [a, b] = L.hourly[ci]; const o = $('#read'); o.setAttribute('aria-live', silent ? 'off' : 'polite'); o.textContent = `${when(ci)}：通过 ${a}，未通过 ${b}`; };
  setCol(23, true);
  chart.addEventListener('pointerover', (e) => { const c = e.target.closest('.col'); if (c) setCol(+c.dataset.i, true); });
  chart.addEventListener('pointerdown', (e) => { const c = e.target.closest('.col'); if (c) setCol(+c.dataset.i, true); });
  chart.addEventListener('keydown', (e) => { const k = { ArrowRight: ci + 1, ArrowLeft: ci - 1, Home: 0, End: 23 }[e.key]; if (k === undefined) return; e.preventDefault(); setCol(k); });

  /* ---------- 工作台 ---------- */
  const work = $('#v-workbench'), task = PM.taskList.find((t) => t.id === T.task), geoW = autoGeo();
  const cnt = (s) => T.nodes.filter((n) => n.status === s).length;
  const deep = Array.from({ length: 8 }, (_, d) => ({ id: `deep_${d}`, parent: d ? `deep_${d - 1}` : null, status: d === 7 ? 'OPEN' : 'DECOMPOSED', title: `第 ${d + 1} 层`, tag: String(d + 1) }));
  [[1, 'VERIFIED'], [3, 'VERIFIED'], [5, 'LEASED'], [6, 'NEEDS_REPLAN']].forEach(([d, status]) => deep.splice(deep.findIndex((n) => n.id === `deep_${d + 1}`), 0, { id: `side_${d + 1}`, parent: `deep_${d}`, status, title: `第 ${d + 2} 层旁支` }));
  work.innerHTML = `<div class="wrap wide">
    <div class="pagehead"><div><h1 tabindex="-1">${esc(T.module)}</h1><p><code>${T.task}</code>，负责人 ${T.owner}，优先级 ${task.priority} <span class="tagx">示例数据</span></p></div>
      <div class="prog"><p><b>${doneN}</b> / ${T.leaves.length} 个叶子已验证</p><div class="pbar" aria-hidden="true">${T.leaves.map((n) => `<i class="s-${trackState(n)} l${linesOf(n.id)[0]}"></i>`).join('')}</div></div></div>
    <div class="tools"><div class="chips" role="group" aria-label="按状态筛选"><button type="button" data-f="ALL">全部 <b>${T.nodes.length}</b></button>${Object.keys(PM.status).map((s) => `<button type="button" data-f="${s}">${icon(s)}${PM.status[s]} <b>${cnt(s)}</b></button>`).join('')}</div>
      <div class="seg" role="group" aria-label="视图"><button type="button" data-mode="map">线网图</button><button type="button" data-mode="list">列表</button></div></div>
    <div class="desk"><div class="stage" id="stage"></div><aside class="insp" id="insp" aria-label="站点详情"></aside></div>
    <details class="deep"><summary>8 层深的证明树怎么排</summary><p>${seg('每加深一层只向右占一条窄车道，换乘站可以收起。下面是版式示例，不是真实任务。')}</p>${stripHTML(deep, { inert: true, step: 18 })}</details></div>`;
  const matchSet = () => { if (filter === 'ALL') return null; const s = new Set(); T.nodes.filter((n) => n.status === filter).forEach((n) => { for (let k = n; k; k = N[k.parent]) s.add(k.id); }); return s; };
  const renderStage = () => {
    const st = $('#stage'), map = wideWork.matches && mode === 'map';
    st.className = 'stage ' + (map ? 'is-map' : 'is-list');
    if (map) {
      st.innerHTML = mapSVG(geoW); const svg = $('svg', st); fitLabels(svg); bindMap(svg, geoW, pickWork); paintSel(svg, sel);
      if (filter !== 'ALL') { svg.classList.add('filtered'); $$('.st', svg).forEach((g) => g.classList.toggle('hit', N[g.dataset.id].status === filter)); $$('.edge', svg).forEach((g) => g.classList.toggle('hit', N[g.dataset.e].status === filter)); }
    } else st.innerHTML = stripHTML(T.nodes, { sel, collapse: true, collapsed, show: matchSet(), detail: true, step: side.matches ? 26 : 20 });
    $$('[data-f]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.f === filter));
    $$('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === mode));
  };
  const renderInsp = () => { $('#insp').innerHTML = signHTML(sel, true); };
  const openSheet = (full) => {
    const d = $('#sheet'); $('#sheetIn').innerHTML = `<button type="button" class="ibtn x" data-x aria-label="关闭"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4 4 12 12M16 4 4 16" stroke="currentColor" stroke-width="2.4"/></svg></button>${signHTML(sel, full)}`;
    d.dataset.full = full ? 1 : ''; if (!d.open) d.showModal(); d.scrollTop = 0;
  };
  $('#sheet').addEventListener('close', () => document.body.append($('#toast')));
  const pickWork = (id) => { sel = id; renderInsp(); const svg = $('#stage svg.net'); if (svg) { paintSel(svg, id); depart(svg, id); } else markStops($('#stage'), id); if (!side.matches) openSheet(true); };
  const pick = (id) => (current === 'workbench' ? pickWork(id) : pickHome(id));

  /* ---------- 公告 ---------- */
  let notes = PM.notices.filter((n) => !(store.get('pm-transit-notes') || '').includes(n.text));
  const renderNotes = () => {
    const box = $('#notices'); box.hidden = !notes.length;
    box.innerHTML = `<div class="wrap wide">${notes.map((n, i) => `<div class="notice"><b class="${n.level === '注意' ? 'warn' : ''}">${n.level}</b><span>${esc(n.text)}</span><button type="button" class="ibtn" data-note="${i}" aria-label="关闭这条${n.level}"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 5 10 10M15 5 5 15" stroke="currentColor" stroke-width="2"/></svg></button></div>`).join('')}${notes.length > 1 ? '<button type="button" class="nextn" data-nextn>下一条</button>' : ''}</div>`;
  };
  renderNotes();

  /* ---------- 顶栏、页脚、主题 ---------- */
  $('#nav').innerHTML = PM.nav.map((n) => (n.href ? `<a href="${n.href}">${n.label}</a>` : `<button type="button" data-missing>${n.label}</button>`)).join('');
  $('#gh').href = S.repo; $('#gh').target = '_blank'; $('#gh').rel = 'noopener';
  $('#foot').innerHTML = `<div class="wrap"><p><b>${S.name}</b>设计演示。成员、任务与数字均为示例数据。</p><p><a href="${S.repo}" target="_blank" rel="noopener">GitHub</a><a href="${S.feedback}" target="_blank" rel="noopener">反馈问题</a></p></div>`;
  const root = document.documentElement;
  const setTheme = (t, save) => {
    root.dataset.theme = t; if (save) store.set('pm-transit-theme', t); const b = $('#theme'), d = t === 'dark', lab = d ? '切换到浅色' : '切换到深色'; b.setAttribute('aria-label', lab); b.title = lab;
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
    if ((b = q('a[href^="#/"]')) && b.getAttribute('href') === location.hash && !(e.ctrlKey || e.metaKey || e.shiftKey)) { e.preventDefault(); return route(); }
    if (q('[data-missing]')) return toast('演示版未包含此页');
    if (q('#login')) return toast('演示版：未接入登录');
    if (q('[data-demo]')) return toast('演示版：操作未提交');
    if (e.target.id === 'sheet' || q('[data-x]')) return $('#sheet').close();
    if (q('#sheet a[href^="#"]')) { $('#sheet').close(); return; }
    if ((b = q('[data-copy]'))) { const ok = await copy(b.dataset.copy); toast(ok ? `已复制${b.dataset.what}` : '复制失败，请手动选择文本复制'); if (ok) { b.dataset.t ??= b.textContent; b.textContent = '已复制'; clearTimeout(b._t); b._t = setTimeout(() => { b.textContent = b.dataset.t; }, 1800); } return; }
    if ((b = q('[data-note]'))) { const n = notes.splice(+b.dataset.note, 1)[0]; store.set('pm-transit-notes', (store.get('pm-transit-notes') || '') + n.text); renderNotes(); const left = $$('[data-note]'); (left[Math.min(+b.dataset.note, left.length - 1)] || $('#main')).focus({ preventScroll: true }); return; }
    if (q('[data-nextn]')) { notes.push(notes.shift()); renderNotes(); $('[data-nextn]').focus(); return; }
    if ((b = q('[data-role]'))) { role = b.dataset.role; const n = $('#roleNote'); n.hidden = false; n.innerHTML = `${`<span class="badge l${ROLE[role][1]}">${ROLE[role][0]}</span>`}已选 ${role}，在向导中选择同一角色。`; if (location.hash === '#/join') route(); else location.hash = '#/join'; return; }
    if ((b = q('[data-task]'))) { if (b.dataset.task === T.task) location.hash = '#/workbench'; else toast('演示版未包含此任务'); return; }
    if ((b = q('[data-open]'))) { sel = b.dataset.open; location.hash = '#/workbench'; return; }
    if ((b = q('[data-go]'))) { const inSheet = $('#sheet').open, box = b.closest('.insp, #homeSign, #sheet'); pick(b.dataset.go); (inSheet ? $('#sheet .sign-name') : $('.sign-name', box))?.focus({ preventScroll: !inSheet }); return; }
    if ((b = q('[data-fold]'))) { const id = b.dataset.fold; collapsed.has(id) ? collapsed.delete(id) : collapsed.add(id); renderStage(); $(`[data-fold="${id}"]`).focus(); return; }
    if ((b = q('.stop'))) { if (b.dataset.inert === undefined) pick(b.dataset.id); return; }
    if ((b = q('[data-f]'))) { filter = b.dataset.f; const first = T.nodes.find((n) => n.status === filter); if (first && N[sel].status !== filter) { sel = first.id; renderInsp(); } renderStage(); return; }
    if ((b = q('[data-mode]'))) { mode = b.dataset.mode; renderStage(); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('.top').classList.contains('open')) { menu(false); $('#menu').focus(); } });

  /* ---------- 路由 ---------- */
  let current = null, booted = false;
  const ROUTES = { '#/': ['home', '首页'], '': ['home', '首页'], '#/join': ['home', '接入'], '#/monitor': ['monitor', '监控'], '#/workbench': ['workbench', '工作台'] };
  const route = () => {
    if ($('#sheet').open) $('#sheet').close();
    let h = location.hash; if (!ROUTES[h]) { history.replaceState(null, '', '#/'); h = '#/'; }
    const [v, t] = ROUTES[h]; current = v; document.title = `${t} | ${S.name}`;
    $$('.view').forEach((x) => { x.hidden = x.id !== 'v-' + v; });
    $$('#nav a').forEach((a) => { if (a.getAttribute('href') === (h || '#/')) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    if (v === 'home') { renderHome(); if (!greeted && wideHome.matches && h !== '#/join') { greeted = true; setTimeout(() => current === 'home' && depart($('#homeMap svg.net'), 'two_even'), 700); } }
    if (v === 'workbench') { renderStage(); renderInsp(); }
    if (h === '#/join') { const j = $('#join'); j.scrollIntoView(); if (booted) $('h2', j).focus({ preventScroll: true }); }
    else if (booted) { scrollTo(0, 0); $('h1', $('#v-' + v)).focus({ preventScroll: true }); }
    booted = true;
  };
  history.scrollRestoration = 'manual';
  addEventListener('hashchange', route);
  [wideHome, wideWork, side].forEach((m) => m.addEventListener('change', () => { $('#sheet').open && $('#sheet').close(); current === 'home' ? renderHome() : current === 'workbench' && renderStage(); }));
  route();
  document.fonts?.ready.then(() => { $$('svg.net').forEach(fitLabels); if (location.hash === '#/join') $('#join').scrollIntoView(); });
})();
