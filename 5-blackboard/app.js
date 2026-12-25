/* 黑板：所有线条都由 JS 按固定种子生成，刷新后形状不变。 */
(() => {
  'use strict';
  const PM = window.PM, T = PM.tree, S = PM.status, root = document.documentElement;
  const $ = (s, r = document) => r.querySelector(s), $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  /* 中文按词断行，避免把「并行」拆到两行；上标用真正的 sup */
  const segr = window.Intl && Intl.Segmenter ? new Intl.Segmenter('zh', { granularity: 'word' }) : null;
  const rich = (v) => esc(v).replace(/⁵/g, '<sup>5</sup>');
  const zh = (v) => {
    if (!segr) return rich(v);
    let out = '', prev = '';
    for (const { segment: w } of segr.segment(String(v))) { const han = /[\u4e00-\u9fff]/; out += (prev && han.test(w[0]) && !/[「（\s]$/.test(prev) && !(prev.length === 1 && w.length === 1 && han.test(prev)) ? '<wbr>' : '') + rich(w); prev = w; }
    return `<span class="zh">${out}</span>`;
  };
  const calm = matchMedia('(prefers-reduced-motion: reduce)'), narrow = matchMedia('(max-width: 999px)'), small = matchMedia('(max-width: 760px)');

  /* ---------- 笔迹 ---------- */
  const rng = (a) => () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const f = (n) => Math.round(n * 10) / 10;
  const smooth = (p) => {
    let d = `M${f(p[0][0])} ${f(p[0][1])}`;
    for (let i = 0; i < p.length - 1; i++) {
      const a = p[i - 1] || p[i], b = p[i], c = p[i + 1], e = p[i + 2] || c;
      d += `C${f(b[0] + (c[0] - a[0]) / 6)} ${f(b[1] + (c[1] - a[1]) / 6)} ${f(c[0] - (e[0] - b[0]) / 6)} ${f(c[1] - (e[1] - b[1]) / 6)} ${f(c[0])} ${f(c[1])}`;
    }
    return d;
  };
  /* 沿直线取点并轻微偏移，得到手稳但不机械的一笔 */
  const seg = (x1, y1, x2, y2, r, amp = 1, step = 34) => {
    const len = Math.hypot(x2 - x1, y2 - y1) || 1, n = Math.max(2, Math.round(len / step)), nx = -(y2 - y1) / len, ny = (x2 - x1) / len, out = [];
    for (let i = 0; i <= n; i++) { const t = i / n, j = (r() - 0.5) * 2 * amp; out.push([x1 + (x2 - x1) * t + nx * j, y1 + (y2 - y1) * t + ny * j]); }
    return out;
  };
  const ln = (r, x1, y1, x2, y2, amp = 0.7, step = 34) => smooth(seg(x1, y1, x2, y2, r, amp, step));
  const pth = (d, cls = '') => `<path pathLength="1" class="${cls}" d="${d}"/>`;

  /* 白板笔：斜头笔的粗细随方向变化，起笔略重、收笔略轻；长线会提笔再接，接头处墨色叠深 */
  /* 自己把 M/L/C 路径展成折线再按弧长取点，比逐点调用 getPointAtLength 快得多 */
  const trace = (d) => {
    const pts = []; let x = 0, y = 0, len = 0;
    const add = (nx, ny) => { if (pts.length) len += Math.hypot(nx - x, ny - y); pts.push([nx, ny, len]); x = nx; y = ny; };
    for (const [, c, raw] of d.matchAll(/([MLC])([^MLC]*)/g)) {
      const v = raw.match(/-?[\d.]+/g).map(Number);
      if (c !== 'C') { for (let i = 0; i < v.length; i += 2) add(v[i], v[i + 1]); continue; }
      for (let i = 0; i < v.length; i += 6) {
        const x0 = x, y0 = y, [x1, y1, x2, y2, x3, y3] = v.slice(i, i + 6);
        for (let k = 1; k <= 8; k++) { const t = k / 8, u = 1 - t, a = u * u * u, b = 3 * u * u * t, e = 3 * u * t * t, g = t * t * t; add(a * x0 + b * x1 + e * x2 + g * x3, a * y0 + b * y1 + e * y2 + g * y3); }
      }
    }
    let j = 1;
    return { len, at: (l) => {
      while (j > 1 && pts[j - 1][2] > l) j--; while (j < pts.length - 1 && pts[j][2] < l) j++;
      const a = pts[j - 1], b = pts[j] || a, t = b[2] > a[2] ? (l - a[2]) / (b[2] - a[2]) : 0; return { x: a[0] + (b[0] - a[0]) * t, y: a[1] + (b[1] - a[1]) * t };
    } };
  };
  const ribbon = (d, w, nib = 0.52) => d.split(/(?=M)/).flatMap((sub) => {
    const line = trace(sub), len = line.len, r = rng(Math.round(len * 10) + sub.length * 17);
    if (len < 1.5) { const q = line.at(0), a = w * 0.62; return [`M${f(q.x - a)} ${f(q.y)}a${f(a)} ${f(a)} 0 1 0 ${f(a * 2)} 0a${f(a)} ${f(a)} 0 1 0 ${f(-a * 2)} 0Z`]; }
    const cut = len * (0.38 + r() * 0.24), lap = 7 + r() * 5;
    return (len > 230 ? [[0, cut + lap], [cut - lap, len]] : [[0, len]]).map(([from, to], k) => {
      const L = to - from, tiny = L < 60, n = Math.max(3, Math.round(L / (tiny ? 1.3 : 4))), p1 = r() * 6.3, p2 = r() * 6.3, off = k ? (r() - 0.5) * 1.2 : 0, e = tiny ? 0.6 : 1.5, a = [], b = []; let g0 = 9, at0 = -99;
      for (let i = 0; i <= n; i++) {
        const at = from + (L * i) / n, q = line.at(at), u = line.at(Math.max(0, at - e)), v = line.at(Math.min(len, at + e));
        const g = Math.atan2(v.y - u.y, v.x - u.x);
        /* 弯处密、直处疏，尖角才不会被抹平 */
        if (i && i < n && Math.abs(Math.sin(g - g0)) < 0.16 && at - at0 < (tiny ? 5 : 18)) continue;
        g0 = g; at0 = at;
        const slow = Math.min(L / 3, 9), s0 = L * i / n;
        const hw = (w / 2) * (1 - nib * 0.66 + nib * Math.abs(Math.sin(g - 0.72))) * (1 + 0.13 * Math.sin(at / 31 + p1) + 0.07 * Math.sin(at / 11 + p2)) * (s0 < slow ? 1.16 : L - s0 < slow ? 0.86 : 1);
        const nx = -Math.sin(g), ny = Math.cos(g); a.push([q.x + nx * (hw + off), q.y + ny * (hw + off)]); b.unshift([q.x - nx * (hw - off), q.y - ny * (hw - off)]);
      }
      return smooth(a) + 'L' + smooth(b).slice(1) + 'Z';
    });
  });
  /* 每一笔同时给出粉笔（k）与白板笔（m）两种画法，由主题决定显示哪种 */
  const pen = (d, cls = '', w = 1.8, nib = 0.3) => pth(d, 'k ' + cls) + ribbon(d, w, nib).map((x) => `<path class="m ${cls}" d="${x}"/>`).join('');

  const shapes = {
    rule: (w, h, r) => [ln(r, 1, h / 2, w - 1, h / 2 + (r() - 0.5) * 2, 0.9, 70)],
    vrule: (w, h, r) => [ln(r, w / 2, 2, w / 2 + (r() - 0.5) * 2, h - 2, 0.9, 70)],
    under: (w, h, r) => [ln(r, 2, h / 2 + 1, w - 3, h / 2 - 1, 0.9, 46)],
    under2: (w, h, r) => [ln(r, 4, h * 0.3 + 1, w - 6, h * 0.3 - 1, 1.2, 90), ln(r, w * 0.06, h * 0.75 + 1, w * 0.93, h * 0.75 - 1, 1.2, 90)],
    box: (w, h, r) => {
      const m = 3, j = () => (r() - 0.5) * 2.4;
      const c = [[m + j(), m + j()], [w - m + j(), m + j()], [w - m + j(), h - m + j()], [m + j(), h - m + j()]];
      return [ln(r, c[0][0] - 1, c[0][1], c[1][0] + 1.5, c[1][1], 0.6, 60) + ln(r, c[1][0], c[1][1] - 1.5, c[2][0], c[2][1] + 1, 0.6, 60) + ln(r, c[2][0] + 1.5, c[2][1], c[3][0] - 1, c[3][1], 0.6, 60) + ln(r, c[3][0], c[3][1] + 1.5, c[0][0], c[0][1] - 1.5, 0.6, 60)];
    },
    braceL: (w, h, r, el) => {
      const ty = h * (Number(el.dataset.tip) || 0.5), k = Math.min(13, h / 7.5), x = w * 0.52;
      return [smooth([[w - 1, 2], [x + w * 0.16, 2 + k * 0.35], [x, 2 + k], ...seg(x, 2 + k * 1.7, x, ty - k * 1.6, r, 0.7, 40), [x - w * 0.1, ty - k * 0.6], [2, ty],
        [x - w * 0.1, ty + k * 0.6], ...seg(x, ty + k * 1.6, x, h - 2 - k * 1.7, r, 0.7, 40), [x, h - 2 - k], [x + w * 0.16, h - 2 - k * 0.35], [w - 1, h - 2]])];
    },
    braceT: (w, h, r, el) => {
      const tx = w * (Number(el.dataset.tip) || 0.5), k = 16, y = h * 0.6;
      return [smooth([[2, h - 2], [2 + k * 0.4, y + h * 0.16], [2 + k * 1.3, y], ...seg(2 + k * 3, y, tx - k * 2, y, r, 1.3, 80), [tx - k * 0.6, y - h * 0.12], [tx, 3],
        [tx + k * 0.6, y - h * 0.12], ...seg(tx + k * 2, y, w - 2 - k * 3, y, r, 1.3, 80), [w - 2 - k * 1.3, y], [w - 2 - k * 0.4, y + h * 0.16], [w - 2, h - 2]])];
    },
  };
  let seedN = 1;
  const ink = (type, cls = '', attr = '') => `<svg class="ink ${cls}" data-ink="${type}" data-seed="${seedN++ * 97}" ${attr} aria-hidden="true" focusable="false"></svg>`;
  const drawInk = (el) => {
    const w = el.clientWidth || el.getBoundingClientRect().width, h = el.clientHeight || el.getBoundingClientRect().height, key = `${Math.round(w)}x${Math.round(h)}`;
    if (w < 4 || h < 4 || el.dataset.key === key) return;
    el.dataset.key = key;
    const mk = (s) => shapes[el.dataset.ink](w, h, rng(s), el);
    const s = Number(el.dataset.seed);
    el.innerHTML = mk(s).map((d) => pen(d, 's', { box: 2.7, rule: 2.2, vrule: 2.2, braceL: 2.7 }[el.dataset.ink] || 3.1, 0.52)).join('') + mk(s + 5).map((d) => pth(d, 'k s2')).join('');
  };
  const ro = new ResizeObserver((es) => es.forEach((e) => drawInk(e.target)));
  const drawAll = (scope) => $$('[data-ink]', scope).forEach((el) => { drawInk(el); ro.observe(el); });

  /* 粉笔颗粒：只作用于笔画与大字，正文不受影响 */
  const makeGrain = () => {
    try {
      const n = 256, c = document.createElement('canvas'), x = c.getContext('2d'), r = rng(41); c.width = c.height = n;
      const im = x.createImageData(n, n);
      /* 低频起伏决定颗粒疏密，像粉笔压在不平的板面上；周期取整，平铺无缝 */
      const q = (Math.PI * 2) / n;
      for (let i = 0; i < n * n; i++) { const a = (i % n) * q, b = Math.floor(i / n) * q, m = 0.5 + 0.25 * Math.sin(5 * a + 3 * b + 2 * Math.sin(2 * b)) + 0.25 * Math.sin(4 * b - 7 * a + 2 * Math.sin(3 * a)), k = 0.02 + 0.26 * m * m, v = r(); im.data[i * 4 + 3] = v < k * 0.55 ? 45 : v < k ? 150 : 255; }
      x.putImageData(im, 0, 0); root.style.setProperty('--grain', `url(${c.toDataURL()})`);
    } catch (e) { /* 没有颗粒也不影响阅读 */ }
  };

  /* 白板的墨迹不匀与擦拭残痕，都很淡 */
  const makeBoard = () => {
    const r = rng(23);
    try {
      const n = 240, c = document.createElement('canvas'), x = c.getContext('2d'), im = x.createImageData(n, n), q = (Math.PI * 2) / n, rows = Array.from({ length: n }, () => r()); c.width = c.height = n;
      for (let y = 0; y < n; y++) for (let i = 0; i < n; i++) { const yy = (y + Math.round(3 * Math.sin(i * q)) + n) % n, v = (rows[yy] + rows[(yy + 1) % n] + rows[(yy + 2) % n]) / 3, m = 0.5 + 0.5 * Math.sin(2 * i * q + rows[yy] * 5 + 3 * y * q); im.data[(y * n + i) * 4 + 3] = 255 - 66 * v * m; }
      x.putImageData(im, 0, 0); root.style.setProperty('--streak', `url(${c.toDataURL()})`);
    } catch (e) { /* 没有墨迹纹理也不影响阅读 */ }
    const W = 1500, H = 1300, hues = ['#54707d', '#54707d', '#1557b8', '#54707d', '#0a6b41', '#54707d', '#b01c33', '#54707d']; let g = '';
    hues.forEach((hue, k) => {
      const x = 60 + r() * (W - 760), y = 60 + (k + r() * 0.6) * ((H - 170) / hues.length), len = 340 + r() * 320, bow = -14 - r() * 34, tilt = (r() - 0.5) * 46;
      for (let i = 0; i < 13; i++) { const o = i * 4.6 + r() * 2, a = x + r() * 34, b = x + len - r() * 70; g += `<path d="M${f(a)} ${f(y + o)}Q${f(x + len / 2)} ${f(y + o + bow)} ${f(b)} ${f(y + o + tilt)}" stroke="${hue}" stroke-width="${f(1.5 + r() * 5)}" opacity="${(0.012 + r() * r() * 0.038).toFixed(3)}"/>`; }
    });
    root.style.setProperty('--residue', `url("data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" fill="none" stroke-linecap="round">${g}</svg>`)}")`);
  };

  /* 结束符方块的五种状态：虚框、未画完、画满、括号、划掉 */
  let markN = 0;
  const mark = (st, size = 20) => {
    const r = rng(++markN * 131 + 7), j = () => (r() - 0.5) * 0.9, L = (a, b, c, d, k = '') => pen(ln(r, a + j(), b + j(), c + j(), d + j(), 0.25, 9), k);
    const sq = L(3, 3, 17, 3) + L(17, 3, 17, 17) + L(17, 17, 3, 17) + L(3, 17, 3, 3);
    const g = {
      VERIFIED: () => `<path class="fillin" d="M${[[3, 3], [17, 3], [17, 17], [3, 17]].map(([a, b]) => `${f(a + j())} ${f(b + j())}`).join('L')}Z"/>`,
      LEASED: () => L(17, 9, 17, 17) + L(17, 17, 3, 17) + L(3, 17, 3, 3) + L(3, 3, 9, 3) + L(4, 15, 9, 9) + L(8, 16, 13, 10),
      OPEN: () => [[3, 3, 7, 3], [12, 3, 17, 3], [17, 5, 17, 9], [17, 13, 17, 17], [15, 17, 11, 17], [7, 17, 3, 17], [3, 15, 3, 12], [3, 8, 3, 4]].map((a) => L(...a)).join(''),
      DECOMPOSED: () => pen('M14 2.5C9.5 2.5 11 8 9.5 9C8.7 9.6 7 10 5.5 10C7 10 8.700 10.400 9.500 11C11 12 9.500 17.500 14 17.500'),
      NEEDS_REPLAN: () => sq + L(1, 1, 19, 19) + L(19, 1, 1, 19),
    }[st]();
    return `<svg class="mk st-${st}" viewBox="0 0 20 20" width="${size}" height="${size}" aria-hidden="true" focusable="false">${g}</svg>`;
  };
  const crosses = (n) => { const r = rng(77); let g = ''; for (let i = 0; i < n; i++) { const x = i * 17; g += pen(ln(r, x + 3, 3, x + 13, 15, 0.5, 8)) + pen(ln(r, x + 13, 3, x + 3, 15, 0.5, 8)); } return `<svg class="mk st-NEEDS_REPLAN" viewBox="0 0 ${n * 17} 18" width="${n * 17}" height="18" aria-hidden="true">${g}</svg>`; };

  /* 正字计数：一字五画。已完成为实笔，剩余为淡笔 */
  const ZH = [[3, 3, 17, 3], [10, 3, 10, 17], [10, 10, 16, 10], [5, 9, 5, 17], [2, 17, 18, 17]];
  const zheng = (done, total = done, px = 19) => {
    const r = rng(done * 31 + total * 7 + 3), cols = Math.ceil(total / 5); let out = '';
    for (let c = 0; c < cols; c++) {
      let g = '';
      for (let k = 0; k < 5; k++) { const i = c * 5 + k; if (i >= total) break; const [a, b, d, e] = ZH[k], q = () => (r() - 0.5) * 1.1; g += pen(ln(r, a + q(), b + q(), d + q(), e + q(), 0.25, 9), i < done ? '' : 'rest', i < done ? 1.75 : 1.3); }
      out += `<svg class="mk" viewBox="0 0 20 20" width="${px}" height="${px}">${g}</svg>`;
    }
    return `<span class="zheng" aria-hidden="true">${out}</span>`;
  };

  /* ---------- 小图标 ---------- */
  const ic = {
    git: '<svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path fill="currentColor" d="M12 2a10 10 0 0 0-3.200 19.500c.5.1.7-.2.7-.5v-1.800c-2.800.6-3.400-1.200-3.400-1.200-.5-1.100-1.100-1.500-1.100-1.500-.9-.6.1-.6.1-.6 1 .1 1.500 1 1.500 1 .9 1.500 2.400 1.100 3 .8.1-.6.3-1.100.6-1.300-2.200-.3-4.600-1.100-4.600-5 0-1.100.4-2 1-2.700-.1-.2-.4-1.300.1-2.600 0 0 .8-.3 2.700 1a9.400 9.400 0 0 1 5 0c1.900-1.300 2.700-1 2.700-1 .5 1.300.2 2.400.1 2.600.6.7 1 1.600 1 2.700 0 3.900-2.400 4.700-4.600 5 .4.3.7.9.7 1.900V21c0 .3.200.6.7.5A10 10 0 0 0 12 2z"/></svg>',
    x: '<svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M4.500 4.300 15.600 15.500M15.400 4.400 4.300 15.700" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
    menu: '<svg viewBox="0 0 24 24" width="24" height="24" aria-hidden="true"><path d="M3.500 6.500 20.500 6M3.500 12.300 20.500 12M3.500 18 20.500 17.800" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round"/></svg>',
    fold: '<svg viewBox="0 0 20 20" width="16" height="16" aria-hidden="true"><path d="M5 7.300 10.200 12.800 15 7.200" fill="none" stroke="currentColor" stroke-width="2.200" stroke-linecap="round" stroke-linejoin="round"/></svg>',
    /* 切换图标画的是将要换成的那块板 */
    board: (white) => `<svg viewBox="0 0 28 20" width="28" height="20" aria-hidden="true"><rect x="1.500" y="1.500" width="25" height="17" rx="1" fill="${white ? '#fff' : '#24483d'}" stroke="${white ? '#8fa79d' : '#17272f'}" stroke-width="2"/><path d="M6.500 7H15.500M6.500 13H12M17 13.500 21.500 6.500" fill="none" stroke="${white ? '#1557b8' : '#fff'}" stroke-width="2" stroke-linecap="round"/></svg>`,
    logo: '<svg viewBox="0 0 34 32" width="32" height="30" aria-hidden="true"><path d="M5.200 26.600 17.300 5.200 28.900 26.300ZM5.400 26.400 23 16.300M10.800 17.600 28.700 26.500" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/><g fill="currentColor"><circle cx="17.200" cy="5.400" r="3.300"/><circle cx="5.300" cy="26.500" r="3.300"/><circle cx="28.800" cy="26.400" r="3.300"/></g></svg>',
  };

  /* ---------- 提示与复制 ---------- */
  let tt; const toastEl = $('#toast');
  const toast = (m) => { ($('dialog[open]') || document.body).append(toastEl); toastEl.textContent = m; toastEl.classList.add('on'); clearTimeout(tt); tt = setTimeout(() => toastEl.classList.remove('on'), 3200); };
  const DEMO = '演示版：操作未提交';
  const copy = async (text) => {
    try { await navigator.clipboard.writeText(text); return true; } catch (e) {
      const a = document.createElement('textarea'), back = document.activeElement; a.value = text; a.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
      ($('dialog[open]') || document.body).append(a); a.select(); let ok = false; try { ok = document.execCommand('copy'); } catch (_) { /* 走失败提示 */ } a.remove(); back && back.focus && back.focus({ preventScroll: true }); return ok;
    }
  };

  /* ---------- 状态 ---------- */
  const st = { route: '', os: /Mac/i.test(navigator.platform) ? 'macos' : /Linux|X11/i.test(navigator.platform) ? 'linux' : 'windows', notices: PM.notices.map((_, i) => i), sel: 'five_mod3', filter: 'ALL', folded: new Set(), focus: T.root, menu: false, wrote: false };
  const kids = T.childrenOf, node = (id) => T.byId[id];
  const verified = T.leaves.filter((n) => n.status === 'VERIFIED').length;

  /* 数学写法：n⁵ 用真正的上标 */
  const math = (k) => `<span class="math">${k} <span class="dv">∣</span> n<sup>5</sup> − n</span>`;
  const divisor = (n) => (n.statement.match(/: (\d+) ∣ n \^ 5 - n$/) || [])[1];

  /* ---------- 顶栏与页脚 ---------- */
  const navItems = () => PM.nav.map((n) => {
    if (!n.href) return `<button type="button" class="navi" data-absent>${esc(n.label)}</button>`;
    const cur = n.href === '#/' + st.route;
    return `<a class="navi" href="${n.href}" ${cur ? 'aria-current="page"' : ''}>${esc(n.label)}${cur ? ink('under', 'nav-u') : ''}</a>`;
  }).join('');
  const renderTop = () => {
    const light = root.dataset.theme === 'light', i = st.notices[0], n = PM.notices[i];
    $('#top').innerHTML = `<div class="wrap bar">
      <a class="logo" href="#/" aria-label="ProofMesh 首页">${ic.logo}<span>ProofMesh</span></a>
      <nav class="nav ${st.menu ? 'open' : ''}" id="nav" aria-label="主导航">${navItems()}<button type="button" class="navi in-menu" data-login>登录</button></nav>
      <div class="tools">
        <a class="icon" href="${esc(PM.site.repo)}" target="_blank" rel="noopener" aria-label="GitHub 仓库（新窗口）">${ic.git}</a>
        <button type="button" class="tool" data-theme-toggle aria-label="${light ? '换成黑板（深色主题）' : '换成白板（浅色主题）'}">${ic.board(!light)}${light ? '黑板' : '白板'}</button>
        <button type="button" class="tool login" data-login>登录</button>
        <button type="button" class="icon burger" data-menu aria-expanded="${st.menu}" aria-controls="nav" aria-label="${st.menu ? '关闭菜单' : '打开菜单'}">${st.menu ? ic.x : ic.menu}</button>
      </div></div>
      <div class="wrap memo">${n ? `<p class="note"><b class="${n.level === '注意' ? 'c-doing' : 'c-ink'}">${esc(n.level)}</b><span>${zh(n.text)}</span></p>
        <button type="button" class="icon small" data-dismiss aria-label="关闭这条${esc(n.level)}">${ic.x}</button>${st.notices.length > 1 ? `<span class="more">还有 ${st.notices.length - 1} 条</span>` : ''}` : ''}
        <span class="sample">示例数据</span></div>`;
    drawAll($('#top'));
  };
  const renderFoot = () => {
    $('#foot').innerHTML = `<div class="wrap foot"><p>本页的成员、任务与数字均为虚构的示例数据。</p>
      <p class="links"><a href="${esc(PM.site.repo)}" target="_blank" rel="noopener">GitHub</a><a href="${esc(PM.site.feedback)}" target="_blank" rel="noopener">反馈</a><a href="${esc(PM.site.qqUrl)}" target="_blank" rel="noopener">QQ 群 ${esc(PM.site.qq)}</a></p></div>`;
  };

  /* ---------- 首页 ---------- */
  const btn = (label, attrs, kind = '') => `<button type="button" class="btn ${kind}" ${attrs}>${ink('box')}<span>${label}</span></button>`;
  const lbtn = (label, href, kind = '', ext = false) => `<a class="btn ${kind}" href="${esc(href)}" ${ext ? 'target="_blank" rel="noopener"' : ''}>${ink('box')}<span>${label}</span></a>`;

  const leafRow = (n) => {
    if (n.status === 'OPEN') return `<li class="leaf" data-w><a class="slot" href="#/join">${ink('box')}${mark('OPEN')}<span>${esc(n.title)}</span><b>空位，等你认领</b></a></li>`;
    const tail = { VERIFIED: () => `<b class="who">${esc(n.by)}</b><span class="vh">${S.VERIFIED}</span>`, LEASED: () => `<b class="who c-doing">${esc(n.by)}</b><span class="c-doing">${S.LEASED}</span>`, NEEDS_REPLAN: () => `${crosses(n.failures)}<span class="c-bad">${S.NEEDS_REPLAN}</span>` }[n.status]();
    return `<li class="leaf ${n.status === 'NEEDS_REPLAN' ? 'struck' : ''}" data-w><button type="button" data-open="${n.id}">${mark(n.status)}<span class="t">${esc(n.title)}</span>${tail}</button></li>`;
  };
  const branch = (n) => {
    const ch = kids(n.id);
    if (!ch.length) return leafRow(n);
    const allDone = ch.every((c) => c.status === 'VERIFIED');
    return `<li class="branch"><button type="button" class="stmt" data-open="${n.id}" data-w>${allDone ? ink('box') : ''}${math(divisor(n))}<span class="vh">${allDone ? '，子引理已全部验证' : `，${S.DECOMPOSED}`}</span></button>${ink('braceL', 'br', 'data-w')}<ul>${ch.map(branch).join('')}</ul></li>`;
  };
  const part = (n) => `<section class="part" aria-label="${esc(n.title)}"><button type="button" class="stmt big" data-open="${n.id}" data-w>${math(divisor(n))}</button><div class="cases">${ink('braceL', 'br', 'data-w')}<ul>${kids(n.id).map(branch).join('')}</ul></div></section>`;

  const scenes = {
    Researcher: (L, P) => L(6, 26, 104, 22) + L(6, 50, 84, 47) + L(2, 60, 96, 16, 'bad') + L(4, 18, 90, 60, 'bad') + L(10, 86, 130, 82) + P('M164 40C166 18 204 16 204 40C204 56 184 56 184 74', 'open') + P('M184 87L184.500 88', 'open'),
    Planner: (L, P) => L(4, 56, 66, 53) + L(8, 66, 60, 64) + P('M104 8C88 8 95 26 94 40C94 50 91 54 80 55C91 56 94 60 94 70C95 86 88 102 104 102') + L(116, 14, 214, 11) + L(116, 56, 196, 53) + L(116, 98, 206, 95),
    Prover: (L, P) => L(6, 14, 150, 10) + L(24, 38, 190, 34) + L(24, 62, 168, 58) + P('M24 88C34 78 40 98 50 87C60 77 66 97 76 86C86 77 92 95 102 85', 'doing') + L(122, 96, 143, 72, 'doing') + L(126, 100, 147, 76, 'doing') + L(143, 72, 147, 76, 'doing') + P('M122 96L119 103L126 100', 'doing'),
    Verifier: (L, P) => L(6, 14, 140, 10) + L(6, 38, 118, 34) + L(6, 62, 150, 58) + '<path class="fillin done" d="M177.400 80.500L202.600 79.700L203.200 104.200L176.800 103.600Z"/>' + P('M160 34L172 48L200 14', 'done'),
  };
  const scene = (name) => { const r = rng(name.length * 53 + 11); return `<svg class="scene" viewBox="0 0 224 110" aria-hidden="true">${scenes[name]((a, b, c, d, k = '') => pen(ln(r, a, b, c, d, 1.1, 30), k, 2.9, 0.52), (d, k = '') => pen(d, k, 2.9, 0.52))}</svg>`; };
  const PLACE = { Researcher: '在旁边的草稿板', Planner: '在树根，写拆分', Prover: '在叶子，写证明', Verifier: '在落款处，画结束符' };

  const activity = () => `<ul class="acts">${PM.activity.map((a) => `<li><b>${esc(a.who)}</b><span>${esc(a.what)}</span><button type="button" class="code-link" data-open="${esc(a.node)}">${esc(a.node)}</button><time>${esc(a.when)}</time></li>`).join('')}</ul>`;
  const board = (n) => `<ol class="ranks">${PM.leaderboard.slice(0, n).map((m) => `<li><b class="name">${esc(m.member)}</b><span class="state">${m.online ? '在线' : '离线'}</span>${zheng(m.leaves, m.leaves, 17)}<span class="num"><b>${m.score}</b> 分</span><span class="sub">叶子 ${m.leaves}，拆分 ${m.splits}</span></li>`).join('')}</ol>`;

  const install = () => {
    const p = PM.platforms.find((x) => x.id === st.os);
    return `<div class="tabs" role="tablist" aria-label="操作系统">${PM.platforms.map((x) => `<button type="button" role="tab" id="tab-${x.id}" aria-controls="cmd" aria-selected="${x.id === st.os}" tabindex="${x.id === st.os ? 0 : -1}" data-os="${x.id}">${esc(x.label)}${x.id === st.os ? ink('under', 'nav-u') : ''}</button>`).join('')}</div>
      <div class="cmd" id="cmd" role="tabpanel" aria-labelledby="tab-${p.id}">${ink('box')}<pre tabindex="0" aria-label="安装命令"><span class="prompt">${esc(p.prompt)}</span> <code>${esc(p.command)}</code></pre><button type="button" class="copy" data-copy-cmd>复制</button></div>
      <p class="hint">${zh(`${p.hint}需要 ${PM.site.requires}。${PM.site.installNote}`)}</p>`;
  };

  const home = () => {
    const [six, five, glue] = kids(T.root), on = PM.live.online;
    return `<section class="hero wrap" id="hero">
      <div class="lead">
        <p class="theorem"><span class="chalk" data-w="hero">${math(30)}</span>${ink('under2', 'th-u', 'data-w')}<span class="forall" data-w>对任意整数 n</span></p>
        <div class="pitch"><h1 tabindex="-1">ProofMesh</h1><p>${zh(PM.site.tagline)}</p>
          <div class="acts-row">${lbtn('接入', '#/join', 'primary')}${lbtn('监控', '#/monitor')}${lbtn('反馈', PM.site.feedback, '', true)}</div>
          <p class="online">${zheng(on.total)}<span><b>${on.total}</b> 人在线，近 ${PM.live.windowMin} 分钟</span></p></div>
      </div>
      ${ink('braceT', 'split', 'data-tip="0.27" data-w')}
      <div class="parts">${part(six)}${part(five)}
        <section class="part last" aria-label="${esc(glue.title)}"><button type="button" class="stmt big" data-open="${glue.id}" data-w><span class="math">30 = 6 × 5</span></button>
          <ul class="glue">${leafRow(glue)}</ul>
          <dl class="key" data-w><dt>${mark('VERIFIED')}</dt><dd>${S.VERIFIED}，旁边是证明者</dd><dt>${mark('LEASED')}</dt><dd>${S.LEASED}，旁边是认领者</dd><dt>${mark('OPEN')}</dt><dd>${S.OPEN}，可以认领</dd><dt>${mark('NEEDS_REPLAN')}</dt><dd>${S.NEEDS_REPLAN}，每个叉是一次失败</dd></dl>
        </section></div>
      <div class="hero-foot"><button type="button" class="plain" data-open="${T.root}">在工作台打开这棵证明树</button><button type="button" class="plain" data-write>重写一遍</button></div>
    </section>

    <section class="wrap sec"><h2>谁写在哪里</h2>
      <div class="roles">${['Researcher', 'Planner', 'Prover', 'Verifier'].map((k) => { const r = PM.roles.find((x) => x.name === k); return `<article>${scene(k)}<h3>${k}<small>${PLACE[k]}</small></h3><p><b>${esc(r.title)}。</b>${zh(r.text)}</p><p class="online">${zheng(on[k])}<span>${on[k]} 人在线</span></p></article>`; }).join('')}</div></section>

    <section class="wrap sec two">
      <div><h2>最近写下的</h2>${activity()}</div>${ink('vrule', 'v')}
      <div><h2>写得最多的人</h2>${board(4)}<p class="hint">正字记已验证叶子，一画一个。<a href="#/monitor">查看完整排行</a></p></div></section>

    <section class="wrap sec join" id="join">
      <div><h2 tabindex="-1" id="join-h">接入</h2><ol class="steps">${PM.steps.map((s, i) => `<li><span class="n" aria-hidden="true">${i + 1}</span><div><h3>${esc(s.title)}</h3><p>${zh(s.text)}</p>${i ? '' : `<div id="install">${install()}</div>`}</div></li>`).join('')}</ol></div>
      <aside class="sheet qq" aria-label="QQ 群"><i class="magnet" aria-hidden="true"></i><h3>QQ 群</h3><img src="${esc(PM.site.qr)}" alt="QQ 群 ${esc(PM.site.qq)} 的二维码" width="220" height="220"><p class="qqn">${esc(PM.site.qq)}</p><div class="acts-row"><button type="button" class="btn flat" data-copy-qq>复制群号</button><a class="btn flat" href="${esc(PM.site.qqUrl)}" target="_blank" rel="noopener">打开 QQ 加群</a></div></aside></section>`;
  };

  /* 开场书写：命题与大括号先出，三栏随后同时逐行写，全程约 1.5 秒；点按或按键即可跳过 */
  let writeTimer;
  const endWrite = () => { clearTimeout(writeTimer); const h = $('#hero'); if (h) h.classList.remove('writing'); removeEventListener('pointerdown', endWrite, true); removeEventListener('keydown', endWrite, true); };
  const write = () => {
    const h = $('#hero'); if (!h || calm.matches) return;
    const at = (el, ms) => el.style.setProperty('--d', Math.round(ms) + 'ms');
    $$('.lead [data-w]', h).forEach((el, i) => at(el, i * 130)); at($('.split', h), 60);
    $$('.part', h).forEach((p, c) => {
      $$('.stmt[data-w],.br', p).forEach((el, i) => at(el, 100 + c * 50 + i * 40));
      const rows = $$('.leaf,.key', p); rows.forEach((el, i) => at(el, 440 + c * 70 + (i * 560) / Math.max(5, rows.length - 1)));
    });
    endWrite(); void h.offsetWidth; h.classList.add('writing');
    addEventListener('pointerdown', endWrite, true); addEventListener('keydown', endWrite, true);
    writeTimer = setTimeout(endWrite, 1600);
  };

  /* ---------- 监控 ---------- */
  const ago = (i) => (i === 23 ? '最近 1 小时' : `${23 - i} 小时前`);
  const chart = () => {
    const H = PM.live.hourly, W = small.matches ? 380 : 720, top = 14, bot = 262, L = 30, max = 12, bw = (W - L - 4) / 24, gap = W < 500 ? 4 : 7, y = (v) => bot - (v / max) * (bot - top), r = rng(9);
    let g = '';
    [0, 4, 8, 12].forEach((v) => { g += `<g class="grid ${v ? '' : 'base'}">${pth(ln(r, L, y(v), W - 2, y(v), 0.6, 80))}<text x="${L - 9}" y="${y(v) + 5}" text-anchor="end">${v}</text></g>`; });
    const hatch = (x, y0, w, h, cls, cross) => {
      if (h <= 0) return '';
      let p = pen(ln(r, x, y0 + h, x, y0, 0.4, 30)) + pen(ln(r, x, y0, x + w, y0, 0.4, 30)) + pen(ln(r, x + w, y0, x + w, y0 + h, 0.4, 30));
      const run = (dir) => { for (let k = 7; k < h + w; k += 7) { const a = Math.max(0, k - w), b = Math.min(k, h); /* 斜线与矩形求交 */
        const xa = dir > 0 ? x + (k - b) : x + w - (k - b), xb = dir > 0 ? x + (k - a) : x + w - (k - a); p += pth(ln(r, xa, y0 + b, xb, y0 + a, 0.3, 20), 'thin'); } };
      run(1); if (cross) run(-1);
      return `<g class="${cls}"><rect x="${x}" y="${y0}" width="${w}" height="${h}" class="wash"/>${p}</g>`;
    };
    H.forEach(([ok, bad], i) => { const x = L + 4 + i * bw, w = bw - gap; g += `<g class="col" data-i="${i}">${hatch(x, y(ok), w, bot - y(ok), 'ok', false)}${hatch(x, y(ok + bad), w, y(ok) - y(ok + bad) - 2, 'bad', true)}<rect class="hit" x="${x - gap / 2}" y="${top}" width="${bw}" height="${bot - top}"/></g>`; });
    g += `<text x="${L}" y="288">23 小时前</text><text x="${L + 4 + 11.500 * bw}" y="288" text-anchor="middle">12 小时前</text><text x="${W - 2}" y="288" text-anchor="end">最近 1 小时</text>`;
    const sw = (cls, cross) => `<svg class="chart sw" viewBox="0 0 24 18" width="24" height="18" aria-hidden="true">${hatch(2, 2, 20, 14, cls, cross)}</svg>`;
    return `<div class="legend"><span>${sw('ok')}通过 ${PM.live.verify.passed}</span><span>${sw('bad', true)}未通过 ${PM.live.verify.runs - PM.live.verify.passed}</span><output id="read" aria-live="polite">单位：次 / 小时</output></div>
      <div class="plot" id="plot" tabindex="0" role="group" aria-roledescription="图表" aria-label="近 24 小时每小时验证次数。用左右方向键逐小时读数，完整数字见下方数据表。"><svg class="chart" viewBox="0 0 ${W} 294" aria-hidden="true">${g}</svg></div>
      <details><summary>数据表</summary><div class="tbl" tabindex="0" role="region" aria-label="每小时验证数据表"><table><thead><tr><th scope="col">时间</th><th scope="col">通过</th><th scope="col">未通过</th></tr></thead><tbody>${H.map((h, i) => `<tr><th scope="row">${ago(i)}</th><td>${h[0]}</td><td>${h[1]}</td></tr>`).reverse().join('')}</tbody></table></div></details>`;
  };
  const monitor = () => {
    const l = PM.live, o = l.online, k = l.tasks, c = l.outcomes, v = l.verify, s = l.slots, r4 = ['Prover', 'Verifier', 'Planner', 'Researcher'];
    const slot = (i) => (i < s.busy ? mark('LEASED', 26) : `<svg class="mk idle" viewBox="0 0 20 20" width="26" height="26" aria-hidden="true">${pen(ln(rng(i + 60), 3, 3, 17, 3, 0.4, 9) + ln(rng(i + 61), 17, 3, 17, 17, 0.4, 9) + ln(rng(i + 62), 17, 17, 3, 17, 0.4, 9) + ln(rng(i + 63), 3, 17, 3, 3, 0.4, 9))}</svg>`);
    return `<div class="wrap page"><div class="phead"><h1 tabindex="-1">监控</h1><p>示例数据，取自 ${esc(l.updated)}，数值不会变化</p></div>
    <div class="row a"><section class="attn"><h2>先处理</h2><ul class="alerts">${l.alerts.map((a, i) => `<li class="${i ? 'tip' : 'warn'}">${ink('box')}<b>${esc(a.level)}</b><p>${zh(a.text).replace(/[a-z]+(?:_[a-z0-9]+)+/g, '<code>$&</code>')}</p>${i ? '' : '<button type="button" class="plain" data-replan>查看待重规划节点</button>'}</li>`).join('')}</ul>
      <h2 class="mt">在线 <span class="fig">${o.total}</span> 人</h2><ul class="online-list">${r4.map((x) => `<li><span>${x}</span>${zheng(o[x])}<b>${o[x]}</b></li>`).join('')}</ul></section>
      ${ink('vrule', 'v')}
      <section><div class="vhead"><h2>验证</h2><p><span class="fig xl chalk">${v.passRate}%</span> 通过率</p><p class="quiet">${v.runs} 次验证，编译 ${v.compileSeconds.toLocaleString('en-US')} 秒</p></div><div id="chart">${chart()}</div>
        <div class="slots"><span class="slotset">${Array.from({ length: s.total }, (_, i) => slot(i)).join('')}</span><p><b>${s.busy} / ${s.total}</b> ${zh(`个编译槽位占用。排队 ${s.queued}，运行中 ${s.running}，完成 ${s.done}，失败 ${s.failed}。`)}</p></div></section></div>
    ${ink('rule', 'h')}
    <div class="row b"><section><h2>任务</h2><p class="counts">共 <b>${k.total}</b> 个，进行中 <b>${k.active}</b>，已合并 <b>${k.merged}</b>。开放节点 <b>${k.openNodes}</b>，证明中 <b>${k.leasedNodes}</b>。</p>
        <ul class="tasks">${PM.taskList.map((t) => `<li><div class="tn">${t.id === T.task ? `<a class="mono" href="#/workbench">${esc(t.module)}</a>` : `<span class="mono">${esc(t.module)}</span>`}<small><span class="mono">${esc(t.id)}</span> 负责人 ${esc(t.owner)}，优先级 ${t.priority}</small></div><div class="tp">${zheng(t.done, t.total, 20)}</div><b class="tnum">${t.done} / ${t.total}</b><span class="ts">${t.status === '已合并' ? mark('VERIFIED', 17) : mark('LEASED', 17)}${esc(t.status)}</span></li>`).join('')}</ul></section>
      ${ink('vrule', 'v')}
      <section><h2>排行</h2>${board(8)}<p class="hint">${esc(PM.scoring)}。正字记已验证叶子。</p></section></div>
    ${ink('rule', 'h')}
    <div class="row c"><section><h2>最近写下的</h2>${activity()}</section>${ink('vrule', 'v')}
      <section><h2>成果</h2><dl class="out"><div><dt>已验证叶子</dt><dd>${c.verifiedLeaves}</dd></div><div><dt>采纳拆分</dt><dd>${c.acceptedDecompositions}</dd></div><div><dt>验证代码</dt><dd>${c.verifiedLines.toLocaleString('en-US')} 行</dd></div><div><dt>协助交接</dt><dd>${c.assistedHandoffs}</dd></div></dl></section></div></div>`;
  };
  let cur = -1;
  const readHour = (i) => {
    cur = Math.max(0, Math.min(23, i)); const [a, b] = PM.live.hourly[cur];
    $$('.col').forEach((c, j) => c.classList.toggle('on', j === cur)); $('#plot').classList.add('reading');
    $('#read').textContent = `${ago(cur)}：通过 ${a}，未通过 ${b}`;
  };
  const clearHour = () => { const p = $('#plot'); if (!p || document.activeElement === p) return; p.classList.remove('reading'); $$('.col.on').forEach((c) => c.classList.remove('on')); $('#read').textContent = '单位：次 / 小时'; };

  /* ---------- 工作台 ---------- */
  const match = (n) => st.filter === 'ALL' || n.status === st.filter;
  const shown = (n) => match(n) || kids(n.id).some(shown);
  const pathTo = (id) => { const p = []; for (let n = node(id); n; n = node(n.parent)) p.unshift(n); return p; };
  const tail = (n) => ({
    VERIFIED: () => `<b>${esc(n.by)}</b><span class="lab">${S.VERIFIED}</span>`,
    LEASED: () => `<b class="c-doing">${esc(n.by)}</b><span class="lab c-doing">${S.LEASED}</span>`,
    OPEN: () => `<span class="lab c-open">${S.OPEN}</span>`,
    NEEDS_REPLAN: () => `${crosses(n.failures || 0)}<span class="lab c-bad">${S.NEEDS_REPLAN}</span>`,
    DECOMPOSED: () => `<span class="lab quiet">${S.DECOMPOSED}</span>`,
  }[n.status]());
  const tnode = (n, depth = 0) => {
    const ch = kids(n.id).filter(shown), fold = st.folded.has(n.id) && st.filter === 'ALL', sel = st.sel === n.id;
    return `<li><div class="trow ${match(n) ? '' : 'ctx'} ${sel ? 'sel' : ''}">${ch.length ? `<button type="button" class="fold ${fold ? 'is' : ''}" data-fold="${esc(n.id)}" aria-expanded="${!fold}" aria-label="${fold ? '展开' : '收起'} ${esc(n.id)} 的子引理" ${st.filter !== 'ALL' ? 'disabled' : ''}>${ic.fold}</button>` : '<span class="fold"></span>'}
      <button type="button" class="tn-b" data-sel="${esc(n.id)}" ${sel ? 'aria-current="true"' : ''}>${sel ? ink('box') : ''}${mark(n.status)}<span class="tt">${zh(n.title)}</span><code>${esc(n.id)}</code><span class="tail">${tail(n)}</span></button></div>
      ${ch.length ? (fold ? `<p class="folded">已收起 ${ch.length} 个子引理</p>` : `<div class="kids ${depth > 3 ? 'deep' : ''}">${ink('braceL', 'br')}<ul>${ch.map((c) => tnode(c, depth + 1)).join('')}</ul></div>`) : ''}</li>`;
  };
  const KW = /\b(theorem|by|have|exact|rcases|with|obtain|omega|grind)\b/g;
  const lean = (s) => esc(s).replace(KW, '<i>$1</i>');
  const inspector = () => {
    const n = node(st.sel), up = pathTo(n.id).slice(0, -1), ch = kids(n.id), B = (l, a, p) => `<button type="button" class="btn flat ${p ? 'solid' : ''}" ${a}>${l}</button>`;
    const acts = {
      OPEN: B('认领节点', 'data-demo', 1) + B('提交拆分', 'data-demo'), LEASED: B('提交证明', 'data-demo', 1) + B('续期租约', 'data-demo'),
      VERIFIED: B('复制证明', 'data-copy-proof', 1), DECOMPOSED: B('复制证明', 'data-copy-proof', 1) + (st.focus === n.id || !ch.length ? '' : B('只看这一支', `data-focus="${esc(n.id)}"`)), NEEDS_REPLAN: B('提交新拆分', 'data-demo', 1) + B('认领节点', 'data-demo'),
    }[n.status];
    const who = { VERIFIED: () => `<b>${esc(n.by)}</b> 证明，编译 ${n.ms} 毫秒`, LEASED: () => `<b>${esc(n.by)}</b> 正在证明，租约剩 ${n.leaseMin} 分钟`, OPEN: () => '还没有人认领', NEEDS_REPLAN: () => `已失败 <b>${n.failures}</b> 次`, DECOMPOSED: () => `拆成 ${ch.length} 个子引理，其中 ${ch.filter((c) => c.status === 'VERIFIED').length} 个已验证` }[n.status]();
    return `<i class="magnet" aria-hidden="true"></i><div class="ihead"><p class="ist st-${n.status}">${mark(n.status, 22)}<b>${S[n.status]}</b></p><button type="button" class="icon close" data-close aria-label="关闭节点详情">${ic.x}</button></div>
      <h2 id="ins-h" tabindex="-1">${rich(n.title)}</h2><p class="iid"><code>${esc(n.id)}</code></p>
      <p class="who-l">${who}</p>
      <dl class="meta"><div><dt>档位</dt><dd>${esc(n.tier)}</dd></div>${up.length ? `<div><dt>上级</dt><dd><button type="button" class="code-link" data-sel="${esc(up[up.length - 1].id)}">${esc(up[up.length - 1].id)}</button></dd></div>` : ''}</dl>
      ${n.failures ? `<div class="fails">${crosses(n.failures)}<span>${n.failures} 次失败记录</span></div>` : ''}
      ${n.guidance ? `<h3>思路</h3><p>${zh(n.guidance)}</p>` : ''}
      <h3>命题</h3><pre class="stmt-code" tabindex="0" aria-label="Lean 命题"><code>${lean(n.statement)}</code></pre>
      <h3>证明</h3>${n.proof ? `<pre tabindex="0" aria-label="Lean 证明代码"><code>${lean(n.proof)}</code></pre>` : `<p class="blank">${n.status === 'LEASED' ? '还没有提交证明。' : '这里还空着。'}</p>`}
      <div class="acts-row">${acts}</div>`;
  };
  const workbench = () => {
    const t = PM.taskList.find((x) => x.id === T.task);
    return `<div class="wrap page"><div class="phead wb"><div><h1 tabindex="-1">工作台</h1><p><span class="mono">${esc(T.module)}</span>，任务 <span class="mono nw">${esc(T.task)}</span>，负责人 ${esc(T.owner)}</p></div><p class="prog">${zheng(t.done, t.total, 24)}<span>已验证 <b>${t.done} / ${t.total}</b> 个叶子</span></p></div>
      <div class="filters" role="group" aria-label="按状态筛选">${['ALL', 'OPEN', 'LEASED', 'NEEDS_REPLAN', 'VERIFIED', 'DECOMPOSED'].map((k) => `<button type="button" data-filter="${k}" aria-pressed="${st.filter === k}">${st.filter === k ? ink('under', 'nav-u') : ''}${k === 'ALL' ? '' : mark(k, 18)}${k === 'ALL' ? '全部' : S[k]} <b>${k === 'ALL' ? T.nodes.length : T.nodes.filter((n) => n.status === k).length}</b></button>`).join('')}</div>
      <div class="bench"><section aria-label="证明树" id="tree"></section><aside class="sheet ins" id="ins" aria-labelledby="ins-h"></aside></div></div>
      <dialog class="sheet ins" id="dlg" aria-labelledby="ins-h"></dialog>`;
  };
  const drawTree = () => {
    const p = pathTo(st.focus);
    $('#tree').innerHTML = `${p.length > 1 ? `<nav class="crumbs" aria-label="当前分支">${p.map((n, i) => (i < p.length - 1 ? `<button type="button" class="code-link" data-focus="${esc(n.id)}">${esc(n.id)}</button><span aria-hidden="true">/</span>` : `<code>${esc(n.id)}</code>`)).join('')}</nav>` : ''}<ul class="tree">${shown(node(st.focus)) ? tnode(node(st.focus)) : '<li class="folded">这一支里没有该状态的节点。</li>'}</ul>`;
    drawAll($('#tree'));
  };
  const drawIns = (open) => {
    const d = $('#dlg'), a = $('#ins');
    if (narrow.matches) { a.innerHTML = ''; d.innerHTML = inspector(); if (open && !d.open) { d.showModal(); } d.scrollTop = 0; if (open) $('#ins-h', d).focus({ preventScroll: true }); }
    else { if (d.open) d.close(); d.innerHTML = ''; a.innerHTML = inspector(); }
  };
  const select = (id, open = true) => { st.sel = id; drawTree(); drawIns(open); };
  const inBranch = (n) => pathTo(n.id).some((x) => x.id === st.focus);
  /* 筛选后详情也跟着换：当前节点不符时改选第一个符合的；这一支里没有就回到整棵树 */
  const setFilter = (k) => { st.filter = k; if (!match(node(st.sel)) || !inBranch(node(st.sel))) { const hit = T.nodes.filter(match); let to = hit.find(inBranch); if (!to) { st.focus = T.root; to = hit[0]; } if (to) st.sel = to.id; } $$('[data-filter]').forEach((b) => { const on = b.dataset.filter === k; b.setAttribute('aria-pressed', on); const u = $('.nav-u', b); if (on && !u) b.insertAdjacentHTML('afterbegin', ink('under', 'nav-u')); if (!on && u) u.remove(); }); drawAll($('.filters')); drawTree(); drawIns(false); };

  /* ---------- 路由 ---------- */
  const TITLES = { '': 'ProofMesh', join: '接入 - ProofMesh', monitor: '监控 - ProofMesh', workbench: '工作台 - ProofMesh' };
  const goJoin = (focus) => { const h = $('#join-h'); if (!h) return; $('#join').scrollIntoView({ behavior: focus && !calm.matches ? 'smooth' : 'auto', block: 'start' }); if (focus) h.focus({ preventScroll: true }); };
  const route = (first) => {
    let r = location.hash.replace(/^#\/?/, '');
    if (r === 'main') return;
    if (!(r in TITLES)) { r = ''; history.replaceState(null, '', '#/'); }
    const prev = st.route, isHome = (x) => x === '' || x === 'join';
    st.route = r; st.menu = false; document.title = TITLES[r]; renderTop();
    if (first || !(isHome(r) && isHome(prev))) {
      endWrite(); ro.disconnect(); $('#main').innerHTML = isHome(r) ? home() : r === 'monitor' ? monitor() : workbench();
      if (r === 'workbench') { drawTree(); drawIns(false); }
      drawAll(document);
      if (r === '' && !st.wrote) { st.wrote = true; write(); }
    }
    if (r === 'join') { goJoin(!first); return; }
    if (!first) { const top = () => scrollTo({ top: 0, behavior: 'instant' }); top(); /* 返回时平滑滚动可能还没停，下一帧再归零 */ requestAnimationFrame(() => { if (st.route === r) top(); }); const h = $('#main h1'); h && h.focus({ preventScroll: true }); }
  };

  /* ---------- 事件 ---------- */
  const setTheme = (t) => { root.dataset.theme = t; $('meta[name=theme-color]').content = t === 'light' ? '#f3f7f9' : '#2c4a42'; };
  const openNode = (id) => { st.sel = id; st.filter = 'ALL'; st.focus = T.root; pathTo(id).forEach((n) => st.folded.delete(n.id)); if (st.route === 'workbench') { select(id); } else { location.hash = '#/workbench'; if (narrow.matches) setTimeout(() => drawIns(true), 60); } };
  const flash = async (b, text, ok) => { const done = await copy(text); toast(done ? ok : '复制失败，请手动选择文本复制'); if (done && b) { const o = b.textContent; b.textContent = '已复制'; setTimeout(() => { if (b.isConnected) b.textContent = o; }, 1800); } };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button,a'); if (!b) { if (e.target.id === 'dlg') e.target.close(); return; }
    const d = b.dataset;
    if (b.matches('.skip')) { e.preventDefault(); $('#main').focus(); return; }
    if (b.matches('a[href="#/join"]') && st.route === 'join') { e.preventDefault(); st.menu = false; renderTop(); goJoin(true); }
    else if ('absent' in d) toast('演示版未包含此页');
    else if ('login' in d) toast('演示版：未连接登录服务');
    else if ('themeToggle' in d) { const t = root.dataset.theme === 'light' ? 'dark' : 'light'; setTheme(t); try { localStorage.setItem('pm-5-blackboard-theme', t); } catch (_) { /* 仅本次有效 */ } renderTop(); $('[data-theme-toggle]').focus(); }
    else if ('menu' in d) { st.menu = !st.menu; renderTop(); $('[data-menu]').focus(); }
    else if ('dismiss' in d) { st.notices.shift(); renderTop(); ($('[data-dismiss]') || $('#main')).focus({ preventScroll: true }); }
    else if ('write' in d) write();
    else if ('os' in d) setOs(d.os);
    else if ('copyCmd' in d) flash(b, PM.platforms.find((x) => x.id === st.os).command, '安装命令已复制');
    else if ('copyQq' in d) flash(b, PM.site.qq, '群号已复制');
    else if ('copyProof' in d) flash(b, node(st.sel).statement + ' ' + node(st.sel).proof, '证明已复制');
    else if ('demo' in d) toast(DEMO);
    else if ('open' in d) openNode(d.open);
    else if ('replan' in d) { st.filter = 'NEEDS_REPLAN'; st.sel = T.nodes.find((n) => n.status === 'NEEDS_REPLAN').id; st.focus = T.root; location.hash = '#/workbench'; }
    else if ('filter' in d) setFilter(d.filter);
    else if ('fold' in d) { st.folded.has(d.fold) ? st.folded.delete(d.fold) : st.folded.add(d.fold); drawTree(); $(`[data-fold="${CSS.escape(d.fold)}"]`).focus(); }
    else if ('focus' in d) { st.focus = d.focus; const dl = $('#dlg'); if (dl.open) dl.close(); select(d.focus, false); if ($('#tree').getBoundingClientRect().top < 0) $('#tree').scrollIntoView({ block: 'start' }); const s = $(`#tree [data-sel="${CSS.escape(d.focus)}"]`); s && s.focus({ preventScroll: true }); }
    else if ('sel' in d) { const inTree = !!b.closest('#tree'); if (!inTree && !pathTo(d.sel).some((n) => n.id === st.focus)) st.focus = T.root; select(d.sel); if (!narrow.matches) { const s = $(`#tree [data-sel="${CSS.escape(d.sel)}"]`); s && s.focus({ preventScroll: true }); } }
    else if ('close' in d) $('#dlg').close();
  });
  document.addEventListener('close', (e) => { if (e.target.id === 'dlg') { const s = $(`#tree [data-sel="${CSS.escape(st.sel)}"]`); s && s.focus({ preventScroll: true }); } }, true);
  const setOs = (id) => { st.os = id; $('#install').innerHTML = install(); drawAll($('#install')); $('#tab-' + id).focus({ preventScroll: true }); };
  document.addEventListener('keydown', (e) => {
    const t = e.target, step = { ArrowRight: 1, ArrowDown: 1, ArrowLeft: -1, ArrowUp: -1 }[e.key];
    if (e.key === 'Escape' && st.menu) { st.menu = false; renderTop(); $('[data-menu]').focus(); return; }
    if (t.matches('[role=tab]')) { const L = PM.platforms, i = L.findIndex((p) => p.id === st.os), n = e.key === 'Home' ? 0 : e.key === 'End' ? L.length - 1 : step ? (i + step + L.length) % L.length : -1; if (n >= 0) { e.preventDefault(); setOs(L[n].id); } }
    else if (t.id === 'plot') { const n = e.key === 'Home' ? 0 : e.key === 'End' ? 23 : step ? (cur < 0 ? 23 : cur + step) : -1; if (n >= 0 || step) { e.preventDefault(); readHour(n); } }
    else if (t.matches('#tree .tn-b') && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) { const all = $$('#tree .tn-b'), n = all[all.indexOf(t) + step]; if (n) { e.preventDefault(); n.focus(); } }
  });
  document.addEventListener('pointermove', (e) => { const c = e.target.closest && e.target.closest('.col'); if (c) readHour(Number(c.dataset.i)); else if ($('#plot') && !(e.target.closest && e.target.closest('#plot'))) clearHour(); });
  document.addEventListener('pointerdown', (e) => { const c = e.target.closest && e.target.closest('.col'); if (c) readHour(Number(c.dataset.i)); });
  document.addEventListener('focusin', (e) => { if (e.target.id === 'plot' && cur < 0) readHour(23); });
  document.addEventListener('focusout', (e) => { if (e.target.id === 'plot') setTimeout(clearHour); });
  narrow.addEventListener('change', () => { if (st.route === 'workbench') drawIns(false); });
  small.addEventListener('change', () => { if ($('#chart')) { cur = -1; $('#chart').innerHTML = chart(); } });
  history.scrollRestoration = 'manual';
  addEventListener('hashchange', () => route(false));

  makeGrain(); makeBoard(); setTheme(root.dataset.theme); renderFoot(); route(true);
  document.fonts && document.fonts.ready.then(() => { if (st.route === 'join' && scrollY < 1e5) goJoin(false); });
})();
