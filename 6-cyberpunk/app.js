(() => {
  'use strict';
  const PM = window.PM, T = PM.tree, N = T.byId, kids = T.childrenOf, L = PM.live, S = PM.site, ST = PM.status;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (s) => String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /* 指数改用 <sup>，小号 ⁵ 字形看不清 */
  const SUP = '⁰¹²³⁴⁵⁶⁷⁸⁹', POW = new RegExp(`[${SUP}]+`, 'g');
  const tex = (s) => esc(s).replace(POW, (p) => `<sup>${[...p].map((c) => SUP.indexOf(c)).join('')}</sup>`);
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const store = { get(k) { try { return localStorage.getItem(k); } catch { return null; } }, set(k, v) { try { localStorage.setItem(k, v); } catch { /* 存储不可用时仅本次有效 */ } } };
  const fmt = (n) => n.toLocaleString('en-US');
  const rootEl = document.documentElement;

  /* 中文按词换行，标点跟随前一个词 */
  const KEEP = /(子?引理|原?定理|原命题|协助交接|Lean 4|Agent 客户端)/;
  const seg = (text) => {
    if (!window.Intl || !Intl.Segmenter) return esc(text);
    const out = [], words = new Intl.Segmenter('zh', { granularity: 'word' });
    for (const part of text.split(KEEP)) {
      for (const w of KEEP.test(part) ? [part] : [...words.segment(part)].map((s) => s.segment)) {
        if (out.length && (/^[，。、；：？！）」”]/.test(w) || /[「（“]$/.test(out[out.length - 1]))) out[out.length - 1] += w; else out.push(w);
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

  /* ---------- 证明树 ---------- */
  const leavesOf = (id) => { const c = kids(id); return c.length ? c.flatMap((k) => leavesOf(k.id)) : [N[id]]; };
  const tally = (id) => { const l = leavesOf(id); return [l.filter((k) => k.status === 'VERIFIED').length, l.length]; };
  const chain = (id) => { const r = []; for (let k = N[id]; k; k = N[k.parent]) r.push(k.id); return r; };
  const [rootDone, rootAll] = tally(T.root);

  /* ---------- 状态标记：取自场景里的拱门光板与地面光环 ---------- */
  const MARK = {
    VERIFIED: '<path class="fill" d="M4 1.5 16 5.5v13H4z"/><path class="cut" d="m6.8 11.4 2.5 2.6 4.3-5"/>',
    LEASED: '<path class="ln" d="M4 1.5 16 5.5v13H4z"/><path class="fill" d="M4 10.5h12v8H4z"/>',
    OPEN: '<path class="ln" d="M4 1.5 16 5.5v13H4z"/>',
    NEEDS_REPLAN: '<path class="ln" d="M4 9V1.5L16 5.5V8M4 12.4v6.1h12v-7"/><path class="ln" d="m2 11.6 5-2.2 3.4 2.4 3-3.4 4.6 1.4"/>',
    DECOMPOSED: '<ellipse class="ln" cx="10" cy="7" rx="6.4" ry="3"/><ellipse class="ln" cx="10" cy="13.6" rx="8.8" ry="4.2"/>',
  };
  const mark = (s) => `<svg class="mk" viewBox="0 0 20 20" aria-hidden="true">${MARK[s]}</svg>`;
  const state = (s) => `<span class="st s-${s}">${mark(s)}${ST[s]}</span>`;
  const CLOSE = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m4 4 12 12M16 4 4 16" stroke="currentColor" stroke-width="1.8"/></svg>';
  const NEXT = '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="m7 4 6 6-6 6" fill="none" stroke="currentColor" stroke-width="1.8"/></svg>';

  /* ---------- 场景坐标：节点 [中心x, 中心y, 宽, 高, 光板中心x, 光板中心y, 光板宽, 光板高]，整图比例；路径为原图像素，/ 处被前面的拱门挡住 ---------- */
  const SCENES = {
    wide: {
      w: 2560, h: 1440, ring: [1753, 367, 153, 13],
      nodes: {
        pow_five_sub_self: [.685, .3403, .0825, .6249], dvd_six: [.5848, .6652, .047, .0642], dvd_two: [.5289, .6401, .0479, .0599], dvd_three: [.5531, .7179, .0539, .0736], dvd_five: [.7996, .7079, .0518, .0718],
        two_even: [.4844, .5811, .0342, .097, .484, .5752, .0182, .0461], two_odd: [.4046, .6289, .0405, .1059, .4041, .6225, .0216, .0499],
        three_mod0: [.4558, .6755, .0427, .1176, .4555, .6686, .0228, .0553], three_mod1: [.4076, .7463, .0505, .1314, .4072, .7387, .027, .0611], three_mod2: [.5171, .8091, .0518, .1448, .517, .8009, .0287, .0669],
        glue_six: [.6047, .7367, .0432, .1303, .6047, .7291, .0245, .0608], glue_thirty: [.6903, .7911, .0447, .14, .6903, .7831, .0263, .0646],
        five_mod0: [.8201, .8339, .0524, .1494, .8201, .8254, .0296, .0687], five_mod1: [.9286, .7739, .0515, .1385, .929, .766, .0276, .0644], five_mod2: [.9085, .6797, .0429, .1187, .9088, .6727, .0229, .0558],
        five_mod3: [.9563, .6489, .0419, .1105, .9567, .6422, .0224, .052], five_mod4: [.8891, .5939, .0353, .0998, .8895, .5879, .0188, .0474],
      },
      paths: {
        two_even: '1283,902 1316,907 1285,937 1307,940', two_odd: '1092,973 1117,972/1214,968 1262,966 1279,949 1307,948',
        three_mod0: '1228,1037 1281,1030 1310,1064 1326,1067 1350,1061', three_mod1: '1112,1140 1265,1095 1290,1085 1310,1087 1365,1070', three_mod2: '1392,1214 1480,1148 1465,1140 1356,1100 1352,1091 1378,1082',
        dvd_two: '1405,946 1424,947 1422,975 1430,986 1448,985', dvd_three: '1445,1036 1418,1006 1416,997 1452,990', glue_six: '1610,1095 1617,1077 1605,1074/1497,1041 1461,1004', dvd_six: '1550,975 1567,972',
        glue_thirty: '1761,1090 1757,1022', dvd_five: '1996,1030 1950,1013 1907,1000',
        five_mod0: '2032,1232 1938,1134 2072,1097 2090,1087 2066,1075', five_mod1: '2310,1178 2124,1103 2119,1097 2128,1086 2120,1077 2083,1066',
        five_mod2: '2267,1044 2222,1038 2200,1062 2180,1077 2160,1077 2103,1060', five_mod3: '2272,990 2215,988 2209,1000 2205,1020 2185,1050 2168,1060 2110,1048', five_mod4: '2233,922 2175,925 2163,935 2185,965 2184,985 2160,1030 2145,1040 2112,1043',
      },
    },
    tall: {
      w: 1080, h: 1920, ring: [540, 403, 103, 9],
      nodes: {
        pow_five_sub_self: [.5, .2625, .1361, .4351], dvd_six: [.3599, .4946, .0712, .0336], dvd_two: [.2917, .4715, .0699, .0303], dvd_three: [.3181, .5314, .0819, .039], dvd_five: [.6483, .5243, .0782, .0379],
        two_even: [.2254, .4425, .0524, .0468, .2249, .4398, .0279, .0221], two_odd: [.0949, .4739, .0627, .0507, .0942, .471, .0335, .0236],
        three_mod0: [.1879, .5025, .0651, .0561, .1873, .4994, .0348, .0262], three_mod1: [.0722, .5438, .078, .0609, .0715, .5405, .0418, .0279], three_mod2: [.2251, .5855, .0802, .0667, .2248, .582, .0446, .0302],
        glue_six: [.4122, .5418, .0649, .0607, .4123, .5386, .0375, .0278], glue_thirty: [.5, .6028, .0726, .0687, .5, .5992, .0427, .0309],
        five_mod0: [.7764, .5917, .0815, .0674, .7766, .5882, .0453, .0305], five_mod1: [.9199, .5483, .0786, .0617, .9207, .5449, .0421, .0283], five_mod2: [.8083, .5054, .0655, .0566, .8089, .5022, .0351, .0264],
        five_mod3: [.9051, .4739, .0627, .0507, .9058, .471, .0335, .0236], five_mod4: [.7793, .4446, .0529, .0471, .7798, .4419, .0282, .0222],
      },
      paths: {
        two_even: '268,893 288,896 271,914 285,916', two_odd: '140,952 173,952/229,944 258,942 266,924 286,922', three_mod0: '237,1016 282,1049 302,1044', three_mod1: '122,1082 240,1040 281,1065 316,1050', three_mod2: '286,1148 356,1085 352,1080 310,1063 324,1056',
        dvd_two: '332,930 332,955 343,972 358,972', dvd_three: '372,1006 340,990 343,981 360,976', glue_six: '476,1034 484,1027 477,1025/413,1013 368,988', dvd_six: '420,958 432,955', glue_thirty: '540,1116 540,984', dvd_five: '665,1010 620,976',
        five_mod0: '795,1157 693,1064 730,1051 718,1043', five_mod1: '951,1089 830,1043 788,1065 730,1037', five_mod2: '834,1015 808,1038 785,1048 738,1030', five_mod3: '940,950 842,948 842,990 800,1032 780,1032 740,1025', five_mod4: '818,896 803,897 826,935 829,965 800,1015 782,1022 736,1018',
      },
    },
  };
  /* 所有节点物件的上下左界，裁切时不得越过 */
  const EDGE = { wide: { top: .028, gate: .5326, low: .9086, left: .384 }, tall: { gate: .419, low: .637 } };

  const theme = () => rootEl.dataset.theme;
  const vw = () => rootEl.clientWidth;
  const isTall = () => innerWidth < 700 && innerHeight > innerWidth;
  const artName = (kind, t = theme()) => `./img/${kind}-${t}${(kind === 'hero' ? isTall() : innerWidth < 700) ? '-m' : ''}.webp`;
  const setArt = (view, ready) => $$('img[data-art]', view).forEach((im, i) => {
    const src = artName(im.dataset.art); if (im.dataset.now === src) return;
    /* 已解码的新图整个换上，切换主题时没有空白帧 */
    if (ready && ready[i]) { const n = ready[i]; ['data-art', 'alt', 'style', 'draggable'].forEach((a) => im.hasAttribute(a) && n.setAttribute(a, im.getAttribute(a))); n.dataset.now = src; im.replaceWith(n); return; }
    const turned = im.dataset.now && im.dataset.now.includes('-m.') !== src.includes('-m.');
    im.dataset.now = src; if (turned) { im.classList.add('wait'); im.onload = () => im.classList.remove('wait'); }
    im.src = src;
  });
  const fetchArt = (t) => Promise.all($$('img[data-art]', $('#v-' + current)).map((old) => { const im = new Image(); im.src = artName(old.dataset.art, t); return im.decode().then(() => im, () => null); }));

  /* ---------- 场景组件：画面、光路、热区共用一个坐标盒 ---------- */
  const describe = (n) => { const [a, b] = tally(n.id); return `${n.title}，${ST[n.status]}${n.status === 'DECOMPOSED' ? `，底层引理 ${a} / ${b} 已验证` : ''}${n.status === 'VERIFIED' ? `，证明者 ${n.by}` : n.status === 'LEASED' ? `，认领者 ${n.by}` : ''}`; };
  const tagHTML = (n) => {
    const [a, b] = tally(n.id), who = n.id === T.root ? '' : n.status === 'DECOMPOSED' ? `${a}/${b}` : n.by || (n.status === 'OPEN' ? '可认领' : n.failures ? `失败 ${n.failures} 次` : '');
    return `<b>${tex(n.title)}</b><span>${state(n.status)}<i>${who}</i></span>`;
  };
  const sceneHTML = (id) => `<div class="scene" id="${id}"><div class="mirror" aria-hidden="true"><img data-art="hero" alt=""></div><div class="plane"><img data-art="hero" alt="" draggable="false"><svg class="fx" aria-hidden="true"></svg><div class="hots" role="group" aria-label="证明广场上的 ${T.nodes.length} 个节点"></div></div><div class="veil" aria-hidden="true"></div><div class="tags" aria-hidden="true"></div></div>`;

  const makeScene = (id, opt) => {
    const el = $('#' + id), plane = $('.plane', el), fx = $('.fx', el), hots = $('.hots', el), tags = $('.tags', el);
    let kind = '', geo, box = {}, hot = null, foc = null, sel = null, hits = null;
    hots.innerHTML = T.nodes.map((n) => `<button type="button" data-node="${n.id}" aria-label="${esc(describe(n))}"></button>`).join('');
    const btn = (nid) => $(`[data-node="${nid}"]`, hots);
    const frame = (nid) => {
      const b = geo.nodes[nid], w = geo.w, h = geo.h, r = (a) => a.map((p) => p.map((v) => v.toFixed(1)).join(',')).join(' ');
      if (b.length > 4) { const g = w === 2560 ? 9 : 6, x = b[4] * w, y = b[5] * h, a = b[6] * w / 2 + g, c = b[7] * h / 2 + g; return `<polygon points="${r([[x - a, y - c], [x + a, y - c * .56], [x + a, y + c], [x - a, y + c]])}"/>`; }
      if (nid !== T.root) return `<ellipse cx="${b[0] * w}" cy="${(b[1] + b[3] * .2) * h}" rx="${b[2] * w * .55}" ry="${b[3] * h * .37}"/>`;
      const [cx, cy, rx, ry] = geo.ring; return `<ellipse cx="${cx}" cy="${cy}" rx="${rx * 1.14}" ry="${ry * 1.5}"/><ellipse cx="${cx}" cy="${cy + ry * 2.4}" rx="${rx * 1.02}" ry="${ry * 1.3}"/>`;
    };
    const draw = () => {
      fx.setAttribute('viewBox', `0 0 ${geo.w} ${geo.h}`);
      fx.innerHTML = `<g class="routes"></g>${T.nodes.map((n) => `<g class="fr s-${n.status}" data-f="${n.id}">${frame(n.id)}</g>`).join('')}<g class="run"></g>`;
    };
    /* 热区最少 40px，相邻的在中线分开，互不重叠 */
    const placeHots = () => {
      const { W, H } = box, r = T.nodes.map((n) => { const b = geo.nodes[n.id], cx = b[0] * W, cy = b[1] * H, hw = Math.max(b[2] * W / 2, 20), hh = Math.max(b[3] * H / 2, 20); return { id: n.id, cx, cy, l: cx - hw, r: cx + hw, t: cy - hh, b: cy + hh }; });
      for (let i = 0; i < r.length; i++) for (let j = i + 1; j < r.length; j++) {
        const p = r[i], q = r[j]; if (p.r <= q.l || q.r <= p.l || p.b <= q.t || q.b <= p.t) continue;
        if (q.cy > p.t && q.id !== T.root && p.id === T.root) { p.b = Math.min(p.b, q.t); continue; }
        const dx = Math.min(p.r, q.r) - Math.max(p.l, q.l), dy = Math.min(p.b, q.b) - Math.max(p.t, q.t);
        if (dx < dy) { const [a, b] = p.cx < q.cx ? [p, q] : [q, p], m = (Math.min(a.r, b.r) + Math.max(a.l, b.l)) / 2; a.r = m; b.l = m; } else { const [a, b] = p.cy < q.cy ? [p, q] : [q, p], m = (Math.min(a.b, b.b) + Math.max(a.t, b.t)) / 2; a.b = m; b.t = m; }
      }
      /* 仍不足 40px 的，向没有物件的一侧补足 */
      const free = (o) => o.l >= 0 && o.r <= W && !r.some((q) => q !== o && q.l < o.r && o.l < q.r && q.t < o.b && o.t < q.b);
      const grow = (o, side, step) => { const v = o[side]; o[side] += step; if (free(o)) return true; o[side] = v; return false; };
      r.filter((o) => o.id !== T.root).sort((a, b) => (a.r - a.l) * (a.b - a.t) - (b.r - b.l) * (b.b - b.t)).forEach((o) => {
        let go = true; while (o.r - o.l < 40 && go) go = [grow(o, 'l', -1), grow(o, 'r', 1)].some(Boolean);
        go = true; while (o.b - o.t < 44 && go) go = [grow(o, 't', -1), grow(o, 'b', 1)].some(Boolean);
      });
      r.forEach((o) => { btn(o.id).style.cssText = `left:${o.l.toFixed(1)}px;top:${o.t.toFixed(1)}px;width:${(o.r - o.l).toFixed(1)}px;height:${(o.b - o.t).toFixed(1)}px`; });
    };
    /* 全息标签：贴着物件上方，用一根细光线连回去，始终留在画面里 */
    const seat = (t, o) => {
      t.at = o; t.style.transform = `translate(${Math.round(o.x)}px,${Math.round(o.y)}px)`;
      t.style.setProperty('--lx', `${Math.round(o.lx || 0)}px`); t.style.setProperty('--ly', `${Math.round(o.h)}px`); t.style.setProperty('--lh', `${Math.round(o.lh || 0)}px`);
    };
    const hang = (t) => {
      const nid = t.dataset.tag, pin = t.classList.contains('pin'), b = geo.nodes[nid], x = box.left + b[0] * box.W, y0 = box.top + (b[1] - b[3] / 2) * box.H, y1 = box.top + (b[1] + b[3] / 2) * box.H, w = t.offsetWidth, h = t.offsetHeight, max = box.sw - w - 12;
      /* 公告条只占左侧，它右边的标签可以一直放到顶栏下 */
      const over = (tx) => (tx >= box.note + 8 ? box.head : box.safe);
      if (nid === T.root) {
        /* 竖屏把主塔标签放在塔的左侧，右侧留给开放节点 */
        const k = box.W / geo.w, cx = box.left + geo.ring[0] * k, r = geo.ring[2] * k, tx = box.kind === 'tall' ? Math.max(12, cx - r * 1.1 - w) : Math.min(cx + r * 1.35, max), y = Math.max(box.top + geo.ring[1] / geo.h * box.H - h - 14, over(tx));
        return seat(t, { x: tx, y, w, h, top: y0 });
      }
      let tx = Math.min(Math.max(x - w * (pin ? .72 : .3), box.min), max); if (y0 - h - 6 < over(tx) && x - box.note > 16 && x - box.note < w) tx = Math.min(box.note + 8, max);
      const top = over(tx), gap = Math.min(pin ? Math.max(26, .05 * box.H) : 16, Math.max(6, y0 - h - top)); let y = y0 - h - gap, lh = gap; if (y < top) { y = y1 + 14; lh = 0; }
      seat(t, { x: tx, y, w, h, lx: x - tx, lh, top: y0 });
    };
    /* 内层圆环挨得很近：短标签排成一行，各自垂一根线到自己的圆环 */
    const row = (list) => {
      if (!list.length) return; const px = (t) => box.left + geo.nodes[t.dataset.tag][0] * box.W; list.sort((a, b) => px(a) - px(b));
      const ws = list.map((t) => t.offsetWidth), all = ws.reduce((a, v) => a + v + 6, -6), e = geo.nodes.two_even;
      let x = Math.max(box.left + (e[0] + e[2] / 2) * box.W + 4, list.reduce((a, t) => a + px(t), 0) / list.length - all / 2);
      const top = Math.min(...list.map((t) => { const b = geo.nodes[t.dataset.tag]; return box.top + (b[1] - b[3] / 2) * box.H; }));
      list.forEach((t, i) => { const h = t.offsetHeight, b = geo.nodes[t.dataset.tag], y = top - h - 14; seat(t, { x, y, w: ws[i], h, lx: Math.max(3, Math.min(ws[i] - 3, px(t) - x)), lh: box.top + (b[1] - b[3] / 2) * box.H - y - h }); x += ws[i] + 6; });
    };
    /* 标签互不遮挡：先放悬停的，再放主塔；其余相撞时往下让，让不开就暂时隐去 */
    const settle = (list) => {
      const cross = (p, q) => p.x < q.x + q.w + 4 && q.x < p.x + p.w + 4 && p.y < q.y + q.h + 4 && q.y < p.y + p.h + 4, put = [];
      list.forEach((t) => {
        let bad = put.find((q) => cross(t.at, q.at));
        if (bad && t.classList.contains('pin') && bad.classList.contains('pin')) { const y = bad.at.y + bad.at.h + 8; if (y + t.at.h <= t.at.top + 2) { seat(t, { ...t.at, y, lh: Math.max(0, t.at.top - y - t.at.h) }); bad = put.find((q) => cross(t.at, q.at)); } }
        t.classList.toggle('away', !!bad); if (!bad) put.push(t);
      });
    };
    const paint = () => {
      if (!geo) return;
      const show = hot || foc, pins = opt.pressed ? (sel ? [sel] : []) : opt.pins, minis = opt.pressed && box.mode === 'side' && box.W >= 1240 ? T.nodes.filter((n) => n.status === 'DECOMPOSED' && n.id !== T.root && n.id !== show && n.id !== sel) : [];
      const full = (p, c) => `<div class="tag glass s-${N[p].status}${c}${p === T.root ? ' crown' : ''}" data-tag="${p}">${p === T.root ? `<em>${rootDone}/${rootAll}</em>` : ''}${tagHTML(N[p])}</div>`;
      tags.innerHTML = (show && !pins.includes(show) ? full(show, ' hov') : '') + pins.map((p) => full(p, ' pin')).join('') + minis.map((n) => { const [a, b] = tally(n.id); return `<div class="tag mini glass s-${n.status}" data-tag="${n.id}"><b>÷${parseInt(n.title, 10)}</b><i>${a}/${b}</i></div>`; }).join('');
      $$('.tag:not(.mini)', tags).forEach(hang); const small = $$('.mini', tags); row(small.filter((t) => t.dataset.tag !== 'dvd_five')); row(small.filter((t) => t.dataset.tag === 'dvd_five')); settle($$('.tag', tags));
      $$('.fr', fx).forEach((g) => { const f = g.dataset.f; g.classList.toggle('on', f === hot || f === foc || f === sel); g.classList.toggle('foc', f === foc); g.classList.toggle('hit', !!hits && hits.has(f)); });
      const on = show || sel; $('.routes', fx).innerHTML = on ? chain(on).filter((k) => geo.paths[k]).map((k) => { const [a, b] = tally(k); return geo.paths[k].split('/').map((p) => `<polyline${a === b ? '' : ' class="part"'} points="${p}"/>`).join(''); }).join('') : '';
      el.classList.toggle('filt', !!hits); hots.querySelectorAll('button').forEach((b) => { if (opt.pressed) b.setAttribute('aria-pressed', b.dataset.node === sel); });
    };
    const setHot = (nid) => { if (hot !== nid) { hot = nid; paint(); } };
    /* 触屏上物件很密：按离哪个物件最近来判定，不受热区边界影响；塔只在没有别的物件时才算 */
    const near = (e) => {
      const r = plane.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      return T.nodes.map((n) => {
        const b = geo.nodes[n.id], ax = Math.abs(x - b[0] * box.W), ay = Math.abs(y - b[1] * box.H), w = b[2] * box.W / 2, h = b[3] * box.H / 2;
        return { id: n.id, d: Math.hypot(Math.max(ax - w, 0), Math.max(ay - h, 0)) + (n.id === T.root ? 6 : 0), c: Math.hypot(ax / w, ay / h) };
      }).filter((o) => o.d < 24).sort((p, q) => p.d - q.d || p.c - q.c)[0]?.id;
    };
    el.addEventListener('click', (e) => { const t = e.target.closest('[data-node],[data-tag]'), own = t && (t.dataset.node || t.dataset.tag), touch = e.detail > 0 && e.pointerType !== 'mouse' && !t?.dataset.tag, nid = own && !touch ? own : near(e) || own; if (nid) opt.pick(nid, btn(nid)); });
    el.addEventListener('pointerover', (e) => { if (e.pointerType === 'mouse') { const t = e.target.closest('[data-node],[data-tag]'); setHot(t ? t.dataset.node || t.dataset.tag : null); } });
    el.addEventListener('pointerleave', () => setHot(null));
    hots.addEventListener('focusin', (e) => { if (e.target.matches(':focus-visible')) { foc = e.target.dataset.node; paint(); } });
    hots.addEventListener('focusout', () => { if (foc) { foc = null; paint(); } });

    const layout = () => {
      const o = opt.fit(); box = o; const k = o.kind; geo = SCENES[k];
      if (k !== kind) { kind = k; draw(); }
      Object.assign(plane.style, { left: `${o.left}px`, top: `${o.top}px`, width: `${o.W}px`, height: `${o.H}px` });
      const m = $('.mirror', el); m.hidden = o.left <= 0; Object.assign(m.style, { left: `${o.left - o.W + 1}px`, top: `${o.top}px`, width: `${o.W}px`, height: `${o.H}px` });
      placeHots(); paint();
    };
    /* 开场：光从已验证的拱门沿地面光路走到主塔一次，塔身光环落定。只用透明度 */
    const run = () => {
      if (calm.matches) return; const g = $('.run', fx), W = geo.w === 2560 ? 1 : .62, last = [];
      const at = { 3: 350, 2: 1050, 1: 1900 };
      T.nodes.forEach((n) => {
        if (!geo.paths[n.id] || (n.status !== 'VERIFIED' && n.status !== 'DECOMPOSED')) return;
        const segs = [];
        for (const pts of geo.paths[n.id].split('/').map((q) => q.split(' ').map((p) => p.split(',').map(Number)))) for (let i = 1; i < pts.length; i++) { const [a, b] = [pts[i - 1], pts[i]], c = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / (26 * W))); for (let j = 0; j < c; j++) segs.push([a[0] + (b[0] - a[0]) * j / c, a[1] + (b[1] - a[1]) * j / c, a[0] + (b[0] - a[0]) * (j + 1) / c, a[1] + (b[1] - a[1]) * (j + 1) / c]); }
        const depth = chain(n.id).length - 1, start = n.status === 'VERIFIED' && depth === 1 ? 1500 : at[Math.min(depth, 3)] ?? 350, span = n.status === 'VERIFIED' ? 700 : 480;
        segs.forEach((s, i) => { const ln = document.createElementNS('http://www.w3.org/2000/svg', 'path'); ln.setAttribute('d', `M${s.map((v) => v.toFixed(1)).join(' ').replace(/^(\S+ \S+) /, '$1L')}`); g.append(ln); last.push(ln.animate([{ opacity: 0 }, { opacity: .95, offset: .18 }, { opacity: 0 }], { duration: 620, delay: start + span * i / segs.length, fill: 'both', easing: 'ease-out' }).finished); });
      });
      const [cx, cy, rx, ry] = geo.ring, ring = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
      Object.entries({ cx, cy, rx, ry }).forEach(([k, v]) => ring.setAttribute(k, v)); ring.style.transformOrigin = `${cx}px ${cy}px`; g.append(ring);
      last.push(ring.animate([{ opacity: 0, transform: 'translateY(-46px) scale(1.16)' }, { opacity: .9, offset: .55 }, { opacity: .9, transform: 'none', offset: .75 }, { opacity: 0, transform: 'none' }], { duration: 1700, delay: 2250, fill: 'both', easing: 'cubic-bezier(.2,.7,.2,1)' }).finished);
      Promise.allSettled(last).then(() => { g.innerHTML = ''; });
    };
    return { layout, run, select(nid) { sel = nid; paint(); }, filter(s) { hits = s; paint(); }, btn, get box() { return box; } };
  };

  /* ---------- 节点详情 ---------- */
  const KW = /\b(theorem|by|have|obtain|exact|rcases|with)\b/g, lean = (s) => esc(s).replace(KW, '<b>$1</b>');
  const ACT = { OPEN: ['认领节点', '提交证明', '提出拆分'], LEASED: ['提交证明', '报告失败'], NEEDS_REPLAN: ['重新拆解', '添加指引'], DECOMPOSED: ['重新拆解'], VERIFIED: [] };
  const detail = (id, tg = 'h2', link) => {
    const n = N[id], c = kids(id), [a, b] = tally(id), up = N[n.parent];
    const facts = [n.status === 'VERIFIED' && ['证明者', n.by], n.status === 'LEASED' && ['认领者', n.by], n.leaseMin && ['租约剩余', `${n.leaseMin} 分钟`], n.status === 'DECOMPOSED' && ['底层引理已验证', `${a} / ${b}`], n.failures && ['失败', `${n.failures} 次`], ['层级', `第 ${chain(id).length} 层`], ['难度档', n.tier], n.ms && ['验证耗时', `${n.ms} ms`]].filter(Boolean);
    const sub = tg === 'h2' ? 'h3' : 'h4', go = (k) => `<li><button type="button" class="s-${k.status}" data-go="${k.id}">${mark(k.status)}<span>${tex(k.title)}</span><em>${ST[k.status]}</em></button></li>`;
    return `<article class="det s-${n.status}"><header><${tg} class="det-t" tabindex="-1">${tex(n.title)}</${tg}><p>${state(n.status)}<code>${n.id}</code></p></header>
      <dl class="facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      ${n.guidance ? `<section><${sub}>指引</${sub}><p>${n.guidance.search(POW) >= 0 ? tex(n.guidance) : seg(n.guidance)}</p></section>` : ''}
      <div class="acts">${ACT[n.status].map((x, i) => `<button type="button" class="btn${i ? ' q' : ''}" data-demo>${x}</button>`).join('')}${link ? `<a class="btn q" href="#/workbench">在工作台查看</a>` : ''}<button type="button" class="btn q" data-copy="${esc(n.id)}" data-what="节点 ID">复制节点 ID</button></div>
      <section><${sub}>Lean 命题</${sub}><pre>${lean(n.statement)}</pre></section>
      ${n.proof ? `<section><${sub}>证明代码</${sub}><pre>${lean(n.proof)}</pre></section>` : ''}
      ${up ? `<section><${sub}>上级</${sub}><ul class="rel">${go(up)}</ul></section>` : ''}${c.length ? `<section><${sub}>子引理</${sub}><ul class="rel">${c.map(go).join('')}</ul></section>` : ''}</article>`;
  };

  /* ---------- 首页 ---------- */
  let current = null, booted = false, wsel = 'five_mod3', filter = 'ALL', docked = null;
  const home = $('#v-home'), on = L.online;
  const [claim, rest] = [S.tagline.slice(0, S.tagline.indexOf('，')), S.tagline.slice(S.tagline.indexOf('，') + 1)], cutAt = claim.indexOf('拆成') + 2;
  home.innerHTML = `
    <section class="hero" id="hero" aria-label="${S.name} 证明广场">
      <div class="copy" id="copy">
        <div class="pitch"><h1 tabindex="-1"><span class="name">${S.name}</span><span class="vh">，</span><span class="big"><span class="l1">${claim.slice(0, cutAt)}</span><span class="l2"><svg viewBox="0 0 100 60" aria-hidden="true"><path d="M1-16v26l24 24h62"/><path class="pt" d="m88 24 9 3v14h-9z"/></svg><span>${claim.slice(cutAt)}</span></span></span></h1>
        <p class="lead">${seg(rest)}</p></div>
        <div class="more"><p class="online"><b>${on.total}</b> 人在线<span class="eg">示例数据</span></p><p class="links"><a class="btn go" href="#/join">接入</a><a href="#/workbench">工作台<span class="cnt">${T.nodes.length} 个节点</span></a><a href="#/monitor">监控</a><a href="${S.feedback}" target="_blank" rel="noopener">反馈问题</a></p></div>
        <section class="console glass" id="join" aria-labelledby="h-join"><h2 id="h-join" tabindex="-1">接入</h2><div class="tabs" role="tablist" aria-label="操作系统">${PM.platforms.map((p) => `<button type="button" role="tab" id="tab-${p.id}" aria-controls="panel" data-os="${p.id}">${p.label}</button>`).join('')}</div><div id="panel" role="tabpanel"></div></section>
      </div>
      <div class="dock glass" id="dock" role="region" aria-label="节点详情" hidden></div>
      ${sceneHTML('plaza')}
    </section>
    <section class="steps wrap" aria-labelledby="h-steps"><h2 id="h-steps">接入步骤</h2><ol>${PM.steps.map((s, i) => `<li><i aria-hidden="true">${i + 1}</i><h3>${esc(s.title)}</h3><p>${seg(s.text)}</p></li>`).join('')}</ol><p class="note">${seg(S.installNote)}</p></section>
    <section class="roles" aria-labelledby="h-roles"><div class="wrap"><h2 id="h-roles">角色</h2><ul>${PM.roles.map((r) => `<li><div class="gate"><h3>${r.name}</h3><b>${r.title}</b><p>${seg(r.text)}</p><span><em>${on[r.name]}</em> 人在线</span></div></li>`).join('')}</ul></div></section>
    <section class="qq hall" aria-labelledby="h-qq"><img data-art="hall" alt="" loading="lazy"><div class="veil"></div><div class="wrap"><div class="qq-in"><img src="${S.qr}" width="168" height="168" alt="${S.name} QQ 群二维码"><div><h2 id="h-qq">QQ 群</h2><p class="qqn">${S.qq}</p><p class="acts"><button type="button" class="btn" data-copy="${S.qq}" data-what="群号">复制群号</button><a class="btn q" href="${S.qqUrl}" target="_blank" rel="noopener">打开加群链接</a></p></div></div></div></section>`;

  const clear = () => { const t = $('#top'), n = $('.notice'), r = n ? n.getBoundingClientRect() : null; return { safe: under(), head: t.offsetTop + t.offsetHeight + 8, note: r ? r.right : 0 }; };
  const under = () => { const e = $(notes.length ? '#notices' : '#top'); return e.offsetTop + e.offsetHeight + 8; };
  const PAD = () => (vw() < 700 ? 20 : Math.max(24, Math.min(56, vw() * .03)));
  /* 首屏三种构图：侧栏（文字压在左侧楼体上）、叠放（横图在上）、竖图 */
  const homeFit = () => {
    const sw = vw(), hero = $('#hero'), pad = PAD(), E = EDGE.wide; let o, mode;
    if (isTall()) { const H = sw * 16 / 9; mode = 'tall'; o = { kind: 'tall', W: sw, H, left: 0, top: 0, sh: H }; }
    else {
      /* 侧栏至少要 344px；高度给出的画面太宽时缩小画面，而不是放弃侧栏 */
      const tall = Math.max(innerHeight, 620), W = Math.min(Math.min(Math.max(tall, sw * 9 / 16), (tall - 56) / (E.low - .02)) * 16 / 9, (sw - 344 - pad - 24) / (1 - E.left)), H = W * 9 / 16, left = sw - W;
      if (sw >= 1180 && H >= 620) { const sh = Math.min(tall, H); mode = 'side'; o = { kind: 'wide', W, H, left, top: Math.max(-.02 * H, Math.min(0, sh - 56 - E.low * H), sh - H), sh, col: Math.min(left + E.left * W - pad - 24, 500) }; }
      else { const w = Math.min(sw / .82, Math.max(sw / .92, innerHeight * 1.5)), h = w * 9 / 16; mode = 'stack'; o = { kind: 'wide', W: w, H: h, left: sw - w, top: 0, sh: h * .95 }; }
    }
    hero.className = `hero is-${mode}${mode === 'side' && o.sh < 760 ? ' is-low' : ''}${docked && mode === 'side' ? ' docked' : ''}`; hero.style.setProperty('--sh', `${Math.round(o.sh)}px`); hero.style.setProperty('--pad', `${pad}px`); hero.style.setProperty('--col', `${Math.round(o.col || 0)}px`); hero.style.setProperty('--gate', `${Math.round(o.top + E.gate * o.H)}px`);
    return { ...o, sw, ...clear(), min: mode === 'side' ? pad + o.col + 14 : 12, mode };
  };
  const openHome = (id) => {
    wsel = id;
    if (plaza.box.mode !== 'side') { openSheet(detail(id, 'h2', true)); return; }
    const d = $('#dock'), was = docked; docked = id; d.className = `dock glass s-${N[id].status}`; d.style.top = `${under()}px`; plaza.select(id);
    d.innerHTML = `<button type="button" class="ib x" data-undock aria-label="关闭详情">${CLOSE}</button>${detail(id, 'h2', true)}`; d.hidden = false; $('#copy').inert = true; $('#hero').classList.add('docked'); d.scrollTop = 0;
    if (!was && !calm.matches) d.animate([{ opacity: 0, transform: 'translateX(-14px)' }, { opacity: 1, transform: 'none' }], { duration: 200, easing: 'ease-out' });
    $('.det-t', d).focus({ preventScroll: true });
  };
  const undock = (foc) => { if (!docked) return; const id = docked; docked = null; $('#dock').hidden = true; $('#copy').inert = false; $('#hero').classList.remove('docked'); plaza.select(null); if (foc) plaza.btn(id).focus({ preventScroll: true }); };
  const plaza = makeScene('plaza', { fit: homeFit, pins: ['pow_five_sub_self', 'five_mod3'], pick: openHome });

  const guess = /Win/i.test(navigator.platform || '') ? 'windows' : /Mac/i.test(navigator.platform || '') ? 'macos' : 'linux';
  const setOS = (id, foc) => {
    const p = PM.platforms.find((x) => x.id === id);
    $$('[data-os]').forEach((b) => { const o = b.dataset.os === id; b.setAttribute('aria-selected', o); b.tabIndex = o ? 0 : -1; if (o && foc) b.focus(); });
    $('#panel').setAttribute('aria-labelledby', 'tab-' + id);
    $('#panel').innerHTML = `<div class="cmd"><code><span aria-hidden="true">${esc(p.prompt)} </span>${esc(p.command).replace(/([^:/]\/)(?=\w)/g, '$1<wbr>').replace(/\| \w+$/, '<span class="nw">$&</span>')}</code><button type="button" class="btn" data-copy="${esc(p.command)}" data-what="安装命令">复制命令</button></div><p>${seg(p.hint)}<span class="nw">需要 ${esc(S.requires)}。</span></p>`;
  };
  setOS(guess);
  $('.tabs').addEventListener('click', (e) => { const b = e.target.closest('[data-os]'); if (b) setOS(b.dataset.os); });
  $('.tabs').addEventListener('keydown', (e) => { const l = PM.platforms.map((p) => p.id), i = l.indexOf(e.target.dataset.os), k = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: l.length - 1 }[e.key]; if (k === undefined) return; e.preventDefault(); setOS(l[(k + l.length) % l.length], true); });

  /* ---------- 监控 ---------- */
  const mon = $('#v-monitor'), when = (i) => (i === 23 ? '最近 1 小时' : `${23 - i} 小时前`), PEAK = 11;
  const kv = (o) => o.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('');
  const bars = L.hourly.map(([a, b], i) => `<div class="col" data-i="${i}"><span>${a + b || ''}</span>${b ? `<i class="no" style="height:calc(var(--u)*${b})"></i>` : ''}${a ? `<i class="ok" style="height:calc(var(--u)*${a})"></i>` : ''}</div>`).join('');
  mon.innerHTML = `
    <section class="band hall" aria-labelledby="h-mon"><img data-art="hall" alt=""><div class="veil"></div><div class="wrap"><h1 id="h-mon" tabindex="-1">监控</h1><p class="sub">数据截至 <time>${L.updated}</time><span class="eg">示例数据</span></p><p class="sub">刷新间隔 ${L.refreshSec} 秒，<span class="nw">演示版不刷新</span></p>
      <ul class="alerts" aria-label="告警">${L.alerts.map((a) => `<li class="glass ${a.level === '注意' ? 's-NEEDS_REPLAN' : 's-DECOMPOSED'}"><b>${a.level}</b><span>${seg(a.text)}</span>${a.text.startsWith('five_mod4') ? '<button type="button" class="btn q" data-open="five_mod4">查看节点</button>' : ''}</li>`).join('')}</ul></div></section>
    <svg class="rails" aria-hidden="true"></svg><div class="wrap floor">
      <section class="pnl glass verify" id="p-ver" aria-labelledby="h-ver"><header><h2 id="h-ver">验证通过率</h2><p class="huge">${L.verify.passRate}<small>%</small></p><dl class="inl">${kv([['近 24 小时验证', `${L.verify.runs} 次`], ['通过', L.verify.passed], ['未通过', L.verify.runs - L.verify.passed], ['编译用时', `${fmt(L.verify.compileSeconds)} 秒`]])}</dl></header>
        <div class="key"><span><i class="ok"></i>通过</span><span><i class="no"></i>未通过</span><output id="read"></output></div>
        <div class="chart" id="chart" tabindex="0" role="group" aria-label="近 24 小时每小时验证次数，用左右方向键逐小时查看"><div class="ax" aria-hidden="true">${[0, 5, 10].map((v) => `<span style="bottom:calc(var(--u)*${v})">${v}</span>`).join('')}</div>
          <div class="plot" style="--n:${PEAK}">${[5, 10].map((v) => `<s style="bottom:calc(var(--u)*${v})"></s>`).join('')}${bars}</div><div class="refl" aria-hidden="true">${bars}</div>
          <div class="xt" aria-hidden="true">${[0, 5, 11, 17, 23].map((i) => `<span style="left:${(i + .5) / 24 * 100}%">${i === 23 ? '最近' : `${23 - i} 小时前`}</span>`).join('')}</div></div>
        <details><summary>以表格查看每小时数据</summary><div class="tw" tabindex="0" role="region" aria-label="每小时数据表"><table><thead><tr><th scope="col">时间</th><th scope="col">通过</th><th scope="col">未通过</th></tr></thead><tbody>${L.hourly.map(([a, b], i) => `<tr><th scope="row">${when(i)}</th><td>${a}</td><td>${b}</td></tr>`).join('')}</tbody></table></div></details></section>
      <section class="pnl glass slots" id="p-slot" aria-labelledby="h-slot"><h2 id="h-slot">编译槽位</h2><p class="huge">${L.slots.busy}<small>/${L.slots.total}</small></p>
        <ol>${Array.from({ length: L.slots.total }, (_, i) => { const b = i < L.slots.busy; return `<li class="${b ? 's-LEASED' : 's-OPEN'}"><svg viewBox="0 0 44 78" aria-hidden="true"><path class="post" d="M3 8 9 3v72H3zM35 14l6-5v66h-6z"/><path class="pl" d="M11 12 33 19v32H11z"/><path class="sill" d="M11 58h22M11 72h22"/></svg><span>${b ? '编译中' : '空闲'}</span></li>`; }).join('')}</ol>
        <dl class="grid">${kv([['运行中', L.slots.running], ['排队', L.slots.queued], ['已完成', L.slots.done], ['失败', L.slots.failed]])}</dl></section></div>
    <section class="wall"><div class="wrap">
      <section aria-labelledby="h-on"><h2 id="h-on">在线 <b>${on.total}</b></h2><p class="hint">近 ${L.windowMin} 分钟活跃</p><dl>${kv(PM.roles.map((r) => [r.name, on[r.name]]))}</dl></section>
      <section aria-labelledby="h-tk"><h2 id="h-tk">任务 <b>${L.tasks.total}</b></h2><dl>${kv([['进行中', L.tasks.active], ['已合并', L.tasks.merged], ['开放节点', L.tasks.openNodes], ['证明中节点', L.tasks.leasedNodes]])}</dl></section>
      <section aria-labelledby="h-oc"><h2 id="h-oc">成果</h2><dl>${kv([['已验证叶子', L.outcomes.verifiedLeaves], ['采纳拆分', L.outcomes.acceptedDecompositions], ['验证代码行数', fmt(L.outcomes.verifiedLines)], ['协助交接', L.outcomes.assistedHandoffs]])}</dl></section></div></section>
    <div class="deck"><div class="wrap two">
      <section class="pnl glass" id="p-list" aria-labelledby="h-list"><h2 id="h-list">任务进度</h2><p class="hint">列出 ${PM.taskList.length} 个任务，共 ${L.tasks.total} 个</p><ul class="tasks">${PM.taskList.map((t) => { const m = t.done === t.total; return `<li class="${m ? 's-VERIFIED' : 's-DECOMPOSED'}"><button type="button" data-task="${t.id}">${esc(t.module).replace(/\./g, '.<wbr>')}</button><p class="meta"><code>${t.id}</code><span>${t.owner} 负责</span><span>优先级 ${t.priority}</span></p><p class="tst">${mark(m ? 'VERIFIED' : 'DECOMPOSED')}${t.status}</p><p class="num"><b>${t.done}</b>/${t.total}</p><div class="way" role="img" aria-label="已验证 ${t.done} / ${t.total}"><i style="width:${t.done / t.total * 100}%"></i></div></li>`; }).join('')}</ul></section>
      <section class="pnl glass" id="p-lb" aria-labelledby="h-lb"><h2 id="h-lb">贡献排行</h2><p class="hint">${seg(PM.scoring)}</p><table class="lb"><thead><tr><th scope="col">名次</th><th scope="col">成员</th><th scope="col" class="n">叶子</th><th scope="col" class="n">拆分</th><th scope="col" class="n">积分</th></tr></thead><tbody>${PM.leaderboard.map((m, i) => `<tr class="${m.online ? '' : 'off'}"><td>${i + 1}</td><th scope="row">${m.member}<small>${m.online ? '在线' : '离线'}</small></th><td class="n">${m.leaves}</td><td class="n">${m.splits}</td><td class="n"><b>${m.score}</b></td></tr>`).join('')}</tbody></table></section></div></div>
    <section class="act hall" aria-labelledby="h-act"><img data-art="hall" alt="" loading="lazy"><div class="veil"></div><div class="wrap"><h2 id="h-act">最近动态</h2><ol>${PM.activity.map((a) => `<li class="s-${a.what === '验证通过' ? 'VERIFIED' : a.what === '认领' ? 'LEASED' : 'DECOMPOSED'}">${mark(a.what === '验证通过' ? 'VERIFIED' : a.what === '认领' ? 'LEASED' : 'DECOMPOSED')}<p><b>${a.who}</b> ${a.what}</p><button type="button" data-open="${a.node}"><code>${a.node}</code></button><time>${a.when}</time></li>`).join('')}</ol></div></section>`;

  const chart = $('#chart'); let ci = 23;
  const setCol = (i, say) => { ci = Math.max(0, Math.min(23, i)); $$('.col', chart).forEach((c) => c.classList.toggle('on', +c.dataset.i === ci)); const [a, b] = L.hourly[ci], o = $('#read'); o.setAttribute('aria-live', say ? 'polite' : 'off'); o.textContent = `${when(ci)}：通过 ${a}，未通过 ${b}`; };
  setCol(23);
  ['pointerover', 'pointerdown'].forEach((t) => chart.addEventListener(t, (e) => { const c = e.target.closest('.col'); if (c) setCol(+c.dataset.i); }));
  chart.addEventListener('keydown', (e) => { const k = { ArrowRight: ci + 1, ArrowLeft: ci - 1, Home: 0, End: 23 }[e.key]; if (k === undefined) return; e.preventDefault(); setCol(k, true); });

  /* 长廊地面的两条光线从画面底边走出来，转折后成为两块面板的侧边 */
  const HALL = { r: 2560 / 900, violet: [310 / 2560, -580 / 365], cyan: [1905 / 2560, 850 / 365] };
  const layMonitor = () => {
    const band = $('.band', mon), w = band.clientWidth, h = band.clientHeight, W = Math.max(w, h * HALL.r), im = $('img', band), left = w < 700 ? Math.min(0, w * .62 - W * .38) : 0, wide = innerWidth >= 1000;
    const m = mon.getBoundingClientRect(), rc = (sel) => { const o = $(sel, mon).getBoundingClientRect(); return { l: o.left - m.left + 1, r: o.right - m.left - 1, t: o.top - m.top, b: o.bottom - m.top }; }, ver = rc('#p-ver');
    /* 宽屏把画面往下移，让画中的紫线刚好落在面板左边，不必折返 */
    const sink = wide ? Math.max(0, Math.min(W / HALL.r - h, (ver.l - HALL.violet[0] * W) / -HALL.violet[1] + 22)) : 0;
    im.style.cssText = `width:${W}px;height:${W / HALL.r}px;left:${left}px;top:${h - W / HALL.r + sink}px`;
    const svg = $('.rails', mon); svg.style.display = wide ? '' : 'none'; if (!wide) return;
    const slot = rc('#p-slot'), list = rc('#p-list'), lb = rc('#p-lb'), act = rc('.act ol'), bend = ver.t - 14, up = 76, out = Math.min(26, ver.l - 8);
    /* 从画面底边上方 76px 开始与画中的光线重合，只朝面板外缘走：先碰到外缘就在交点转为竖直，否则在面板上方拐一次 */
    const start = ([x0, k], to) => {
      const x = x0 * W + left - k * sink, hit = h + (to - x) / k; if (hit < h - up) return `M${to} ${h}`;
      return `M${x - k * up} ${h - up}${hit <= bend ? `L${to} ${hit}` : `L${x + k * (bend - h)} ${bend}H${to}`}`;
    };
    const aside = (x, d, from, to) => `V${from + 8}l${d * out} ${out * .7}V${to - 8 - out * .7}L${x} ${to - 8}`;
    svg.setAttribute('viewBox', `0 0 ${m.width} ${m.height}`); svg.setAttribute('width', m.width); svg.setAttribute('height', m.height);
    svg.innerHTML = [['v', `${start(HALL.violet, ver.l)}${aside(ver.l, -1, ver.b, list.t)}V${list.b + 8}l${-out} ${out * .7}V${act.t - 6}l16 16H${act.l - 2}`], ['c', `${start(HALL.cyan, slot.r)}${aside(slot.r, 1, slot.b, lb.t)}V${lb.b}`]].map(([c, d]) => `<path class="g ${c}" d="${d}"/><path class="${c}" d="${d}"/>`).join('');
  };

  /* ---------- 工作台 ---------- */
  const work = $('#v-workbench'), task = PM.taskList.find((t) => t.id === T.task), count = (s) => T.nodes.filter((n) => n.status === s).length;
  work.innerHTML = `
    <section class="lab" id="lab" aria-labelledby="h-work"><div class="lab-t"><h1 id="h-work" tabindex="-1">${esc(T.module).replace('.', '.<wbr>')}</h1><p class="sub"><code>${T.task}</code><span>${T.owner} 负责</span><span>优先级 ${task.priority}</span></p><p class="prog"><b>${rootDone}/${rootAll}</b> 底层引理已验证<span class="eg">示例数据</span></p></div>${sceneHTML('map')}</section>
    <svg class="rails" aria-hidden="true"></svg><div class="deck"><div class="wrap desk"><div class="tree"><div class="chips" role="group" aria-label="按状态筛选"><button type="button" data-f="ALL">全部 <b>${T.nodes.length}</b></button>${Object.keys(ST).map((s) => `<button type="button" class="s-${s}" data-f="${s}">${mark(s)}${ST[s]} <b>${count(s)}</b></button>`).join('')}</div><p class="hint" id="ctx" aria-live="polite"></p><ul id="rows" aria-label="证明树"></ul></div><aside class="insp glass" id="insp" aria-label="节点详情"></aside></div></div>`;
  /* 逐层缩进的光路：竖线是上级的光路，折角接到本节点，颜色与虚实随状态。层数不限 */
  const renderTree = () => {
    const hit = filter === 'ALL' ? null : new Set(T.nodes.filter((n) => n.status === filter).map((n) => n.id)), show = hit && new Set([...hit].flatMap(chain)), out = [];
    const walk = (n, rails, last) => {
      const d = rails.length, c = kids(n.id).filter((k) => !show || show.has(k.id)), [a, b] = tally(n.id);
      out.push(`<li class="s-${n.status}${hit && !hit.has(n.id) ? ' ctx' : ''}${c.length ? ' has' : ''}" style="--d:${d}">${rails.slice(0, -1).map((r, i) => (r ? `<i class="rl" style="--k:${i + 1}"></i>` : '')).join('')}${d ? `<i class="rl${last ? ' end' : ''}" style="--k:${d}"></i><svg class="el" viewBox="0 0 24 24" aria-hidden="true"><path d="M1 0v3l9 9h14"/></svg>` : ''}<button type="button" data-row="${n.id}"${n.id === wsel ? ' aria-current="true"' : ''}>${mark(n.status)}<span class="t"><b>${tex(n.title)}</b><code>${n.id}</code></span><span class="w">${n.status === 'DECOMPOSED' ? `${a}/${b}` : n.by || ''}</span><span class="s">${ST[n.status]}</span><span class="vh">第 ${d + 1} 层</span></button></li>`);
      c.forEach((k, i) => walk(k, [...rails, i < c.length - 1], i === c.length - 1));
    };
    walk(N[T.root], [], true); $('#rows').innerHTML = out.join('');
    $('#ctx').textContent = hit ? `${ST[filter]} ${hit.size} 个，淡色行是所属上级` : `${T.nodes.length} 个节点，第 1 层是原定理`;
    $$('[data-f]').forEach((b) => b.setAttribute?.('aria-pressed', b.dataset.f === filter)); map.filter(hit);
  };
  const labFit = () => {
    const sw = vw(), lab = $('#lab'), pad = Math.max(PAD(), $('.desk', work).getBoundingClientRect().left + (sw >= 1000 ? parseFloat(getComputedStyle($('.desk', work)).paddingLeft) : 0)), E = EDGE.wide, room = clear().head + 66; let o, mode;
    /* 最远一排拱门上方留出一张标签的高度 */
    if (isTall()) { const H = sw * 16 / 9, head = Math.max(under() + 4, room + (notes.length ? 44 : 0)), top = head - EDGE.tall.gate * H; mode = 'tall'; o = { kind: 'tall', W: sw, H, left: 0, top, sh: head + (EDGE.tall.low - EDGE.tall.gate + .015) * H }; }
    else {
      const head = Math.max(under() + 8, room), side = sw >= 1000, cap = head + Math.max(284, innerHeight * .48 - 96), W0 = sw / (side ? 1 : .92), H = Math.min(W0 * 9 / 16, side ? (cap - head) / (E.low + .025 - E.gate) : 1e4), W = H * 16 / 9;
      mode = side ? 'side' : 'stack'; o = { kind: 'wide', W, H, left: sw - W, top: head - E.gate * H, sh: head + (E.low + .025 - E.gate) * H };
    }
    lab.className = `lab is-${mode}`; lab.style.setProperty('--sh', `${Math.round(o.sh)}px`); lab.style.setProperty('--pad', `${Math.round(pad)}px`); lab.style.setProperty('--col', `${Math.round(o.left + E.left * o.W - pad - 20)}px`);
    return { ...o, sw, ...clear(), min: 12, mode };
  };
  const twoCol = () => innerWidth >= 1000;
  /* 广场外圈的光从画面里接出来，沿左缘走到证明树的第一层 */
  const layDesk = () => {
    map.layout(); const svg = $('.rails', work), on = twoCol(); svg.style.display = on ? '' : 'none'; if (!on) return;
    const m = work.getBoundingClientRect(), b = map.box, k = b.W / 2560, d = $('.desk', work).getBoundingClientRect().top - m.top, r = $('#rows .mk').getBoundingClientRect(), x = Math.max(8, r.left - m.left - 38), y = r.top - m.top + r.height / 2;
    const p = (a, c) => [b.left + a * k, b.top + c * k], [x1, y1] = p(892, 1160), turn = d + 10, dd = `M${p(880, 1100).join(' ')}L${x1} ${y1}L${x1 - (turn - y1)} ${turn}H${x + 14}L${x} ${turn + 14}V${y - 12}l12 12H${r.left - m.left - 7}`;
    svg.setAttribute('viewBox', `0 0 ${m.width} ${m.height}`); svg.setAttribute('width', m.width); svg.setAttribute('height', m.height); svg.innerHTML = `<path class="g v" d="${dd}"/><path class="v" d="${dd}"/>`;
  };
  const pick = (id, sheet = true) => {
    wsel = id; if (filter !== 'ALL' && N[id].status !== filter) { filter = 'ALL'; renderTree(); }
    $$('[data-row]').forEach((b) => (b.dataset.row === id ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current')));
    map.select(id); $('#insp').innerHTML = detail(id); $('#insp').scrollTop = 0; $('#insp').className = `insp glass s-${N[id].status}`;
    if (sheet && !twoCol()) openSheet(detail(id));
  };
  const map = makeScene('map', { fit: labFit, pins: [], pressed: true, pick: (id) => pick(id) });

  /* ---------- 弹出详情：打开时写入一条历史，返回键先关闭它 ---------- */
  const sheet = $('#sheet');
  const openSheet = (html) => {
    $('#sheetIn').innerHTML = `<button type="button" class="ib x" data-x aria-label="关闭详情">${CLOSE}</button>${html}`; sheet.className = `glass ${$('.det', sheet).className.match(/s-\w+/)[0]}`;
    if (!sheet.open) { sheet.showModal(); history.pushState({ sheet: 1, k: entry }, ''); } sheet.scrollTop = 0; $('.det-t', sheet).focus({ preventScroll: true });
  };
  const closeSheet = () => { if (history.state?.sheet) history.back(); else sheet.close(); };
  sheet.addEventListener('cancel', (e) => { e.preventDefault(); closeSheet(); });
  sheet.addEventListener('close', () => document.body.append($('#toast')));
  addEventListener('popstate', () => { if (sheet.open && !history.state?.sheet) sheet.close(); });

  /* ---------- 公告 ---------- */
  let notes = PM.notices.filter((n) => !(store.get('pm-cyberpunk-notes') || '').includes(n.text));
  const renderNotes = () => {
    const box = $('#notices'), n = notes[0]; box.hidden = !n; rootEl.classList.toggle('noted', !!n); if (!n) { box.innerHTML = ''; return; }
    const pos = PM.notices.filter((x) => notes.includes(x)).indexOf(n) + 1;
    box.innerHTML = `<div class="notice glass ${n.level === '注意' ? 's-NEEDS_REPLAN' : 's-DECOMPOSED'}"><b>${n.level}</b><span>${seg(n.text)}</span>${notes.length > 1 ? `<button type="button" class="ib nx" data-next aria-label="下一条公告，当前第 ${pos} 条，共 ${notes.length} 条">${pos}/${notes.length}${NEXT}</button>` : ''}<button type="button" class="ib" data-note aria-label="关闭这条${n.level}">${CLOSE}</button></div>`;
  };

  /* ---------- 顶栏、页脚、主题 ---------- */
  $('#nav').innerHTML = PM.nav.map((n) => (n.href ? `<a href="${n.href}"${n.href === '#/join' ? ' class="cta"' : ''}>${n.label}</a>` : `<button type="button" data-missing>${n.label}</button>`)).join('');
  Object.assign($('#gh'), { href: S.repo, target: '_blank', rel: 'noopener' });
  $('#foot').innerHTML = `<div class="wrap"><p>${S.name} 设计演示。<span class="nw">成员、任务与数字均为示例数据。</span></p><p><a href="${S.repo}" target="_blank" rel="noopener">GitHub</a><a href="${S.feedback}" target="_blank" rel="noopener">反馈问题</a></p></div>`;
  const themeBtn = () => {
    const d = theme() === 'dark', lab = d ? '切换到浅色' : '切换到深色', b = $('#theme'); b.setAttribute('aria-label', lab); b.title = lab;
    b.innerHTML = d ? '<svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="10" cy="10" r="3.6" fill="currentColor"/><path d="M10 1.5v2.6M10 15.9v2.6M1.5 10h2.6M15.9 10h2.6M4 4l1.8 1.8M14.2 14.2 16 16M16 4l-1.8 1.8M5.8 14.2 4 16" stroke="currentColor" stroke-width="1.6"/></svg>' : '<svg viewBox="0 0 20 20" aria-hidden="true"><path d="M16.8 12.3A7.4 7.4 0 0 1 7.7 3.2a7.4 7.4 0 1 0 9.1 9.1Z" fill="currentColor"/></svg>';
  };
  /* 新主题的图先解码，再连同配色一起切换，不露空白 */
  let turn = 0;
  const flip = async () => { const to = theme() === 'dark' ? 'light' : 'dark', me = ++turn; store.set('pm-cyberpunk-theme', to); const view = current, ready = await Promise.race([fetchArt(to), new Promise((r) => setTimeout(r, 1500))]); if (me !== turn) return; rootEl.dataset.theme = to; themeBtn(); setArt($('#v-' + current), view === current ? ready : null); };
  themeBtn();
  const menu = (open) => { $('#top').classList.toggle('open', open); $('#menu').setAttribute('aria-expanded', open); };

  document.addEventListener('click', async (e) => {
    const q = (s) => e.target.closest(s); let b;
    if (q('.skip')) { e.preventDefault(); $('#main').focus(); return; }
    if (q('#theme')) return flip();
    if (q('#menu')) return menu(!$('#top').classList.contains('open'));
    if (q('#nav a') || !q('#top')) menu(false);
    if ((b = q('a[href^="#/"]')) && !(e.ctrlKey || e.metaKey || e.shiftKey)) {
      const h = b.getAttribute('href');
      if (sheet.open) { e.preventDefault(); want = wsel; location.replace(h); return; }
      /* 已在当前地址时 hashchange 不会触发，直接重走路由 */
      if (b.closest('.det')) want = wsel;
      if (h === location.hash) { e.preventDefault(); route(true); return; }
    }
    if (q('[data-missing]')) return toast('演示版未包含此页');
    if (q('[data-demo]')) return toast('演示版：操作未提交');
    if (e.target === sheet || q('[data-x]')) return closeSheet();
    if (q('[data-undock]')) return undock(true);
    if ((b = q('[data-copy]'))) { const ok = await copy(b.dataset.copy); toast(ok ? `已复制${b.dataset.what}` : '复制失败，请手动选择文本'); if (ok) { b.dataset.t ??= b.textContent; b.style.minWidth = `${b.offsetWidth}px`; b.textContent = '已复制'; clearTimeout(b._t); b._t = setTimeout(() => { b.textContent = b.dataset.t; }, 1800); } return; }
    if (q('[data-note]')) { store.set('pm-cyberpunk-notes', (store.get('pm-cyberpunk-notes') || '') + notes.shift().text); renderNotes(); ($('[data-note]') || $('#main')).focus({ preventScroll: true }); relay(); return; }
    if (q('[data-next]')) { notes.push(notes.shift()); renderNotes(); $('[data-next]').focus({ preventScroll: true }); return; }
    if ((b = q('[data-task]'))) { if (b.dataset.task === T.task) location.hash = '#/workbench'; else toast('演示版未包含此任务'); return; }
    if ((b = q('[data-open]'))) { wsel = want = b.dataset.open; filter = 'ALL'; location.hash = '#/workbench'; return; }
    if ((b = q('[data-go]'))) {
      const id = b.dataset.go;
      if (current === 'home') return openHome(id);
      pick(id); if (!sheet.open) $('#insp .det-t').focus({ preventScroll: true }); return;
    }
    if ((b = q('[data-row]'))) return pick(b.dataset.row);
    if ((b = q('.chips [data-f]'))) { filter = b.dataset.f; const first = T.nodes.find((n) => n.status === filter); renderTree(); if (first && N[wsel].status !== filter) pick(first.id, false); }
  });
  document.addEventListener('keydown', (e) => { if (e.key !== 'Escape' || sheet.open) return; if ($('#top').classList.contains('open')) { menu(false); $('#menu').focus(); } else undock(true); });

  /* ---------- 路由 ---------- */
  const ROUTES = { '#/': ['home', '首页'], '#/join': ['home', '接入'], '#/monitor': ['monitor', '监控'], '#/workbench': ['workbench', '工作台'] };
  /* 每条历史记录各记一个滚动位置和焦点，返回时还原；新点开的页面从顶部开始 */
  let entry = null, want = null; const spot = (() => { try { return JSON.parse(sessionStorage.getItem('pm-cyberpunk-spot')) || {}; } catch { return {}; } })(), held = new Map();
  addEventListener('scroll', () => { if (entry && !sheet.open) spot[entry] = Math.round(scrollY); }, { passive: true });
  addEventListener('pagehide', () => { try { sessionStorage.setItem('pm-cyberpunk-spot', JSON.stringify(spot)); } catch { /* 存储不可用时不还原 */ } });
  const jump = (y) => scrollTo({ top: y, behavior: 'instant' });
  const toJoin = () => { jump($('#join').getBoundingClientRect().top + scrollY - $('#top').getBoundingClientRect().bottom - 20); };
  const relay = () => { if (current === 'home') { if (docked && homeFit().mode !== 'side') undock(); plaza.layout(); } else if (current === 'workbench') layDesk(); else layMonitor(); };
  const route = (again) => {
    const was = document.activeElement; if (entry && was && was !== document.body) held.set(entry, was);
    if (sheet.open) sheet.close(); menu(false); undock();
    let h = location.hash; if (!ROUTES[h]) { if (h && h !== '#') history.replaceState(null, '', '#/'); h = '#/'; }
    const back = again !== true && history.state?.k, y = back ? spot[back] : undefined; if (back) entry = back; else { entry = again === true && entry ? entry : `${Date.now()}${Math.random()}`; history.replaceState({ k: entry }, ''); }
    const [v, t] = ROUTES[h], fresh = current !== v; current = v; document.title = `${t} | ${S.name}`; rootEl.dataset.view = v;
    $$('.view').forEach((x) => { x.hidden = x.id !== 'v-' + v; });
    $$('#nav a').forEach((a) => (a.getAttribute('href') === h ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    if (fresh) { setArt($('#v-' + v)); if (v === 'workbench') { renderTree(); layDesk(); pick(wsel, false); } else relay(); }
    if (v === 'home' && !booted && h === '#/') { const im = $('#plaza .plane img'); (im.decode ? im.decode().catch(() => {}) : Promise.resolve()).then(() => current === 'home' && plaza.run()); }
    const row = v === 'workbench' && want && $(`[data-row="${want}"]`); want = null;
    if (y !== undefined) { jump(y); const f = held.get(entry); if (booted) (f && f.isConnected && f.offsetParent ? f : $('h1', $('#v-' + v))).focus({ preventScroll: true }); }
    else if (h === '#/join') { toJoin(); if (booted) $('#h-join').focus({ preventScroll: true }); const c = $('#join'); c.classList.remove('lit'); c.getBoundingClientRect(); c.classList.add('lit'); }
    else if (row) { jump(0); row.focus({ preventScroll: true }); row.scrollIntoView({ block: 'nearest', behavior: 'instant' }); }
    else { jump(0); if (booted) $('h1', $('#v-' + v)).focus({ preventScroll: true }); }
    booted = true;
  };
  history.scrollRestoration = 'manual';
  renderNotes(); route();
  addEventListener('hashchange', () => route());
  let lw = innerWidth, lh = innerHeight, raf;
  addEventListener('resize', () => {
    /* 手机地址栏伸缩只改变高度，不重排首屏 */
    if (innerWidth === lw && Math.abs(innerHeight - lh) < 120 && innerWidth < 700) return; lw = innerWidth; lh = innerHeight;
    cancelAnimationFrame(raf); raf = requestAnimationFrame(() => { if (sheet.open && twoCol() && current === 'workbench') closeSheet(); setArt($('#v-' + current)); relay(); });
  });
  new ResizeObserver(() => current === 'monitor' && layMonitor()).observe(mon); new ResizeObserver(() => current === 'workbench' && layDesk()).observe($('.tree', work));
  document.fonts?.ready.then(() => { const y = spot[entry]; relay(); if (y !== undefined) jump(y); else if (location.hash === '#/join' && document.activeElement === document.body) toJoin(); });
})();
