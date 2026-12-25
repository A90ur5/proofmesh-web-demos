(() => {
  'use strict';
  const PM = window.PM, L = PM.live, S = PM.site;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /* 指数字形 ⁵ 太小，统一换成 <sup> */
  const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  const tex = (s) => esc(s).replace(/[⁰¹²³⁴-⁹]+/g, (p) => `<sup>${[...p].map((c) => SUP.indexOf(c)).join('')}</sup>`);
  const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* 存储不可用时仅本次有效 */ } } };
  const mq = (q) => matchMedia(q);
  const calm = mq('(prefers-reduced-motion: reduce)'), wide = mq('(min-width: 900px)'), side = mq('(min-width: 860px)');
  const nf = (n) => n.toLocaleString('en-US');

  /* 中文按词换行，标点跟随前一个词 */
  const seg = (text) => {
    if (!window.Intl || !Intl.Segmenter) return tex(text);
    const out = [], words = new Intl.Segmenter('zh', { granularity: 'word' });
    for (const part of text.split(/([小子]?引理|[大原]?定理|n = 5k \+ 3|3⁵ − 3 = 240|30 = 6 × 5|Lean 4|\d+ 次|6 = 2 × 3)/)) {
      for (const w of /[理\d次]$/.test(part) && part.length < 12 ? [part] : [...words.segment(part)].map((s) => s.segment)) {
        if (/^[，。、；：？！）」”]/.test(w) && out.length) out[out.length - 1] += w; else out.push(w);
      }
    }
    return out.map((w) => (w.trim() ? `<span class="nw">${tex(w)}</span>` : ' ')).join('');
  };

  /* ---------- 提示与复制 ---------- */
  let toastTimer;
  const host = () => ($('#sheet').open ? $('#sheet') : document.body);
  const toast = (msg) => { const t = $('#toast'); host().append(t); t.textContent = ''; requestAnimationFrame(() => { t.textContent = msg; t.classList.add('on'); }); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 3200); };
  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* 改用旧接口 */ }
    const a = document.createElement('textarea'); a.value = text; a.style.cssText = 'position:fixed;top:0;opacity:0'; host().append(a); a.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch { ok = false; } a.remove(); return ok;
  };

  /* ---------- 树 ---------- */
  const mkTree = (nodes) => {
    const by = Object.fromEntries(nodes.map((n) => [n.id, n])), ch = (id) => nodes.filter((n) => n.parent === id);
    const tally = (id) => { const c = ch(id); if (!c.length) return [by[id].status === 'VERIFIED' ? 1 : 0, 1]; return c.map((k) => tally(k.id)).reduce((a, b) => [a[0] + b[0], a[1] + b[1]], [0, 0]); };
    const depth = (id) => { let d = 0; for (let n = by[id]; n.parent; n = by[n.parent]) d++; return d; };
    const height = (id) => { const c = ch(id); return c.length ? 1 + Math.max(...c.map((k) => height(k.id))) : 0; };
    /* 队伍颜色：6 一侧 a，5 一侧 b，总决赛与合并引理 n */
    const team = (id) => { for (let n = by[id]; n; n = by[n.parent]) { if (n.id === 'dvd_six' || n.team === 'a') return 'a'; if (n.id === 'dvd_five' || n.team === 'b') return 'b'; } return 'n'; };
    const lane = (n) => { if (ch(n.id).length) { const [v, t] = tally(n.id); return v === t ? 'done' : 'build'; } return { VERIFIED: 'done', LEASED: 'live', OPEN: 'open', NEEDS_REPLAN: 'cut', DECOMPOSED: 'build' }[n.status]; };
    return { nodes, by, ch, tally, depth, height, team, lane, root: nodes.find((n) => !n.parent).id };
  };
  const T = mkTree(PM.tree.nodes), N = T.by;
  const deepNodes = Array.from({ length: 8 }, (_, d) => ({ id: `deep_${d + 1}`, parent: d ? `deep_${d}` : null, status: d === 7 ? 'OPEN' : 'DECOMPOSED', title: `第 ${d + 1} 层`, num: d + 1, team: 'a' }));
  [[1, 'VERIFIED'], [2, 'VERIFIED'], [4, 'LEASED'], [5, 'VERIFIED'], [7, 'NEEDS_REPLAN']].forEach(([d, status]) => deepNodes.push({ id: `side_${d + 1}`, parent: `deep_${d}`, status, title: `第 ${d + 1} 层的另一支` }));
  const D = mkTree(deepNodes);

  const ICON = {
    VERIFIED: '<path d="m3 10.5 4.8 5L17 4.8" fill="none" stroke="currentColor" stroke-width="3.6"/>',
    LEASED: '<path d="M10 2.6a7.4 7.4 0 1 0 0 14.8 7.4 7.4 0 0 0 0-14.8Z" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M10 5.4V10h4" fill="none" stroke="currentColor" stroke-width="2.4"/>',
    OPEN: '<path d="M2.5 7V2.5H7M13 2.5h4.5V7M17.5 13v4.5H13M7 17.5H2.5V13" fill="none" stroke="currentColor" stroke-width="2.6"/>',
    NEEDS_REPLAN: '<path d="M2 2h7v10H2zM11 8h7v10h-7z" fill="currentColor"/>',
    DECOMPOSED: '<path d="M2 4h7v12H2M9 10h9" fill="none" stroke="currentColor" stroke-width="2.8"/>',
  };
  const ico = (st) => `<svg class="ico" viewBox="0 0 20 20" aria-hidden="true">${ICON[st]}</svg>`;
  const plate = (st) => `<span class="plate p-${st}">${ico(st)}${PM.status[st]}</span>`;
  const describe = (t, n) => {
    const [v, tt] = t.tally(n.id), hub = t.ch(n.id).length;
    return [n.title, PM.status[n.status], hub ? `已验证 ${v} / ${tt}` : '', n.status === 'VERIFIED' && n.by ? `证明者 ${n.by}` : n.status === 'LEASED' && n.by ? `认领者 ${n.by}，租约剩余 ${n.leaseMin} 分钟` : '', n.failures ? `失败 ${n.failures} 次` : ''].filter(Boolean).join('，');
  };

  /* ---------- 对阵位：叶子是名牌，合并处是按已验证比例上涨的大数字 ---------- */
  const gauge = (t, n, shut) => {
    const [v, tt] = t.tally(n.id), num = n.num || (n.title.match(/^\d+/) || ['?'])[0], rest = n.num ? '' : n.title.replace(/^\d+\s*/, '');
    const face = `<b class="num">${num}</b><span class="hl">${rest ? `<span class="rest">${tex(rest)}</span>` : ''}<span class="hv">${ico('DECOMPOSED')}<em>${v}/${tt}</em></span>${shut ? `<em class="hs">内含 ${t.height(n.id)} 层</em>` : ''}</span>`;
    const layer = (cls, p) => `<span class="fill ${cls}" style="--p:${p}" aria-hidden="true"><span class="face">${face}</span></span>`;
    let fills;
    if (n.id === PM.tree.root) { const f = (id) => { const [a, b] = t.tally(id); return a / b; }; fills = layer('fa t-a', f('dvd_six')) + layer('fb t-b', f('dvd_five')); } else fills = layer(`t-${t.team(n.id)}`, v / tt);
    return `<span class="face base">${face}</span>${fills}`;
  };
  const seat = (t, n, o = {}) => {
    const hub = t.ch(n.id).length > 0, tm = t.team(n.id), root = n.id === t.root;
    const label = `class="slot ${hub ? 'hub' : 'leaf'} t-${tm} s-${n.status}${root ? ' final' : ''}" data-id="${n.id}" aria-pressed="false" tabindex="-1" aria-label="${esc(describe(t, n))}"`;
    const sub = { LEASED: n.leaseMin ? `<b>${n.leaseMin}</b> 分钟` : '', NEEDS_REPLAN: n.failures ? `失败 <span><b>${n.failures}</b> 次</span>` : '' }[n.status] || '';
    const who = n.by ? `<span class="who">${esc(n.by)}</span>` : n.status === 'OPEN' ? (o.take ? '' : '<span class="who zh">开放</span>') : n.status === 'NEEDS_REPLAN' ? '<span class="who zh">待重规划</span>' : '';
    const body = hub ? gauge(t, n, o.shut) : `<span class="bg"></span><span class="tt${n.title.length > 12 ? ' long' : ''}">${n.title.length > 12 ? seg(n.title) : tex(n.title)}</span>${o.id ? `<code class="nid">${n.id}</code>` : ''}${who}${sub ? `<span class="sub">${sub}</span>` : ''}<span class="cap">${ico(n.status)}<i>${PM.status[n.status]}</i></span>`;
    return `<div class="n${o.cls ? ' ' + o.cls : ''}" data-n="${n.id}"${o.style ? ` style="${o.style}"` : ''}><button type="button" ${label}>${body}</button>${o.take && n.status === 'OPEN' ? `<a class="take" href="#/join" aria-label="接入，认领 ${esc(n.title)}">接入</a>` : ''}${o.zoom ? `<button type="button" class="zoom" data-zoom="${n.id}" aria-label="只看“${esc(n.title)}”这一支" title="只看这一支"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M11 2h7v7M9 18H2v-7M18 2l-7 7M2 18l7-7" fill="none" stroke="currentColor" stroke-width="2.4"/></svg></button>` : ''}</div>`;
  };

  /* 晋级线：量出每个位置再画。gold 只走到已验证的地方 */
  const RANK = ['done', 'live', 'build', 'open', 'cut'];
  const best = (a) => RANK[Math.min(...a.map((s) => RANK.indexOf(s)))];
  const drawLines = (box, t, thick) => {
    $$('.lines', box).forEach((x) => x.remove());
    const R = {}; $$('.n', box).forEach((el) => { const x = el.offsetLeft, y = el.offsetTop, w = el.offsetWidth, h = el.offsetHeight; R[el.dataset.n] = { x, y, w, h, r: x + w, b: y + h, cy: y + h / 2 }; });
    const out = [], H = thick / 2;
    const h = (x1, x2, y, st, k) => out.push([Math.min(x1, x2), y - H, Math.abs(x2 - x1), thick, st, 'h', x2 > x1 ? 'left' : 'right', k]);
    const v = (x, y1, y2, st, k) => out.push([x - H, Math.min(y1, y2), thick, Math.abs(y2 - y1), st, 'v', y2 > y1 ? 'top' : 'bottom', k]);
    /* 中断的一支：线走到半路就停住 */
    const stop = (x1, x2, y, k) => { h(x1, x2, y, 'cut', k); v(x2, y - 11, y + 11, 'cut', k); };
    t.nodes.filter((p) => R[p.id]).forEach((p) => {
      const P = R[p.id], cs = t.ch(p.id).filter((c) => R[c.id]).map((c) => ({ ...R[c.id], st: t.lane(c) })), k = t.height(p.id);
      const beside = cs.filter((c) => c.r <= P.x || c.x >= P.r), below = cs.filter((c) => !beside.includes(c));
      const pad = Math.min(10, P.h / 4), inY = (y) => y >= P.y + pad - 12 && y <= P.b - pad + 12 && y > P.y + 5 && y < P.b - 5;
      [beside.filter((c) => c.r <= P.x), beside.filter((c) => c.x >= P.r)].forEach((g, right) => {
        const edge = right ? P.r : P.x, from = (c) => (right ? c.x : c.r);
        const broken = g.filter((c) => c.st === 'cut'); g = g.filter((c) => c.st !== 'cut');
        broken.forEach((c) => stop(from(c), from(c) + (edge - from(c)) * 0.5, c.cy, k));
        g.filter((c) => inY(c.cy)).forEach((c) => h(from(c), edge, c.cy, c.st, k));
        const up = g.filter((c) => !inY(c.cy) && c.cy < P.cy).sort((a, b) => a.cy - b.cy), dn = g.filter((c) => !inY(c.cy) && c.cy > P.cy).sort((a, b) => b.cy - a.cy);
        [up, dn].forEach((q, d) => q.forEach((c, i) => {
          const a = from(c), bx = a + (edge - a) * (1 - (i + 1) / (q.length + 1)), e = d ? P.b - pad - i * 14 : P.y + pad + i * 14, s = Math.sign(edge - a) * H;
          h(a, bx + s, c.cy, c.st, k); v(bx, c.cy, e, c.st, k); h(bx - s, edge, e, c.st, k);
        }));
      });
      const rail = below.filter((c) => c.x > P.x + 8 && c.x < P.x + 40).sort((a, b) => a.cy - b.cy), drop = below.filter((c) => !rail.includes(c));
      drop.forEach((c) => { const x = (Math.max(c.x, P.x) + Math.min(c.r, P.r)) / 2; c.y >= P.b ? v(x, c.y, P.b, c.st, k) : v(x, c.b, P.y, c.st, k); });
      let y0 = P.b;
      rail.forEach((c, i) => { const x = c.x - 13; if (c.st === 'cut') { stop(c.x, x + 3, c.cy, k); if (i === rail.length - 1) return; } v(x, c.cy + H, y0, best(rail.slice(i).map((q) => q.st)), k); if (c.st !== 'cut') h(c.x, x - H, c.cy, c.st, k); y0 = c.cy + H; });
    });
    const html = out.sort((a, b) => RANK.indexOf(b[4]) - RANK.indexOf(a[4])).map(([x, y, w, hh, st, d, o, k]) => `<i class="ln ${d} l-${st}" style="left:${x.toFixed(1)}px;top:${y.toFixed(1)}px;width:${w.toFixed(1)}px;height:${hh.toFixed(1)}px;transform-origin:${o};--r:${k}"></i>`).join('');
    const under = html.replace(/<i class="ln (\w) l-(\w+)"[^>]*><\/i>/g, (m, d, st) => (st === 'done' ? m.replace('class="ln ', 'class="ln u ') : ''));
    box.insertAdjacentHTML('afterbegin', `<div class="lines" aria-hidden="true">${under}${html}</div>`);
  };

  const mark = (box, id) => { const all = $$('.slot', box); const has = all.some((b) => b.dataset.id === id); all.forEach((b, i) => { const on = b.dataset.id === id; b.classList.toggle('on', on); b.setAttribute('aria-pressed', on); b.tabIndex = on || (!has && !i) ? 0 : -1; }); };
  const arrows = (box) => box.addEventListener('keydown', (e) => {
    const b = e.target.closest('.slot'), v = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key]; if (!b || !v) return; e.preventDefault();
    const c = (el) => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, a = c(b); let hit = null, bd = Infinity;
    $$('.slot', box).forEach((o) => { if (o === b) return; const p = c(o), dx = p[0] - a[0], dy = p[1] - a[1], along = dx * v[0] + dy * v[1], off = Math.abs(dx * v[1]) + Math.abs(dy * v[0]); if (along < 6) return; const s = along + off * 2; if (s < bd) { bd = s; hit = o; } });
    if (hit) { $$('.slot', box).forEach((o) => { o.tabIndex = o === hit ? 0 : -1; }); hit.focus(); }
  });

  /* ---------- 历史位置：每条历史记录一个编号，返回时回到离开时的滚动位置 ---------- */
  const spots = {}; let key = (history.state && history.state.k) || Date.now(), back = false, showSel = false;
  history.replaceState({ k: key }, '');
  const track = () => {
    const k = history.state && history.state.k; if (k === key) return;
    spots[key] = scrollY; back = !!k; key = k || Date.now();
    if (!k) history.replaceState({ k: key }, '');
  };

  /* ---------- 状态 ---------- */
  let sel = 'five_mod2', filter = 'ALL', mode = side.matches ? 'map' : 'list', focusId = T.root, role = 'Prover', deepFocus = D.root, current = null;
  const folded = new Set(), deepFolded = new Set();
  const crossbar = (s) => `<svg class="ico" viewBox="0 0 20 20" aria-hidden="true">${s}</svg>`;
  const X = crossbar('<path d="m4 4 12 12M16 4 4 16" stroke="currentColor" stroke-width="2.4"/>');

  /* 角色徽记：用对阵图的语汇画，不做假队标 */
  const EMB = {
    Prover: '<path class="e1" d="M0 0h200v64H0z"/><path class="e0" d="M0 80h200v64H0z"/><path class="e2" d="M0 160h136v64H0z"/><path class="e3" d="m146 192 16 18 28-36" fill="none"/>',
    Researcher: '<path class="e0" d="M0 0h64v64H0zM136 160h64v64h-64z"/><path class="e2" d="M68 80h64v64H68z"/><path class="e1" d="M136 0h64v64h-64z"/><path class="e4" d="M64 32h36v48M100 144v48h36M132 112h36V64" fill="none"/>',
    Verifier: '<path class="e2" d="M0 0h92v104H0z"/><path class="e0" d="M108 0h92v104h-92zM0 120h92v104H0z"/><path class="e1" d="M108 120h92v104h-92z"/><path class="e3" d="m126 172 20 22 38-48" fill="none"/>',
    Planner: '<path class="e1" d="M120 56h80v112h-80z"/><path class="e2" d="M0 0h72v64H0z"/><path class="e0" d="M0 80h72v64H0zM0 160h72v64H0z"/><path class="e4" d="M72 32h24v50h24M72 112h48M72 192h24v-50h24" fill="none"/>',
  };
  const emblem = (r) => `<svg class="emb" viewBox="0 0 200 224" preserveAspectRatio="xMinYMin meet" aria-hidden="true">${EMB[r]}</svg>`;

  /* ---------- 首页 ---------- */
  const home = $('#v-home'), on = L.online;
  const cnt = (s) => T.nodes.filter((n) => n.status === s).length;
  home.innerHTML = `
    <div class="hero">
      <div class="arena" id="arena">
        <div class="title"><h1 tabindex="-1">${S.name}</h1><p class="lead">${seg(S.tagline)}</p>
          <div class="cta"><a class="btn pri" href="#/join">接入</a><a class="btn" href="#/monitor">查看监控</a><a class="btn bare" href="${S.feedback}" target="_blank" rel="noopener">反馈问题</a></div></div>
        <div class="bug"><b>${on.total}</b><p><span>人在线</span><small>近 ${L.windowMin} 分钟活跃</small><em class="tag">示例数据</em></p></div>
        ${T.nodes.map((n) => seat(T, n, { take: true, cls: n.parent === 'dvd_five' ? 'rev' : '' })).join('')}
        <ul class="key" aria-label="图例">${['VERIFIED', 'LEASED', 'OPEN', 'NEEDS_REPLAN', 'DECOMPOSED'].map((s) => `<li>${plate(s)}<b>${cnt(s)}</b></li>`).join('')}</ul>
        <div class="sweep" aria-hidden="true"><i></i><i></i></div>
      </div>
      <div class="lower" id="lower" aria-live="polite"></div>
    </div>
    <section class="roles"><div class="in"><h2>选择角色</h2></div>
      <div class="pick" role="radiogroup" aria-label="选择角色">${PM.roles.map((r) => `<div class="rp" data-rp="${r.name}"><button type="button" role="radio" data-role="${r.name}" aria-checked="false">${emblem(r.name)}<span class="r-n">${r.name}</span><span class="r-t">${esc(r.title)}</span><span class="r-x">${seg(r.text)}</span><span class="r-o"><b>${on[r.name]}</b> 人在线</span></button><a class="btn pri" href="#/join">以 ${r.name} 接入</a></div>`).join('')}</div></section>
    <section class="join" id="join"><div class="in">
      <div class="j-h"><h2 tabindex="-1">接入</h2><p id="chosen" aria-live="polite"></p></div>
      <div class="j-g"><ol class="prep">${PM.steps.map((s, i) => `<li><b class="big">${i + 1}</b><div><h3>${esc(s.title)}</h3><p>${seg(s.text)}</p>${i === 0 ? `<div class="tabs" role="tablist" aria-label="操作系统">${PM.platforms.map((p) => `<button type="button" role="tab" id="tab-${p.id}" aria-controls="panel" data-os="${p.id}">${p.label}</button>`).join('')}</div><div id="panel" role="tabpanel"></div><p class="note">${seg(S.installNote)}</p>` : i === 2 ? '<p><a class="btn" href="#/workbench">打开工作台</a></p>' : ''}</div></li>`).join('')}</ol>
      <aside class="qq"><h3>QQ 群</h3><img src="${S.qr}" width="200" height="200" alt="ProofMesh QQ 群二维码"><p class="qqn">${S.qq}</p><div class="cta"><button type="button" class="btn" data-copy="${S.qq}" data-what="群号">复制群号</button><a class="btn" href="${S.qqUrl}" target="_blank" rel="noopener">打开加群链接</a></div></aside></div>
    </div></section>`;
  const arena = $('#arena'); arrows(arena);

  const facts = (n) => {
    const c = T.ch(n.id), [v, t] = T.tally(n.id);
    return [c.length && ['已验证', `${v} / ${t}`], n.status === 'VERIFIED' && ['证明者', n.by, 'f-who'], n.status === 'LEASED' && ['认领者', n.by, 'f-who'], n.leaseMin && ['租约剩余', `${n.leaseMin} 分钟`], n.failures && ['失败', `${n.failures} 次`], ['档位', `${n.tier} 档`], ['层级', `第 ${T.depth(n.id) + 1} 层`]].filter(Boolean);
  };
  const renderLower = () => {
    const n = N[sel];
    $('#lower').innerHTML = `<div class="lt t-${T.team(sel)}"><div class="lt-a">${n.by ? `<b class="who">${esc(n.by)}</b>` : `<b class="who">${T.ch(sel).length ? (n.title.match(/^\d+/) || [''])[0] : ico(n.status)}</b>`}</div><div class="lt-b"><p class="lt-t"><span>${tex(n.title)}</span></p><p class="lt-s">${plate(n.status)}<code>${n.id}</code></p></div><dl>${facts(n).map(([k, v, c]) => `<div${c ? ` class="${c}"` : ''}><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl><a class="btn" href="#/workbench" data-open="${n.id}" aria-label="在工作台查看“${esc(n.title)}”"><span class="go-t">在工作台查看</span><svg class="go-i" viewBox="0 0 20 20" aria-hidden="true"><path d="M2 10h14M10 3.5 16.5 10 10 16.5" fill="none" stroke="currentColor" stroke-width="3"/></svg></a></div>`;
  };
  const pickHome = (id) => { sel = id; mark(arena, id); renderLower(); };
  const layHome = () => { if (current === 'home') drawLines(arena, T, wide.matches ? 8 : 6); };
  let greeted = false;
  const intro = () => {
    greeted = true; if (calm.matches) return;
    $$('.leaf', arena).forEach((b, i) => b.parentNode.style.setProperty('--i', i)); $$('.hub', arena).forEach((b) => b.parentNode.style.setProperty('--r', T.height(b.dataset.id)));
    arena.parentNode.classList.add('play'); setTimeout(() => arena.parentNode.classList.remove('play'), 2100);
  };
  const setRole = (r, foc) => {
    role = r; $$('.rp').forEach((p) => { const o = p.dataset.rp === r, b = $('[data-role]', p); p.classList.toggle('on', o); b.setAttribute('aria-checked', o); b.tabIndex = o ? 0 : -1; if (o && foc) b.focus(); });
    const x = PM.roles.find((k) => k.name === r);
    $('#chosen').innerHTML = `<span>已选角色</span><b>${r}</b><span>${esc(x.title)}</span>`;
  };
  setRole(role);
  $('.pick').addEventListener('keydown', (e) => { const l = PM.roles.map((r) => r.name), i = l.indexOf(e.target.dataset.role), k = { ArrowRight: i + 1, ArrowDown: i + 1, ArrowLeft: i - 1, ArrowUp: i - 1 }[e.key]; if (i < 0 || k === undefined) return; e.preventDefault(); setRole(l[(k + l.length) % l.length], true); });

  const guess = /Win/i.test(navigator.platform || '') ? 'windows' : /Mac/i.test(navigator.platform || '') ? 'macos' : 'linux';
  const setOS = (id, foc) => {
    const p = PM.platforms.find((x) => x.id === id);
    $$('[data-os]').forEach((b) => { const o = b.dataset.os === id; b.setAttribute('aria-selected', o); b.tabIndex = o ? 0 : -1; if (o && foc) b.focus(); });
    $('#panel').setAttribute('aria-labelledby', 'tab-' + id);
    $('#panel').innerHTML = `<div class="cmd"><code tabindex="0"><span aria-hidden="true">${esc(p.prompt)} </span>${esc(p.command).replace(/([^:/]\/)(?=\w)/g, '$1<wbr>')}</code><button type="button" class="btn pri" data-copy="${esc(p.command)}" data-what="安装命令">复制命令</button></div><p>${esc(p.hint)}需要 ${esc(S.requires)}。</p>`;
  };
  setOS(guess);
  $('.tabs').addEventListener('keydown', (e) => { const l = PM.platforms.map((p) => p.id), i = l.indexOf(e.target.dataset.os), k = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: l.length - 1 }[e.key]; if (k === undefined) return; e.preventDefault(); setOS(l[(k + l.length) % l.length], true); });

  /* ---------- 监控 ---------- */
  const mon = $('#v-monitor'), when = (i) => (i === 23 ? '最近 1 小时' : `${23 - i} 小时前`), MAX = 12;
  const cells = (n, c) => Array.from({ length: n }, (_, i) => `<i class="${i < c ? 'p' : ''}"></i>`).join('');
  const podium = PM.leaderboard.slice(0, 3), bench = PM.leaderboard.slice(3), top = PM.leaderboard[0].score;
  const link = (t) => t.split('five_mod4').map(seg).join('<button type="button" data-open="five_mod4">five_mod4</button>');
  mon.innerHTML = `
    <div class="in m-head"><h1 tabindex="-1">监控</h1><p>更新于 ${L.updated}，数值不会变化 <em class="tag">示例数据</em></p></div>
    <section class="alert" aria-label="需要处理">${L.alerts.map((a, i) => `<div class="al al-${i} t-${i ? 'n' : T.team('five_mod4')}"><p class="al-l">${crossbar(i ? '<path d="M2 2h16v16H2z" fill="none" stroke="currentColor" stroke-width="2.4"/><path d="M10 9v6M10 5v2.4" stroke="currentColor" stroke-width="2.6"/>' : '<path d="M10 1.5 19 18.5H1Z" fill="currentColor"/><path d="M10 7v5.4M10 14v2.4" stroke="var(--t)" stroke-width="2.2"/>')}${esc(a.level)}</p><p class="al-t">${link(a.text)}</p></div>`).join('')}</section>
    <div class="in">
      <div class="score">
        <section class="online" aria-labelledby="h-on"><b>${on.total}</b><h2 id="h-on">人在线</h2><p>近 ${L.windowMin} 分钟活跃</p></section>
        <ul class="byrole" aria-label="各角色在线人数">${PM.roles.map((r) => r.name).sort((a, b) => on[b] - on[a]).map((r) => `<li><span>${r}</span><span class="pip" aria-hidden="true">${cells(on.Prover, on[r])}</span><b>${on[r]}</b></li>`).join('')}</ul>
        <section class="tk" aria-labelledby="h-tk"><h2 id="h-tk">任务</h2><dl><div class="lead1"><dd>${L.tasks.total}</dd><dt>全部任务</dt></div><div><dd>${L.tasks.active}</dd><dt>进行中</dt></div><div><dd>${L.tasks.merged}</dd><dt>已合并</dt></div><div><dd>${L.tasks.openNodes}</dd><dt>开放节点</dt></div><div><dd>${L.tasks.leasedNodes}</dd><dt>证明中节点</dt></div></dl></section>
      </div>
      <section class="outc" aria-labelledby="h-oc"><h2 id="h-oc">成果</h2><dl><div class="won"><dd>${L.outcomes.verifiedLeaves}</dd><dt>已验证叶子</dt></div><div><dd>${L.outcomes.acceptedDecompositions}</dd><dt>采纳拆分</dt></div><div><dd>${nf(L.outcomes.verifiedLines)}</dd><dt>验证代码行数</dt></div><div><dd>${L.outcomes.assistedHandoffs}</dd><dt>协助交接</dt></div></dl></section>
      <div class="two">
        <section class="rate" aria-labelledby="h-rt"><div class="sh"><h2 id="h-rt">验证通过率</h2><p>近 24 小时验证 ${L.verify.runs} 次，编译 ${nf(L.verify.compileSeconds)} 秒</p></div>
          <div class="rate-n"><b class="huge">${L.verify.passRate}%</b><ul class="lg"><li><i class="sw ok"></i>通过 <b>${L.verify.passed}</b></li><li><i class="sw no"></i>未通过 <b>${L.verify.runs - L.verify.passed}</b></li></ul><output id="read" aria-live="polite"></output></div>
          <div class="chart" id="chart" tabindex="0" role="group" aria-label="每小时验证次数柱状图，用左右方向键逐小时查看"><div class="ax" aria-hidden="true">${[12, 8, 4, 0].map((v) => `<span style="bottom:${v / MAX * 100}%">${v}</span>`).join('')}</div>
            <div class="plot">${L.hourly.map(([a, b], i) => `<div class="col" data-i="${i}">${b ? `<em>${b}</em><i class="no" style="height:${b / MAX * 100}%"></i>` : ''}${a ? `<i class="ok" style="height:${a / MAX * 100}%"></i>` : ''}</div>`).join('')}</div>
            <div class="xt" aria-hidden="true">${[2, 5, 8, 11, 14, 17, 20, 23].map((i, k) => `<span class="${k % 2 ? '' : 'mid'}" style="left:${(i + 0.5) / 24 * 100}%">${i === 23 ? '最近' : 23 - i + '<u> 小时</u>前'}</span>`).join('')}</div></div>
          <details><summary>以表格查看每小时数据</summary><div class="tw" tabindex="0" role="region" aria-label="每小时数据表"><table><thead><tr><th scope="col">时间</th><th scope="col">通过</th><th scope="col">未通过</th></tr></thead><tbody>${L.hourly.map(([a, b], i) => `<tr><th scope="row">${when(i)}</th><td>${a}</td><td>${b}</td></tr>`).join('')}</tbody></table></div></details></section>
        <section class="slots" aria-labelledby="h-sl"><div class="sh"><h2 id="h-sl">编译槽位</h2><p>占用 ${L.slots.busy} / ${L.slots.total}</p></div>
          <ol>${Array.from({ length: L.slots.total }, (_, i) => `<li class="${i < L.slots.busy ? 'busy' : ''}"><b>${i + 1}</b><span>${ico(i < L.slots.busy ? 'LEASED' : 'OPEN')}${i < L.slots.busy ? '编译中' : '空闲'}</span></li>`).join('')}</ol>
          <dl><div><dt>排队</dt><dd>${L.slots.queued}</dd></div><div><dt>已完成</dt><dd>${L.slots.done}</dd></div><div><dt>失败</dt><dd>${L.slots.failed}</dd></div></dl></section>
      </div>
      <section class="match" aria-labelledby="h-mt"><div class="sh"><h2 id="h-mt">任务进度</h2><p>按优先级列出 ${PM.taskList.length} 个，共 ${L.tasks.total} 个。每格一个叶子。</p></div>
        <ul>${PM.taskList.map((t) => { const m = t.done === t.total; return `<li class="${m ? 'merged' : ''}"><div class="mt-p"><b>${t.priority}</b><small>优先级</small></div><div class="mt-n"><button type="button" data-task="${t.id}">${esc(t.module).replace(/\./g, '.<wbr>')}</button><small><code>${t.id}</code> 负责人 ${t.owner}</small></div><div class="segs" aria-hidden="true">${cells(t.total, t.done)}</div><p class="mt-s"><b>${t.done}</b> / ${t.total}</p><p class="mt-t">${ico(m ? 'VERIFIED' : 'LEASED')}${t.status}</p></li>`; }).join('')}</ul></section>
      <div class="two">
        <section class="rank" aria-labelledby="h-lb"><div class="sh"><h2 id="h-lb">贡献排行</h2><p>${esc(PM.scoring)}</p></div>
          <ol class="pod">${podium.map((m, i) => `<li class="pd${i + 1}"><span class="pd-r">${i + 1}</span><div class="pd-b"><b class="who">${m.member}</b><span class="st ${m.online ? 'up' : ''}">${m.online ? '在线' : '离线'}</span><dl><div class="pt"><dd>${m.score}</dd><dt>积分</dt></div><div><dd>${m.leaves}</dd><dt>叶子</dt></div><div><dd>${m.splits}</dd><dt>拆分</dt></div></dl></div></li>`).join('')}</ol>
          <table class="lb"><caption class="vh">第 4 至 ${PM.leaderboard.length} 名</caption><thead><tr><th scope="col">名次</th><th scope="col">成员</th><th scope="col"><span class="vh">状态</span></th><th scope="col" class="n">积分</th><th scope="col" class="n">叶子</th><th scope="col" class="n">拆分</th></tr></thead><tbody>${bench.map((m, i) => `<tr><td class="rk">${i + 4}</td><th scope="row"><span class="who">${m.member}</span></th><td><span class="st ${m.online ? 'up' : ''}">${m.online ? '在线' : '离线'}</span></td><td class="n sc">${m.score}</td><td class="n">${m.leaves}</td><td class="n">${m.splits}</td></tr>`).join('')}</tbody></table></section>
        <section class="feed" aria-labelledby="h-ac"><div class="sh"><h2 id="h-ac">最近动态</h2></div><ol>${PM.activity.map((a) => `<li class="${a.what === '验证通过' ? 'ok' : a.what === '认领' ? 'take-on' : ''} t-${T.team(a.node)}"><b class="who">${a.who}</b><div class="fd"><time>${a.when}</time><p>${a.what}<button type="button" data-open="${a.node}">${a.node}</button></p></div><span class="fc">${ico(a.what === '验证通过' ? 'VERIFIED' : a.what === '认领' ? 'LEASED' : 'DECOMPOSED')}</span></li>`).join('')}</ol></section>
      </div>
    </div>`;
  const chart = $('#chart'); let ci = 23;
  const setCol = (i, quiet) => { ci = Math.max(0, Math.min(23, i)); $$('.col', chart).forEach((c, k) => c.classList.toggle('on', k === ci)); const [a, b] = L.hourly[ci], o = $('#read'); o.setAttribute('aria-live', quiet ? 'off' : 'polite'); o.innerHTML = `${when(ci)}<span>通过 <b>${a}</b></span><span>未通过 <b>${b}</b></span>`; };
  setCol(23, true);
  ['pointerover', 'pointerdown'].forEach((ev) => chart.addEventListener(ev, (e) => { const c = e.target.closest('.col'); if (c) setCol(+c.dataset.i, true); }));
  chart.addEventListener('keydown', (e) => { const k = { ArrowRight: ci + 1, ArrowLeft: ci - 1, Home: 0, End: 23 }[e.key]; if (k === undefined) return; e.preventDefault(); setCol(k); });

  /* ---------- 工作台 ---------- */
  const work = $('#v-workbench'), task = PM.taskList.find((t) => t.id === PM.tree.task), [doneN, allN] = T.tally(T.root);
  work.innerHTML = `
    <div class="in w-head"><div><h1 tabindex="-1">${esc(PM.tree.module)}</h1><p><code>${PM.tree.task}</code><span>负责人 ${PM.tree.owner}</span><span>优先级 ${task.priority}</span><em class="tag">示例数据</em></p></div>
      <div class="w-prog"><p><b>${doneN}</b> / ${allN}</p><div><span>叶子已验证</span><span class="segs" aria-hidden="true">${cells(allN, doneN)}</span></div></div></div>
    <div class="in tools"><div class="chips" role="group" aria-label="按状态筛选"><button type="button" data-f="ALL">全部 <b>${T.nodes.length}</b></button>${['OPEN', 'LEASED', 'NEEDS_REPLAN', 'VERIFIED', 'DECOMPOSED'].map((s) => `<button type="button" data-f="${s}">${ico(s)}${PM.status[s]} <b>${cnt(s)}</b></button>`).join('')}</div>
      <div class="sw2" role="group" aria-label="视图"><button type="button" data-mode="map">对阵图</button><button type="button" data-mode="list">列表</button></div></div>
    <div class="in desk"><div class="stage" id="stage"></div><aside class="insp" id="insp" aria-label="节点详情"></aside></div>
    <div class="in"><details class="deep" id="deep"><summary>更深的证明树怎么看</summary><p>${seg('对阵图一次最多显示四层，更深的分支收成一个数字块，放大后继续往里看，上方路径随时可以退回。列表逐层缩进，分支可以收起。下面是 8 层的版式示例，不是真实任务。')}</p><div id="deepMap"></div><div id="deepList"></div></details></div>`;

  const crumbs = (t, id, scope) => { const p = []; for (let n = t.by[id]; n; n = t.by[n.parent]) p.unshift(n); return `<nav class="crumb" aria-label="分支路径">${p.map((n, i) => (i === p.length - 1 ? `<b aria-current="true"><span>${tex(n.title)}</span></b>` : `<button type="button" data-crumb="${n.id}" data-scope="${scope}"><span>${tex(n.title)}</span></button>`)).join('')}${p.length === 1 ? '' : `<button type="button" class="full" data-crumb="${t.root}" data-scope="${scope}">看全图</button>`}</nav>`; };
  /* 通用对阵图：任意树可用。宽度决定一次看几层，超出的分支收成数字块 */
  const layMap = (box, t, focus, o) => {
    const W = box.clientWidth; if (!W) return;
    const win = Math.min(W < 600 ? 1 : W < 840 ? 2 : 3, t.height(focus)), gap = W < 560 ? 26 : 32, pos = {}, rowIds = [];
    const walk = (id, d) => { const c = t.ch(id); pos[id] = { d, shut: c.length > 0 && d === win }; if (!c.length || d === win) rowIds.push(id); else c.forEach((k) => walk(k.id, d + 1)); };
    walk(focus, 0);
    const maxD = Math.max(...Object.values(pos).map((p) => p.d)), rh = Math.max(62, Math.min(116, Math.floor(690 / rowIds.length))); let y = 0;
    rowIds.forEach((id) => { const h = pos[id].shut ? Math.max(rh, 92) : rh; Object.assign(pos[id], { y: y + 4, h: h - 8, y0: y, y1: y + h }); y += h; });
    const up = (id) => { const p = pos[id]; if (p.h) return p; const c = t.ch(id).map((k) => up(k.id)); p.y0 = Math.min(...c.map((k) => k.y0)); p.y1 = Math.max(...c.map((k) => k.y1)); const ext = p.y1 - p.y0; p.h = Math.min(ext - 8, id === focus ? 330 : Math.max(148, ext * 0.62)); const mid = (c[0].y + c[0].h / 2 + c[c.length - 1].y + c[c.length - 1].h / 2) / 2; p.y = Math.max(p.y0 + 4, Math.min(p.y1 - 4 - p.h, mid - p.h / 2)); return p; };
    up(focus);
    const each = (W - gap * maxD) / (maxD + 1), rw = Math.min(each * 0.94, 250), cw = (W - gap * maxD - rw) / maxD;
    box.style.height = y + 'px';
    box.innerHTML = Object.entries(pos).map(([id, p]) => { const n = t.by[id], w = p.d ? cw : rw, x = W - rw - p.d * (cw + gap), dim = o.filter && o.filter !== 'ALL' && n.status !== o.filter; return seat(t, n, { cls: `m${dim ? ' dim' : ''}${p.shut ? ' shut' : ''}`, shut: p.shut, id: !!n.statement, zoom: t.ch(id).length && id !== focus, style: `left:${x.toFixed(1)}px;top:${p.y.toFixed(1)}px;width:${w.toFixed(1)}px;height:${p.h.toFixed(1)}px` }); }).join('');
    drawLines(box, t, 6); mark(box, o.sel);
  };
  const listHTML = (t, shut, o) => {
    const show = o.filter && o.filter !== 'ALL' ? (() => { const s = new Set(); t.nodes.filter((n) => n.status === o.filter).forEach((n) => { for (let k = n; k; k = t.by[k.parent]) s.add(k.id); }); return s; })() : null;
    const row = (n) => {
      if (show && !show.has(n.id)) return '';
      const c = t.ch(n.id), d = t.depth(n.id), open = !shut.has(n.id), [v, tt] = t.tally(n.id);
      return `<li><div class="row t-${t.team(n.id)}${o.sel === n.id ? ' on' : ''}" style="--d:${d}">${c.length ? `<button type="button" class="fold" data-fold="${n.id}" data-scope="${o.scope}" aria-expanded="${open}" aria-label="${open ? '收起' : '展开'}${esc(n.title)}的子引理"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="${open ? 'M4 7l6 6 6-6' : 'M7 4l6 6-6 6'}" fill="none" stroke="currentColor" stroke-width="3"/></svg></button>` : '<span class="nofold"></span>'}<button type="button" class="pickrow" data-row="${n.id}" data-scope="${o.scope}" aria-pressed="${o.sel === n.id}"><span class="rw-t">${tex(n.title)}</span>${n.statement ? `<code>${n.id}</code>` : ''}<span class="rw-w">${n.by ? `<b class="who">${esc(n.by)}</b>` : c.length ? `<b>${v}/${tt}</b>` : ''}${n.leaseMin ? `<small>剩 ${n.leaseMin} 分钟</small>` : n.failures ? `<small>失败 ${n.failures} 次</small>` : ''}</span>${plate(n.status)}</button></div>${c.length && open ? `<ul>${c.map(row).join('')}</ul>` : ''}</li>`;
    };
    return `<ul class="tree">${row(t.by[t.root])}</ul>`;
  };
  const layStage = () => { const b = $('#stage .map'); if (b) layMap(b, T, focusId, { sel, filter }); };
  const renderStage = () => {
    const st = $('#stage');
    if (mode === 'map') { st.innerHTML = `${crumbs(T, focusId, 'main')}<div class="map" role="group" aria-label="证明对阵图，用方向键在节点间移动，回车选中"></div>`; arrows($('.map', st)); layStage(); }
    else st.innerHTML = listHTML(T, folded, { sel, filter, scope: 'main' });
    $$('[data-f]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.f === filter));
    $$('[data-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === mode));
  };
  /* 选中的节点不在当前画面里时，先退回全图，仍放不下就放大到它所在的分支 */
  const shown = () => mode !== 'map' || !!$(`#stage .slot[data-id="${sel}"]`);
  const reveal = () => { if (shown()) return; focusId = T.root; renderStage(); if (!shown()) { focusId = N[sel].parent; renderStage(); } };
  let deepSel = null;
  const renderDeep = () => {
    if (!$('#deep').open) return;
    $('#deepMap').innerHTML = `${crumbs(D, deepFocus, 'deep')}<div class="map" role="group" aria-label="8 层版式示例"></div>`; const b = $('#deepMap .map'); arrows(b); layMap(b, D, deepFocus, { sel: deepSel });
    $('#deepList').innerHTML = listHTML(D, deepFolded, { sel: deepSel, scope: 'deep' });
  };
  $('#deep').addEventListener('toggle', renderDeep);

  const KW = /\b(theorem|by|have|obtain|exact|rcases|with)\b/g, lean = (s) => esc(s).replace(KW, '<b>$1</b>');
  const cardHTML = () => {
    const n = N[sel], c = T.ch(sel), up = N[n.parent];
    const acts = { OPEN: ['认领节点', '提交证明', '提出拆分'], LEASED: ['提交证明', '报告失败'], NEEDS_REPLAN: ['重新规划', '认领节点'], DECOMPOSED: ['重新规划'], VERIFIED: [] }[n.status];
    const face = c.length ? `<div class="c-g"><span class="slot hub t-${T.team(sel)}${sel === T.root ? ' final' : ''}">${gauge(T, n)}</span></div>` : `<p class="c-who${n.by ? '' : ' zh'}">${n.by ? `<b class="who">${esc(n.by)}</b>` : n.status === 'OPEN' ? '等待认领' : '无人认领'}</p>`;
    return `<article class="card t-${T.team(sel)} s-${n.status}"><div class="c-top">${face}${plate(n.status)}</div>
      <div class="c-b"><h2 tabindex="-1">${tex(n.title)}</h2><code class="c-id">${n.id}</code>
      <dl class="c-f">${facts(n).concat(n.ms ? [['验证耗时', `${n.ms} ms`]] : []).map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      <div class="acts">${acts.map((a, i) => `<button type="button" class="btn${i ? '' : ' pri'}" data-demo>${a}</button>`).join('')}<button type="button" class="btn" data-copy="${esc(n.id)}" data-what="节点 ID">复制节点 ID</button></div>
      ${n.guidance ? `<h3>指引</h3><p class="gd">${seg(n.guidance)}</p>` : ''}
      <h3>Lean 命题</h3><pre>${lean(n.statement)}</pre>
      ${n.proof ? `<h3>证明代码</h3><pre>${lean(n.proof)}</pre>` : ''}
      ${up || c.length ? `<h3>${c.length ? '子引理' : '汇入'}</h3><ul class="go">${(c.length ? c : [up]).map((k) => `<li><button type="button" data-go="${k.id}">${ico(k.status)}<span>${tex(k.title)}</span><em>${PM.status[k.status]}</em></button></li>`).join('')}</ul>` : ''}</div></article>`;
  };
  const sheet = $('#sheet');
  const renderCard = () => { $('#insp').innerHTML = cardHTML(); if (sheet.open) { $('#sheetIn').innerHTML = cardHTML(); sheet.scrollTop = 0; } };
  const openSheet = () => { $('#sheetIn').innerHTML = cardHTML(); if (!sheet.open) { history.pushState({ sheet: 1, k: key }, ''); sheet.showModal(); } sheet.scrollTop = 0; };
  const closeSheet = () => { if (sheet.open) sheet.close(); };
  sheet.addEventListener('close', () => { document.body.append($('#toast')); if (history.state && history.state.sheet) history.back(); const b = $(`#stage [data-row="${sel}"], #stage .slot[data-id="${sel}"]`); if (b) b.focus({ preventScroll: true }); });
  addEventListener('popstate', () => { track(); closeSheet(); });
  const pickWork = (id, o = {}) => {
    sel = id;
    if (o.jump) reveal();
    if (o.jump && mode === 'list') { for (let p = N[id].parent; p; p = N[p].parent) folded.delete(p); renderStage(); }
    renderCard();
    if (mode === 'map') mark($('#stage'), id); else $$('#stage .row').forEach((r) => { const b = $('[data-row]', r), v = b.dataset.row === id; r.classList.toggle('on', v); b.setAttribute('aria-pressed', v); });
    if (!side.matches && !o.quiet) openSheet();
  };

  /* ---------- 公告、顶栏、页脚、主题 ---------- */
  let notes = PM.notices.filter((n) => !(store.get('pm-esports-notes') || '').includes(n.text));
  const renderNotes = () => {
    const box = $('#notices'); box.hidden = !notes.length; if (!notes.length) { box.innerHTML = ''; return; }
    const n = notes[0]; box.innerHTML = `<b>${esc(n.level)}</b><p>${seg(n.text)}</p>${notes.length > 1 ? '<button type="button" class="nx" data-nextn>下一条</button>' : ''}<button type="button" class="ib" data-note aria-label="关闭这条${esc(n.level)}">${X}</button>`;
  };
  renderNotes();
  $('#nav').innerHTML = PM.nav.map((n) => (n.href ? `<a href="${n.href}">${n.label}</a>` : `<button type="button" data-missing>${n.label}</button>`)).join('');
  Object.assign($('#gh'), { href: S.repo, target: '_blank', rel: 'noopener' });
  $('#foot').innerHTML = `<p><b>${S.name}</b>设计演示。成员、任务与数字均为示例数据。</p><p><a href="${S.repo}" target="_blank" rel="noopener">GitHub</a><a href="${S.feedback}" target="_blank" rel="noopener">反馈问题</a></p>`;
  const root = document.documentElement;
  const setTheme = (t, save) => {
    root.dataset.theme = t; if (save) store.set('pm-esports-theme', t); const b = $('#theme'), d = t === 'dark', lab = d ? '切换到浅色' : '切换到深色'; b.setAttribute('aria-label', lab); b.title = lab;
    b.innerHTML = d ? '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6 6h8v8H6z" fill="currentColor"/><path d="M10 0v4M10 16v4M0 10h4M16 10h4M3 3l2.4 2.4M14.6 14.6 17 17M17 3l-2.4 2.4M5.4 14.6 3 17" stroke="currentColor" stroke-width="2.2"/></svg>' : '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M16.8 12.3A7.4 7.4 0 0 1 7.7 3.2a7.4 7.4 0 1 0 9.1 9.1Z" fill="currentColor"/></svg>';
  };
  setTheme(root.dataset.theme, false);
  const menu = (v) => { $('.bar').classList.toggle('open', v); $('#menu').setAttribute('aria-expanded', v); };

  document.addEventListener('click', async (e) => {
    const q = (s) => e.target.closest(s); let b;
    if (!q('.bar')) menu(false);
    if (q('.skip')) { e.preventDefault(); $('#main').focus(); return; }
    if (q('#theme')) return setTheme(root.dataset.theme === 'dark' ? 'light' : 'dark', true);
    if (q('#menu')) return menu(!$('.bar').classList.contains('open'));
    if (q('#nav a')) menu(false);
    /* 已在当前地址时 hashchange 不会触发，直接重走路由 */
    if ((b = q('a[href^="#/"]')) && b.getAttribute('href') === location.hash && !(e.ctrlKey || e.metaKey || e.shiftKey)) { e.preventDefault(); return route(); }
    if (q('[data-missing]')) return toast('演示版未包含此页');
    if (q('#login')) return toast('演示版：未接入登录');
    if (q('[data-demo]')) return toast('演示版：操作未提交');
    if (e.target === sheet || q('[data-x]')) return closeSheet();
    if ((b = q('[data-copy]'))) { const ok = await copy(b.dataset.copy); toast(ok ? `已复制${b.dataset.what}` : '复制失败，请手动选择文本复制'); if (ok) { b.dataset.t ??= b.textContent; b.textContent = '已复制'; clearTimeout(b._t); b._t = setTimeout(() => { b.textContent = b.dataset.t; }, 1800); } return; }
    if (q('[data-note]')) { const n = notes.shift(); store.set('pm-esports-notes', (store.get('pm-esports-notes') || '') + n.text); renderNotes(); ($('[data-note]') || $('#main')).focus({ preventScroll: true }); if (current === 'home') layHome(); return; }
    if (q('[data-nextn]')) { notes.push(notes.shift()); renderNotes(); $('[data-nextn]').focus(); return; }
    if ((b = q('[data-role]'))) return setRole(b.dataset.role);
    if ((b = q('[data-os]'))) return setOS(b.dataset.os);
    if ((b = q('[data-task]'))) { if (b.dataset.task === PM.tree.task) location.hash = '#/workbench'; else toast('演示版未包含此任务'); return; }
    if ((b = q('[data-open]'))) { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); sel = b.dataset.open; filter = 'ALL'; focusId = T.root; for (let p = N[sel].parent; p; p = N[p].parent) folded.delete(p); showSel = !side.matches; location.hash = '#/workbench'; return; }
    if ((b = q('[data-go]'))) { const inS = sheet.open; if (filter !== 'ALL' && N[b.dataset.go].status !== filter) { filter = 'ALL'; renderStage(); } pickWork(b.dataset.go, { jump: true, quiet: !inS }); $('h2', inS ? $('#sheetIn') : $('#insp')).focus({ preventScroll: true }); return; }
    if ((b = q('[data-zoom]')) || (b = q('[data-crumb]'))) {
      const id = b.dataset.zoom || b.dataset.crumb, deep = b.closest('#deep');
      if (deep) { deepFocus = id; renderDeep(); $(`#deepMap .slot[data-id="${id}"]`).focus({ preventScroll: true }); } else { focusId = id; renderStage(); if (!$(`#stage .slot[data-id="${sel}"]`)) { sel = id; renderCard(); mark($('#stage'), id); } $(`#stage .slot[data-id="${id}"]`).focus({ preventScroll: true }); }
      return;
    }
    if ((b = q('[data-fold]'))) { const d = b.dataset.scope === 'deep', s = d ? deepFolded : folded, id = b.dataset.fold; s.has(id) ? s.delete(id) : s.add(id); d ? renderDeep() : renderStage(); $(`${d ? '#deepList' : '#stage'} [data-fold="${id}"]`).focus({ preventScroll: true }); return; }
    if ((b = q('[data-row]'))) { if (b.dataset.scope === 'deep') { deepSel = b.dataset.row; renderDeep(); $(`#deepList [data-row="${deepSel}"]`).focus({ preventScroll: true }); } else pickWork(b.dataset.row); return; }
    if ((b = q('.slot[data-id]'))) { if (b.closest('#arena')) pickHome(b.dataset.id); else if (b.closest('#deep')) { deepSel = b.dataset.id; mark($('#deepMap'), deepSel); } else pickWork(b.dataset.id); return; }
    if ((b = q('[data-f]'))) { filter = b.dataset.f; const first = T.nodes.find((n) => n.status === filter); if (first && N[sel].status !== filter) { sel = first.id; renderCard(); } folded.clear(); renderStage(); reveal(); return; }
    if ((b = q('[data-mode]'))) { mode = b.dataset.mode; renderStage(); reveal(); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('.bar').classList.contains('open')) { menu(false); $('#menu').focus(); } });

  /* ---------- 路由 ---------- */
  let booted = false;
  const ROUTES = { '#/': ['home', '首页'], '': ['home', '首页'], '#/join': ['home', '接入'], '#/monitor': ['monitor', '监控'], '#/workbench': ['workbench', '工作台'] };
  const route = () => {
    if (sheet.open) { history.replaceState({ k: key }, ''); sheet.close(); }
    let h = location.hash; if (!ROUTES[h]) { history.replaceState({ k: key }, '', '#/'); h = '#/'; }
    const [v, t] = ROUTES[h]; current = v; document.title = `${t} | ${S.name}`;
    $$('.view').forEach((x) => { x.hidden = x.id !== 'v-' + v; });
    $$('#nav a').forEach((a) => { if (a.getAttribute('href') === (h || '#/')) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    if (v === 'home') { mark(arena, sel); renderLower(); layHome(); if (!greeted && h !== '#/join') intro(); }
    if (v === 'workbench') { renderStage(); reveal(); renderCard(); renderDeep(); }
    if (back) { $('h1', $('#v-' + v)).focus({ preventScroll: true }); scrollTo({ top: spots[key] || 0, behavior: 'instant' }); }
    else if (h === '#/join') { const j = $('#join'); j.scrollIntoView({ behavior: 'instant' }); if (booted) $('h2', j).focus({ preventScroll: true }); }
    else if (booted) { scrollTo({ top: 0, behavior: 'instant' }); $('h1', $('#v-' + v)).focus({ preventScroll: true }); }
    /* 窄屏从别处点进某个节点：滚到那一行并直接打开详情 */
    if (v === 'workbench' && showSel) { const b = $(`#stage [data-row="${sel}"], #stage .slot[data-id="${sel}"]`); if (b) b.scrollIntoView({ block: 'center', behavior: 'instant' }); openSheet(); }
    showSel = false; back = false;
    booted = true;
  };
  history.scrollRestoration = 'manual';
  addEventListener('hashchange', () => { track(); route(); });
  let rz, lastW = innerWidth, lastH = innerHeight;
  addEventListener('resize', () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => { const w = innerWidth !== lastW; lastW = innerWidth; if (!w && innerHeight === lastH) return; lastH = innerHeight; if (current === 'home') layHome(); if (current === 'workbench' && w) { if (side.matches) closeSheet(); layStage(); reveal(); renderDeep(); } }); });
  route();
  document.fonts?.ready.then(() => { layHome(); if (location.hash === '#/join') $('#join').scrollIntoView({ behavior: 'instant' }); });
})();
