(() => {
  'use strict';
  const PM = window.PM, L = PM.live, S = PM.site, root = document.documentElement;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /* 指数字形 ⁵ 太小，统一换成 <sup> */
  const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
  const tex = (s) => esc(s).replace(/[⁰¹²³⁴-⁹]+/g, (p) => `<sup>${[...p].map((c) => SUP.indexOf(c)).join('')}</sup>`);
  const plain = (s) => s.replace(/[⁰¹²³⁴-⁹]/g, (c) => SUP.indexOf(c)).replace(/−/g, '-').replace(/[\s^]/g, '').toLowerCase();
  const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* 存储不可用时仅本次有效 */ } } };
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), desk = matchMedia('(min-width: 1000px)'), LAND = window.LAND;
  const nf = (n) => n.toLocaleString('en-US');
  const theme = () => root.dataset.theme;

  /* 中文按词换行，标点跟随前一个词 */
  const seg = (text) => {
    if (!window.Intl || !Intl.Segmenter) return tex(text);
    const out = [], words = new Intl.Segmenter('zh', { granularity: 'word' });
    for (const part of text.split(/([小子]引理|大定理|n = 5k \+ 3|3⁵ − 3 = 240|30 = 6 × 5|6 = 2 × 3|Lean 4|\d+ 次|SHA-256|client\.pyz)/)) {
      for (const w of /^([小子]引理|大定理|n = 5k|3⁵|30 =|6 =|Lean 4|\d+ 次$|SHA|client)/.test(part) && part.length < 16 ? [part] : [...words.segment(part)].map((s) => s.segment)) {
        if (/^[，。、；：？！）」”]/.test(w) && out.length) out[out.length - 1] += w; else out.push(w);
      }
    }
    return out.map((w) => (w.trim() ? `<span class="nw">${tex(w)}</span>` : ' ')).join('');
  };

  /* ---------- 提示与复制 ---------- */
  const sheet = $('#sheet');
  let toastTimer;
  const host = () => (sheet.open ? sheet : document.body);
  const toast = (msg) => { const t = $('#toast'); host().append(t); t.textContent = ''; requestAnimationFrame(() => { t.textContent = msg; t.classList.add('on'); }); clearTimeout(toastTimer); toastTimer = setTimeout(() => t.classList.remove('on'), 3200); };
  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* 改用旧接口 */ }
    const back = document.activeElement, a = document.createElement('textarea'); a.value = text; a.style.cssText = 'position:fixed;top:0;opacity:0'; host().append(a); a.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch { ok = false; } a.remove(); if (back) back.focus({ preventScroll: true }); return ok;
  };

  /* ---------- 证明树 ---------- */
  const NODES = PM.tree.nodes, N = PM.tree.byId, ROOT = PM.tree.root, kids = PM.tree.childrenOf;
  const tally = (id) => { const c = kids(id); return c.length ? c.map((k) => tally(k.id)).reduce((a, b) => [a[0] + b[0], a[1] + b[1]]) : [N[id].status === 'VERIFIED' ? 1 : 0, 1]; };
  const depth = (id) => { let d = 0; for (let n = N[id]; n.parent; n = N[n.parent]) d++; return d; };
  const [DONE, ALL] = tally(ROOT);
  const STATES = ['VERIFIED', 'LEASED', 'OPEN', 'NEEDS_REPLAN', 'DECOMPOSED'];

  /* 状态符号与主板上的模块一致：满条、半条、空槽、断开、分段 */
  const MARK = {
    VERIFIED: '<path d="M2 7h16v6H2z" fill="currentColor"/>',
    LEASED: '<path d="M2 7h9v6H2z" fill="currentColor"/><path d="M11 8h6v4h-6" fill="none" stroke="currentColor" stroke-width="2"/>',
    OPEN: '<path d="M2 6h16v8H2z" fill="none" stroke="currentColor" stroke-width="2"/>',
    NEEDS_REPLAN: '<path d="M1 7h10l-6 6H1zM16 5h3v6h-9z" fill="currentColor"/>',
    DECOMPOSED: '<path d="M1 7h5v6H1zM7.5 7h5v6h-5zM14 7h5v6h-5z" fill="currentColor"/>',
  };
  const mark = (st) => `<svg class="mk k-${st}" viewBox="0 0 20 20" aria-hidden="true">${MARK[st]}</svg>`;
  const state = (st) => `<span class="st k-${st}">${mark(st)}${PM.status[st]}</span>`;
  const segs = (total, on, cls = '') => `<span class="segs ${cls}" aria-hidden="true">${Array.from({ length: total }, (_, i) => `<i${i < on ? ' class="on"' : ''}></i>`).join('')}</span>`;
  const note = (n) => (n.status === 'VERIFIED' && n.by ? `证明者 ${n.by}` : n.status === 'LEASED' ? `认领者 ${n.by}，租约剩余 ${n.leaseMin} 分钟` : n.failures ? `失败 ${n.failures} 次` : kids(n.id).length ? `已验证 ${tally(n.id).join(' / ')}` : '');
  const say = (n) => [n.title, PM.status[n.status], note(n)].filter(Boolean).join('，');

  /* ---------- 渲染图上的坐标：左上角与宽高，占整图的比例（单位 0.0001） ---------- */
  const BOX = {
    land: { pow_five_sub_self: [5190, 2105, 3164, 4979], dvd_six: [5305, 3193, 652, 1417], dvd_two: [5393, 2087, 553, 1023], dvd_three: [4862, 4725, 467, 1174], dvd_five: [7378, 2933, 767, 1638], two_even: [5600, 788, 582, 1820], two_odd: [4641, 1721, 969, 1627], three_mod0: [3911, 3385, 1271, 1051], three_mod1: [3846, 4771, 1065, 870], three_mod2: [3964, 5881, 1307, 1273], glue_six: [4941, 6976, 904, 1945], five_mod0: [7136, 514, 593, 1961], five_mod1: [7803, 1326, 1151, 1916], five_mod2: [8242, 3183, 1573, 1207], five_mod3: [8254, 5084, 1536, 967], five_mod4: [7920, 6419, 1430, 2447], glue_thirty: [6398, 772, 472, 1746] },
    port: { pow_five_sub_self: [2417, 4846, 4994, 2670], dvd_six: [2767, 5345, 1111, 753], dvd_two: [2973, 4723, 956, 542], dvd_three: [2006, 6155, 796, 627], dvd_five: [6172, 5271, 1157, 870], two_even: [3338, 4036, 944, 971], two_odd: [1732, 4509, 1611, 876], three_mod0: [429, 5434, 2156, 557], three_mod1: [60, 6167, 2059, 471], three_mod2: [417, 6803, 2235, 694], glue_six: [1997, 7399, 1559, 1046], five_mod0: [5830, 3978, 940, 1011], five_mod1: [6876, 4482, 1783, 938], five_mod2: [7482, 5523, 2364, 543], five_mod3: [7439, 6434, 2254, 524], five_mod4: [6824, 7160, 1980, 1314], glue_thirty: [4666, 4036, 775, 935] },
    board: { pow_five_sub_self: [533, 3468, 1863, 3019], dvd_six: [2873, 1690, 1232, 1466], dvd_two: [4673, 477, 1086, 1159], dvd_three: [4673, 2254, 1086, 1198], dvd_five: [3623, 5782, 1460, 1518], two_even: [6428, 389, 3040, 640], two_odd: [6428, 1106, 3040, 622], three_mod0: [6428, 1824, 3040, 605], three_mod1: [6428, 2541, 3040, 587], three_mod2: [6428, 3252, 3040, 577], glue_six: [6428, 3956, 3040, 572], five_mod0: [6428, 4847, 3040, 568], five_mod1: [6428, 5548, 3040, 572], five_mod2: [6428, 6248, 3040, 577], five_mod3: [6428, 6948, 3040, 582], five_mod4: [6428, 7568, 3040, 813], glue_thirty: [6428, 8532, 3040, 629] },
  };
  /* 主板上的丝印位置：模块印在标签条上，散热片与插座印在旁边的电路板上 */
  const PRINT = { pow_five_sub_self: [660, 3150, 1700, 280], dvd_six: [2640, 3215, 1010, 280], dvd_two: [4700, 1690, 1080, 280], dvd_three: [4700, 3500, 1080, 280], dvd_five: [3640, 7345, 1360, 280], two_even: [6978, 658, 1650, 269], two_odd: [6978, 1367, 1650, 261], three_mod0: [6978, 2078, 1650, 254], three_mod1: [6978, 2788, 1650, 247], three_mod2: [6978, 3494, 1650, 242], glue_six: [6978, 4196, 1650, 240], five_mod0: [6978, 5086, 1650, 239], five_mod1: [6978, 5788, 1650, 240], five_mod2: [6978, 6490, 1650, 242], five_mod3: [6978, 7120, 1650, 270], five_mod4: [6978, 8023, 1080, 211], glue_thirty: [6978, 8826, 1650, 250] };
  const at = ([x, y, w, h]) => `left:${x / 100}%;top:${y / 100}%;width:${w / 100}%;height:${h / 100}%`;
  const area = (o) => (n) => BOX[o][n.id][2] * BOX[o][n.id][3];

  /* ---------- 主图：先解码再换上，旧图留到新图铺满为止 ---------- */
  const paint = (box, kind, th = theme(), o = root.dataset.o) => {
    const k = `${kind}-${th}-${o}`; if (box.dataset.k === k) return Promise.resolve();
    const a = window.ART(kind, th, o), im = new Image(); im.alt = ''; im.className = 'shot'; im.decoding = 'async'; im.sizes = a.sizes; im.srcset = a.srcset;
    const ready = im.decode().catch(() => {});
    return ready.then(() => { if (box.dataset.want && box.dataset.want !== k) return; box.dataset.k = k; const old = $$('.shot', box); box.prepend(im); old.forEach((x) => x.remove()); box.style.setProperty('--shot', `url("${im.currentSrc}")`); requestAnimationFrame(() => box.classList.add('lit')); });
  };
  const arts = () => (current === 'home' ? [[$('#art'), 'hero']] : current === 'workbench' && mode === 'board' ? [[$('#art2'), 'board']] : []).filter(([b]) => b);
  const paintAll = (th, o) => Promise.all(arts().map(([b, k]) => { b.dataset.want = `${k}-${th || theme()}-${o || root.dataset.o}`; return paint(b, k, th, o); }));

  /* 指示框：四条边与两处切角，只用 transform 描出来 */
  const FRAME = '<i class="fr" aria-hidden="true"><b></b><b></b><b></b><b></b><b></b><b></b></i>';
  const lens = (el, b) => { const [x, y, w, h] = b; el.style.cssText = `${at(b)};background-size:${1e6 / w}% ${1e6 / h}%;background-position:${x / (1e4 - w) * 100}% ${y / (1e4 - h) * 100}%`; };

  /* ---------- 状态 ---------- */
  let sel = 'five_mod3', filter = 'ALL', query = '', mode = desk.matches ? 'board' : 'list', current = null, os = /Win/i.test(navigator.platform || '') ? 'windows' : /Mac/i.test(navigator.platform || '') ? 'macos' : 'linux';
  const folded = new Set();
  const CROSS = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4 4 12 12M16 4 4 16" stroke="currentColor" stroke-width="2.4"/></svg>';

  /* ---------- 首页 ---------- */
  const [T1, T2] = S.tagline.split('，'), on = L.online;
  const install = (id) => `<div class="inst" data-inst="${id}"><div class="tabs" role="tablist" aria-label="操作系统">${PM.platforms.map((p) => `<button type="button" role="tab" id="${id}-${p.id}" aria-controls="${id}-panel" data-os="${p.id}">${p.label}</button>`).join('')}</div><div id="${id}-panel" role="tabpanel"></div></div>`;
  $('#v-home').innerHTML = `
    <div class="hero"><div class="stage" id="stage">
      <div class="copy"><h1 tabindex="-1"><span class="wm">${S.name}</span><span class="hl"><span>${T1.slice(0, 6)}</span><span>${T1.slice(6)}</span></span></h1>
        <p class="lead">${seg(T2)}</p>
        <p class="live"><b>${on.total}</b><span>人在线</span><em>示例数据</em></p>
        <div class="cta"><a class="btn red" href="#/join">接入</a><a class="btn" href="#/monitor">查看监控</a><a class="btn bare" href="${S.feedback}" target="_blank" rel="noopener">反馈问题</a></div>
        ${install('hi')}</div>
      <div class="art" id="art"><span class="lens" id="lens" aria-hidden="true"></span><div id="nodes" role="group" aria-label="证明树：${ALL} 个叶子引理，已验证 ${DONE} 个"></div></div>
      <i class="strike" aria-hidden="true"></i>
      <div class="room" aria-hidden="true"></div>
    </div></div>
    <p class="aslist"><a href="#/workbench">在工作台查看全部 ${NODES.length} 个节点</a></p>
    <section class="spec" aria-label="网络数据"><dl>
      <div><dd>${L.outcomes.verifiedLeaves}</dd><dt>已验证叶子</dt></div><div><dd>${nf(L.outcomes.verifiedLines)}</dd><dt>验证代码行数</dt></div><div><dd>${L.verify.passRate}<small>%</small></dd><dt>验证通过率</dt></div><div><dd>${L.tasks.openNodes}</dd><dt>开放节点</dt></div></dl></section>
    <section class="roles in" aria-labelledby="h-roles"><h2 id="h-roles">角色</h2>
      <div class="armor"><ul>${PM.roles.map((r, i) => `<li class="r${i}"><h3>${r.name}</h3><p class="rt">${esc(r.title)}</p><p class="rx">${seg(r.text)}</p><p class="ro"><b>${on[r.name]}</b><span>人在线</span></p></li>`).join('')}</ul><svg class="core" viewBox="0 0 64 64" aria-hidden="true"><g fill="none" stroke="currentColor" stroke-width="4" stroke-linejoin="round"><path d="M11 52 32 12 53 52Z"/><path d="M11 52 42 31M22 31 53 52"/></g><g fill="currentColor"><circle cx="32" cy="12" r="6.5"/><circle cx="11" cy="52" r="6.5"/><circle cx="53" cy="52" r="6.5"/></g></svg></div></section>
    <section class="join in" id="join" aria-labelledby="h-join"><h2 id="h-join" tabindex="-1">接入</h2>
      <div class="jg"><ol class="steps">
        <li><b class="no">1</b><div><h3>${esc(PM.steps[0].title)}</h3><p>${seg(PM.steps[0].text)}</p>${install('jo')}<p class="fine">${seg(S.installNote)}</p></div></li>
        <li><b class="no">2</b><div><h3>${esc(PM.steps[1].title)}</h3><p>${seg(PM.steps[1].text)}</p></div></li>
        <li><b class="no">3</b><div><h3>${esc(PM.steps[2].title)}</h3><p>${seg(PM.steps[2].text)}</p><p><a class="btn" href="#/workbench">打开工作台</a></p></div></li></ol>
      <div class="side"><a class="crop" href="#/workbench" tabindex="-1" aria-hidden="true"><i></i></a>
        <div class="qq pl"><div class="qr"><img src="${S.qr}" width="176" height="176" alt="ProofMesh QQ 群二维码" loading="lazy"></div><div><h3>QQ 群</h3><p class="qn">${S.qq}</p><button type="button" class="btn" data-copy="${S.qq}" data-what="群号">复制群号</button><a class="btn" href="${S.qqUrl}" target="_blank" rel="noopener">打开加群链接</a></div></div></div></div>
    </section>`;

  /* 常驻标注只有两处，另加底梁上的进度铭牌。线的坐标是整图比例 */
  const CALL = {
    land: { badge: [6720, 6560], tags: [['five_mod3', '开放，可认领', 8640, 4900, 'l b', 'M89.5 53 L87.4 48.9'], ['five_mod4', '待重规划', 6980, 7720, 'r t', 'M82.6 74 L79 80.5 L69.7 80.5']] },
    port: { badge: [4920, 7640], tags: [['five_mod3', '开放，可认领', 7600, 8640, 'r t', 'M94.5 67.6 L94.5 86.6 L87.8 90.4 L76 90.4'], ['five_mod4', '待重规划', 3600, 8640, 'r t', 'M73 79 L67.5 82.1 L30 82.1 L30 86.4']] },
  };
  const nodesBox = $('#nodes');
  const layNodes = () => {
    const o = root.dataset.o, c = CALL[o], big = [...NODES].sort((a, b) => area(o)(b) - area(o)(a)).map((n) => n.id);
    nodesBox.innerHTML = `<svg class="wires" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">${c.tags.map((t) => `<path d="${t[5]}" data-w="${t[0]}"/>`).join('')}</svg>
      <p class="badge" style="left:${c.badge[0] / 100}%;top:${c.badge[1] / 100}%" aria-hidden="true"><b>${DONE}/${ALL}</b><span>已验证</span></p>
      ${NODES.map((n) => `<button type="button" class="nd" data-id="${n.id}" style="${at(BOX[o][n.id])};z-index:${2 + big.indexOf(n.id)}" aria-label="${esc(say(n))}"><span class="hit"></span></button>`).join('')}
      ${c.tags.map(([id, w, x, y, a]) => `<p class="tag fix ${a}" data-for="${id}" style="left:${a[0] === 'l' ? `min(${x / 100}%,100% - 146px)` : x / 100 + '%'};top:${y / 100}%" aria-hidden="true"><b>${tex(N[id].title)}</b><span class="k-${N[id].status}">${mark(N[id].status)}${w}</span></p>`).join('')}
      ${FRAME}<svg class="lead-line" aria-hidden="true"><path/></svg><p class="tag hot" id="hot" aria-hidden="true"></p>`;
    growHits();
  };
  /* 触控区至少 40px：向四周扩到相邻目标的中线为止 */
  const growHits = () => {
    const W = nodesBox.offsetWidth, H = nodesBox.offsetHeight; if (!W) return;
    const o = root.dataset.o, R = NODES.filter((n) => n.id !== ROOT).map((n) => { const [x, y, w, h] = BOX[o][n.id]; return { id: n.id, l: x / 1e4 * W, t: y / 1e4 * H, r: (x + w) / 1e4 * W, b: (y + h) / 1e4 * H }; });
    R.forEach((a) => {
      const dx = Math.max(0, 40 - (a.r - a.l)) / 2, dy = Math.max(0, 40 - (a.b - a.t)) / 2, lim = { l: dx, r: dx, t: dy, b: dy };
      R.forEach((c) => { if (c === a) return; const vy = c.t < a.b + dy && c.b > a.t - dy, vx = c.l < a.r + dx && c.r > a.l - dx;
        if (vy && c.r <= a.l) lim.l = Math.min(lim.l, (a.l - c.r) / 2); if (vy && c.l >= a.r) lim.r = Math.min(lim.r, (c.l - a.r) / 2);
        if (vx && c.b <= a.t) lim.t = Math.min(lim.t, (a.t - c.b) / 2); if (vx && c.t >= a.b) lim.b = Math.min(lim.b, (c.t - a.b) / 2); });
      $(`[data-id="${a.id}"] .hit`, nodesBox).style.inset = `${-lim.t}px ${-lim.r}px ${-lim.b}px ${-lim.l}px`;
    });
  };
  const cool = () => { $('#art').classList.remove('hot'); $$('.off', nodesBox).forEach((t) => t.classList.remove('off')); };
  const heat = (id) => {
    const o = root.dataset.o, n = N[id], b = BOX[o][id], W = nodesBox.offsetWidth, H = nodesBox.offsetHeight, hot = $('#hot'), art = $('#art');
    const fr = $('.fr', nodesBox); fr.style.cssText = at(b); fr.classList.remove('go'); void fr.offsetWidth; fr.classList.add('go'); lens($('#lens'), b); art.classList.toggle('whole', id === ROOT);
    hot.innerHTML = `<b>${tex(n.title)}</b><span class="k-${n.status}">${mark(n.status)}${PM.status[n.status]}</span>${note(n) ? `<em>${esc(note(n))}</em>` : ''}`;
    const tw = hot.offsetWidth, th = hot.offsetHeight, x0 = b[0] / 1e4 * W, y0 = b[1] / 1e4 * H, x1 = x0 + b[2] / 1e4 * W, y1 = y0 + b[3] / 1e4 * H;
    const S0 = $('#stage').getBoundingClientRect(), A = nodesBox.getBoundingClientRect(), C = $('.copy').getBoundingClientRect();
    const lim = { l: S0.left - A.left + 8, r: S0.right - A.left - 8, t: S0.top - A.top + 8, b: S0.bottom - A.top - 8 };
    const bad = [C, ...$$('.badge', nodesBox).map((e) => e.getBoundingClientRect())].map((r) => ({ l: r.left - A.left - 6, r: r.right - A.left + 6, t: r.top - A.top - 6, b: r.bottom - A.top + 6 })).concat({ l: x0, r: x1, t: y0, b: y1 });
    const over = (r) => bad.reduce((s, q) => s + Math.max(0, Math.min(r.r, q.r) - Math.max(r.l, q.l)) * Math.max(0, Math.min(r.b, q.b) - Math.max(r.t, q.t)), 0);
    let best = null;
    for (const g of [22, 40]) for (const [sx, sy] of [[1, -1], [-1, -1], [1, 1], [-1, 1]]) {
      const px = sx > 0 ? x1 : x0, py = sy > 0 ? y1 : y0, ex = px + sx * g, ey = py + sy * g, r = { l: sx > 0 ? ex : ex - tw, t: ey - th / 2 }; const out = Math.max(0, lim.l - r.l) + Math.max(0, r.l + tw - lim.r) + Math.max(0, lim.t - r.t) + Math.max(0, r.t + th - lim.b);
      r.l = Math.max(lim.l, Math.min(lim.r - tw, r.l)); r.t = Math.max(lim.t, Math.min(lim.b - th, r.t)); r.r = r.l + tw; r.b = r.t + th;
      const cost = out * 60 + over(r) + g; if (!best || cost < best.cost) best = { cost, r, d: `M${px} ${py} L${Math.max(r.l, Math.min(r.r, ex))} ${Math.max(r.t, Math.min(r.b, ey))}` };
    }
    hot.style.transform = `translate(${best.r.l.toFixed(1)}px,${best.r.t.toFixed(1)}px)`; const ln = $('.lead-line', nodesBox); ln.setAttribute('viewBox', `0 0 ${W} ${H}`); $('path', ln).setAttribute('d', best.d);
    $$('.fix', nodesBox).forEach((t) => { const r = { l: t.offsetLeft, t: t.offsetTop, w: t.offsetWidth, h: t.offsetHeight }; if (t.matches('.r')) r.l -= r.w; if (t.matches('.b')) r.t -= r.h; const off = t.dataset.for === id || (r.l < x1 && r.l + r.w > x0 && r.t < y1 && r.t + r.h > y0 && id !== ROOT) || (r.l < best.r.r + 6 && r.l + r.w > best.r.l - 6 && r.t < best.r.b + 6 && r.t + r.h > best.r.t - 6); t.classList.toggle('off', off); $(`[data-w="${t.dataset.for}"]`, nodesBox).classList.toggle('off', off); });
    art.classList.add('hot');
  };
  nodesBox.addEventListener('pointerover', (e) => { const b = e.target.closest('.nd'); if (b && e.pointerType !== 'touch') heat(b.dataset.id); else if (!b) cool(); });
  nodesBox.addEventListener('pointerleave', () => { const f = document.activeElement; if (f && f.matches('.nd:focus-visible') && nodesBox.contains(f)) heat(f.dataset.id); else cool(); });
  nodesBox.addEventListener('focusin', (e) => { const b = e.target.closest('.nd'); if (b && b.matches(':focus-visible')) heat(b.dataset.id); });
  nodesBox.addEventListener('focusout', cool);

  const setOS = (id, foc) => {
    os = id; const p = PM.platforms.find((x) => x.id === id);
    $$('.inst').forEach((box) => {
      const k = box.dataset.inst;
      $$('[data-os]', box).forEach((b) => { const o = b.dataset.os === id; b.setAttribute('aria-selected', o); b.tabIndex = o ? 0 : -1; if (o && foc === box) b.focus(); });
      const out = $('[role=tabpanel]', box); out.setAttribute('aria-labelledby', `${k}-${id}`);
      out.innerHTML = `<div class="cmd"><code tabindex="0"><span aria-hidden="true">${esc(p.prompt)} </span>${esc(p.command).replace(/([^:/]\/)(?=\w)/g, '$1<wbr>')}</code><button type="button" class="btn" data-copy="${esc(p.command)}" data-what="安装命令">复制命令</button></div><p class="hint">${esc(p.hint)}需要 ${esc(S.requires)}。</p>`;
    });
  };
  setOS(os);
  $$('.tabs').forEach((t) => t.addEventListener('keydown', (e) => { const l = PM.platforms.map((p) => p.id), i = l.indexOf(e.target.dataset.os), k = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: l.length - 1 }[e.key]; if (k === undefined) return; e.preventDefault(); setOS(l[(k + l.length) % l.length], t.closest('.inst')); }));

  /* ---------- 监控 ---------- */
  const when = (i) => (i === 23 ? '最近 1 小时' : `${23 - i} 小时前`), MAX = 12;
  const link = (t) => t.split('five_mod4').map(seg).join('<button type="button" class="lk" data-open="five_mod4">five_mod4</button>');
  const RAIL = [['g-now', '概况'], ['g-ver', '验证'], ['g-task', '任务'], ['g-rank', '排行'], ['g-act', '动态']];
  const big = (v, t, c = '') => `<div${c ? ` class="${c}"` : ''}><dd>${v}</dd><dt>${t}</dt></div>`;
  $('#v-monitor').innerHTML = `
    <div class="deck"><div class="in"><h1 tabindex="-1">监控</h1><p>更新于 ${L.updated}，演示版不刷新 <em>示例数据</em></p></div></div>
    <div class="mon in">
      <nav class="rail pl" aria-label="监控分区">${RAIL.map(([id, t]) => `<button type="button" data-sec="${id}">${t}</button>`).join('')}</nav>
      <div class="cols">
        <section id="g-now" aria-labelledby="h-now"><h2 id="h-now" tabindex="-1" class="vh">概况</h2>
          <ul class="alerts" aria-label="提醒">${L.alerts.map((a, i) => `<li class="a${i}"><b>${mark(i ? 'OPEN' : 'NEEDS_REPLAN')}${esc(a.level)}</b><p>${link(a.text)}</p></li>`).join('')}</ul>
          <div class="duo">
            <div class="pl online"><div class="on-n"><b class="xl">${on.total}</b><div><h3>人在线</h3><p>近 ${L.windowMin} 分钟活跃</p></div></div><ul>${PM.roles.map((r) => r.name).sort((a, b) => on[b] - on[a]).map((r) => `<li><span>${r}</span>${segs(on.Prover, on[r])}<b>${on[r]}</b></li>`).join('')}</ul></div>
            <div class="pl tasks"><h3>任务</h3><dl>${big(L.tasks.total, '全部任务', 'one')}${big(L.tasks.active, '进行中')}${big(L.tasks.merged, '已合并')}${big(L.tasks.openNodes, '开放节点')}${big(L.tasks.leasedNodes, '证明中节点')}</dl></div>
          </div>
          <div class="out"><h3>成果</h3><dl>${big(L.outcomes.verifiedLeaves, '已验证叶子')}${big(nf(L.outcomes.verifiedLines), '验证代码行数')}${big(L.outcomes.acceptedDecompositions, '采纳拆分')}${big(L.outcomes.assistedHandoffs, '协助交接')}</dl></div></section>
        <section id="g-ver" aria-labelledby="h-ver"><h2 id="h-ver" tabindex="-1">验证</h2>
          <div class="duo ver"><div class="pl rate"><i class="strip" aria-hidden="true"></i><div class="rt-h"><div><b class="xl">${L.verify.passRate}<small>%</small></b><p>验证通过率</p></div>
              <dl>${big(L.verify.runs, '验证次数')}${big(L.verify.passed, '<i class="sw ok"></i>通过')}${big(L.verify.runs - L.verify.passed, '<i class="sw no"></i>未通过')}${big(nf(L.verify.compileSeconds), '编译秒数')}</dl></div>
            <div class="ch-h"><h3>近 24 小时每小时验证次数</h3><output id="read" aria-live="polite"></output></div>
            <div class="chart" id="chart" tabindex="0" role="group" aria-label="每小时验证次数柱状图，用左右方向键逐小时查看"><div class="ax" aria-hidden="true">${[12, 8, 4, 0].map((v) => `<span style="bottom:${v / MAX * 100}%">${v}</span>`).join('')}</div>
              <div class="plot" aria-hidden="true">${L.hourly.map(([a, b], i) => `<div class="col" data-i="${i}"><span>${a + b || ''}</span>${b ? `<i class="no" style="height:${b / MAX * 100}%"></i>` : ''}${a ? `<i class="ok" style="height:${a / MAX * 100}%"></i>` : ''}</div>`).join('')}</div>
              <div class="xt" aria-hidden="true">${[5, 11, 17, 23].map((i) => `<span style="left:${(i + 0.5) / 24 * 100}%">${i === 23 ? '最近' : `${23 - i} 小时前`}</span>`).join('')}</div></div>
            <details><summary>以表格查看每小时数据</summary><div class="tw" tabindex="0" role="region" aria-label="每小时数据表"><table><thead><tr><th scope="col">时间</th><th scope="col">通过</th><th scope="col">未通过</th></tr></thead><tbody>${L.hourly.map(([a, b], i) => `<tr><th scope="row">${when(i)}</th><td>${a}</td><td>${b}</td></tr>`).join('')}</tbody></table></div></details></div>
          <div class="pl slots"><h3>编译槽位</h3><p class="sl-n"><b>${L.slots.busy}/${L.slots.total}</b><span>占用</span></p><ol>${Array.from({ length: L.slots.total }, (_, i) => `<li class="${i < L.slots.busy ? 'busy' : ''}"><b>${i + 1}</b><i aria-hidden="true"></i><span>${i < L.slots.busy ? '占用' : '空闲'}</span></li>`).join('')}</ol>
            <dl>${big(L.slots.queued, '排队')}${big(L.slots.running, '运行中')}${big(L.slots.done, '已完成')}${big(L.slots.failed, '失败')}</dl></div></div></section>
        <section id="g-task" aria-labelledby="h-task"><h2 id="h-task" tabindex="-1">任务</h2>
          <ul class="tl">${PM.taskList.map((t) => { const m = t.done === t.total; return `<li class="pl${m ? ' merged' : ''}${t.id === PM.tree.task ? ' feat' : ''}">${t.id === PM.tree.task ? '<a class="strip" href="#/workbench" tabindex="-1" aria-hidden="true"></a>' : ''}<p class="pri"><b>${t.priority}</b><span>优先级</span></p><div class="tn"><button type="button" class="lk" data-task="${t.id}">${esc(t.module).replace(/\./g, '.<wbr>')}</button><p><code>${t.id}</code> <span class="nw">负责人 ${t.owner}</span></p></div>${segs(t.total, t.done, 'leaf')}<p class="td"><b>${t.done}/${t.total}</b><span>${mark(m ? 'VERIFIED' : 'LEASED')}${t.status}</span></p></li>`; }).join('')}</ul></section>
        <section id="g-rank" aria-labelledby="h-rank"><h2 id="h-rank" tabindex="-1">排行</h2><p class="sub">${esc(PM.scoring)}</p>
          <table class="lb"><thead><tr><th scope="col">名次</th><th scope="col">成员</th><th scope="col">状态</th><th scope="col" class="n sch">积分</th><th scope="col" class="n">叶子</th><th scope="col" class="n">拆分</th></tr></thead><tbody>${PM.leaderboard.map((m, i) => `<tr class="p${i + 1}"><td class="rk">${i + 1}</td><th scope="row">${m.member}</th><td><span class="ol${m.online ? ' up' : ''}">${m.online ? '在线' : '离线'}</span></td><td class="sc"><div><i style="--p:${m.score / PM.leaderboard[0].score}" aria-hidden="true"></i><span>${m.score}</span></div></td><td class="n">${m.leaves}</td><td class="n">${m.splits}</td></tr>`).join('')}</tbody></table></section>
        <section id="g-act" aria-labelledby="h-act"><h2 id="h-act" tabindex="-1">动态</h2>
          <ol class="feed">${PM.activity.map((a) => `<li>${mark(a.what === '验证通过' ? 'VERIFIED' : a.what === '认领' ? 'LEASED' : 'DECOMPOSED')}<b>${a.who}</b><p>${a.what} <button type="button" class="lk" data-open="${a.node}">${a.node}</button></p><time>${a.when}</time></li>`).join('')}</ol></section>
      </div>
    </div>`;
  const chart = $('#chart'); let ci = 23;
  const setCol = (i, quiet) => { ci = Math.max(0, Math.min(23, i)); $$('.col', chart).forEach((c, k) => c.classList.toggle('on', k === ci)); const [a, b] = L.hourly[ci], o = $('#read'); o.setAttribute('aria-live', quiet ? 'off' : 'polite'); o.innerHTML = `<b>${when(ci)}</b><span>通过 ${a}</span><span>未通过 ${b}</span>`; };
  setCol(23, true);
  ['pointerover', 'pointerdown'].forEach((ev) => chart.addEventListener(ev, (e) => { const c = e.target.closest('.col'); if (c) setCol(+c.dataset.i, true); }));
  chart.addEventListener('keydown', (e) => { const k = { ArrowRight: ci + 1, ArrowLeft: ci - 1, Home: 0, End: 23 }[e.key]; if (k === undefined) return; e.preventDefault(); setCol(k); });
  let spying = false;
  const spy = () => { spying = false; if (current !== 'monitor') return; const line = innerHeight * 0.4, end = innerHeight + scrollY >= root.scrollHeight - 4; let on = RAIL[0][0]; RAIL.forEach(([id]) => { if ($('#' + id).getBoundingClientRect().top < line || end) on = id; }); $$('[data-sec]').forEach((b) => { if (b.dataset.sec === on) b.setAttribute('aria-current', 'true'); else b.removeAttribute('aria-current'); }); };
  addEventListener('scroll', () => { if (!spying) { spying = true; requestAnimationFrame(spy); } }, { passive: true });

  /* ---------- 工作台 ---------- */
  const TASK = PM.taskList.find((t) => t.id === PM.tree.task);
  $('#v-workbench').innerHTML = `
    <div class="tools"><h1 tabindex="-1">工作台</h1>
      <div class="flt" role="group" aria-label="按状态筛选">${['ALL', ...STATES].map((s) => `<button type="button" data-f="${s}" aria-pressed="false">${s === 'ALL' ? '全部' : mark(s) + PM.status[s]}<b>${s === 'ALL' ? NODES.length : NODES.filter((n) => n.status === s).length}</b></button>`).join('')}</div>
      <input type="search" id="q" placeholder="搜索标题或 ID" aria-label="搜索节点标题、ID 或成员" autocomplete="off" spellcheck="false">
      <div class="md" role="group" aria-label="查看方式"><button type="button" data-mode="board">主板</button><button type="button" data-mode="list">列表</button></div></div>
    <div class="wb"><div class="left"><div id="tree"></div>
      <dl class="task"><div class="tk1"><dt>${TASK.id}</dt><dd>${esc(TASK.module)}</dd></div><div><dt>已验证</dt><dd>${segs(ALL, DONE, 'leaf')}<b>${DONE}/${ALL}</b></dd></div><div><dt>负责人</dt><dd>${TASK.owner}</dd></div><div><dt>优先级</dt><dd>${TASK.priority}</dd></div></dl></div>
      <aside id="insp" aria-label="节点详情"></aside></div>`;
  const hit = (n) => (filter === 'ALL' || n.status === filter) && (!query || plain(n.title + '|' + n.id + '|' + (n.by || '')).includes(plain(query)));
  const tree = $('#tree');
  const boardHTML = () => `<div class="pan" id="pan" tabindex="-1"><div class="art" id="art2"><span class="lens sel" aria-hidden="true"></span><span class="lens" aria-hidden="true"></span><div role="group" aria-label="证明树主板，用方向键在节点间移动，回车选中">${NODES.map((n) => { const c = kids(n.id).length, p = PRINT[n.id], b = BOX.board[n.id]; return `<button type="button" class="nd bd s-${n.status}${c ? ' hub' : ''}" data-id="${n.id}" style="${at(b)}" aria-label="${esc(say(n))}" aria-pressed="false"></button><span class="pr s-${n.status}${c ? ' hub' : ''}" data-p="${n.id}" style="${at(p)}" aria-hidden="true"><b>${tex(n.title)}</b>${n.by && n.title.length < 13 ? `<i>${n.by}</i>` : ''}</span>`; }).join('')}${FRAME}</div></div></div><p class="back">左右拖动查看主板<button type="button" class="btn" data-mode="list">返回列表</button></p>`;
  const listHTML = () => {
    const show = new Set(); NODES.filter(hit).forEach((n) => { for (let k = n; k; k = N[k.parent]) show.add(k.id); });
    const row = (n) => {
      if (!show.has(n.id)) return ''; const c = kids(n.id), open = !folded.has(n.id) || filter !== 'ALL' || !!query, [v, t] = tally(n.id);
      return `<li>${c.length ? `<button type="button" class="fold" data-fold="${n.id}" aria-expanded="${open}" aria-label="${open ? '收起' : '展开'}“${esc(n.title)}”的子引理"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="${open ? 'M4 7l6 6 6-6' : 'M7 4l6 6-6 6'}" fill="none" stroke="currentColor" stroke-width="2.6"/></svg></button>` : ''}<button type="button" class="mod s-${n.status}${hit(n) ? '' : ' dim'}" data-id="${n.id}" aria-pressed="false">${c.length ? segs(t, v, 'lamp') : '<span class="lamp" aria-hidden="true"><i></i></span>'}<b>${tex(n.title)}</b><code>${n.id}</code><span class="mw">${state(n.status)}<em>${n.by ? esc(n.by) + (n.leaseMin ? ` 剩 ${n.leaseMin} 分钟` : '') : n.failures ? `失败 ${n.failures} 次` : c.length ? `${v}/${t}` : ''}</em></span></button>${c.length && open ? `<ul>${c.map(row).join('')}</ul>` : ''}</li>`;
    };
    return `<ul class="list">${row(N[ROOT])}</ul>`;
  };
  const none = () => !NODES.some(hit);
  const syncTree = () => {
    $$('.nd,.mod', tree).forEach((b) => { const o = b.dataset.id === sel; b.classList.toggle('on', o); b.setAttribute('aria-pressed', o); if (b.matches('.nd')) b.classList.toggle('dim', !hit(N[b.dataset.id])); });
    const l = $('.lens.sel', tree); if (l) { lens(l, BOX.board[sel]); $('.fr', tree).style.cssText = at(BOX.board[sel]); $('.fr', tree).classList.add('go'); }
    $$('.pr', tree).forEach((p) => { p.classList.toggle('on', p.dataset.p === sel); p.classList.toggle('dim', !hit(N[p.dataset.p])); });
    $$('[data-f]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.f === filter)); $$('.md [data-mode]').forEach((b) => b.setAttribute('aria-pressed', b.dataset.mode === mode));
    let e = $('#none'); if (none() && !e) { e = document.createElement('p'); e.id = 'none'; e.setAttribute('role', 'status'); e.innerHTML = '没有匹配的节点。<button type="button" class="btn" data-clear>清除筛选</button>'; tree.prepend(e); } else if (!none() && e) e.remove();
  };
  const renderTree = () => {
    const was = tree.dataset.m === 'board' && mode === 'board';
    if (!was) { tree.innerHTML = mode === 'board' ? boardHTML() : listHTML(); tree.dataset.m = mode; if (mode === 'board') { paintAll(); center(true); } } else if (mode === 'list') tree.innerHTML = listHTML();
    syncTree();
  };
  const center = (now) => { const p = $('#pan'); if (!p || desk.matches) return; const [x, , w] = BOX.board[sel]; p.scrollTo({ left: (x + w / 2) / 1e4 * p.scrollWidth - p.clientWidth / 2, behavior: now || calm.matches ? 'instant' : 'smooth' }); };
  tree.addEventListener('pointerover', (e) => { const b = e.target.closest('.bd'), l = $('.lens:not(.sel)', tree); if (!l) return; if (b && e.pointerType !== 'touch') lens(l, BOX.board[b.dataset.id]); l.classList.toggle('on', !!b); });
  tree.addEventListener('pointerleave', () => { const l = $('.lens:not(.sel)', tree); if (l) l.classList.remove('on'); });
  tree.addEventListener('focusin', (e) => { const b = e.target.closest('.bd'), p = $('#pan'); if (!b || !p || desk.matches) return; const r = b.getBoundingClientRect(), q = p.getBoundingClientRect(); if (r.left < q.left || r.right > q.right) p.scrollBy({ left: r.left + r.width / 2 - q.left - q.width / 2, behavior: 'instant' }); });
  /* 方向键：在同一张图上找该方向最近的节点 */
  const arrows = (e) => {
    const b = e.target.closest('.nd'), v = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key]; if (!b || !v) return; e.preventDefault();
    const c = (el) => { const r = el.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, a = c(b); let to = null, bd = Infinity;
    $$('.nd', b.parentNode).forEach((o) => { if (o === b) return; const p = c(o), dx = p[0] - a[0], dy = p[1] - a[1], along = dx * v[0] + dy * v[1], off = Math.abs(dx * v[1]) + Math.abs(dy * v[0]); if (along < 6) return; const s = along + off * 2; if (s < bd) { bd = s; to = o; } });
    if (to) to.focus();
  };
  tree.addEventListener('keydown', arrows); nodesBox.addEventListener('keydown', arrows);

  /* ---------- 节点详情 ---------- */
  const KW = /\b(theorem|by|have|obtain|exact|rcases|with)\b/g, lean = (s) => esc(s).replace(KW, '<b>$1</b>');
  const cardHTML = (home) => {
    const n = N[sel], c = kids(sel), up = N[n.parent], [v, t] = tally(sel);
    const acts = { OPEN: ['认领节点', '提交证明', '提出拆分'], LEASED: ['提交证明', '报告失败'], NEEDS_REPLAN: ['重新规划', '认领节点'], DECOMPOSED: ['重新规划'], VERIFIED: [] }[n.status];
    const facts = [c.length && ['已验证', `${v}/${t}`], n.status === 'VERIFIED' && ['证明者', n.by], n.status === 'LEASED' && ['认领者', n.by], n.leaseMin && ['租约剩余', `${n.leaseMin} 分钟`], n.failures && ['失败', `${n.failures} 次`], ['层级', `第 ${depth(sel) + 1} 层`], ['档位', `${n.tier} 档`], n.ms && ['验证耗时', `${n.ms} ms`]].filter(Boolean);
    return `<article class="card s-${n.status}"><div><header>${c.length ? segs(t, v, 'lamp') : '<span class="lamp" aria-hidden="true"><i></i></span>'}${state(n.status)}<h2 tabindex="-1">${n.title.length > 12 ? seg(n.title) : tex(n.title)}</h2><p class="cid"><code>${n.id}</code><button type="button" class="lk" data-copy="${esc(sel)}" data-what="节点 ID">复制 ID</button></p></header>
      <dl>${facts.map(([k, x]) => `<div><dt>${k}</dt><dd>${esc(x)}</dd></div>`).join('')}</dl>
      ${acts.length || home ? `<div class="acts">${acts.map((a, i) => `<button type="button" class="btn${i ? '' : ' red'}" data-demo>${a}</button>`).join('')}${home ? `<a class="btn" href="#/workbench" data-open="${sel}">在工作台查看</a>` : ''}</div>` : ''}</div>
      <div>${n.guidance ? `<h3>指引</h3><p>${seg(n.guidance)}</p>` : ''}
      <h3>Lean 命题</h3><pre>${lean(n.statement)}</pre>
      ${n.proof ? `<h3>证明代码</h3><pre>${lean(n.proof)}</pre>` : ''}
      ${c.length ? `<h3>子引理</h3>${goList(c)}` : ''}${up ? `<h3>上一层</h3>${goList([up])}` : ''}</div></article>`;
  };
  const goList = (a) => `<ul class="go">${a.map((k) => `<li><button type="button" data-go="${k.id}">${mark(k.status)}<span>${tex(k.title)}</span><em>${PM.status[k.status]}</em></button></li>`).join('')}</ul>`;
  const renderCard = () => { $('#insp').innerHTML = none() ? '' : cardHTML(); if (sheet.open) { $('#sheetIn').innerHTML = cardHTML(current === 'home'); sheet.scrollTop = 0; } };
  let from = null;
  const openSheet = () => { from = document.activeElement; $('#sheetIn').innerHTML = cardHTML(current === 'home'); if (!sheet.open) { history.pushState({ sheet: 1, k: key }, ''); sheet.showModal(); } sheet.scrollTop = 0; };
  const closeSheet = () => { if (sheet.open) sheet.close(); };
  sheet.addEventListener('close', () => {
    document.body.append($('#toast')); if (history.state && history.state.sheet) history.back();
    const b = $(`${current === 'home' ? '#nodes' : '#tree'} [data-id="${sel}"]`) || from; if (b && b.isConnected) b.focus({ preventScroll: true });
  });
  /* 从别处跳到某个节点：展开上级，移到可见处 */
  const reveal = () => { for (let p = N[sel].parent; p; p = N[p].parent) folded.delete(p); if (!hit(N[sel])) { filter = 'ALL'; query = ''; $('#q').value = ''; } renderTree(); };
  const refit = () => { if (!hit(N[sel])) { const f = NODES.find(hit); if (f) sel = f.id; } renderTree(); renderCard(); center(); };

  /* ---------- 公告、顶栏、页脚、主题 ---------- */
  let notes = PM.notices.filter((n) => !(store.get('pm-esports-notes') || '').includes(n.text));
  const renderNotes = () => {
    const box = $('#notices'), n = notes[0]; box.hidden = !n; root.classList.toggle('noted', !!n);
    box.innerHTML = n ? `<b>${esc(n.level)}</b><p>${seg(n.text)}</p>${notes.length > 1 ? '<button type="button" class="lk" data-nextn>下一条</button>' : ''}<button type="button" class="ib" data-note aria-label="关闭这条${esc(n.level)}">${CROSS}</button>` : '';
  };
  renderNotes();
  $('#nav').innerHTML = PM.nav.map((n) => (n.href ? `<a href="${n.href}"${n.href === '#/join' ? ' class="go-join"' : ''}>${n.label}</a>` : `<button type="button" data-missing>${n.label}</button>`)).join('');
  Object.assign($('#gh'), { href: S.repo, target: '_blank', rel: 'noopener' });
  $('#foot').innerHTML = `<div class="in"><p><b>${S.name}</b> 设计演示。成员、任务与数字均为示例数据。</p><p><a href="${S.repo}" target="_blank" rel="noopener">GitHub</a><a href="${S.feedback}" target="_blank" rel="noopener">反馈问题</a></p></div>`;
  const labelTheme = () => {
    const d = theme() === 'dark', b = $('#theme'), t = d ? '切换到浅色' : '切换到深色'; b.setAttribute('aria-label', t); b.title = t;
    b.innerHTML = d ? '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6 6h8v8H6z" fill="currentColor"/><path d="M10 0v4M10 16v4M0 10h4M16 10h4M3 3l2.4 2.400M14.6 14.6 17 17M17 3l-2.4 2.400M5.4 14.6 3 17" stroke="currentColor" stroke-width="2"/></svg>' : '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M16.8 12.300A7.4 7.4 0 0 1 7.7 3.200a7.4 7.4 0 1 0 9.1 9.100Z" fill="currentColor"/></svg>';
  };
  labelTheme();
  /* 新主题的主图解码完再整体切换，文字与画面不会错开 */
  let want = theme();
  const flip = async () => {
    want = want === 'dark' ? 'light' : 'dark'; const t = want; store.set('pm-esports-theme', t);
    const a = arts().map(([, k]) => { const q = window.ART(k, t, root.dataset.o), im = new Image(); im.sizes = q.sizes; im.srcset = q.srcset; return im.decode().catch(() => {}); });
    await Promise.race([Promise.all(a), new Promise((r) => setTimeout(r, 2500))]);
    if (want !== t) return; await Promise.race([paintAll(t), new Promise((r) => setTimeout(r, 300))]); root.dataset.theme = t; labelTheme();
  };
  LAND.addEventListener('change', () => { const o = LAND.matches ? 'land' : 'port'; root.dataset.o = o; layNodes(); cool(); paintAll(); });
  const menu = (v) => { $('#top').classList.toggle('open', v); $('#menu').setAttribute('aria-expanded', v); };

  document.addEventListener('click', async (e) => {
    const q = (s) => e.target.closest(s); let b;
    if (!q('#top')) menu(false);
    if (q('.skip')) { e.preventDefault(); $('#main').focus(); return; }
    if (q('#theme')) return flip();
    if (q('#menu')) return menu(!$('#top').classList.contains('open'));
    if (q('#nav a')) menu(false);
    /* 已在当前地址时 hashchange 不会触发，直接重走路由 */
    if ((b = q('a[href^="#/"]')) && b.getAttribute('href') === location.hash && !(e.ctrlKey || e.metaKey || e.shiftKey)) { e.preventDefault(); return route(); }
    if (q('[data-missing]')) return toast('演示版未包含此页');
    if (q('[data-demo]')) return toast('演示版：操作未提交');
    if (e.target === sheet || q('[data-x]')) return closeSheet();
    if ((b = q('[data-copy]'))) { const ok = await copy(b.dataset.copy); toast(ok ? `已复制${b.dataset.what}` : '复制失败，请手动选择文本复制'); if (ok) { b.dataset.t ??= b.textContent; b.textContent = '已复制'; clearTimeout(b._t); b._t = setTimeout(() => { b.textContent = b.dataset.t; }, 1800); } return; }
    if (q('[data-note]')) { const n = notes.shift(); store.set('pm-esports-notes', (store.get('pm-esports-notes') || '') + n.text); renderNotes(); ($('[data-note]') || $('#main')).focus({ preventScroll: true }); if (current === 'home') growHits(); return; }
    if (q('[data-nextn]')) { notes.push(notes.shift()); renderNotes(); $('[data-nextn]').focus(); return; }
    if ((b = q('[data-os]'))) return setOS(b.dataset.os);
    if ((b = q('[data-sec]'))) { const s = $('#' + b.dataset.sec); s.scrollIntoView({ behavior: calm.matches ? 'instant' : 'smooth' }); $('h2', s).focus({ preventScroll: true }); return; }
    if ((b = q('[data-task]'))) { if (b.dataset.task === PM.tree.task) location.hash = '#/workbench'; else toast('演示版未包含此任务'); return; }
    if ((b = q('[data-open]'))) { if (e.ctrlKey || e.metaKey || e.shiftKey) return; e.preventDefault(); sel = b.dataset.open; showSel = true; filter = 'ALL'; query = ''; $('#q').value = ''; location.hash = '#/workbench'; return; }
    if ((b = q('[data-go]'))) { sel = b.dataset.go; const inS = sheet.open; if (current === 'workbench') { reveal(); center(); } renderCard(); $('h2', inS ? $('#sheetIn') : $('#insp')).focus({ preventScroll: true }); return; }
    if ((b = q('[data-fold]'))) { const id = b.dataset.fold; folded.has(id) ? folded.delete(id) : folded.add(id); renderTree(); const f = $(`[data-fold="${id}"]`, tree); if (f) f.focus({ preventScroll: true }); return; }
    if ((b = q('.nd,.mod'))) { sel = b.dataset.id; if (current === 'home') { cool(); return openSheet(); } syncTree(); renderCard(); if (!desk.matches) openSheet(); return; }
    if ((b = q('[data-f]'))) { filter = b.dataset.f; refit(); return; }
    if (q('[data-clear]')) { filter = 'ALL'; query = ''; $('#q').value = ''; refit(); $('#q').focus(); return; }
    if ((b = q('[data-mode]'))) { mode = b.dataset.mode; renderTree(); $(`.md [data-mode="${mode}"]`).focus({ preventScroll: true }); }
  });
  $('#q').addEventListener('input', (e) => { query = e.target.value.trim(); refit(); });
  document.addEventListener('keydown', (e) => { if (e.key !== 'Escape') return; if ($('#top').classList.contains('open')) { menu(false); $('#menu').focus(); } else if (current === 'home') cool(); });

  /* ---------- 历史位置：每条记录一个编号，返回时回到离开时的滚动位置 ---------- */
  const spots = {}; let key = (history.state && history.state.k) || Date.now(), back = false, showSel = false, booted = false, last = '';
  history.scrollRestoration = 'manual'; history.replaceState({ k: key }, '');
  const track = () => { const k = history.state && history.state.k; if (k === key) return; spots[key] = scrollY; back = !!k; key = k || Date.now(); if (!k) history.replaceState({ k: key }, ''); };
  addEventListener('popstate', () => { track(); closeSheet(); });

  const ROUTES = { '#/': ['home', '首页'], '': ['home', '首页'], '#/join': ['home', '接入'], '#/monitor': ['monitor', '监控'], '#/workbench': ['workbench', '工作台'] };
  const route = () => {
    if (sheet.open) { history.replaceState({ k: key }, ''); sheet.close(); }
    let h = location.hash; if (!ROUTES[h]) { history.replaceState({ k: key }, '', '#/'); h = '#/'; }
    const [v, t] = ROUTES[h], jump = (el) => el.scrollIntoView({ behavior: 'instant' }); current = v; document.title = `${t} | ${S.name}`;
    $$('.view').forEach((x) => { x.hidden = x.id !== 'v-' + v; });
    $$('#nav a').forEach((a) => { if (a.getAttribute('href') === (h || '#/')) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    if (v === 'home') {
      if (!nodesBox.childElementCount) layNodes(); else growHits(); cool();
      if (!booted && h !== '#/join' && !calm.matches) { const s = $('#stage'); s.classList.add('boot'); paintAll().then(() => { s.classList.add('fire'); setTimeout(() => s.classList.remove('boot', 'fire'), 2000); }); } else paintAll();
    }
    if (v === 'workbench') { if (showSel) reveal(); else renderTree(); renderCard(); paintAll(); center(true); }
    if (back) { $('h1', $('#v-' + v)).focus({ preventScroll: true }); scrollTo({ top: v === 'home' && last === '#/join' ? 0 : spots[key] || 0, behavior: 'instant' }); }
    else if (h === '#/join') { jump($('#join')); if (booted) $('#h-join').focus({ preventScroll: true }); }
    else if (booted) { scrollTo({ top: 0, behavior: 'instant' }); $('h1', $('#v-' + v)).focus({ preventScroll: true }); }
    if (v === 'monitor') spy();
    if (v === 'workbench' && showSel && !desk.matches) { const b = $(`[data-id="${sel}"]`, tree); if (b) b.scrollIntoView({ block: 'center', behavior: 'instant' }); openSheet(); }
    showSel = false; back = false; booted = true; last = h;
  };
  addEventListener('hashchange', () => { track(); route(); });
  let rz, lastW = innerWidth;
  addEventListener('resize', () => { cancelAnimationFrame(rz); rz = requestAnimationFrame(() => { if (innerWidth === lastW) return; lastW = innerWidth; if (current === 'home') { growHits(); cool(); } if (current === 'workbench') { if (desk.matches) closeSheet(); center(true); } }); });
  route();
  document.fonts?.ready.then(() => { if (location.hash === '#/join' && scrollY > 0) $('#join').scrollIntoView({ behavior: 'instant' }); });
})();
