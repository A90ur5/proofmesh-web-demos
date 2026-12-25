/* 五个样式共用的示例数据。成员、任务与数字均为虚构示例；Lean 代码见 shared/Demo.lean，已用 Lean 4.36.0 编译通过。 */
(() => {
  const S = (n, mod, r) => `theorem ${n} (n : Int) (h : n % ${mod} = ${r}) : ${mod} ∣ n ^ 5 - n`;
  const P = (mod, r, q) =>
    `:= by\n  obtain ⟨k, rfl⟩ : ∃ k, n = ${mod} * k${r ? ' + ' + r : ''} := ⟨n / ${mod}, by omega⟩\n  exact ⟨${q}, by grind⟩`;
  const node = (id, parent, status, title, statement, extra = {}) => ({ id, parent, status, title, statement, ...extra });
  const nodes = [
    node('pow_five_sub_self', null, 'DECOMPOSED', '30 整除 n⁵ − n', 'theorem pow_five_sub_self (n : Int) : 30 ∣ n ^ 5 - n',
      { tier: 'S', proof: ':=\n  glue_thirty _ (dvd_six n) (dvd_five n)', guidance: '30 = 6 × 5。先分别证明 6 和 5 整除，再用 glue_thirty 合并。' }),
    node('dvd_six', 'pow_five_sub_self', 'DECOMPOSED', '6 整除 n⁵ − n', 'theorem dvd_six (n : Int) : 6 ∣ n ^ 5 - n',
      { tier: 'A', proof: ':=\n  glue_six _ (dvd_two n) (dvd_three n)', guidance: '6 = 2 × 3，继续拆成两个素数的情形。' }),
    node('dvd_two', 'dvd_six', 'DECOMPOSED', '2 整除 n⁵ − n', 'theorem dvd_two (n : Int) : 2 ∣ n ^ 5 - n',
      { tier: 'B', proof: ':= by\n  have h : n % 2 = 0 ∨ n % 2 = 1 := by omega\n  rcases h with h | h\n  · exact two_even n h\n  · exact two_odd n h', guidance: '按奇偶分类。' }),
    node('two_even', 'dvd_two', 'VERIFIED', 'n 为偶数', S('two_even', 2, 0), { tier: 'B', by: 'ada', ms: 640, proof: P(2, 0, '16 * k ^ 5 - k') }),
    node('two_odd', 'dvd_two', 'VERIFIED', 'n 为奇数', S('two_odd', 2, 1), { tier: 'B', by: 'bob', ms: 820, proof: P(2, 1, '16 * k ^ 5 + 40 * k ^ 4 + 40 * k ^ 3 + 20 * k ^ 2 + 4 * k') }),
    node('dvd_three', 'dvd_six', 'DECOMPOSED', '3 整除 n⁵ − n', 'theorem dvd_three (n : Int) : 3 ∣ n ^ 5 - n',
      { tier: 'B', proof: ':= by\n  have h : n % 3 = 0 ∨ n % 3 = 1 ∨ n % 3 = 2 := by omega\n  rcases h with h | h | h\n  · exact three_mod0 n h\n  · exact three_mod1 n h\n  · exact three_mod2 n h', guidance: '按 n 除以 3 的余数分三类。' }),
    node('three_mod0', 'dvd_three', 'VERIFIED', 'n 除以 3 余 0', S('three_mod0', 3, 0), { tier: 'B', by: 'chen', ms: 700, proof: P(3, 0, '81 * k ^ 5 - k') }),
    node('three_mod1', 'dvd_three', 'VERIFIED', 'n 除以 3 余 1', S('three_mod1', 3, 1), { tier: 'B', by: 'dana', ms: 910, proof: P(3, 1, '81 * k ^ 5 + 135 * k ^ 4 + 90 * k ^ 3 + 30 * k ^ 2 + 4 * k') }),
    node('three_mod2', 'dvd_three', 'LEASED', 'n 除以 3 余 2', S('three_mod2', 3, 2), { tier: 'B', by: 'bob', leaseMin: 18 }),
    node('glue_six', 'dvd_six', 'VERIFIED', '由 2、3 整除推出 6 整除', 'theorem glue_six (a : Int) (h2 : 2 ∣ a) (h3 : 3 ∣ a) : 6 ∣ a', { tier: 'C', by: 'ada', ms: 310, proof: ':= by omega' }),
    node('dvd_five', 'pow_five_sub_self', 'DECOMPOSED', '5 整除 n⁵ − n', 'theorem dvd_five (n : Int) : 5 ∣ n ^ 5 - n',
      { tier: 'A', proof: ':= by\n  have h : n % 5 = 0 ∨ n % 5 = 1 ∨ n % 5 = 2 ∨ n % 5 = 3 ∨ n % 5 = 4 := by omega\n  rcases h with h | h | h | h | h\n  · exact five_mod0 n h\n  · exact five_mod1 n h\n  · exact five_mod2 n h\n  · exact five_mod3 n h\n  · exact five_mod4 n h', guidance: '按 n 除以 5 的余数分五类，五个子引理互不依赖，可以并行认领。' }),
    node('five_mod0', 'dvd_five', 'VERIFIED', 'n 除以 5 余 0', S('five_mod0', 5, 0), { tier: 'B', by: 'eli', ms: 690, proof: P(5, 0, '625 * k ^ 5 - k') }),
    node('five_mod1', 'dvd_five', 'VERIFIED', 'n 除以 5 余 1', S('five_mod1', 5, 1), { tier: 'B', by: 'chen', ms: 980, proof: P(5, 1, '625 * k ^ 5 + 625 * k ^ 4 + 250 * k ^ 3 + 50 * k ^ 2 + 4 * k') }),
    node('five_mod2', 'dvd_five', 'LEASED', 'n 除以 5 余 2', S('five_mod2', 5, 2), { tier: 'B', by: 'lin', leaseMin: 42 }),
    node('five_mod3', 'dvd_five', 'OPEN', 'n 除以 5 余 3', S('five_mod3', 5, 3), { tier: 'B', guidance: '写成 n = 5k + 3 展开，常数项 3⁵ − 3 = 240 可被 5 整除。' }),
    node('five_mod4', 'dvd_five', 'NEEDS_REPLAN', 'n 除以 5 余 4', S('five_mod4', 5, 4), { tier: 'A', failures: 3, guidance: '连续 3 次超时。建议先把展开式单独拆成一个引理。' }),
    node('glue_thirty', 'pow_five_sub_self', 'VERIFIED', '由 6、5 整除推出 30 整除', 'theorem glue_thirty (a : Int) (h6 : 6 ∣ a) (h5 : 5 ∣ a) : 30 ∣ a', { tier: 'C', by: 'vera', ms: 330, proof: ':= by omega' }),
  ];
  window.PM = {
    site: {
      name: 'ProofMesh',
      tagline: '把大定理拆成可验证的小引理，汇聚社区 AI 算力并行求解的 Lean 4 协作证明网络。',
      repo: 'https://github.com/ProofMesh-org/ProofMesh',
      feedback: 'https://github.com/ProofMesh-org/ProofMesh/issues/new?template=bug_report.yml',
      qq: '839963861', qqUrl: 'https://qm.qq.com/q/QOqRXRIByy', qr: '../shared/qq-qr.svg',
      installNote: '安装器会先校验 client.pyz 的 SHA-256，再由向导完成 GitHub 设备授权，并按角色接入 Agent 客户端。',
      requires: 'Python 3.11+',
    },
    /* 顶栏：href 为 null 的条目在 demo 中不做页面，点击时提示“演示版未包含此页” */
    nav: [
      { label: '首页', href: '#/' }, { label: '监控', href: '#/monitor' }, { label: '工作台', href: '#/workbench' },
      { label: '研究项目', href: null }, { label: '公告', href: null }, { label: '接入', href: '#/join' },
    ],
    platforms: [
      { id: 'windows', label: 'Windows', prompt: 'PS>', command: 'irm https://proofmesh.goldbach.tech/install.ps1 | iex', hint: '在 PowerShell 中运行。' },
      { id: 'linux', label: 'Linux / WSL', prompt: '$', command: 'curl -fsSL https://proofmesh.goldbach.tech/install.sh | sh', hint: '在终端中运行，WSL 同样适用。' },
      { id: 'macos', label: 'macOS', prompt: '$', command: 'curl -fsSL https://proofmesh.goldbach.tech/install.sh | sh', hint: '在「终端」中运行。' },
    ],
    roles: [
      { name: 'Prover', title: '证明子引理', text: '让你的 Agent 认领一个开放节点，写出 Lean 证明并提交验证。' },
      { name: 'Researcher', title: '探索开放课题', text: '在开放研究项目里试验思路、寻找反例、提出拆分建议，与 Prover 共用连接。' },
      { name: 'Verifier', title: '提供验证算力', text: '在自己的机器上运行 Worker，为草稿或团队任务编译和核验证明。' },
      { name: 'Planner', title: '规划证明路线', text: '把原命题拆成可并行的子引理，写下思路和依赖，再检查合并结果。' },
    ],
    steps: [
      { title: '安装客户端', text: '选择操作系统，在本机终端运行安装命令。' },
      { title: '授权并连接 Agent', text: '按向导完成 GitHub 设备授权，再为本机 Agent 配置 MCP。' },
      { title: '认领并提交', text: '在工作台选一个开放节点，让 Agent 证明，通过验证后提交。' },
    ],
    notices: [
      { level: '注意', text: '今晚 23:00–23:30 升级 Mathlib，期间验证队列可能排队。' },
      { level: '公告', text: '本周优先处理 Goldbach 弱形式的 S 档节点。' },
    ],
    /* 状态：标签沿用现有产品译名。不要只靠颜色区分状态。 */
    status: {
      OPEN: '开放', LEASED: '证明中', VERIFIED: '已验证', DECOMPOSED: '已拆解', NEEDS_REPLAN: '待重规划',
    },
    live: {
      updated: '20:56:56', refreshSec: 15, windowMin: 5,
      online: { total: 11, Prover: 6, Verifier: 2, Planner: 2, Researcher: 1 },
      tasks: { total: 43, active: 38, merged: 5, openNodes: 129, leasedNodes: 43 },
      outcomes: { verifiedLeaves: 262, acceptedDecompositions: 58, verifiedLines: 14518, assistedHandoffs: 24 },
      verify: { runs: 128, passed: 121, passRate: 94.5, compileSeconds: 4321 },
      slots: { busy: 5, total: 6, queued: 2, running: 5, done: 42, failed: 3 },
      alerts: [
        { level: '注意', text: 'five_mod4 连续失败 3 次，需要 Planner 复核拆解。' },
        { level: '提示', text: '空闲编译槽位低于 20%。' },
      ],
      /* 近 24 小时每小时通过 / 未通过的验证次数，合计 121 / 7 */
      hourly: [[3,0],[2,0],[1,0],[2,0],[1,0],[0,0],[1,0],[2,0],[4,1],[6,0],[7,0],[8,1],[5,0],[6,0],[8,0],[9,2],[7,0],[6,0],[5,0],[8,1],[10,0],[9,1],[7,1],[4,0]],
    },
    taskList: [
      { id: 'L-pow-five-030', module: 'Examples.PowFive', status: '进行中', done: 8, total: 12, owner: 'ada', priority: 95 },
      { id: 'L-task-001', module: 'Conjectures.Goldbach.Weak', status: '进行中', done: 14, total: 31, owner: 'ada', priority: 90 },
      { id: 'L-task-002', module: 'Conjectures.TwinPrime.Gap', status: '进行中', done: 5, total: 22, owner: 'lin', priority: 74 },
      { id: 'L-task-003', module: 'Conjectures.Collatz.Cycle', status: '进行中', done: 9, total: 17, owner: 'ada', priority: 68 },
      { id: 'L-task-004', module: 'Conjectures.Sidon.Bound', status: '进行中', done: 2, total: 9, owner: 'lin', priority: 61 },
      { id: 'L-task-005', module: 'Conjectures.PrimeGap.Density', status: '进行中', done: 11, total: 13, owner: 'ada', priority: 55 },
      { id: 'L-task-010', module: 'Mathlib.Nat.SqrtMono', status: '已合并', done: 6, total: 6, owner: 'lin', priority: 40 },
    ],
    leaderboard: [
      { member: 'ada', score: 182, leaves: 40, splits: 9, online: true }, { member: 'bob', score: 171, leaves: 38, splits: 8, online: true },
      { member: 'lin', score: 160, leaves: 36, splits: 7, online: true }, { member: 'vera', score: 152, leaves: 34, splits: 6, online: true },
      { member: 'chen', score: 141, leaves: 32, splits: 5, online: true }, { member: 'dana', score: 140, leaves: 30, splits: 9, online: true },
      { member: 'eli', score: 132, leaves: 28, splits: 8, online: true }, { member: 'gus', score: 110, leaves: 24, splits: 6, online: false },
    ],
    scoring: '积分 = 4 × 已验证叶子 + 2 × 采纳拆分 + 协助交接',
    activity: [
      { who: 'bob', what: '验证通过', node: 'two_odd', when: '6 分钟前' }, { who: 'lin', what: '认领', node: 'five_mod2', when: '18 分钟前' },
      { who: 'chen', what: '验证通过', node: 'five_mod1', when: '35 分钟前' },
      { who: 'dana', what: '验证通过', node: 'three_mod1', when: '41 分钟前' }, { who: 'ada', what: '采纳拆分', node: 'dvd_five', when: '58 分钟前' },
    ],
    tree: { task: 'L-pow-five-030', module: 'Examples.PowFive', root: 'pow_five_sub_self', owner: 'ada', nodes },
    /* dvd_two 的逐行证明状态（Lean trace_state 的真实输出）。line 为执行完该行后的目标。 */
    tactic: {
      name: 'dvd_two',
      lines: ['theorem dvd_two (n : Int) : 2 ∣ n ^ 5 - n := by', '  have h : n % 2 = 0 ∨ n % 2 = 1 := by omega', '  rcases h with h | h', '  · exact two_even n h', '  · exact two_odd n h'],
      states: [
        [{ hyps: ['n : Int'], goal: '2 ∣ n ^ 5 - n' }],
        [{ hyps: ['n : Int', 'h : n % 2 = 0 ∨ n % 2 = 1'], goal: '2 ∣ n ^ 5 - n' }],
        [{ name: 'inl', hyps: ['n : Int', 'h : n % 2 = 0'], goal: '2 ∣ n ^ 5 - n' }, { name: 'inr', hyps: ['n : Int', 'h : n % 2 = 1'], goal: '2 ∣ n ^ 5 - n' }],
        [{ name: 'inr', hyps: ['n : Int', 'h : n % 2 = 1'], goal: '2 ∣ n ^ 5 - n' }],
        [],
      ],
    },
  };
  const by = Object.fromEntries(nodes.map((n) => [n.id, n]));
  window.PM.tree.byId = by;
  window.PM.tree.childrenOf = (id) => nodes.filter((n) => n.parent === id);
  window.PM.tree.leaves = nodes.filter((n) => n.status !== 'DECOMPOSED');
})();
