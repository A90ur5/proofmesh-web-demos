(() => {
  'use strict';
  const PM = window.PM;
  const { byId, childrenOf, leaves, nodes } = PM.tree;
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const esc = (v) => String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  /* 说明文字里的上标字符（n⁵）在小字号下会糊成一点，改用 <sup> 显示；隐藏的 ^ 供朗读和复制 */
  const rich = (v) => esc(v).replace(/[⁰¹²³⁴-⁹]+/g, (m) => `<sup><span class="cx">^</span>${[...m].map((c) => '⁰¹²³⁴⁵⁶⁷⁸⁹'.indexOf(c)).join('')}</sup>`);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const store = {
    get(k) { try { return localStorage.getItem(k); } catch { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch { /* 隐私模式下忽略 */ } },
  };
  const THEME_KEY = 'pm-demo-2-infoview-theme';

  /* ---------- 图标 ---------- */
  const svg = (body, cls = '') => `<svg class="i ${cls}" viewBox="0 0 16 16" aria-hidden="true" focusable="false">${body}</svg>`;
  const I = {
    check: svg('<path d="M3 8.6 6.4 12 13 4.6"/>'),
    open: svg('<circle cx="8" cy="8" r="4.7"/>'),
    lease: svg('<circle cx="8" cy="8" r="5.4"/><path d="M8 4.9V8l2.2 1.5"/>'),
    fork: svg('<path d="M4 3v10M4 6.5h4.5a2 2 0 0 1 2 2V13"/><path d="M2.3 11.3 4 13l1.7-1.7M8.8 11.3l1.7 1.7 1.7-1.7"/>'),
    warn: svg('<path d="M8 2.4 14.4 13.4H1.6Z"/><path d="M8 6.6v3.2M8 11.4v.2"/>'),
    info: svg('<circle cx="8" cy="8" r="6"/><path d="M8 7.4v3.6M8 5v.2"/>'),
    chev: svg('<path d="m6 3.8 4.2 4.2L6 12.2"/>'),
    x: svg('<path d="m4 4 8 8M12 4l-8 8"/>'),
    copy: svg('<rect x="5.6" y="5.6" width="7.6" height="7.6" rx="1.2"/><path d="M10.4 5.6V3.8a1 1 0 0 0-1-1H3.8a1 1 0 0 0-1 1v5.6a1 1 0 0 0 1 1h1.8"/>'),
    sun: svg('<circle cx="8" cy="8" r="2.9"/><path d="M8 1.4v1.7M8 12.9v1.7M1.4 8h1.7M12.9 8h1.7M3.3 3.3l1.2 1.2M11.5 11.5l1.2 1.2M12.7 3.3l-1.2 1.2M4.5 11.5l-1.2 1.2"/>'),
    moon: svg('<path d="M13.2 9.7A5.6 5.6 0 0 1 6.3 2.8a5.6 5.6 0 1 0 6.9 6.9Z"/>'),
    menu: svg('<path d="M2.4 4.4h11.2M2.4 8h11.2M2.4 11.6h11.2"/>'),
    gh: '<svg class="i gh" viewBox="0 0 16 16" aria-hidden="true" focusable="false"><path d="M8 .5a7.5 7.5 0 0 0-2.37 14.62c.38.07.51-.16.51-.36v-1.3c-2.08.45-2.52-.99-2.52-.99-.34-.87-.84-1.1-.84-1.1-.68-.47.06-.46.06-.46.75.05 1.15.78 1.15.78.67 1.15 1.76.82 2.19.62.07-.48.26-.82.47-1-1.66-.2-3.4-.84-3.4-3.71 0-.82.29-1.49.77-2.01-.08-.19-.33-.95.07-1.99 0 0 .63-.2 2.06.77a7.2 7.2 0 0 1 3.76 0c1.43-.97 2.05-.77 2.05-.77.41 1.04.15 1.8.08 1.99.48.52.77 1.19.77 2.01 0 2.88-1.75 3.51-3.42 3.7.27.23.51.69.51 1.39v2.06c0 .2.13.44.52.36A7.5 7.5 0 0 0 8 .5Z"/></svg>',
  };
  const ST_ICON = { VERIFIED: 'check', OPEN: 'open', LEASED: 'lease', DECOMPOSED: 'fork', NEEDS_REPLAN: 'warn' };
  const glyph = (s) => `<span class="g s-${s}">${I[ST_ICON[s]]}</span>`;
  const statusTag = (s) => `<span class="st s-${s}">${I[ST_ICON[s]]}${esc(PM.status[s])}</span>`;
  const unproven = (n) => n.status !== 'VERIFIED' && n.status !== 'DECOMPOSED';

  /* ---------- Lean 高亮与解析 ---------- */
  const KW = new Set(['theorem', 'lemma', 'def', 'by', 'have', 'obtain', 'exact', 'rcases', 'with', 'fun', 'let', 'show', 'from', 'at', 'intro', 'omega', 'grind']);
  const TOK = /(⟨|⟩|[∣⊢∨∧¬∃∀=:^*+\-/%|·,()]+)|(\d+)|([\p{L}_][\p{L}\p{N}_']*)|(\s+)|(.)/gu;
  function hl(line, { link = false, warn = '' } = {}) {
    let prev = '', out = '';
    for (const m of line.matchAll(TOK)) {
      const [t, op, num, id] = m;
      if (op) out += `<span class="op">${esc(t)}</span>`;
      else if (num) out += `<span class="num">${t}</span>`;
      else if (id) {
        if (t === 'sorry') out += '<span class="sorry squig">sorry</span>';
        else if (KW.has(t)) out += `<span class="kw">${t}</span>`;
        else if (t === 'Int') out += '<span class="ty">Int</span>';
        else if (prev === 'theorem') out += `<span class="decl">${esc(t)}</span>`;
        else if (byId[t]) out += link ? `<a class="ref${t === warn ? ' squig' : ''}" href="#/workbench" data-node="${esc(t)}">${esc(t)}</a>` : `<span class="ref">${esc(t)}</span>`;
        else if (t === 'rfl' || t === '_') out += esc(t);
        else out += `<span class="v">${esc(t)}</span>`;
        prev = t;
      } else out += esc(t);
    }
    return out;
  }
  /* 从定理声明里取出初始证明状态：括号里的是假设，最后一个冒号之后是目标 */
  function goalOf(stmt) {
    let rest = stmt.replace(/^theorem\s+\S+\s*/, ''); const hyps = [];
    while (rest[0] === '(') {
      let d = 0, i = 0;
      for (; i < rest.length; i++) { if (rest[i] === '(') d++; else if (rest[i] === ')' && --d === 0) break; }
      hyps.push(rest.slice(1, i)); rest = rest.slice(i + 1).trimStart();
    }
    return { hyps, goal: rest.replace(/^:\s*/, '') };
  }
  const hypHTML = (h, isNew) => {
    const i = h.indexOf(' : ');
    return `<div class="hyp${isNew ? ' new' : ''}"><span class="hn">${esc(h.slice(0, i))}</span> <span class="op">:</span> ${hl(h.slice(i + 3))}</div>`;
  };
  const goalHTML = (g, prevHyps) => `<div class="goal">${g.name ? `<div class="case"><span class="kw">case</span> ${esc(g.name)}</div>` : ''}
    <div class="hyps">${g.hyps.map((h) => hypHTML(h, prevHyps && !prevHyps.includes(h))).join('')}</div>
    <div class="turn"><span class="ts">⊢</span> ${hl(g.goal)}</div></div>`;

  /* 源码：缩进是真实的空格，选中复制后仍可编译；长行折行时悬挂对齐 */
  const srcLines = (n) => (n.statement + (n.proof ? ' ' + n.proof : ' := by\n  sorry')).split('\n');
  function codeHTML(lines, { steps = false, cursor = -1, link = false, mark = -1, warn = '', label = 'Lean 源码' } = {}) {
    return `<ol class="code${steps ? ' steps' : ''}" aria-label="${esc(label)}">${lines.map((l, i) => {
      const ind = l.match(/^\s*/)[0].length;
      const no = steps
        ? `<button type="button" class="no" data-line="${i}" tabindex="${i === Math.max(cursor, 0) ? 0 : -1}" ${i === cursor ? 'aria-current="true"' : ''} aria-label="光标移到第 ${i + 1} 行">${i + 1}</button>`
        : `<span class="no" aria-hidden="true">${i + 1}</span>`;
      return `<li class="ln${i === cursor ? ' cur' : ''}${/\bsorry\b/.test(l) || (warn && i === mark) ? ' bad' : ''}${i === mark ? ' mark' : ''}" data-line="${i}">${no}<code style="--ind:${ind}">${hl(l, { link, warn: i === mark ? warn : '' })}</code></li>`;
    }).join('')}</ol>`;
  }
  /* 让一段源码的光标可以用点击、悬停、方向键移动 */
  function bindCursor(root, set, { hover = false } = {}) {
    const list = $('.code.steps', root); if (!list) return;
    const n = $$('.ln', list).length;
    list.addEventListener('click', (e) => { const li = e.target.closest('.ln'); if (li && !e.target.closest('a')) set(+li.dataset.line, true); });
    if (hover) list.addEventListener('pointermove', (e) => { if (e.pointerType !== 'mouse') return; const li = e.target.closest('.ln'); if (li && !li.classList.contains('cur')) set(+li.dataset.line, true); });
    list.addEventListener('keydown', (e) => {
      const b = e.target.closest('.no'); if (!b) return; const i = +b.dataset.line;
      const to = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: n - 1 }[e.key]; if (to === undefined) return;
      e.preventDefault(); const t = Math.min(n - 1, Math.max(0, to)); set(t, true); $(`.no[data-line="${t}"]`, list).focus();
    });
  }
  function moveCursor(root, i) {
    $$('.code.steps .ln', root).forEach((li, k) => {
      const on = k === i; li.classList.toggle('cur', on);
      const b = $('.no', li); b.tabIndex = on ? 0 : -1; on ? b.setAttribute('aria-current', 'true') : b.removeAttribute('aria-current');
    });
  }

  /* ---------- 提示、复制 ---------- */
  let toastT;
  function toast(msg) {
    const el = $('#toast'); el.textContent = ''; clearTimeout(toastT);
    requestAnimationFrame(() => { el.textContent = msg; el.classList.add('on'); });
    toastT = setTimeout(() => el.classList.remove('on'), 3200);
  }
  async function copy(text) {
    try { await navigator.clipboard.writeText(text); return true; } catch { /* 走下面的后备方案 */ }
    const ta = Object.assign(document.createElement('textarea'), { value: text }); ta.style.cssText = 'position:fixed;top:0;left:0;opacity:0';
    document.body.append(ta); const back = document.activeElement; ta.select();
    let ok = false; try { ok = document.execCommand('copy'); } catch { /* 忽略 */ }
    ta.remove(); back?.focus?.({ preventScroll: true }); return ok;
  }

  /* ---------- 顶栏、公告、页脚 ---------- */
  const isDark = () => document.documentElement.dataset.theme === 'dark';
  function renderTop() {
    const items = PM.nav.map((n) => n.href
      ? `<a href="${esc(n.href)}">${esc(n.label)}</a>`
      : `<button type="button" data-toast="演示版未包含此页">${esc(n.label)}</button>`).join('');
    $('#top').innerHTML = `
      <a class="brand" href="#/" aria-label="${esc(PM.site.name)} 首页"><img src="../shared/favicon.svg" alt="" width="26" height="26"><span>${esc(PM.site.name)}</span></a>
      <nav id="nav" aria-label="主导航">${items}
        <span class="nav-extra"><a href="${esc(PM.site.repo)}" target="_blank" rel="noopener">GitHub</a><button type="button" data-toast="演示版：未接入登录">登录</button></span></nav>
      <div class="tools">
        <a class="ib only-wide" href="${esc(PM.site.repo)}" target="_blank" rel="noopener" aria-label="GitHub 仓库（新窗口）">${I.gh}</a>
        <button type="button" class="ib" id="theme"></button>
        <button type="button" class="btn small only-wide" data-toast="演示版：未接入登录">登录</button>
        <button type="button" class="ib only-narrow" id="menu" aria-expanded="false" aria-controls="nav" aria-label="打开菜单">${I.menu}</button>
      </div>`;
    const th = $('#theme');
    const paint = () => {
      th.innerHTML = isDark() ? I.sun : I.moon; th.setAttribute('aria-label', isDark() ? '切换到浅色' : '切换到深色');
      $('meta[name=theme-color]').content = isDark() ? '#272d3b' : '#eff3f9';
    };
    paint();
    th.onclick = () => { document.documentElement.dataset.theme = isDark() ? 'light' : 'dark'; store.set(THEME_KEY, document.documentElement.dataset.theme); paint(); };
    $('#menu').onclick = () => setMenu(!$('#top').classList.contains('open'));
  }
  function setMenu(open) {
    $('#top').classList.toggle('open', open); const b = $('#menu');
    b.setAttribute('aria-expanded', open); b.setAttribute('aria-label', open ? '关闭菜单' : '打开菜单'); b.innerHTML = open ? I.x : I.menu;
  }
  let notices = PM.notices.slice();
  function renderStrip() {
    const el = $('#strip'); el.hidden = !notices.length;
    el.innerHTML = notices.map((n, i) => `<div class="notice"><span class="lv ${n.level === '注意' ? 'warn' : 'info'}">${n.level === '注意' ? I.warn : I.info}${esc(n.level)}</span>
      <span class="nt">${esc(n.text)}</span>${i === 0 && notices.length > 1 ? `<span class="more">另有 ${notices.length - 1} 条</span>` : ''}
      <button type="button" class="ib x" data-dismiss="${i}" aria-label="关闭这条${esc(n.level)}">${I.x}</button></div>`).join('');
  }
  function renderFoot() {
    $('#foot').innerHTML = `<p>页面中的成员、任务与数字均为示例数据。</p>
      <p><a href="${esc(PM.site.repo)}" target="_blank" rel="noopener">GitHub 仓库</a><a href="${esc(PM.site.feedback)}" target="_blank" rel="noopener">用户反馈</a></p>`;
  }

  /* ---------- 首页 ---------- */
  let heroTimer = null, heroLine = 0, platform = (() => {
    const u = navigator.userAgent; return /Windows/.test(u) ? 'windows' : /Mac|iPhone|iPad/.test(u) ? 'macos' : /Linux|Android/.test(u) ? 'linux' : 'windows';
  })();
  const T = PM.tactic;
  const goalsLabel = (n) => (n ? `${n} 个目标` : '目标已清空');

  function homeHTML() {
    const s = PM.site, on = PM.live.online;
    const verified = leaves.filter((n) => n.status === 'VERIFIED').length;
    const states = T.states.map((gs, i) => {
      const prev = i ? T.states[i - 1].flatMap((g) => g.hyps) : null;
      return `<div class="state n${gs.length}" data-state="${i}">${gs.length ? gs.map((g) => goalHTML(g, prev)).join('')
        : `<div class="done"><span class="nog">No goals</span><p>${I.check}没有剩余目标，${esc(T.name)} 证明完成。</p></div>`}</div>`;
    }).join('');
    const refs = [3, 4].map((i) => {
      const id = T.lines[i].match(/exact (\w+)/)[1];
      return { line: i, node: byId[id], state: i === 3 ? T.states[2][0] : T.states[3][0] };
    });
    const root = byId[PM.tree.root];
    const [six, five, glue] = ['dvd_six', 'dvd_five', 'glue_thirty'].map((k) => byId[k]);
    const branch = (n) => `<li><a class="tn${unproven(n) ? ' un' : ''}" href="#/workbench" data-node="${n.id}">${glyph(n.status)}<span class="tid">${n.id}</span><span class="tt">${rich(n.title)}</span><span class="ts-l s-${n.status}">${esc(PM.status[n.status])}</span></a>${
      childrenOf(n.id).length ? `<ul>${childrenOf(n.id).map(branch).join('')}</ul>` : ''}</li>`;
    /* 手上有什么、要产出什么：取自 PM.roles 的说明 */
    const role = { Prover: ['开放节点', 'Lean 证明'], Researcher: ['开放研究项目', '思路、反例、拆分建议'], Verifier: ['草稿或团队任务', '编译与核验结果'], Planner: ['原命题', '可并行的子引理、思路和依赖'] };
    return `
    <section class="hero" aria-label="逐行查看一个真实证明">
      <div class="hl">
        <div class="intro">
          <h1 tabindex="-1">${esc(s.name)}</h1>
          <p class="tag">${esc(s.tagline).replace(/小引理，|并行求解|协作证明网络。/g, '<span class="nb">$&</span>')}</p>
          <div class="cta"><a class="btn primary" href="#/join">接入</a><a class="btn" href="#/monitor">查看监控</a><a class="btn quiet" href="${esc(s.feedback)}" target="_blank" rel="noopener">用户反馈</a></div>
          <p class="online"><b>${on.total}</b> 人在线，近 ${PM.live.windowMin} 分钟活跃（示例数据）</p>
        </div>
        <div class="proof">
          ${codeHTML(T.lines, { steps: true, cursor: 0, label: `${T.name} 的证明，逐行移动光标` })}
          <div class="ctl"><button type="button" class="btn small" data-hero="prev">上一行</button><button type="button" class="btn small" data-hero="next">下一行</button><button type="button" class="btn small quiet" data-hero="play"></button><span class="kbd-hint">点击任意一行，或用上下方向键</span></div>
        </div>
      </div>
      <div class="hr">
        <div class="phead"><span>证明状态</span><span id="hs" aria-live="polite"></span></div>
        <div class="view">${states}</div>
      </div>
    </section>

    <section class="band" aria-labelledby="h-hand">
      <div class="wrap">
        <h2 id="h-hand">拆出的两个目标，由两位成员的 Agent 分别证明</h2>
        <p class="lead">第 3 行把 n 按奇偶分成两种情形。每种情形是一个独立的引理，可以同时交给不同的人。</p>
        <div class="hand">${refs.map(({ line, node, state }) => `
          <article class="lemma">
            <div class="from">${goalHTML(state)}</div>
            <h3><a href="#/workbench" data-node="${node.id}">${node.id}</a><span>${rich(node.title)}，由 ${esc(node.by)} 的 Agent 证明</span></h3>
            ${codeHTML(srcLines(node), { label: `${node.id} 的证明` })}
            <p class="msg ok">${I.check}Lean 验证通过，用时 ${node.ms} ms。回到 ${T.name} 第 ${line + 1} 行，这个目标就此关闭。</p>
          </article>`).join('')}</div>
      </div>
    </section>

    <section class="band tint" aria-labelledby="h-tree">
      <div class="wrap">
        <h2 id="h-tree">${nodes.length} 个节点，合并成一个定理</h2>
        <p class="lead">${esc(T.name)} 只是其中一支。底层引理全部验证后，逐层向上合并，得到「${rich(root.title)}」。</p>
        <div class="forest">
          <a class="tn root" href="#/workbench" data-node="${root.id}">${glyph(root.status)}<span class="tid">${root.id}</span><span class="tt">${rich(root.title)}</span><span class="ts-l s-${root.status}">${esc(PM.status[root.status])}</span></a>
          <ul class="f1">${branch(six)}</ul><ul class="f2">${branch(five)}</ul>
          <div class="f3"><ul>${branch(glue)}</ul>
            <div class="tally"><p><b>${verified}</b> / ${leaves.length} 个底层引理已验证</p><p class="msg warn">${I.warn}画波浪线的 ${leaves.length - verified} 个还没有证明。</p><a class="btn" href="#/workbench">打开工作台</a></div></div>
        </div>
      </div>
    </section>

    <section class="band" id="join" aria-labelledby="h-join">
      <div class="wrap join">
        <div class="inst">
          <h2 id="h-join" tabindex="-1">接入</h2>
          <p class="lead">需要 ${esc(s.requires)}。</p>
          <div class="tabs" role="tablist" aria-label="操作系统">${PM.platforms.map((p) => `<button type="button" role="tab" id="tab-${p.id}" aria-controls="cmd" data-os="${p.id}">${esc(p.label)}</button>`).join('')}</div>
          <div class="cmd" id="cmd" role="tabpanel" tabindex="0"></div>
          <p class="note">${esc(s.installNote)}</p>
        </div>
        <div>
          <h2 class="h-sub">三步开始</h2>
          <ol class="three">${PM.steps.map((x, i) => `<li><span class="no" aria-hidden="true">${i + 1}</span><div><h3>${esc(x.title)}</h3><p>${esc(x.text)}</p></div></li>`).join('')}</ol>
        </div>
      </div>
    </section>

    <section class="band" aria-labelledby="h-roles">
      <div class="wrap">
        <h2 id="h-roles">选择你的角色</h2>
        <div class="roles" role="table" aria-label="四种角色">
          <div class="rr rh" role="row"><span role="columnheader">角色</span><span role="columnheader">手上有</span><span role="columnheader">要产出</span><span role="columnheader">做什么</span></div>
          ${PM.roles.map((r) => `<div class="rr" role="row"><div role="cell"><h3>${esc(r.name)}</h3><span>${esc(r.title)}</span></div>
            <div role="cell" class="have">${esc(role[r.name][0])}</div><div role="cell" class="give"><span class="ts" aria-hidden="true">⊢</span>${esc(role[r.name][1])}</div><p role="cell">${esc(r.text)}</p></div>`).join('')}
        </div>
      </div>
    </section>

    <section class="band tint" aria-labelledby="h-qq">
      <div class="wrap qq">
        <img src="${esc(s.qr)}" width="148" height="148" alt="ProofMesh QQ 群二维码">
        <div><h2 id="h-qq">加入 QQ 群</h2><p class="qn">群号 <b>${esc(s.qq)}</b></p>
          <div class="cta"><a class="btn" href="${esc(s.qqUrl)}" target="_blank" rel="noopener">在 QQ 中打开</a><button type="button" class="btn quiet" data-copy="${esc(s.qq)}" data-done="已复制群号">复制群号</button></div></div>
      </div>
    </section>`;
  }
  function setHero(i, byUser) {
    if (byUser) stopHero();
    heroLine = i; const root = $('.hero'); if (!root) return;
    moveCursor(root, i);
    $$('.state', root).forEach((s, k) => s.classList.toggle('on', k === i));
    $('#hs').textContent = `第 ${i + 1} 行之后，${goalsLabel(T.states[i].length)}`;
    $('[data-hero=prev]').disabled = i === 0; $('[data-hero=next]').disabled = i === T.lines.length - 1;
  }
  const playLabel = () => { const b = $('[data-hero=play]'); if (b) b.textContent = heroTimer ? '暂停' : '从头播放'; };
  function stopHero() { clearTimeout(heroTimer); heroTimer = null; playLabel(); }
  function playHero(delay = 2600) {
    const tick = () => { if (!$('.hero') || heroLine >= T.lines.length - 1) return stopHero(); setHero(heroLine + 1); heroTimer = setTimeout(tick, 2800); };
    clearTimeout(heroTimer); heroTimer = setTimeout(tick, delay); playLabel();
  }
  let autoPlayed = false;
  function mountHome() {
    bindCursor($('.hero'), (i) => setHero(i, true), { hover: true });
    $('.hero').addEventListener('click', (e) => {
      const a = e.target.closest('[data-hero]')?.dataset.hero; if (!a) return;
      if (a === 'play') { if (heroTimer) stopHero(); else { setHero(0); playHero(1600); } } else setHero(heroLine + (a === 'next' ? 1 : -1), true);
    });
    if (!autoPlayed && !reduced.matches && route().id !== 'join') { setHero(0); playHero(); } else { setHero(reduced.matches && !autoPlayed ? 2 : heroLine); playLabel(); }
    autoPlayed = true;
    const tabs = $$('[data-os]');
    const pick = (id, focus) => {
      platform = id; const p = PM.platforms.find((x) => x.id === id);
      tabs.forEach((t) => { const on = t.dataset.os === id; t.setAttribute('aria-selected', on); t.tabIndex = on ? 0 : -1; if (on && focus) t.focus(); });
      $('#cmd').setAttribute('aria-labelledby', `tab-${id}`);
      $('#cmd').innerHTML = `<div class="cl"><span class="ps" aria-hidden="true">${esc(p.prompt)}</span><code>${esc(p.command).replace(/(\w)\/(?=\w)/g, '$1/<wbr>')}</code></div><div class="cf"><span>${esc(p.hint)}</span><button type="button" class="btn primary" data-copy="${esc(p.command)}" data-done="已复制">${I.copy}<span>复制命令</span></button></div>`;
    };
    tabs.forEach((t, i) => {
      t.onclick = () => pick(t.dataset.os);
      t.onkeydown = (e) => { const to = { ArrowRight: i + 1, ArrowLeft: i - 1, Home: 0, End: tabs.length - 1 }[e.key]; if (to === undefined) return; e.preventDefault(); pick(tabs[(to + tabs.length) % tabs.length].dataset.os, true); };
    });
    pick(platform);
  }

  /* ---------- 监控 ---------- */
  let taskSort = { key: 'priority', dir: -1 };
  const pct = (t) => t.done / t.total;
  const TASK_COLS = [['id', '任务'], ['module', '模块'], ['status', '状态'], ['progress', '进度'], ['owner', '负责人'], ['priority', '优先级']];
  function problems() {
    const rank = { NEEDS_REPLAN: 0, OPEN: 1, LEASED: 2 };
    const ns = nodes.filter((n) => n.status in rank).sort((a, b) => rank[a.status] - rank[b.status] || (a.leaseMin || 0) - (b.leaseMin || 0));
    /* 告警点名了某个节点时，与该节点合并成一条，不重复列出 */
    const named = PM.live.alerts.map((a) => [a, ns.find((n) => a.text.includes(n.id))]);
    return [
      ...named.map(([a, n]) => ({
        sev: a.level === '注意' ? 'warn' : 'info', label: n ? PM.status[n.status] : a.level, node: n, src: '集群',
        text: a.text + (n?.guidance ? n.guidance.replace(/^连续[^。]*。/, '') : ''),
      })),
      ...ns.filter((n) => !named.some(([, x]) => x === n)).map((n) => ({
        sev: n.status === 'NEEDS_REPLAN' ? 'warn' : 'info', label: PM.status[n.status], node: n,
        text: n.status === 'LEASED' ? `${n.by} 正在证明，租约剩余 ${n.leaseMin} 分钟。` : n.status === 'OPEN' ? `等待认领。${n.guidance}` : n.guidance,
      })),
    ];
  }
  function monitorHTML() {
    const L = PM.live, ps = problems(), warn = ps.filter((p) => p.sev === 'warn').length, h = L.hourly;
    const roles = ['Prover', 'Verifier', 'Planner', 'Researcher'];
    const top = Math.max(...h.map((x) => x[0])), low = Math.max(...h.map((x) => x[1]));
    const span = (i) => (i === h.length - 1 ? '最近 1 小时' : `${h.length - i - 1}–${h.length - i} 小时前`);
    const fact = (k, v, sub = '') => `<div class="fact"><dt>${k}</dt><dd><b>${v}</b>${sub}</dd></div>`;
    const n0 = (v) => v.toLocaleString('en-US');
    return `
    <div class="mon">
      <div class="mhead"><h1 tabindex="-1">监控</h1><p>示例数据，截至 ${esc(L.updated)}，不会自动刷新。</p></div>
      <section class="pane problems" aria-labelledby="m-p">
        <div class="phead"><h2 id="m-p">需要处理</h2><span class="cnt"><span class="warn">${I.warn}${warn} 条警告</span><span class="info">${I.info}${ps.length - warn} 条提示</span></span></div>
        <ul>${ps.map((p) => `<li class="pb ${p.sev}"><span class="pg">${p.sev === 'warn' ? I.warn : I.info}</span>
          <div class="pt"><p>${rich(p.text)}</p><p class="src">${p.node ? `<span class="mono${p.sev === 'warn' ? ' squig' : ''}">${p.node.id}</span><span>${rich(p.node.title)}</span>` : `<span>${esc(p.src)}</span>`}</p></div>
          <span class="pl">${esc(p.label)}</span>${p.node ? `<a class="btn small" href="#/workbench" data-node="${p.node.id}" aria-label="打开节点 ${p.node.id}">打开</a>` : '<span></span>'}</li>`).join('')}</ul>
      </section>
      <section class="pane facts" aria-labelledby="m-f">
        <div class="phead"><h2 id="m-f">当前状态</h2><span>近 ${L.windowMin} 分钟在线</span></div>
        <dl>
          ${fact('在线', `${L.online.total} 人`, `<ul class="units">${roles.map((r) => `<li><span>${r}</span><i aria-hidden="true">${'<u></u>'.repeat(L.online[r])}</i><b>${L.online[r]}</b></li>`).join('')}</ul>`)}
          ${fact('验证槽位', `${L.slots.busy} / ${L.slots.total}`, `<span class="slots" aria-hidden="true">${Array.from({ length: L.slots.total }, (_, i) => `<i class="${i < L.slots.busy ? 'b' : ''}"></i>`).join('')}</span><span class="kv"><span>运行 ${L.slots.running}</span><span>排队 ${L.slots.queued}</span><span>完成 ${L.slots.done}</span><span>失败 ${L.slots.failed}</span></span>`)}
          ${fact('任务', L.tasks.total, `<span class="kv"><span>进行中 ${L.tasks.active}</span><span>已合并 ${L.tasks.merged}</span></span>`)}
          ${fact('开放节点', L.tasks.openNodes, `<span class="kv"><span>证明中 ${L.tasks.leasedNodes}</span></span>`)}
          ${fact('已验证叶子', L.outcomes.verifiedLeaves, `<span class="kv"><span>采纳拆分 ${L.outcomes.acceptedDecompositions}</span><span>协助交接 ${L.outcomes.assistedHandoffs}</span><span>已验证代码 ${n0(L.outcomes.verifiedLines)} 行</span></span>`)}
        </dl>
      </section>
      <section class="pane chart" aria-labelledby="m-c">
        <div class="phead"><h2 id="m-c">近 24 小时验证</h2><span>编译共 ${n0(L.verify.compileSeconds)} 秒</span></div>
        <div class="cbody">
          <div class="rate"><p class="big">${L.verify.passRate}%</p><p>通过率</p><p class="key"><i class="kp"></i>通过 ${L.verify.passed}</p><p class="key"><i class="kf"></i>未通过 ${L.verify.runs - L.verify.passed}</p></div>
          <div class="plotw">
            <p class="read" id="read" aria-live="polite"></p>
            <div class="plot" id="plot" tabindex="0" role="group" aria-label="每小时验证次数，共 24 小时。用左右方向键逐小时查看，下方有完整表格。" style="--top:${top};--low:${low + 1}">
              ${[10, 5, 0].map((y) => `<span class="gl${y ? '' : ' zero'}" style="--y:${y}"><em>${y}</em></span>`).join('')}
              <div class="bars">${h.map(([p, f], i) => `<div class="bar" data-i="${i}"><i class="p" style="--v:${p}"></i><i class="f" style="--v:${f}">${f ? `<em>${f}</em>` : ''}</i></div>`).join('')}</div>
            </div>
            <div class="xax" aria-hidden="true"><span>24 小时前</span>${[18, 12, 6].map((x) => `<span style="left:${(1 - x / h.length) * 100}%">${x}</span>`).join('')}<span>现在</span></div>
            <details><summary>查看每小时数据表</summary><div class="tw"><table class="tb mini"><thead><tr><th scope="col">时段</th><th scope="col" class="r">通过</th><th scope="col" class="r">未通过</th></tr></thead><tbody>${h.map(([p, f], i) => `<tr><th scope="row">${span(i)}</th><td class="r">${p}</td><td class="r">${f}</td></tr>`).join('')}</tbody></table></div></details>
          </div>
        </div>
      </section>
      <div class="mrow">
      <section class="pane tasks" aria-labelledby="m-t"><div class="phead"><h2 id="m-t">任务</h2><span>列出 ${PM.taskList.length} 个，共 ${L.tasks.total} 个</span></div><div id="tasks"></div></section>
      <section class="pane board" aria-labelledby="m-b"><div class="phead"><h2 id="m-b">贡献排行</h2></div>
        <table class="tb"><thead><tr><th scope="col">成员</th><th scope="col" class="r">积分</th><th scope="col" class="r">叶子</th><th scope="col" class="r">拆分</th></tr></thead><tbody>${PM.leaderboard.map((m) => `<tr><th scope="row"><span class="pres ${m.online ? 'on' : ''}">${esc(m.member)}<small>${m.online ? '在线' : '离线'}</small></span></th><td class="r"><b>${m.score}</b></td><td class="r">${m.leaves}</td><td class="r">${m.splits}</td></tr>`).join('')}</tbody></table>
        <p class="fine">${esc(PM.scoring)}</p></section>
      <section class="pane acts" aria-labelledby="m-a"><div class="phead"><h2 id="m-a">最近动态</h2></div>
        <ul>${PM.activity.map((a) => `<li>${glyph({ 验证通过: 'VERIFIED', 认领: 'LEASED', 采纳拆分: 'DECOMPOSED' }[a.what] || 'OPEN')}<p><b>${esc(a.who)}</b> ${esc(a.what)} <a class="mono" href="#/workbench" data-node="${esc(a.node)}">${esc(a.node)}</a></p><time>${esc(a.when)}</time></li>`).join('')}</ul></section></div>
    </div>`;
  }
  function renderTasks() {
    const { key, dir } = taskSort;
    const val = (t) => (key === 'progress' ? pct(t) : t[key]);
    const rows = PM.taskList.slice().sort((a, b) => (val(a) > val(b) ? 1 : val(a) < val(b) ? -1 : 0) * dir);
    $('#tasks').innerHTML = `<table class="tb tk"><thead><tr>${TASK_COLS.map(([k, l]) => `<th scope="col" class="c-${k}" ${k === key ? `aria-sort="${dir > 0 ? 'ascending' : 'descending'}"` : ''}><button type="button" data-sort="${k}">${l}<svg class="i so" viewBox="0 0 16 16" aria-hidden="true"><path d="m4.5 6.2 3.5 3.6 3.5-3.6"/></svg></button></th>`).join('')}</tr></thead>
      <tbody>${rows.map((t) => { const here = t.id === PM.tree.task; return `<tr><th scope="row" class="c-id">${here ? `<a class="mono" href="#/workbench">${esc(t.id)}</a>` : `<button type="button" class="mono lk" data-toast="示例数据只包含 ${esc(PM.tree.task)} 的证明树">${esc(t.id)}</button>`}</th>
        <td class="c-module mono">${esc(t.module)}</td><td class="c-status"><span class="ts-t ${t.status === '已合并' ? 'ok' : ''}">${t.status === '已合并' ? I.check : I.lease}${esc(t.status)}</span></td>
        <td class="c-progress"><span class="pr"><span class="tr"><i style="width:${pct(t) * 100}%"></i></span><span>${t.done} / ${t.total}</span></span></td><td class="c-owner">${esc(t.owner)}</td><td class="c-priority">${t.priority}</td></tr>`; }).join('')}</tbody></table>`;
  }
  function mountMonitor() {
    renderTasks();
    $('#tasks').addEventListener('click', (e) => {
      const b = e.target.closest('[data-sort]'); if (!b) return; const k = b.dataset.sort;
      taskSort = { key: k, dir: taskSort.key === k ? -taskSort.dir : (k === 'priority' || k === 'progress' ? -1 : 1) };
      renderTasks(); $(`[data-sort=${k}]`).focus();
    });
    const plot = $('#plot'), read = $('#read'), h = PM.live.hourly, bars = $$('.bar', plot); let at = -1;
    const show = (i) => {
      at = i; bars.forEach((b, k) => b.classList.toggle('at', k === i));
      if (i < 0) { read.innerHTML = '指向某一小时，或聚焦图表后按左右方向键，查看当时的数值。'; return; }
      const [p, f] = h[i], w = i === h.length - 1 ? '最近 1 小时' : `${h.length - i - 1}–${h.length - i} 小时前`;
      read.innerHTML = `<b>${w}</b><span><i class="kp"></i>通过 <b>${p}</b></span><span><i class="kf"></i>未通过 <b>${f}</b></span>`;
    };
    show(-1);
    const hit = (e) => { const b = e.target.closest('.bar'); if (b) show(+b.dataset.i); };
    plot.addEventListener('pointermove', hit); plot.addEventListener('click', hit);
    plot.addEventListener('pointerleave', () => { if (document.activeElement !== plot) show(-1); });
    plot.addEventListener('focus', () => { if (at < 0) show(h.length - 1); }); plot.addEventListener('blur', () => show(-1));
    plot.addEventListener('keydown', (e) => { const to = { ArrowRight: at + 1, ArrowLeft: at - 1, Home: 0, End: h.length - 1 }[e.key]; if (to === undefined) return; e.preventDefault(); show(Math.min(h.length - 1, Math.max(0, to))); });
  }

  /* ---------- 工作台 ---------- */
  const wb = { sel: 'five_mod3', filter: 'ALL', shut: new Set(), focus: null, view: 'outline', line: 0 };
  const pathOf = (id) => { const p = []; for (let n = byId[id]; n; n = byId[n.parent]) p.unshift(n); return p; };
  const under = (id) => { const c = childrenOf(id); return c.length ? c.flatMap((x) => under(x.id)) : [byId[id]]; };
  function rows() {
    const out = []; const match = (n) => wb.filter === 'ALL' || n.status === wb.filter;
    const any = (n) => match(n) || childrenOf(n.id).some(any);
    const walk = (n, d) => {
      if (!any(n)) return; const kids = childrenOf(n.id).filter(any); const shut = wb.shut.has(n.id) && wb.filter === 'ALL';
      out.push({ n, d, kids: kids.length, shut, ctx: !match(n) });
      if (!shut) kids.forEach((k) => walk(k, d + 1));
    };
    walk(byId[wb.focus || PM.tree.root], 0); return out;
  }
  function workbenchHTML() {
    const t = PM.taskList.find((x) => x.id === PM.tree.task), count = (s) => nodes.filter((n) => n.status === s).length;
    return `
    <div class="wb" data-view="${wb.view}">
      <div class="whead"><div class="wt"><h1 tabindex="-1">${esc(PM.tree.module)}</h1><p><span class="mono">${esc(PM.tree.task)}</span><span>负责人 ${esc(PM.tree.owner)}</span><span>示例数据</span></p></div>
        <p class="wp"><span class="tr"><i style="width:${pct(t) * 100}%"></i></span>底层引理 ${t.done} / ${t.total} 已验证</p></div>
      <div class="chips" role="group" aria-label="按状态筛选">${[['ALL', '全部', nodes.length], ...Object.entries(PM.status).map(([k, l]) => [k, l, count(k)])].map(([k, l, c]) => `<button type="button" data-f="${k}" aria-pressed="${k === wb.filter}">${k === 'ALL' ? '' : glyph(k)}${esc(l)} <b>${c}</b></button>`).join('')}</div>
      <div class="vt" role="group" aria-label="切换面板"><button type="button" data-view="outline">大纲</button><button type="button" data-view="node">节点 <span class="mono" id="vtn"></span></button></div>
      <div class="panes">
        <section class="pane outline" aria-label="证明树大纲"><div class="phead"><h2>大纲</h2><span class="oa"></span></div><div class="tree" role="tree" aria-label="证明树"></div></section>
        <section class="pane source" aria-label="Lean 源码" id="p-src"></section>
        <section class="pane istate" aria-label="证明状态" id="p-info"></section>
      </div>
    </div>`;
  }
  function renderTree() {
    const rs = rows(), el = $('.tree'); const deep = Math.max(...rs.map((r) => r.d));
    el.style.setProperty('--step', deep > 5 ? '11px' : '18px');
    const active = rs.some((r) => r.n.id === wb.sel) ? wb.sel : rs[0]?.n.id;
    el.innerHTML = rs.map(({ n, d, kids, shut, ctx }) => {
      const lv = under(n.id), ok = lv.filter((x) => x.status === 'VERIFIED').length;
      return `<div class="row${ctx ? ' ctx' : ''}${unproven(n) ? ' un' : ''} r-${n.status}" role="treeitem" data-id="${n.id}" aria-level="${d + 1}" aria-selected="${n.id === wb.sel}" ${kids ? `aria-expanded="${!shut}"` : ''} tabindex="${n.id === active ? 0 : -1}" aria-label="${n.id}，${esc(n.title)}，${esc(PM.status[n.status])}">
        <span class="gut">${glyph(n.status)}</span>${'<i class="fg"></i>'.repeat(d)}<span class="tw-i${kids ? '' : ' leaf'}" data-fold>${kids ? I.chev : ''}</span>
        <span class="tx"><span class="tid">${n.id}</span><span class="tt" title="${esc(n.title)}">${rich(n.title)}</span></span><span class="rs">${n.status === 'DECOMPOSED' ? `${ok}/${lv.length}` : esc(PM.status[n.status])}</span></div>`;
    }).join('');
    $('.oa').innerHTML = wb.focus ? `<button type="button" class="btn small" data-w="unfocus">显示整棵树</button>` : wb.filter !== 'ALL' ? '' : `<button type="button" class="btn small quiet" data-w="fold">${wb.shut.size ? '全部展开' : '折叠到第二层'}</button>`;
    $$('.chips button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.f === wb.filter));
  }
  const actionsFor = (n) => ({
    OPEN: [['认领节点', 'primary'], ['提交证明'], ['提出拆分']],
    LEASED: [['提交证明', 'primary'], ['续租'], ['释放租约']],
    NEEDS_REPLAN: [['重规划', 'primary'], ['查看失败记录']],
    VERIFIED: [], DECOMPOSED: [],
  })[n.status].map(([l, c = '']) => `<button type="button" class="btn ${c}" data-toast="演示版：操作未提交">${l}</button>`).join('')
    + (n.proof ? `<button type="button" class="btn" data-copy="${esc(srcLines(n).join('\n'))}" data-done="已复制证明">复制证明</button>` : '')
    + (n.status === 'DECOMPOSED' && n.parent && wb.focus !== n.id ? '<button type="button" class="btn quiet" data-w="focus">只看这一支</button>' : '');
  /* 这个节点在上一层证明里被用到的位置 */
  function usedIn(n) {
    const p = byId[n.parent], ls = srcLines(p), at = ls.findIndex((l, i) => i > 0 && new RegExp(`\\b${n.id}\\b`).test(l));
    if (at < 0) return '';
    return `<div class="used"><h3>上一层 <a href="#/workbench" data-node="${p.id}">${p.id}</a> 在第 ${at + 1} 行用到它</h3>${codeHTML(ls, { link: true, mark: at, warn: unproven(n) ? n.id : '', label: `${p.id} 的源码` })}</div>`;
  }
  function renderNode() {
    const n = byId[wb.sel], live = n.id === T.name, lines = srcLines(n), kids = childrenOf(n.id);
    const bc = pathOf(n.id);
    $('#p-src').innerHTML = `<div class="phead"><nav class="bc" aria-label="节点路径"><h2 class="vh">源码</h2>${bc.map((x, i) => (i < bc.length - 1 ? `<a href="#/workbench" data-node="${x.id}">${x.id}</a>${I.chev}` : `<span aria-current="page">${x.id}</span>`)).join('')}</nav></div>
      <div class="sbody">${codeHTML(lines, { link: true, steps: live, cursor: live ? wb.line : -1, label: `${n.id} 的源码` })}
      ${unproven(n) ? `<div class="diag"><p class="msg warn">${I.warn}这个节点还没有证明。</p><p>sorry 是 Lean 的占位符：它让其余代码先通过检查，同时留下一条警告。提交的证明通过验证后，会替换掉这一行。</p></div>`
        : live ? '<p class="hint">这个证明可以逐行查看：点击某一行，或用上下方向键移动光标，证明状态会随之变化。</p>'
        : kids.length ? '<p class="hint">带下划线的名字是子节点，点击可跳到它的源码。</p>' : ''}
      ${n.parent ? usedIn(n) : ''}</div>`;
    const msgs = [];
    if (n.status === 'VERIFIED') msgs.push(['ok', 'check', `Lean 验证通过，用时 ${n.ms} ms。`]);
    if (n.failures) msgs.push(['warn', 'warn', `已失败 ${n.failures} 次。`]);
    if (n.status === 'OPEN') msgs.push(['info', 'info', '还没有人认领。']);
    if (n.status === 'LEASED') msgs.push(['info', 'lease', `${n.by} 正在证明，租约剩余 ${n.leaseMin} 分钟。`]);
    if (kids.length) { const lv = under(n.id), left = lv.filter((x) => x.status !== 'VERIFIED').length; msgs.push(left ? ['warn', 'warn', `下层还有 ${left} 个引理未验证，暂时不能合并。`] : ['ok', 'check', '下层引理均已验证。']); }
    $('#p-info').innerHTML = `<div class="phead"><h2>证明状态</h2>${statusTag(n.status)}</div>
      <div class="ibody"><h3 class="nt-t" tabindex="-1">${rich(n.title)}</h3>
      <div class="gs" id="gs"></div>
      <div class="acts-n">${actionsFor(n)}</div>
      ${msgs.length ? `<div class="sec"><h4>消息</h4>${msgs.map(([c, i, m]) => `<p class="msg ${c}">${I[i]}${esc(m)}</p>`).join('')}</div>` : ''}
      ${n.guidance ? `<div class="sec"><h4>指引</h4><p>${rich(n.guidance)}</p></div>` : ''}
      ${kids.length ? `<div class="sec"><h4>子节点</h4><ul class="kids">${kids.map((k) => `<li><a href="#/workbench" data-node="${k.id}">${glyph(k.status)}<span class="tid">${k.id}</span><span class="rs">${esc(PM.status[k.status])}</span></a></li>`).join('')}</ul></div>` : ''}
      <div class="sec"><h4>属性</h4><dl class="props"><div><dt>档位</dt><dd>${esc(n.tier)}</dd></div>${n.by ? `<div><dt>${n.status === 'LEASED' ? '认领者' : '证明者'}</dt><dd>${esc(n.by)}</dd></div>` : ''}${n.leaseMin ? `<div><dt>租约剩余</dt><dd>${n.leaseMin} 分钟</dd></div>` : ''}<div><dt>层级</dt><dd>第 ${bc.length} 层</dd></div></dl></div></div>`;
    const gs = (i) => {
      const s = live ? T.states[i] : [goalOf(n.statement)];
      $('#gs').innerHTML = `${live ? `<p class="gl-n">第 ${i + 1} 行之后，${goalsLabel(s.length)}</p>` : ''}${s.length ? s.map((g) => goalHTML(g)).join('') : `<p class="nog-s">${I.check}No goals</p>`}`;
    };
    gs(wb.line);
    if (live) bindCursor($('#p-src'), (i) => { wb.line = i; moveCursor($('#p-src'), i); gs(i); });
    $('#vtn').textContent = n.id;
    $$('.vt button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === wb.view));
  }
  const setView = (v) => { wb.view = v; const el = $('.wb'); el.dataset.view = v; $$('.vt button').forEach((b) => b.setAttribute('aria-pressed', b.dataset.view === v)); };
  function reveal(id) {
    pathOf(id).slice(0, -1).forEach((p) => wb.shut.delete(p.id));
    if (wb.focus && !pathOf(id).some((p) => p.id === wb.focus)) wb.focus = null;
    if (wb.filter !== 'ALL' && byId[id].status !== wb.filter) wb.filter = 'ALL';
  }
  function select(id, { fromTree = false, open = true } = {}) {
    if (!byId[id]) return; if (wb.sel !== id) wb.line = 0; wb.sel = id;
    if (fromTree) $$('.row').forEach((r) => { const on = r.dataset.id === id; r.setAttribute('aria-selected', on); r.tabIndex = on ? 0 : -1; });
    else { reveal(id); renderTree(); }
    renderNode(); if (open) setView('node');
    if (open && phone.matches) toNode(); else $(`.row[data-id="${id}"]`)?.scrollIntoView({ block: 'nearest' });
  }
  /* 手机上大纲会被节点面板换掉：把视口带到面板开头，焦点交给节点标题 */
  function toNode() {
    const top = $('.panes').getBoundingClientRect().top + scrollY - $('.vt').offsetHeight;
    if (scrollY > top) scrollTo(0, top);
    $('.nt-t').focus({ preventScroll: true });
  }
  /* 手机上先看证明状态和操作，再看源码；DOM 顺序与视觉顺序保持一致 */
  const phone = matchMedia('(max-width:760px)');
  function orderPanes() {
    const src = $('#p-src'), inf = $('#p-info'); if (!src) return;
    phone.matches ? inf.after(src) : src.after(inf);
  }
  phone.addEventListener('change', orderPanes);
  function mountWorkbench() {
    renderTree(); renderNode(); orderPanes();
    const tree = $('.tree');
    const fold = (id, shut) => { shut ? wb.shut.add(id) : wb.shut.delete(id); renderTree(); $(`.row[data-id="${id}"]`)?.focus(); };
    tree.addEventListener('click', (e) => {
      const r = e.target.closest('.row'); if (!r) return; const id = r.dataset.id;
      if (e.target.closest('[data-fold]') && r.hasAttribute('aria-expanded')) return fold(id, r.getAttribute('aria-expanded') === 'true');
      select(id, { fromTree: true }); if (!phone.matches) r.focus({ preventScroll: true });
    });
    tree.addEventListener('keydown', (e) => {
      const r = e.target.closest('.row'); if (!r) return; const all = $$('.row', tree), i = all.indexOf(r), id = r.dataset.id;
      const go = (t) => { if (!t) return; e.preventDefault(); t.focus(); select(t.dataset.id, { fromTree: true, open: false }); };
      const ex = r.getAttribute('aria-expanded');
      if (e.key === 'ArrowDown') go(all[i + 1]); else if (e.key === 'ArrowUp') go(all[i - 1]);
      else if (e.key === 'Home') go(all[0]); else if (e.key === 'End') go(all.at(-1));
      else if (e.key === 'ArrowRight') { if (ex === 'false') { e.preventDefault(); fold(id, false); } else if (ex) go(all[i + 1]); }
      else if (e.key === 'ArrowLeft') { if (ex === 'true' && wb.filter === 'ALL') { e.preventDefault(); fold(id, true); } else go(all.find((x) => x.dataset.id === byId[id].parent)); }
      else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(id, { fromTree: true }); }
    });
    $('.chips').addEventListener('click', (e) => {
      const b = e.target.closest('[data-f]'); if (!b) return; wb.filter = b.dataset.f; wb.focus = null; renderTree(); setView('outline');
      const first = rows().find((r) => !r.ctx); if (wb.filter !== 'ALL' && first && byId[wb.sel].status !== wb.filter) select(first.n.id, { fromTree: true, open: false });
    });
    $('.vt').addEventListener('click', (e) => { const b = e.target.closest('[data-view]'); if (b) setView(b.dataset.view); });
    $('.wb').addEventListener('click', (e) => {
      const w = e.target.closest('[data-w]')?.dataset.w; if (!w) return;
      if (w === 'fold') { if (wb.shut.size) wb.shut.clear(); else childrenOf(PM.tree.root).filter((c) => childrenOf(c.id).length).forEach((c) => wb.shut.add(c.id)); }
      if (w === 'focus') { wb.focus = wb.sel; wb.shut.delete(wb.sel); wb.filter = 'ALL'; setView('outline'); }
      if (w === 'unfocus') wb.focus = null;
      renderTree(); renderNode(); if (w === 'focus' || w === 'unfocus') $('.row[tabindex="0"]')?.focus(); else $('[data-w=fold]')?.focus();
    });
  }

  /* ---------- 路由 ---------- */
  const ROUTES = {
    '#/': { id: 'home', title: 'ProofMesh：Lean 4 协作证明网络' },
    '#/join': { id: 'join', title: '接入 - ProofMesh' },
    '#/monitor': { id: 'monitor', title: '监控 - ProofMesh' },
    '#/workbench': { id: 'workbench', title: '工作台 - ProofMesh' },
  };
  function route() { return ROUTES[location.hash] || ROUTES['#/']; }
  const VIEWS = { home: [homeHTML, mountHome], monitor: [monitorHTML, mountMonitor], workbench: [workbenchHTML, mountWorkbench] };
  let shown = null;
  function go(first) {
    if (location.hash && !ROUTES[location.hash]) history.replaceState(null, '', '#/');
    const r = route(), v = r.id === 'join' ? 'home' : r.id;
    document.title = r.title; setMenu(false);
    if (shown !== v) {
      if (shown === 'home') stopHero();
      const old = $('#main'), main = old.cloneNode(false); main.className = `v-${v}`; main.innerHTML = VIEWS[v][0](); old.replaceWith(main); shown = v; VIEWS[v][1]();
      $('#foot').hidden = v === 'workbench';
    }
    const cur = location.hash || '#/';
    $$('#nav a, .brand').forEach((a) => (a.getAttribute('href') === cur && !a.classList.contains('brand') ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    if (r.id === 'join') { stopHero(); toJoin(); if (first) document.fonts?.ready.then(toJoin); }
    else if (!first) { scrollTo(0, 0); $('#main h1')?.focus({ preventScroll: true }); }
  }
  function toJoin() { $('#join').scrollIntoView({ behavior: 'instant', block: 'start' }); $('#h-join').focus({ preventScroll: true }); }

  document.addEventListener('click', async (e) => {
    const t = e.target.closest('[data-toast]'); if (t) { setMenu(false); return toast(t.dataset.toast); }
    const d = e.target.closest('[data-dismiss]');
    if (d) { notices.splice(+d.dataset.dismiss, 1); renderStrip(); ($('#strip [data-dismiss]') || $('#main')).focus({ preventScroll: true }); return; }
    const c = e.target.closest('[data-copy]');
    if (c) {
      const ok = await copy(c.dataset.copy); toast(ok ? c.dataset.done : '复制失败，请手动选择文本复制');
      const s = $('span', c); if (ok && s) { const was = '复制命令'; s.textContent = '已复制'; c.classList.add('copied'); setTimeout(() => { s.textContent = was; c.classList.remove('copied'); }, 2000); }
      return;
    }
    const a = e.target.closest('a[href^="#"]'); if (!a) return;
    if (a.classList.contains('skip')) { e.preventDefault(); $('#main').focus(); return; }
    if (a.dataset.node) {
      const same = shown === 'workbench';
      if (same) { e.preventDefault(); select(a.dataset.node); $('#p-src').scrollTop = 0; if (!phone.matches) $(`.row[data-id="${a.dataset.node}"]`)?.focus({ preventScroll: true }); return; }
      wb.sel = a.dataset.node; wb.line = 0; wb.view = 'node'; reveal(wb.sel);
    } else if (a.getAttribute('href') === (location.hash || '#/')) { e.preventDefault(); setMenu(false); go(false); }
  });
  document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && $('#top').classList.contains('open')) { setMenu(false); $('#menu').focus(); } });
  addEventListener('hashchange', () => go(false));
  history.scrollRestoration = 'manual';
  renderTop(); renderStrip(); renderFoot(); go(true);
})();
