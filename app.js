// Vy Wallet — giao diện: Tổng quan, Giao dịch, Thêm (ảnh/nhập tay/Excel), Ngân sách, Vay & Gửi (Vòng 2), Chứng khoán (Vòng 3), Tài sản (Vòng 4), Cài đặt
(() => {
  const C = window.VyCalc;
  const cfg = window.VY_CONFIG || {};
  const TARGET = cfg.SAVINGS_TARGET ?? 0.2;
  const AI = cfg.AI_ENABLED === true; // tắt thì ẩn các nút Đọc ảnh / AI đề xuất
  // Gợi ý khi không dùng AI: nhờ Claude trên claude.ai đổi ảnh thành CSV rồi nhập file
  const noAiHint = (sample) => `<div class="hint">Mẹo: gửi ảnh chụp màn hình cho Claude trên claude.ai, nhờ chuyển thành bảng CSV theo cột của file mẫu <a href="${sample}" download>${sample}</a>, rồi nhập file ở đây.</div>`;
  const $ = (s, el = document) => el.querySelector(s);
  const $$ = (s, el = document) => [...el.querySelectorAll(s)];
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const main = $('#main');

  const S = {
    store: window.VyStore.create(cfg),
    cats: [],
    txs: [],
    month: C.monthKey(C.todayISO()),
    view: 'dashboard',
    pending: [], // bảng xem trước trước khi lưu
    images: [],
    filter: { q: '', cat: '', kind: '' },
    charts: {},
    draft: { kind: 'expense', category_id: null },
    debts: [],
    settings: {},
    finErr: '',
    fin: {
      tab: 'debts',
      sav: { amount: 100000000, months: 12, rate: null, payout: 'end', periods: 1 },
      loan: { principal: 100000000, months: 24, rate: 12, method: 'declining', showAll: false },
      cmp: { debtId: undefined, extra: null, savMonths: 12, manual: { balance: 50000000, rate: 13, payment: 3000000, fee: 0 } },
    },
    trades: [],
    stkErr: '',
    stk: { tab: 'port', sym: '', year: null, images: [], pending: [], pendPrices: {}, usePrices: true },
    assets: [],
    astErr: '',
    ast: { tab: 'net' },
  };

  // Bảng màu tiết chế cho danh mục và biểu đồ
  const PALETTE = ['#d4497f', '#7b5e7b', '#e8a0bb', '#4f6d8f', '#c98a5b', '#5c9a8a', '#a77fb0', '#8f8f8f', '#e5c07b', '#b5596f', '#6d8fb5', '#c7b8c0'];
  const COLOR_INCOME = '#7b5e7b';
  const COLOR_EXPENSE = '#d4497f';

  const ICON = {
    left: '<svg class="i" viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></svg>',
    right: '<svg class="i" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></svg>',
    plus: '<svg class="i" viewBox="0 0 24 24"><path d="M12 5v14M5 12h14"/></svg>',
    edit: '<svg class="i" viewBox="0 0 24 24"><path d="M4 20h4L19 9l-4-4L4 16z"/></svg>',
    trash: '<svg class="i" viewBox="0 0 24 24"><path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/></svg>',
    upload: '<svg class="i" viewBox="0 0 24 24"><path d="M12 15V4M7 9l5-5 5 5M4 20h16"/></svg>',
    download: '<svg class="i" viewBox="0 0 24 24"><path d="M12 4v11M7 10l5 5 5-5M4 20h16"/></svg>',
    image: '<svg class="i" viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="2"/><path d="M21 16l-5-5-9 9"/></svg>',
    sheet: '<svg class="i" viewBox="0 0 24 24"><rect x="4" y="3" width="16" height="18" rx="2"/><path d="M4 9h16M4 15h16M10 3v18"/></svg>',
    spark: '<svg class="i" viewBox="0 0 24 24"><path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/></svg>',
  };

  // ---------- tiện ích ----------
  const catById = (id) => S.cats.find((c) => c.id === id);
  const catName = (id) => catById(id)?.name || 'Chưa phân loại';
  // Màu theo thứ tự trong cùng loại: danh mục chi đầu tiên (Ăn uống) màu hồng chủ đạo, thứ hai (Shopee) màu tím
  const catColor = (id) => {
    const c = catById(id);
    if (!c) return '#a2969c';
    return PALETTE[catsOf(c.kind).indexOf(c) % PALETTE.length];
  };
  const catBadge = (id) => { const col = catColor(id); return `<div class="badge" style="background:${col}1a;color:${col}">${esc(catName(id).charAt(0).toUpperCase())}</div>`; };
  const catsOf = (kind) => S.cats.filter((c) => c.kind === kind);
  const catOptions = (kind, sel) => catsOf(kind).map((c) => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('');
  const findCatByName = (name, kind) => {
    const n = C.normalize(name);
    return S.cats.find((c) => c.kind === kind && C.normalize(c.name) === n)
      || S.cats.find((c) => c.kind === kind && n && (C.normalize(c.name).includes(n) || n.includes(C.normalize(c.name))));
  };
  const fallbackCat = (kind) => findCatByName(kind === 'income' ? 'Thu khác' : 'Khác', kind) || catsOf(kind)[0];
  // Ký hiệu trang trí (chỉ để trang trí, trình đọc màn hình bỏ qua)
  const deco = (s) => `<span class="deco" aria-hidden="true">${s}</span>`;
  const heroImg = (cls = 'hero-art') => (cfg.HERO_KITTY ? `<div class="kitty ${cls}" aria-hidden="true">
      <span class="k-sp k1">݁ ˖Ი𐑼⋆</span><span class="k-sp k2">♡</span><span class="k-sp k3">𑣲⋆</span><span class="k-sp k4">♡</span>
      <span class="k-face">${esc(cfg.HERO_KITTY)}</span>
    </div>` : '');
  const plain = (n) => C.formatVND(n).replace(' ₫', '');

  function toast(msg, err = false) {
    const t = $('#toast');
    t.textContent = msg;
    t.className = `toast show${err ? ' err' : ''}`;
    clearTimeout(toast._t);
    toast._t = setTimeout(() => (t.className = 'toast'), err ? 5000 : msg.length > 45 ? 4000 : 2400);
  }

  function destroyCharts() {
    Object.values(S.charts).forEach((c) => c.destroy());
    S.charts = {};
  }

  function deltaText(cur, prev, { inverse = false } = {}) {
    const p = C.pctChange(cur, prev);
    if (p === null) return '—';
    if (Math.abs(p) < 0.005) return 'Bằng tháng trước';
    const up = p > 0;
    const cls = (inverse ? !up : up) ? 'up' : 'down';
    return `<span class="${cls}">${up ? '+' : '−'}${Math.abs(p * 100).toFixed(0)}%</span> so với tháng trước`;
  }

  // ---------- điều hướng ----------
  function go(view) {
    S.view = view;
    location.hash = view;
    $$('[data-view]').forEach((b) => b.classList.toggle('active', b.dataset.view === view));
    render();
  }
  $$('[data-view]').forEach((b) => b.addEventListener('click', () => go(b.dataset.view)));
  addEventListener('hashchange', () => {
    const v = location.hash.slice(1);
    if (v && v !== S.view && VIEWS[v]) go(v);
  });

  function render() {
    destroyCharts();
    (VIEWS[S.view] || VIEWS.dashboard)();
    scrollTo({ top: 0 });
  }

  function monthPicker() {
    return `<div class="month-pick">
      <button class="icon-btn" data-m="-1" aria-label="Tháng trước">${ICON.left}</button>
      <span>${C.monthLabel(S.month)}</span>
      <button class="icon-btn" data-m="1" aria-label="Tháng sau">${ICON.right}</button>
    </div>`;
  }
  function bindMonthPicker() {
    $$('[data-m]').forEach((b) => b.addEventListener('click', () => { S.month = C.shiftMonth(S.month, Number(b.dataset.m)); render(); }));
  }

  // ---------- TỔNG QUAN ----------
  function viewDashboard() {
    const cur = C.inMonth(S.txs, S.month);
    const prevKey = C.shiftMonth(S.month, -1);
    const a = C.summarize(cur);
    const b = C.summarize(C.inMonth(S.txs, prevKey));
    const rate = a.savingsRate;
    const envs = monthEnv(S.month);
    const isCurrent = C.monthKey(C.todayISO()) === S.month;

    main.innerHTML = `
      <div class="hero">
        <div class="hero-text">
          <div class="hero-hi">Chào ${esc(cfg.USER_NAME || 'bạn')} ${deco('⋆˚𝜗𝜚˚⋆')}</div>
          <div class="hero-sub">${a.income || a.expense ? `Còn lại <b>${C.formatShort(a.net)}</b>${rate !== null ? ` · tiết kiệm <b>${(rate * 100).toFixed(0)}%</b>` : ''}` : `Chưa có giao dịch trong tháng ${deco('୨ৎ')}`}</div>
          <div class="row hero-actions">${monthPicker()}<button class="btn" id="quickAdd">${ICON.plus}Thêm giao dịch</button></div>
        </div>
        ${heroImg()}
      </div>
      ${!S.txs.length ? '<div class="notice"><span>Chưa có giao dịch nào.</span><button class="btn small" id="firstAdd">Thêm khoản đầu tiên</button></div>' : ''}
      <div class="grid kpi">
        <div class="card kpi-card"><div class="label">Thu nhập</div><div class="value">${C.formatVND(a.income)}</div><div class="delta">${deltaText(a.income, b.income, { inverse: true })}</div></div>
        <div class="card kpi-card"><div class="label">Chi tiêu</div><div class="value">${C.formatVND(a.expense)}</div><div class="delta">${deltaText(a.expense, b.expense)}</div></div>
        <div class="card kpi-card primary"><div class="label">Còn lại <span aria-hidden="true">♡</span></div><div class="value">${C.formatVND(a.net)}</div><div class="delta">${C.monthLabel(S.month)}</div></div>
        <div class="card kpi-card"><div class="label">Tỷ lệ tiết kiệm ${deco('𑣲⋆')}</div><div class="value">${rate === null ? '—' : `${(rate * 100).toFixed(0)}%`}</div>
          <div class="delta">${rate !== null && rate >= TARGET ? `<span class="tag ok">Đạt mục tiêu ${(TARGET * 100).toFixed(0)}% ♡</span>` : `Mục tiêu ${(TARGET * 100).toFixed(0)}%`}</div></div>
      </div>
      ${insightCard()}

      <div class="grid two mt">
        <div class="card"><h3 class="card-title">Thu chi 6 tháng${legend([['Thu', COLOR_INCOME], ['Chi', COLOR_EXPENSE]])}</h3><div class="chart-box"><canvas id="chFlow"></canvas></div></div>
        <div class="card"><h3 class="card-title">Cơ cấu chi tiêu</h3>
          ${a.expense ? '<div class="chart-box"><canvas id="chMix"></canvas></div>' : `<div class="empty">Chưa có khoản chi ${deco('⋆🐾°')}</div>`}</div>
      </div>

      <div class="grid half mt">
        <div class="card"><h3 class="card-title"><span>Phong bì ${deco('♡ྀི')}</span>${envs.rows.length ? `<small>Còn <b class="${envs.left < 0 ? 'loss' : ''}">${C.formatShort(envs.left)}</b> / ${C.formatShort(envs.total)}</small>` : ''}</h3>
          ${envs.rows.length ? envs.rows.map(budgetRow).join('') : `<div class="empty">Chưa lập ngân sách ${deco('୨ৎ')}</div>`}
          <div class="row end mt-xs"><button class="link-btn" id="goBud">${planOf(S.month) ? 'Xem phong bì' : 'Lập ngân sách'} ${ICON.right}</button></div></div>
        <div class="card"><h3 class="card-title">Theo tuần${legend(['Ăn uống', 'Shopee'].map((n) => findCatByName(n, 'expense')).filter(Boolean).map((c) => [c.name, catColor(c.id)]))}</h3><div class="chart-box sm"><canvas id="chWeek"></canvas></div></div>
      </div>

      <div class="card mt">
        <h3 class="card-title">So với ${C.monthLabel(prevKey).toLowerCase()}${isCurrent ? `<small>Tháng này tính đến ngày ${Number(C.todayISO().slice(8))}</small>` : ''}</h3>
        ${compareRows(a.byCategory, b.byCategory)}
      </div>
      <div class="footer-deco" aria-hidden="true">⋆ ♡ ୨ৎ ♡ ⋆</div>`;

    bindMonthPicker();
    $$('[data-insight]').forEach((b) => b.addEventListener('click', () => { S.ast.tab = b.dataset.insight; go('assets'); }));
    $('#goPlan')?.addEventListener('click', () => { S.bud = { tab: 'plan' }; go('budget'); });
    if ($('.plan-block')) bindCp($('.plan-block'), () => { destroyCharts(); viewDashboard(); });
    $('#quickAdd').addEventListener('click', () => go('add'));
    $('#goBud').addEventListener('click', () => { S.bud = { tab: 'env' }; go('budget'); });
    $('#firstAdd')?.addEventListener('click', () => go('add'));
    drawFlow();
    if (a.expense) drawMix(a.byCategory);
    drawWeekly();
  }

  // Thẻ gợi ý (Vòng 4): chi bất thường của tháng đang xem + quỹ dự phòng
  function insightCard() {
    const list = anomaliesFor(S.month).slice(0, 3);
    const avgExp = F.avgMonthly(S.txs, C.monthKey(C.todayISO()), 'expense');
    const target = avgExp * 3;
    const cur = emergencyNow();
    const em = avgExp && cur < target ? Math.max(0, Math.min(1, cur / target)) : null;
    const plan = planActive() ? planBlock() : '';
    if (!list.length && em === null && !plan) return '';
    return `<div class="card mt insight">
      <h3 class="card-title"><span>Gợi ý ${deco('♡')}</span><span class="row" style="gap:12px">${plan ? `<button class="link-btn" id="goPlan">Kế hoạch ${ICON.right}</button>` : ''}${list.length || em !== null ? `<button class="link-btn" data-insight="${list.length ? 'unusual' : 'idle'}">Xem thêm ${ICON.right}</button>` : ''}</span></h3>
      ${plan}
      ${list.length ? `<ul class="tips ${plan ? 'mt' : ''}">${list.map((x) => `<li class="anom ${x.type}">${anomalyText(x)}</li>`).join('')}</ul>` : ''}
      ${em !== null ? `<div class="em-line ${list.length ? 'mt' : ''}"><span>Quỹ dự phòng <b>${C.formatShort(cur)}</b> / ${C.formatShort(target)}</span><div class="bar warn"><i style="width:${(em * 100).toFixed(1)}%"></i></div><button class="link-btn" data-insight="idle">${Math.round(em * 100)}%</button></div>` : ''}
    </div>`;
  }

  // Phần kế hoạch trong thẻ Gợi ý: báo đỏ, insight (quan trọng trước), mốc kiểm tra kế tiếp, câu hỏi còn lại
  function planBlock() {
    const p = cashPlan(), st = planState(), today = C.todayISO();
    const ins = P.sortInsights(p.insights);
    const top = ins.slice(0, 3);
    const nx = P.nextCheckpoint(p, st.cp, today);
    const left = p.questions.filter((q) => !st.q?.[q]?.done).length;
    const br = breaches();
    return `<div class="plan-block">
      ${br.length ? `<ul class="tips plan-alert">${br.slice(-3).map((b) => `<li class="err">${breachText(b)}</li>`).join('')}</ul>` : ''}
      ${top.length ? `<div class="ins-list">${top.map((x) => `<div class="ins ${x.severity}"><span class="tag ${SEV_CLS[x.severity]}">${SEV_LABEL[x.severity]}</span><span>${esc(x.text)}</span></div>`).join('')}${ins.length > 3 ? `<div class="hint">+${ins.length - 3} insight khác trong Kế hoạch</div>` : ''}</div>` : ''}
      ${nx ? `<div class="cp-next"><div class="label">Mốc kiểm tra kế tiếp</div>${cpRow(nx, today, st.cp)}</div>` : p.checkpoints.length ? '<div class="hint mt">Đã xong tất cả mốc kiểm tra ♡</div>' : ''}
      <div class="row between plan-foot">${p.scenario.low ? `<span>Số dư thấp nhất dự kiến <b class="${p.scenario.low.amount < 0 ? 'loss' : ''}">${C.formatShort(p.scenario.low.amount)}</b> ngày ${fmtDate(p.scenario.low.date).slice(0, 5)}</span>` : '<span></span>'}${left ? `<span>Còn <b>${left}</b> câu cần hỏi</span>` : ''}</div>
    </div>`;
  }

  // Một phong bì trên Tổng quan (r từ VyBudget.envelopes)
  function budgetRow(r) {
    const lvl = r.level === 'unplanned' ? 'over' : r.level;
    const pace = r.total > 0 ? C.budgetPace(r.spent, r.total, S.month) : null;
    const pct = r.total > 0 ? Math.min(100, (r.spent / r.total) * 100) : 100;
    const pacePct = pace ? Math.min(100, (pace.expected / r.total) * 100) : 0;
    const tag = r.level === 'over' ? '<span class="tag over">Vượt</span>' : r.level === 'warn' ? '<span class="tag warn">Sắp hết</span>' : r.level === 'unplanned' ? '<span class="tag warn">Chưa chừa</span>' : '';
    // Chỉ ước tính cuối tháng cho khoản chi rải rác (từ 4 lần), không cho hóa đơn/trả nợ trả một lần
    const proj = pace && r.count >= 4 && pace.projected > r.total && r.level === 'ok' && !lenientIds().includes(r.id) ? `<div class="hint" style="grid-column:1/-1">Dự kiến cuối tháng ~${C.formatShort(pace.projected)}</div>` : '';
    return `<div class="budget-row">
      <div class="name">${esc(catName(r.id))} ${tag}</div>
      <div class="nums">${r.left < 0 ? 'Vượt' : 'Còn'} <b>${C.formatShort(Math.abs(r.left))}</b> / ${C.formatShort(r.total)}</div>
      <div class="bar ${lvl}"><i style="width:${pct}%"></i>${pace && pace.expected < r.total ? `<span class="pace" style="left:${pacePct}%"></span>` : ''}</div>
      ${proj}
    </div>`;
  }

  function compareRows(cur, prev) {
    const ids = [...new Set([...Object.keys(cur), ...Object.keys(prev)])];
    if (!ids.length) return `<div class="empty">Chưa có dữ liệu ${deco('⋆˚✿˖°')}</div>`;
    ids.sort((x, y) => (cur[y] || 0) - (cur[x] || 0));
    return ids.map((id) => {
      const c = cur[id] || 0, p = prev[id] || 0;
      const d = c - p;
      const cls = d > 0 ? 'up' : d < 0 ? 'down' : 'muted';
      const pct = C.pctChange(c, p);
      return `<div class="cmp-row"><span class="row" style="gap:8px"><i class="dot" style="background:${catColor(id)}"></i>${esc(catName(id))}</span><b>${C.formatShort(c)}</b>
        <span class="${cls}">${d === 0 ? '—' : `${d > 0 ? '+' : ''}${C.formatShort(d)}${pct !== null ? ` (${(pct * 100).toFixed(0)}%)` : ''}`}</span></div>`;
    }).join('');
  }

  const legend = (items) => `<span class="legend">${items.map(([n, col]) => `<span><i class="dot" style="background:${col}"></i>${esc(n)}</span>`).join('')}</span>`;

  const chartFont = { family: "'Inter', system-ui, sans-serif", size: 12 };
  const TEXT = '#241b20', MUTED = '#766a70', GRID = '#f0e9ec';
  function baseOpts(extra = {}) {
    return {
      responsive: true, maintainAspectRatio: false,
      plugins: {
        legend: { display: false },
        tooltip: { backgroundColor: TEXT, padding: 10, titleFont: chartFont, bodyFont: chartFont, callbacks: { label: (ctx) => ` ${ctx.dataset.label || ctx.label}: ${C.formatVND(ctx.parsed.y ?? ctx.parsed)}` } },
      },
      ...extra,
    };
  }
  const axisVND = { border: { display: false }, ticks: { callback: (v) => C.formatShort(v), font: chartFont, color: MUTED, maxTicksLimit: 6 }, grid: { color: GRID } };
  const axisCat = { border: { display: false }, ticks: { font: chartFont, color: MUTED }, grid: { display: false } };

  function drawFlow() {
    const months = C.lastNMonths(S.month, 6);
    const sums = months.map((m) => C.summarize(C.inMonth(S.txs, m)));
    S.charts.flow = new Chart($('#chFlow'), {
      type: 'bar',
      data: {
        labels: months.map((m) => `T${Number(m.slice(5))}`),
        datasets: [
          { label: 'Thu', data: sums.map((s) => s.income), backgroundColor: COLOR_INCOME, borderRadius: 4, maxBarThickness: 18 },
          { label: 'Chi', data: sums.map((s) => s.expense), backgroundColor: COLOR_EXPENSE, borderRadius: 4, maxBarThickness: 18 },
        ],
      },
      options: baseOpts({ scales: { y: axisVND, x: axisCat } }),
    });
  }

  function drawMix(byCat) {
    const ids = Object.keys(byCat).sort((x, y) => byCat[y] - byCat[x]);
    S.charts.mix = new Chart($('#chMix'), {
      type: 'doughnut',
      data: {
        labels: ids.map((id) => catName(id)),
        datasets: [{ data: ids.map((id) => byCat[id]), backgroundColor: ids.map(catColor), borderColor: '#fff', borderWidth: 2 }],
      },
      options: baseOpts({
        cutout: '68%',
        plugins: {
          legend: { position: 'right', labels: { font: chartFont, color: TEXT, usePointStyle: true, pointStyle: 'circle', boxWidth: 6, boxHeight: 6, padding: 12 } },
          tooltip: { backgroundColor: TEXT, padding: 10, callbacks: { label: (ctx) => { const tot = ctx.dataset.data.reduce((s, v) => s + v, 0); return ` ${C.formatVND(ctx.parsed)} (${((ctx.parsed / tot) * 100).toFixed(0)}%)`; } } },
        },
      }),
    });
  }

  function drawWeekly() {
    const food = findCatByName('Ăn uống', 'expense');
    const shop = findCatByName('Shopee', 'expense');
    // Tháng hiện tại: các tuần chưa tới để trống thay vì vẽ về 0
    const today = C.todayISO();
    const lastWeek = C.monthKey(today) === S.month ? C.weekIndex(today) : 99;
    const weekly = (id) => C.weeklyByCategory(S.txs, S.month, id).map((v, i) => (i > lastWeek ? null : v));
    const line = (label, data, color) => ({ label, data, borderColor: color, backgroundColor: color, borderWidth: 2, tension: .35, pointRadius: 3, pointHoverRadius: 5 });
    const ds = [];
    if (food) ds.push(line(food.name, weekly(food.id), catColor(food.id)));
    if (shop) ds.push(line(shop.name, weekly(shop.id), catColor(shop.id)));
    const n = ds[0]?.data.length || 4;
    S.charts.week = new Chart($('#chWeek'), {
      type: 'line',
      data: { labels: Array.from({ length: n }, (_, i) => `Tuần ${i + 1}`), datasets: ds },
      options: baseOpts({ scales: { y: { ...axisVND, beginAtZero: true }, x: axisCat } }),
    });
  }

  // ---------- GIAO DỊCH ----------
  function viewTransactions() {
    const f = S.filter;
    main.innerHTML = `
      <div class="toolbar">${monthPicker()}<button class="btn ghost small" id="exportMonth">${ICON.download}Xuất Excel</button></div>
      <div class="card">
        <div class="filters">
          <input class="input q" id="fq" placeholder="Tìm kiếm" value="${esc(f.q)}">
          <select class="input" id="fkind"><option value="">Tất cả</option><option value="income" ${f.kind === 'income' ? 'selected' : ''}>Thu</option><option value="expense" ${f.kind === 'expense' ? 'selected' : ''}>Chi</option></select>
          <select class="input" id="fcat"><option value="">Mọi danh mục</option>${S.cats.map((c) => `<option value="${c.id}" ${f.cat === c.id ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}</select>
        </div>
        <div id="txList" class="tx-list"></div>
      </div>`;
    bindMonthPicker();
    const upd = () => { S.filter = { q: $('#fq').value, kind: $('#fkind').value, cat: $('#fcat').value }; drawTxList(); };
    $('#fq').addEventListener('input', upd);
    $('#fkind').addEventListener('change', upd);
    $('#fcat').addEventListener('change', upd);
    $('#exportMonth').addEventListener('click', () => exportExcel(C.inMonth(S.txs, S.month), `VyWallet-${S.month}.xlsx`));
    drawTxList();
  }

  function filteredMonthTxs() {
    const f = S.filter;
    const q = C.normalize(f.q);
    return C.inMonth(S.txs, S.month)
      .filter((t) => (!f.kind || t.kind === f.kind) && (!f.cat || t.category_id === f.cat) && (!q || C.normalize(t.note).includes(q) || C.normalize(catName(t.category_id)).includes(q)))
      .sort((a, b) => (b.date + (b.created_at || '')).localeCompare(a.date + (a.created_at || '')));
  }

  function drawTxList() {
    const list = filteredMonthTxs();
    const box = $('#txList');
    if (!list.length) { box.innerHTML = `<div class="empty">Không có giao dịch ${deco('˚.🎀༘⋆')}</div>`; return; }
    const groups = {};
    list.forEach((t) => (groups[t.date] = groups[t.date] || []).push(t));
    const sum = C.summarize(list);
    box.innerHTML = `<div class="list-meta"><span>${list.length} giao dịch</span><span>Thu <b>${C.formatShort(sum.income)}</b> · Chi <b>${C.formatShort(sum.expense)}</b></span></div>`
      + Object.entries(groups).map(([d, arr]) => {
        const dayExp = arr.filter((t) => t.kind === 'expense').reduce((s, t) => s + t.amount, 0);
        const [y, m, dd] = d.split('-');
        return `<div class="tx-day"><span>${dd}/${m}/${y}</span><span>${dayExp ? `−${C.formatShort(dayExp)}` : ''}</span></div>`
          + arr.map((t) => `<div class="tx" data-row="${t.id}">
            ${catBadge(t.category_id)}
            <div><div class="t1">${esc(catName(t.category_id))}</div>${t.note ? `<div class="t2">${esc(t.note)}</div>` : ''}</div>
            <div class="amt ${t.kind}">${(t.kind === 'income') === (t.amount >= 0) ? '+' : '−'}${C.formatVND(Math.abs(t.amount))}</div>
            <div class="acts"><button class="icon-btn" data-edit="${t.id}" title="Sửa">${ICON.edit}</button><button class="icon-btn" data-del="${t.id}" title="Xóa">${ICON.trash}</button></div>
          </div>`).join('');
      }).join('');
    $$('[data-edit]', box).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); editTx(b.dataset.edit); }));
    $$('[data-del]', box).forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); delTx(b.dataset.del); }));
    // Trên điện thoại: chạm vào dòng để sửa
    $$('[data-row]', box).forEach((r) => r.addEventListener('click', () => { if (matchMedia('(max-width: 760px)').matches) editTx(r.dataset.row); }));
  }

  async function delTx(id, after) {
    const t = S.txs.find((x) => x.id === id);
    if (!confirm(`Xóa giao dịch ${C.formatVND(t.amount)} (${catName(t.category_id)})?`)) return;
    try {
      await S.store.deleteTransaction(id);
      S.txs = S.txs.filter((x) => x.id !== id);
      after?.();
      drawTxList();
      toast('Đã xóa');
    } catch (e) { toast(e.message, true); }
  }

  function editTx(id) {
    const t = S.txs.find((x) => x.id === id);
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<div class="card modal stack">
      <h3 class="card-title">Sửa giao dịch</h3>
      <div class="seg" id="ek"><button data-k="expense" class="${t.kind === 'expense' ? 'on' : ''}">Chi</button><button data-k="income" class="${t.kind === 'income' ? 'on' : ''}">Thu</button></div>
      <div class="field"><label>Số tiền</label><input class="input" id="ea" inputmode="decimal" value="${plain(t.amount)}"></div>
      <div class="field"><label>Danh mục</label><select class="input" id="ec"></select></div>
      <div class="field"><label>Ngày</label><input class="input" type="date" id="ed" value="${t.date}"></div>
      <div class="field"><label>Ghi chú</label><input class="input" id="en" value="${esc(t.note)}"></div>
      ${S.debts.length ? `<div class="field" id="edWrap"><label>Thuộc khoản nợ</label><select class="input" id="edebt"><option value="">— Không —</option>${S.debts.map((d) => `<option value="${d.id}" ${d.id === t.debt_id ? 'selected' : ''}>${esc(d.name)}</option>`).join('')}</select></div>` : ''}
      <div class="row between"><button class="btn danger" id="edel">Xóa</button><div class="row"><button class="btn ghost" id="ex">Hủy</button><button class="btn" id="es">Lưu</button></div></div>
    </div>`;
    document.body.appendChild(bg);
    let kind = t.kind;
    const fillCats = (sel) => { $('#ec', bg).innerHTML = catOptions(kind, sel); };
    fillCats(t.category_id);
    $$('#ek button', bg).forEach((b) => b.addEventListener('click', () => { kind = b.dataset.k; $$('#ek button', bg).forEach((x) => x.classList.toggle('on', x === b)); fillCats(); }));
    const close = () => bg.remove();
    bg.addEventListener('click', (e) => { if (e.target === bg) close(); });
    $('#ex', bg).addEventListener('click', close);
    $('#edel', bg).addEventListener('click', () => delTx(id, close));
    $('#es', bg).addEventListener('click', async () => {
      const amount = C.parseVND($('#ea', bg).value);
      const date = $('#ed', bg).value;
      if (!(amount > 0)) return toast('Số tiền chưa đúng', true);
      if (!C.isValidISODate(date)) return toast('Ngày chưa đúng', true);
      try {
        const debt_id = kind === 'expense' ? ($('#edebt', bg)?.value || null) : null;
        const row = await S.store.updateTransaction(id, { kind, amount, date, category_id: $('#ec', bg).value, note: $('#en', bg).value.trim(), debt_id });
        Object.assign(t, row);
        close();
        drawTxList();
        toast('Đã lưu thay đổi');
      } catch (e) { toast(e.message, true); }
    });
  }

  // ---------- THÊM ----------
  function viewAdd() {
    const d = S.draft;
    if (!d.category_id || catById(d.category_id)?.kind !== d.kind) d.category_id = (findCatByName('Ăn uống', d.kind) || catsOf(d.kind)[0])?.id;
    main.innerHTML = `
      <div class="grid half">
        <div class="card stack">
          <h3 class="card-title" style="margin:0">Nhập tay</h3>
          <div class="seg" id="kindSeg"><button data-k="expense" class="${d.kind === 'expense' ? 'on' : ''}">Chi</button><button data-k="income" class="${d.kind === 'income' ? 'on' : ''}">Thu</button></div>
          <div class="field"><input class="input big" id="mAmount" inputmode="decimal" placeholder="0" autocomplete="off"><span class="hint" id="mAmountHint"></span></div>
          ${d.kind === 'expense' ? `<label class="check-line"><input type="checkbox" id="mRound" ${roundOn() ? 'checked' : ''}> Làm tròn lên 10.000đ</label>` : ''}
          <div class="chips" id="catChips">${catsOf(d.kind).map((c) => `<button class="chip ${c.id === d.category_id ? 'on' : ''}" data-c="${c.id}">${esc(c.name)}</button>`).join('')}</div>
          <div class="grid half" style="gap:10px">
            <div class="field"><label>Ngày</label><input class="input" type="date" id="mDate" value="${C.todayISO()}"></div>
            <div class="field"><label>Ghi chú</label><input class="input" id="mNote"></div>
          </div>
          <div class="row end"><button class="btn" id="mSave">Lưu</button></div>
        </div>

        ${!AI ? `<div class="card stack" style="align-self:start">
          <h3 class="card-title" style="margin:0">Nhập file Excel/CSV</h3>
          <div class="muted">Cột: Ngày, Số tiền, Loại (Thu/Chi), Danh mục, Ghi chú. App cho xem lại và báo khoản trùng trước khi lưu.</div>
          <div><label class="btn ghost small" style="cursor:pointer">${ICON.sheet}Chọn file Excel/CSV<input type="file" id="fileXls" accept=".xlsx,.xls,.csv" hidden></label></div>
          ${noAiHint('mau-nhap-lieu.csv')}
        </div>` : `<div class="card stack">
          <h3 class="card-title" style="margin:0">Từ ảnh chụp màn hình</h3>
          <label class="drop" id="drop">
            ${ICON.image}
            <b>Kéo thả, dán hoặc chọn ảnh</b>
            <span>Tối đa 8 ảnh</span>
            <input type="file" id="fileImg" accept="image/*" multiple hidden>
          </label>
          <div class="thumbs" id="thumbs"></div>
          <div class="row between">
            <label class="btn ghost small" style="cursor:pointer">${ICON.sheet}Nhập Excel/CSV<input type="file" id="fileXls" accept=".xlsx,.xls,.csv" hidden></label>
            <button class="btn" id="readBtn" ${S.images.length ? '' : 'disabled'}>${ICON.spark}Đọc ảnh</button>
          </div>
          ${S.store.mode === 'demo' ? '<div class="hint">Đọc ảnh cần kết nối Supabase.</div>' : ''}
        </div>`}
      </div>
      <div id="previewBox"></div>`;

    // nhập tay
    $$('#kindSeg button').forEach((b) => b.addEventListener('click', () => { d.kind = b.dataset.k; d.category_id = null; viewAdd(); }));
    $$('#catChips .chip').forEach((b) => b.addEventListener('click', () => { d.category_id = b.dataset.c; $$('#catChips .chip').forEach((x) => x.classList.toggle('on', x === b)); }));
    const amt = $('#mAmount');
    // Khoản chi ghi nhanh làm tròn lên 10.000đ (cuối tháng chốt sổ để biết lệch tiền lẻ)
    const rounded = (v) => (d.kind === 'expense' && roundOn() && v > 0 ? B.roundUp(v) : v);
    const hint = () => { const v = C.parseVND(amt.value); const r = rounded(v); $('#mAmountHint').textContent = v > 0 ? (r !== v ? `${C.formatVND(v)} → ghi ${C.formatVND(r)}` : C.formatVND(v)) : ''; };
    amt.addEventListener('input', hint);
    $('#mRound')?.addEventListener('change', async (e) => { await saveSettings({ roundQuick: e.target.checked }); hint(); });
    amt.addEventListener('keydown', (e) => { if (e.key === 'Enter') $('#mSave').click(); });
    $('#mSave').addEventListener('click', async () => {
      const amount = rounded(C.parseVND(amt.value));
      const date = $('#mDate').value;
      if (!(amount > 0)) return toast('Chưa nhập số tiền', true);
      if (!C.isValidISODate(date)) return toast('Ngày chưa đúng', true);
      const tx = autoDebt({ date, amount, kind: d.kind, category_id: d.category_id, note: $('#mNote').value.trim(), source: 'manual' });
      const dup = C.findDuplicates([tx], S.txs)[0];
      if (dup === 'exact' && !confirm('Giao dịch này giống hệt một khoản đã có. Vẫn lưu?')) return;
      const rc = confirmRules([tx]);
      if (!rc.ok) return;
      try {
        const [row] = await S.store.addTransactions([tx]);
        S.txs.push(row);
        const red = await recordBreaches([row], rc.hits);
        if (red.length) toast(`Đã lưu ${C.formatVND(amount)} · Báo đỏ: ${red.map((b) => b.name).join(', ')}`, true);
        else toastSaved(`Đã lưu ${d.kind === 'income' ? '+' : '−'}${C.formatVND(amount)} ♡`, [row]);
        amt.value = ''; $('#mNote').value = ''; $('#mAmountHint').textContent = '';
        amt.focus();
      } catch (err) { toast(err.message, true); }
    });

    // ảnh (chỉ khi bật AI)
    const drop = $('#drop');
    if (drop) {
      $('#fileImg').addEventListener('change', (e) => addImages(e.target.files));
      ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
      ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
      drop.addEventListener('drop', (e) => addImages(e.dataTransfer.files));
      $('#readBtn').addEventListener('click', readImages);
    }
    $('#fileXls').addEventListener('change', (e) => importSheet(e.target.files[0]));
    drawThumbs();
    drawPreview();
  }

  document.addEventListener('paste', (e) => {
    if (S.view !== 'add' || !AI) return;
    const files = [...(e.clipboardData?.items || [])].filter((i) => i.type.startsWith('image/')).map((i) => i.getAsFile());
    if (files.length) { e.preventDefault(); addImages(files); }
  });

  // Thu nhỏ ảnh về tối đa 1600px để gửi nhanh và rẻ
  function compress(file) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
        const cv = document.createElement('canvas');
        cv.width = Math.round(img.width * scale);
        cv.height = Math.round(img.height * scale);
        cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
        URL.revokeObjectURL(url);
        const dataUrl = cv.toDataURL('image/jpeg', 0.85);
        resolve({ media_type: 'image/jpeg', data: dataUrl.split(',')[1], preview: dataUrl });
      };
      img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Không mở được ảnh')); };
      img.src = url;
    });
  }

  async function addImages(fileList) {
    const files = [...fileList].filter((f) => f && f.type.startsWith('image/'));
    if (!files.length) return;
    const room = 8 - S.images.length;
    if (room <= 0) return toast('Tối đa 8 ảnh mỗi lần', true);
    try {
      const imgs = await Promise.all(files.slice(0, room).map(compress));
      S.images.push(...imgs);
      drawThumbs();
    } catch (e) { toast(e.message, true); }
  }

  function drawThumbs() {
    const box = $('#thumbs');
    if (!box) return;
    box.innerHTML = S.images.map((im, i) => `<div class="thumb"><img src="${im.preview}" alt="Ảnh ${i + 1}"><button data-rm="${i}" aria-label="Bỏ ảnh">✕</button></div>`).join('');
    $$('[data-rm]', box).forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); S.images.splice(Number(b.dataset.rm), 1); drawThumbs(); }));
    $('#readBtn').disabled = !S.images.length;
  }

  async function readImages() {
    const btn = $('#readBtn');
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span>Đang đọc';
    try {
      const list = await S.store.extract(
        S.images.map(({ media_type, data }) => ({ media_type, data })),
        C.todayISO(),
        { income: catsOf('income').map((c) => c.name), expense: catsOf('expense').map((c) => c.name) },
      );
      const rows = list.map((t) => {
        const kind = t.kind === 'income' ? 'income' : 'expense';
        return {
          date: C.parseDate(t.date) || C.todayISO(),
          amount: Math.round(Math.abs(Number(t.amount)) || 0),
          kind,
          category_id: (findCatByName(t.category || '', kind) || fallbackCat(kind))?.id,
          note: String(t.note || '').slice(0, 120),
          source: 'image',
          confidence: t.confidence,
        };
      }).filter((r) => r.amount > 0);
      if (!rows.length) toast('Không tìm thấy giao dịch trong ảnh', true);
      else toast(`Đọc được ${rows.length} giao dịch`);
      addPending(rows);
      S.images = [];
      drawThumbs();
    } catch (e) {
      toast(e.message, true);
    } finally {
      btn.innerHTML = `${ICON.spark}Đọc ảnh`;
      btn.disabled = !S.images.length;
    }
  }

  // Excel/CSV: cột Ngày | Số tiền | Loại (Thu/Chi) | Danh mục | Ghi chú
  async function importSheet(file) {
    if (!file) return;
    try {
      // CSV đọc dạng UTF-8 (giữ dấu tiếng Việt, giữ "1.500.000" là chữ); Excel đọc nhị phân
      const wb = /\.csv$/i.test(file.name)
        ? XLSX.read((await file.text()).replace(/^\uFEFF/, ''), { type: 'string', raw: true })
        : XLSX.read(await file.arrayBuffer(), { cellDates: true });
      const rows = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
      const get = (r, keys) => { for (const k of Object.keys(r)) if (keys.includes(C.normalize(k))) return r[k]; return ''; };
      const out = [];
      for (const r of rows) {
        const date = C.parseDate(get(r, ['ngay', 'date', 'ngay giao dich']));
        let amount = C.parseVND(get(r, ['so tien', 'amount', 'tien', 'gia tri']));
        if (!date || !Number.isFinite(amount) || amount === 0) continue;
        const kindRaw = C.normalize(get(r, ['loai', 'kind', 'thu chi', 'type']));
        let kind = kindRaw.startsWith('thu') || kindRaw === 'income' ? 'income' : 'expense';
        if (amount < 0) { kind = 'expense'; amount = -amount; }
        const cat = findCatByName(String(get(r, ['danh muc', 'category', 'muc'])), kind) || fallbackCat(kind);
        out.push({ date, amount, kind, category_id: cat?.id, note: String(get(r, ['ghi chu', 'note', 'noi dung', 'mo ta'])).slice(0, 120), source: 'import' });
      }
      if (!out.length) return toast('Không đọc được dòng nào. Cần các cột: Ngày, Số tiền, Loại, Danh mục, Ghi chú', true);
      addPending(out);
      toast(`Đã đọc ${out.length} dòng`);
    } catch (e) { toast(`Lỗi đọc file: ${e.message}`, true); }
  }

  function addPending(rows) {
    S.pending.push(...rows.map((r) => ({ ...r, include: true })));
    markDuplicates();
    drawPreview();
  }

  function markDuplicates() {
    const dups = C.findDuplicates(S.pending, S.txs);
    S.pending.forEach((r, i) => { r.dup = dups[i]; if (r.dup === 'exact' && r._autoOff !== false) { r.include = false; r._autoOff = true; } });
  }

  function drawPreview() {
    const box = $('#previewBox');
    if (!box) return;
    if (!S.pending.length) { box.innerHTML = ''; return; }
    const n = S.pending.filter((r) => r.include).length;
    box.innerHTML = `<div class="card mt">
      <h3 class="card-title"><span>Kiểm tra trước khi lưu ${deco('⋆౨ৎ˚⟡˖')}</span><span class="tag info">${n}/${S.pending.length} dòng</span></h3>
      <div class="table-wrap"><table class="preview">
        <thead><tr><th></th><th>Ngày</th><th>Loại</th><th>Số tiền</th><th>Danh mục</th><th>Ghi chú</th><th></th></tr></thead>
        <tbody>${S.pending.map((r, i) => `<tr class="${r.dup ? 'dup' : ''} ${r.include ? '' : 'off'}" data-i="${i}">
          <td><input type="checkbox" data-f="include" ${r.include ? 'checked' : ''} aria-label="Lưu dòng này"></td>
          <td><input class="input" type="date" data-f="date" value="${r.date}" style="min-width:130px"></td>
          <td><select class="input" data-f="kind"><option value="expense" ${r.kind === 'expense' ? 'selected' : ''}>Chi</option><option value="income" ${r.kind === 'income' ? 'selected' : ''}>Thu</option></select></td>
          <td><input class="input num" data-f="amount" inputmode="decimal" value="${plain(r.amount)}" style="min-width:110px;text-align:right"></td>
          <td><select class="input" data-f="category_id" style="min-width:120px">${catOptions(r.kind, r.category_id)}</select></td>
          <td><input class="input" data-f="note" value="${esc(r.note)}" style="min-width:150px"></td>
          <td>${r.dup === 'exact' ? '<span class="tag warn">Trùng</span>' : r.dup === 'possible' ? '<span class="tag warn">Có thể trùng</span>' : ''}${r.confidence === 'low' ? ' <span class="tag over">Không chắc</span>' : ''}${ruleHitsOf(r).length ? ` <span class="tag over" title="${esc(ruleHitsOf(r).map((x) => x.name).join(', '))}">Báo đỏ</span>` : ''}</td>
        </tr>`).join('')}</tbody>
      </table></div>
      <div class="row end" style="margin-top:14px"><button class="btn ghost" id="pClear">Bỏ hết</button><button class="btn" id="pSave" ${n ? '' : 'disabled'}>Lưu ${n} giao dịch</button></div>
    </div>`;
    $$('tbody tr', box).forEach((tr) => {
      const r = S.pending[Number(tr.dataset.i)];
      $$('[data-f]', tr).forEach((el) => el.addEventListener('change', () => {
        const f = el.dataset.f;
        if (f === 'include') { r.include = el.checked; r._autoOff = false; }
        else if (f === 'amount') { const v = C.parseVND(el.value); if (v > 0) r.amount = v; }
        else if (f === 'kind') { r.kind = el.value; r.category_id = fallbackCat(r.kind)?.id; }
        else r[f] = el.value;
        markDuplicates();
        drawPreview();
      }));
    });
    $('#pClear').addEventListener('click', () => { S.pending = []; drawPreview(); });
    $('#pSave').addEventListener('click', savePending);
  }

  async function savePending(e) {
    const rows = S.pending.filter((r) => r.include);
    if (rows.some((r) => !C.isValidISODate(r.date) || !(r.amount > 0))) return toast('Có dòng sai ngày hoặc số tiền', true);
    const btn = e.currentTarget;
    const txs = rows.map(({ date, amount, kind, category_id, note, source }) => autoDebt({ date, amount, kind, category_id, note, source }));
    const rc = confirmRules(txs);
    if (!rc.ok) return;
    btn.disabled = true;
    try {
      const saved = await S.store.addTransactions(txs);
      S.txs.push(...saved);
      S.pending = [];
      const red = await recordBreaches(saved, rc.hits);
      if (red.length) toast(`Đã lưu ${saved.length} giao dịch · Báo đỏ: ${[...new Set(red.map((b) => b.name))].join(', ')}`, true);
      else toastSaved(`Đã lưu ${saved.length} giao dịch ˚.🎀༘⋆`, saved);
      drawPreview();
    } catch (err) { toast(err.message, true); btn.disabled = false; }
  }

  // ---------- NGÂN SÁCH THEO THÁNG (Vòng 5) ----------
  const B = window.VyBudget;
  const SPECIAL = 'Dịp đặc biệt';
  const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
  const specialCat = () => S.cats.find((c) => c.kind === 'expense' && C.normalize(c.name) === C.normalize(SPECIAL));
  const noBudgetIds = () => [findCatByName('Lỗ chứng khoán', 'expense')?.id].filter(Boolean);
  const lenientIds = () => [findCatByName('Ăn uống', 'expense')?.id].filter(Boolean);
  const budgetCatIds = () => catsOf('expense').map((c) => c.id).filter((id) => !noBudgetIds().includes(id));
  const evList = () => S.settings.events || [];
  const plans = () => S.settings.plans || {};
  const planOf = (key) => plans()[key] || null;
  const defaultLines = () => Object.fromEntries(catsOf('expense').filter((c) => c.budget > 0).map((c) => [c.id, c.budget]));
  const linesOf = (key) => planOf(key)?.lines || defaultLines();
  const roundOn = () => S.settings.roundQuick !== false;
  // Dịp trong tháng; Tết trong thời gian kế hoạch (Vòng 6) dùng số của kế hoạch thay cho dịp cố định
  const evIn = (key) => {
    const ev = B.eventsInMonth(evList(), key), p = cashPlan();
    return p && P.hasTet(p) ? ev.filter((e) => !(e.type === 'tet' && e.date >= p.start && e.date <= p.end)) : ev;
  };
  const monthEnv = (key) => B.envelopes({ lines: linesOf(key), events: evIn(key), txs: S.txs, key, catIds: budgetCatIds(), specialId: specialCat()?.id, lenient: lenientIds() });
  const suggestFormula = (key) => B.suggest({ txs: S.txs, key, catIds: budgetCatIds(), fallback: Object.fromEntries(S.cats.map((c) => [c.id, c.budget])), skip: [specialCat()?.id].filter(Boolean) });
  const lastDayOf = (key) => `${key}-${String(C.daysInMonth(key)).padStart(2, '0')}`;

  // Sau khi lưu khoản chi: phong bì nào vượt hoặc sắp hết thì báo (ưu tiên khoản vượt)
  function spendAlert(txs) {
    const seen = new Set(), out = [];
    for (const t of txs) {
      if (t.kind !== 'expense' || !t.category_id) continue;
      const key = C.monthKey(t.date), k = `${key}|${t.category_id}`;
      if (seen.has(k)) continue;
      seen.add(k);
      const row = monthEnv(key).rows.find((r) => r.id === t.category_id);
      const a = row && row.total > 0 ? B.alertText(row, catName(t.category_id)) : null;
      if (a) out.push(a);
    }
    return out.find((a) => a.err) || out[0] || null;
  }
  const toastSaved = (msg, txs) => { const a = spendAlert(txs); a ? toast(`${msg} · ${a.text}`, a.err) : toast(msg); };

  function viewBudget() {
    S.bud = S.bud || { tab: 'env' };
    const tabs = [['env', 'Phong bì'], ['plan', 'Kế hoạch'], ['events', 'Dịp đặc biệt'], ['cats', 'Danh mục']];
    main.innerHTML = `<div class="seg fin-tabs" id="budTabs">${tabs.map(([k, l]) => `<button data-t="${k}" class="${S.bud.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div><div id="budBody"></div>`;
    $$('#budTabs button').forEach((b) => b.addEventListener('click', () => { S.bud.tab = b.dataset.t; viewBudget(); }));
    ({ env: budEnv, plan: budPlan, events: budEvents, cats: budCats })[S.bud.tab]();
  }

  // ---------- KẾ HOẠCH CHI TIÊU (Vòng 6) ----------
  const P = window.VyPlan;
  const cashPlan = () => S.settings.cashPlan || null;
  const planState = () => S.settings.planState || {};
  const planActive = () => P.active(cashPlan(), C.todayISO());
  const SEV_LABEL = { critical: 'Quan trọng', warning: 'Lưu ý', info: 'Ghi chú' };
  const SEV_CLS = { critical: 'over', warning: 'warn', info: 'info' };
  const savePlanState = (patch) => saveSettings({ planState: { ...planState(), ...patch } });
  const planFileInput = (id, label = 'Nhập tệp kế hoạch') => `<label class="btn ${cashPlan() ? 'ghost ' : ''}small" style="cursor:pointer">${ICON.upload}${label}<input type="file" id="${id}" accept=".json,application/json" hidden></label>`;
  const bindPlanFile = (id) => $(`#${id}`)?.addEventListener('change', (e) => importPlan(e.target.files[0]));

  async function importPlan(file) {
    if (!file) return;
    let p;
    try { p = P.parse(JSON.parse(await file.text())); }
    catch (e) { return toast(e instanceof SyntaxError ? 'Tệp JSON bị lỗi định dạng, chưa đọc được' : e.message, true); }
    await saveSettings({ cashPlan: { ...p, imported: C.todayISO(), file: String(file.name || '').slice(0, 80) } });
    const applied = await applyPlanBudgets(p);
    toast(`Đã nhập kế hoạch "${p.scenario.name}"${applied.length ? `, lập phong bì ${applied.map((k) => `tháng ${Number(k.slice(5))}`).join(', ')}` : ''} ♡`);
    S.bud = { tab: 'plan' };
    go('budget');
  }

  // Phong bì theo kế hoạch cho một tháng phủ trọn (danh mục chưa có thì tạo)
  async function planLinesFor(p, key) {
    for (const t of p.planned) if (t.amount < 0 && t.date.startsWith(key)) await ensureCat(p.categoryMap[t.category] || 'Khác', 'expense');
    const food = findCatByName(p.foodCategories[0] || 'Ăn uống', 'expense') || findCatByName('Ăn uống', 'expense');
    const fixedIds = p.fixedCategories.map((n) => findCatByName(n, 'expense')?.id).filter(Boolean);
    const flex = budgetCatIds().filter((id) => id !== food?.id && !fixedIds.includes(id) && id !== specialCat()?.id);
    const basis = suggestFormula(key).basis;
    return P.monthLines({
      plan: p, key, foodId: food?.id, flexIds: flex,
      weights: Object.fromEntries(flex.map((id) => [id, basis[id]?.avg || 0])),
      fallbackId: findCatByName('Khác', 'expense')?.id,
      catIdOf: (name) => (findCatByName(name, 'expense') || fallbackCat('expense'))?.id,
    });
  }

  async function applyPlanBudgets(p) {
    const keys = P.fullMonths(p).filter((k) => !planOf(k)?.closed);
    const manual = keys.filter((k) => planOf(k) && planOf(k).source !== 'plan');
    const use = manual.length && !confirm(`${manual.map((k) => C.monthLabel(k)).join(', ')} đã có ngân sách chị tự lập. Thay bằng số theo kế hoạch?`) ? keys.filter((k) => !manual.includes(k)) : keys;
    const next = { ...plans() };
    for (const key of use) {
      const r = await planLinesFor(p, key);
      next[key] = { lines: r.lines, reasons: r.reasons, summary: `Theo kế hoạch "${p.scenario.name}"`, created: C.todayISO(), source: 'plan' };
    }
    if (use.length) await saveSettings({ plans: next });
    return use;
  }

  // Giao dịch đã lưu dù vi phạm quy tắc (còn trong sổ)
  const breaches = () => (planState().breaches || []).filter((b) => S.txs.some((t) => t.id === b.txId));
  const ruleHitsOf = (tx) => (planActive() ? P.ruleHits(cashPlan(), tx, catName(tx.category_id)) : []);
  // Hỏi lại trước khi lưu các giao dịch vi phạm quy tắc; trả về false nếu chị không lưu
  function confirmRules(txs) {
    const hits = txs.map((t) => ruleHitsOf(t));
    const bad = txs.map((t, i) => [t, hits[i]]).filter(([, h]) => h.length);
    if (!bad.length) return { ok: true, hits };
    const lines = bad.slice(0, 5).map(([t, h]) => `• ${C.formatVND(t.amount)}${t.note ? ` "${t.note}"` : ''}: ${h.map((r) => `${r.name} (đến ${fmtDate(r.until)})`).join(', ')}`);
    return { ok: confirm(`BÁO ĐỎ: giao dịch có vẻ vi phạm quy tắc kế hoạch\n\n${lines.join('\n')}${bad.length > 5 ? `\n… và ${bad.length - 5} khoản khác` : ''}\n\nVẫn lưu?`), hits };
  }
  async function recordBreaches(saved, hits) {
    const items = saved.flatMap((t, i) => (hits[i] || []).map((r) => ({ txId: t.id, rule: r.id, name: r.name, at: C.todayISO() })));
    if (items.length) await savePlanState({ breaches: [...(planState().breaches || []), ...items] });
    return items;
  }
  const breachText = (b) => {
    const t = S.txs.find((x) => x.id === b.txId);
    return `Báo đỏ: <b>${esc(b.name)}</b> — ${C.formatVND(t.amount)}${t.note ? ` "${esc(t.note)}"` : ''} ngày ${fmtDate(t.date).slice(0, 5)}`;
  };

  function cpRow(c, today, st) {
    const s = P.cpStatus(c, st, today), k = P.cpKey(c);
    const tag = { done: '<span class="tag ok">Xong</span>', overdue: '<span class="tag over">Quá hạn</span>', today: '<span class="tag warn">Hôm nay</span>' }[s] || '';
    return `<div class="cp-row ${s}">
      <label class="cp-check"><input type="checkbox" data-cp="${esc(k)}" ${s === 'done' ? 'checked' : ''} aria-label="Đã kiểm tra"></label>
      <div><div class="cp-date">${fmtDate(c.date)} ${tag}</div><div>${esc(c.check)}</div>
        ${c.ifFailed && s !== 'done' ? `<div class="cp-fail ${s === 'overdue' ? 'on' : ''}">Nếu không đạt: ${esc(c.ifFailed)}</div>` : ''}</div>
    </div>`;
  }
  function bindCp(root, rerender) {
    $$('[data-cp]', root).forEach((el) => el.addEventListener('change', async () => {
      const cp = { ...(planState().cp || {}) };
      if (el.checked) cp[el.dataset.cp] = { done: true, at: C.todayISO() }; else delete cp[el.dataset.cp];
      await savePlanState({ cp });
      rerender();
    }));
  }

  function budPlan() {
    const p = cashPlan(), today = C.todayISO(), st = planState();
    const box = $('#budBody');
    if (!p) {
      box.innerHTML = `<div class="card stack" style="max-width:640px">
        <h3 class="card-title" style="margin:0"><span>Kế hoạch chi tiêu ${deco('୨ৎ')}</span></h3>
        <div class="muted">Nhập tệp kế hoạch (.json, mẫu <b>vy-wallet-plan</b>) để app hiện insight, mốc kiểm tra, câu hỏi cần hỏi, tự lập phong bì theo hạn mức mỗi ngày và báo đỏ khi ghi giao dịch vi phạm quy tắc.</div>
        <div class="hint">Tệp chỉ lưu trong dữ liệu riêng của chị (trình duyệt này hoặc Supabase), không nằm trong code. App không lưu số dư từng tài khoản trong tệp.</div>
        <div>${planFileInput('plFile')}</div></div>`;
      return bindPlanFile('plFile');
    }
    const on = P.active(p, today);
    const cps = P.cpStatus;
    const nDone = p.checkpoints.filter((c) => cps(c, st.cp, today) === 'done').length;
    const qs = st.q || {};
    const nAns = p.questions.filter((q) => qs[q]?.done).length;
    const br = breaches();
    const months = P.fullMonths(p);
    box.innerHTML = `
      <div class="toolbar"><span class="row" style="gap:8px">${on ? '<span class="tag ok">Đang áp dụng</span>' : '<span class="tag warn">Đã hết hạn</span>'}<b>${esc(p.scenario.name)}</b></span>
        <span class="row bud-acts">${planFileInput('plFile', 'Nhập tệp mới')}${months.length && on ? `<button class="btn ghost small" id="plApply">${ICON.spark}Áp lại vào phong bì</button>` : ''}<button class="btn ghost small" id="plDel">${ICON.trash}Xóa kế hoạch</button></span></div>
      <div class="hint mb">${fmtDate(p.start)} – ${fmtDate(p.end)} · nhập ngày ${fmtDate(p.imported || p.asOf)}${p.scenario.food ? ` · mỗi ngày ăn uống ${C.formatShort(p.scenario.food)}, chi khác ${C.formatShort(p.scenario.other)}` : ''}${months.length ? ` · phong bì ${months.map((k) => `tháng ${Number(k.slice(5))}`).join(', ')} theo kế hoạch` : ''}</div>
      ${br.length ? `<div class="card mb plan-alert"><ul class="tips">${br.map((b) => `<li class="err">${breachText(b)}</li>`).join('')}</ul></div>` : ''}
      <div class="grid half">
        <div class="card"><h3 class="card-title"><span>Insight ${deco('♡')}</span></h3>
          ${p.insights.length ? `<div class="ins-list">${P.sortInsights(p.insights).map((x) => `<div class="ins ${x.severity}"><span class="tag ${SEV_CLS[x.severity]}">${SEV_LABEL[x.severity]}</span><span>${esc(x.text)}</span></div>`).join('')}</div>` : `<div class="empty">Tệp không có insight</div>`}
          ${p.scenario.low ? `<div class="hint mt">Số dư thấp nhất dự kiến: <b class="${p.scenario.low.amount < 0 ? 'loss' : ''}">${C.formatVND(p.scenario.low.amount)}</b> ngày ${fmtDate(p.scenario.low.date)}${p.lockedNote ? ` (không tính ${esc(p.lockedNote)})` : ''}.</div>` : ''}
        </div>
        <div class="card"><h3 class="card-title"><span>Quy tắc báo đỏ</span></h3>
          ${p.rules.length ? p.rules.map((r) => { const live = today <= r.until; const n = br.filter((b) => b.rule === r.id).length;
            return `<div class="rule-row"><div><b>${esc(r.name)}</b><div class="hint">Đến ${fmtDate(r.until)}${P.RULE_KEYS[r.id] ? '' : ' · chỉ nhắc, app không tự dò'}</div></div>${n ? `<span class="tag over">${n} lần</span>` : live ? '<span class="tag info">Đang theo dõi</span>' : '<span class="tag">Hết hạn</span>'}</div>`; }).join('')
            : '<div class="empty">Tệp không có quy tắc</div>'}
          <div class="hint mt">Khi chị ghi giao dịch có ghi chú như "trả sau", "rút sổ Cake", "nạp chứng khoán", "cọc tour Hàn", app báo đỏ và hỏi lại trước khi lưu.</div>
        </div>
      </div>
      <div class="grid half mt">
        <div class="card"><h3 class="card-title"><span>Mốc kiểm tra</span><small>${nDone}/${p.checkpoints.length} xong</small></h3>
          ${p.checkpoints.length ? p.checkpoints.map((c) => cpRow(c, today, st.cp)).join('') : '<div class="empty">Tệp không có mốc kiểm tra</div>'}</div>
        <div class="card" style="align-self:start"><h3 class="card-title"><span>Câu hỏi cần hỏi</span><small>${nAns}/${p.questions.length} đã có câu trả lời</small></h3>
          ${p.questions.length ? p.questions.map((q, i) => `<div class="q-row ${qs[q]?.done ? 'done' : ''}">
            <label class="check-line"><input type="checkbox" data-q="${i}" ${qs[q]?.done ? 'checked' : ''}><span>${esc(q)}</span></label>
            <input class="input" data-qn="${i}" placeholder="Ghi câu trả lời" value="${esc(qs[q]?.note || '')}"></div>`).join('') : '<div class="empty">Không có câu hỏi</div>'}</div>
      </div>
      <div class="hint mt">Insight, mốc kiểm tra và cách xử lý dự phòng lấy nguyên từ tệp kế hoạch, chỉ để chị tham khảo khi tự quyết định.</div>`;
    bindPlanFile('plFile');
    bindCp(box, budPlan);
    const saveQ = async (i, patch) => { const q = p.questions[i]; await savePlanState({ q: { ...(planState().q || {}), [q]: { ...(planState().q?.[q] || {}), ...patch } } }); };
    $$('[data-q]', box).forEach((el) => el.addEventListener('change', async () => { await saveQ(Number(el.dataset.q), { done: el.checked }); budPlan(); }));
    $$('[data-qn]', box).forEach((el) => el.addEventListener('change', async () => { await saveQ(Number(el.dataset.qn), { note: el.value.trim().slice(0, 300) }); toast('Đã lưu câu trả lời'); }));
    $('#plApply')?.addEventListener('click', async () => {
      const used = await applyPlanBudgets(p);
      toast(used.length ? `Đã lập lại phong bì ${used.map((k) => `tháng ${Number(k.slice(5))}`).join(', ')}` : 'Không có tháng nào được thay');
    });
    $('#plDel').addEventListener('click', async () => {
      if (!confirm('Xóa kế hoạch này? Dấu tick mốc kiểm tra và câu trả lời cũng bị xóa. Phong bì tháng đã lập vẫn giữ nguyên, chị sửa tay được.')) return;
      const { cashPlan: _p, planState: _s, ...rest } = S.settings;
      await saveSettings(rest, true);
      toast('Đã xóa kế hoạch');
      budPlan();
    });
  }

  function envRow(r) {
    const tag = { over: '<span class="tag over">Vượt</span>', warn: '<span class="tag warn">Sắp hết</span>', unplanned: '<span class="tag warn">Chưa chừa</span>' }[r.level] || '';
    const pct = r.total > 0 ? Math.min(100, (r.spent / r.total) * 100) : 100;
    const pace = r.total > 0 ? C.budgetPace(r.spent, r.total, S.month) : null;
    const pacePct = pace ? Math.min(100, (pace.expected / r.total) * 100) : 0;
    return `<div class="env-row">
      <div class="env-head"><span class="name"><i class="dot" style="background:${catColor(r.id)}"></i>${esc(catName(r.id))} ${tag}${lenientIds().includes(r.id) && r.level !== 'over' ? ' <span class="hint">nới tay</span>' : ''}</span>
        <span class="env-left ${r.left < 0 ? 'loss' : ''}">${r.left < 0 ? 'Vượt' : 'Còn'} <b>${C.formatVND(Math.abs(r.left))}</b></span></div>
      <div class="bar ${r.level === 'unplanned' ? 'over' : r.level}"><i style="width:${pct}%"></i>${pace && pace.expected < r.total ? `<span class="pace" style="left:${pacePct}%"></span>` : ''}</div>
      <div class="env-sub">Đã chi ${C.formatShort(r.spent)} / ${C.formatShort(r.total)}${r.evSum && r.planned ? ` · gồm dịp ${C.formatShort(r.evSum)}` : ''}</div>
      ${r.events.length ? `<div class="env-events">${r.events.map((e) => `<span class="ev-chip">${esc(e.name)} · ${fmtDate(e.date).slice(0, 5)} · ${C.formatShort(e.amount)}</span>`).join('')}</div>` : ''}
    </div>`;
  }

  function budEnv() {
    const key = S.month, today = C.todayISO();
    const plan = planOf(key), done = plan?.closed;
    const E = monthEnv(key);
    E.rows.sort((a, b) => (a.id === specialCat()?.id) - (b.id === specialCat()?.id));
    // Tháng lập theo kế hoạch: "Mỗi ngày còn" trừ các khoản cố định chưa trả (tiền nhà, trả góp, phẫu thuật...)
    const cp = cashPlan();
    const unpaid = cp && plan?.source === 'plan' ? P.unpaidFixed({ plan: cp, key, txs: S.txs, catIdOf: (n) => (findCatByName(n, 'expense') || fallbackCat('expense'))?.id }) : [];
    const fixedLeft = unpaid.reduce((s, t) => s + t.amount, 0);
    const pd = B.perDay(E.left - fixedLeft, key, today);
    const status = done ? '<span class="tag ok">Đã chốt sổ</span>' : plan ? '<span class="tag info">Đã lập</span>' : '<span class="tag warn">Chưa lập</span>';
    const asset = done?.assetId ? S.assets.find((a) => a.id === done.assetId) : null;
    $('#budBody').innerHTML = `
      <div class="toolbar">${monthPicker()}${status}<span class="row bud-acts">${!done ? `<button class="btn ghost small" id="bPlan">${plan ? `${ICON.edit}Sửa ngân sách` : `${ICON.spark}Lập ngân sách`}</button>` : ''}${E.rows.length && key <= C.monthKey(today) ? `<button class="btn small" id="bClose">${done ? 'Xem chốt tháng' : 'Chốt tháng'}</button>` : ''}</span></div>
      ${!plan && !done ? `<div class="notice"><span>${C.monthLabel(key)} chưa lập ngân sách${Object.keys(defaultLines()).length ? ', đang tạm dùng hạn mức mặc định ở tab Danh mục' : ''}.</span><button class="btn small" id="bPlan2">${ICON.spark}Lập ngân sách</button></div>` : ''}
      ${plan?.summary && !done ? `<div class="card mb note-box">${deco('୨ৎ')} ${esc(plan.summary)}</div>` : ''}
      <div class="grid kpi">
        <div class="card kpi-card"><div class="label">Ngân sách tháng</div><div class="value">${C.formatVND(E.total)}</div><div class="delta">${E.rows.filter((r) => r.total > 0).length} phong bì</div></div>
        <div class="card kpi-card"><div class="label">Đã chi</div><div class="value">${C.formatVND(E.spent)}</div><div class="delta">${E.total ? `${Math.round((E.spent / E.total) * 100)}% ngân sách` : '—'}</div></div>
        <div class="card kpi-card primary"><div class="label">${E.left < 0 ? 'Vượt' : 'Còn lại'} <span aria-hidden="true">♡</span></div><div class="value">${C.formatVND(Math.abs(E.left))}</div><div class="delta">${C.monthLabel(key)}</div></div>
        <div class="card kpi-card">${done
          ? `<div class="label">Để dành ${deco('𑣲⋆')}</div><div class="value">${C.formatVND(done.saved)}</div><div class="delta">${asset ? `Đã cộng vào ${esc(asset.name)}` : 'Chưa cộng vào tài khoản'}</div>`
          : `<div class="label">Mỗi ngày còn ${deco('𑣲⋆')}</div><div class="value">${pd ? C.formatVND(pd.amount) : '—'}</div><div class="delta">${pd ? `${pd.days} ngày tới hết tháng` : 'Tháng đã qua'}</div>${pd && fixedLeft ? `<div class="delta" title="${esc(unpaid.map((t) => `${t.name} ${C.formatVND(t.amount)}`).join(', '))}">Đã trừ ${unpaid.length} khoản cố định chưa trả (${C.formatShort(fixedLeft)})</div>` : ''}`}</div>
      </div>
      ${done ? `<div class="card mt note-box">Đã chốt sổ ngày ${fmtDate(done.date)}. ${done.diff ? `Lệch tiền lẻ <b>${C.formatVND(done.diff, { sign: true })}</b> ${done.diff < 0 ? '(ghi nhanh làm tròn dư ra)' : '(thực tế chi nhiều hơn đã ghi)'}, đã thêm khoản "Điều chỉnh tiền lẻ".` : 'Số đã ghi khớp với thực tế.'}${done.over ? ` Tổng chi vượt ngân sách ${C.formatVND(done.over)}.` : ''}</div>` : ''}
      <div class="card mt"><h3 class="card-title"><span>Phong bì ${deco('♡')}</span><small>Ghi nhanh làm tròn lên 10.000đ</small></h3>
        ${E.rows.length ? E.rows.map(envRow).join('') : `<div class="empty">Chưa có phong bì nào ${deco('୨ৎ')}</div>`}
      </div>`;
    bindMonthPicker();
    $('#bPlan')?.addEventListener('click', () => planModal(key));
    $('#bPlan2')?.addEventListener('click', () => planModal(key));
    $('#bClose')?.addEventListener('click', () => closeModal(key));
  }

  // Lập/sửa ngân sách một tháng: theo trung bình hoặc nhờ AI đề xuất, chị sửa lại rồi lưu
  function planModal(key) {
    const plan = planOf(key);
    const sg = suggestFormula(key);
    const vals = { ...(plan?.lines || sg.lines) };
    let reasons = { ...(plan?.reasons || {}) };
    let summary = plan?.summary || '';
    const evs = evIn(key);
    const evSum = evs.reduce((s, e) => s + e.amount, 0);
    const cats = catsOf('expense').filter((c) => budgetCatIds().includes(c.id) && c.id !== specialCat()?.id);
    const income = F.avgMonthly(S.txs, key, 'income');
    const why = (id) => reasons[id] || (sg.basis[id]?.months ? `TB ${sg.basis[id].months} tháng: ${C.formatShort(sg.basis[id].avg)}` : 'Chưa có lịch sử');
    const { bg, close } = modal(`
      <h3 class="card-title" style="margin:0">Ngân sách ${C.monthLabel(key).toLowerCase()}</h3>
      <div class="row">${AI ? `<button class="btn ghost small" id="pAi">${ICON.spark}AI đề xuất</button>` : ''}<button class="btn ghost small" id="pAvg">Theo trung bình 3 tháng</button></div>
      <div class="note-box" id="pSum" ${summary ? '' : 'hidden'}>${esc(summary)}</div>
      <div class="plan-list">${cats.map((c) => `<div class="plan-row"><div><b>${esc(c.name)}</b>${lenientIds().includes(c.id) ? ' <span class="hint">chỉ báo khi vượt</span>' : ''}<div class="hint" data-why="${c.id}">${esc(why(c.id))}</div></div>
        <input class="input num" data-pl="${c.id}" inputmode="decimal" value="${vals[c.id] ? plain(vals[c.id]) : ''}" placeholder="0"></div>`).join('')}</div>
      ${evs.length ? `<div class="plan-ev"><div class="label">Dịp trong tháng (phong bì riêng)</div>${evs.map((e) => `<div class="row between"><span>${esc(e.name)} · ${fmtDate(e.date).slice(0, 5)}</span><span>${C.formatVND(e.amount)}</span></div>`).join('')}</div>` : ''}
      <div class="row between plan-total"><span>Tổng ${evs.length ? '(gồm dịp)' : ''}</span><b id="pTot"></b></div>
      <div class="hint" id="pInc"></div>
      <div class="row end"><button class="btn ghost" id="pX">Hủy</button><button class="btn" id="pS">Lưu ngân sách</button></div>`);
    bg.querySelector('.modal').classList.add('wide');
    const read = () => Object.fromEntries($$('[data-pl]', bg).map((el) => { const v = C.parseVND(el.value); return [el.dataset.pl, Number.isFinite(v) ? B.roundUp(v) : 0]; }));
    const totals = () => {
      const t = Object.values(read()).reduce((s, v) => s + v, 0) + evSum;
      $('#pTot', bg).textContent = C.formatVND(t);
      $('#pInc', bg).innerHTML = income ? `Thu nhập trung bình ${C.formatShort(income)}/tháng → ${t <= income ? `còn dư khoảng <b>${C.formatShort(income - t)}</b>` : `<span class="loss">thiếu ${C.formatShort(t - income)}</span>`}. Số lẻ tự làm tròn lên 10.000đ.` : 'Số lẻ tự làm tròn lên 10.000đ.';
    };
    const fill = (lines) => { $$('[data-pl]', bg).forEach((el) => { el.value = lines[el.dataset.pl] ? plain(lines[el.dataset.pl]) : ''; }); $$('[data-why]', bg).forEach((el) => { el.textContent = why(el.dataset.why); }); const s = $('#pSum', bg); s.textContent = summary; s.hidden = !summary; totals(); };
    $$('[data-pl]', bg).forEach((el) => {
      el.addEventListener('input', totals);
      el.addEventListener('change', () => { const v = C.parseVND(el.value); if (Number.isFinite(v)) el.value = v > 0 ? plain(B.roundUp(v)) : ''; totals(); });
    });
    totals();
    $('#pX', bg).addEventListener('click', close);
    $('#pAvg', bg).addEventListener('click', () => { reasons = {}; summary = ''; fill(sg.lines); });
    $('#pAi', bg)?.addEventListener('click', async (e) => {
      const btn = e.currentTarget;
      const months = [3, 2, 1].map((i) => C.shiftMonth(key, -i));
      const sumOf = (id, m) => S.txs.filter((t) => t.kind === 'expense' && t.category_id === id && t.date.startsWith(m)).reduce((s, t) => s + Number(t.amount), 0);
      // Chỉ gửi số tổng theo danh mục, không gửi ghi chú từng giao dịch
      const payload = {
        month: C.monthLabel(key), history_months: months, income_avg: income,
        categories: cats.map((c) => ({ name: c.name, history: months.map((m) => sumOf(c.id, m)), current_plan: read()[c.id] || 0, lenient: lenientIds().includes(c.id) })),
        events: evs.map((ev) => ({ name: ev.name, amount: ev.amount, envelope: ev.category_id ? catName(ev.category_id) : SPECIAL })),
      };
      btn.disabled = true; btn.innerHTML = '<span class="spinner"></span>Đang đề xuất';
      try {
        const r = await S.store.suggestBudget(payload, C.todayISO());
        const lines = read();
        reasons = {};
        for (const l of r.lines || []) {
          const c = cats.find((x) => C.normalize(x.name) === C.normalize(l.category));
          if (c && Number(l.amount) >= 0) { lines[c.id] = B.roundUp(l.amount); reasons[c.id] = String(l.reason || '').slice(0, 100); }
        }
        summary = String(r.summary || '').slice(0, 300);
        fill(lines);
        toast('AI đã đề xuất, chị xem và sửa lại nhé');
      } catch (err) {
        toast(`${err.message}. Em điền theo trung bình 3 tháng.`, true);
        reasons = {}; summary = ''; fill(sg.lines);
      } finally { btn.disabled = false; btn.innerHTML = `${ICON.spark}AI đề xuất`; }
    });
    $('#pS', bg).addEventListener('click', async () => {
      await saveSettings({ plans: { ...plans(), [key]: { ...(plan || {}), lines: read(), reasons, summary, created: plan?.created || C.todayISO() } } });
      close();
      toast(`Đã lưu ngân sách ${C.monthLabel(key).toLowerCase()} ♡`);
      viewBudget();
    });
  }

  // Chốt tháng: nhập tổng chi thực tế từng phong bì → lệch tiền lẻ, tiền để dành
  function closeModal(key) {
    const plan = planOf(key), done = plan?.closed;
    const E = monthEnv(key);
    const actual = { ...(done?.actual || {}) };
    const cash = S.assets.filter((a) => a.type === 'cash');
    const def = cash.find((a) => /tiết kiệm|tiet kiem|để dành/i.test(a.name)) || cash.find((a) => !a.emergency);
    const { bg, close } = modal(`
      <h3 class="card-title" style="margin:0">${done ? 'Đã chốt' : 'Chốt'} ${C.monthLabel(key).toLowerCase()}</h3>
      ${done ? '' : '<div class="hint">Nhập tổng chi thực tế của từng phong bì (xem sao kê ngân hàng, ví, Shopee). Để trống nghĩa là đúng bằng số đã ghi.</div>'}
      <div class="table-wrap"><table class="close-tbl"><thead><tr><th>Phong bì</th><th>Đã ghi</th><th>Thực tế</th><th>Lệch</th></tr></thead>
        <tbody>${E.rows.map((r) => `<tr><td>${esc(catName(r.id))}<div class="hint">Ngân sách ${C.formatShort(r.total)}</div></td><td>${C.formatShort(r.spent)}</td>
          <td><input class="input num" data-act="${r.id}" inputmode="decimal" placeholder="${plain(r.spent)}" value="${done ? plain(actual[r.id] ?? r.spent) : ''}" ${done ? 'disabled' : ''}></td><td data-diff="${r.id}"></td></tr>`).join('')}</tbody></table></div>
      <div class="close-sum" id="cSum"></div>
      ${!done && cash.length ? `<div class="field"><label for="cTo">Cộng tiền để dành vào</label><select class="input" id="cTo"><option value="">Không cộng</option>${cash.map((a) => `<option value="${a.id}" ${a === def ? 'selected' : ''}>${esc(a.name)}</option>`).join('')}</select></div>` : ''}
      <div class="row between">${done ? '<button class="btn ghost" id="cOpen">Mở lại tháng</button>' : '<span></span>'}<span class="row"><button class="btn ghost" id="cX">${done ? 'Đóng' : 'Hủy'}</button>${done ? '' : '<button class="btn" id="cS">Chốt tháng</button>'}</span></div>`);
    bg.querySelector('.modal').classList.add('wide');
    const read = () => Object.fromEntries($$('[data-act]', bg).filter((el) => el.value.trim()).map((el) => [el.dataset.act, C.parseVND(el.value)]));
    // Khi đã chốt, khoản điều chỉnh đã nằm trong sổ: so với số ghi trước khi điều chỉnh
    const base = done ? E.rows.map((r) => ({ ...r, spent: r.spent - (done.diffs?.[r.id] || 0) })) : E.rows;
    const calc = () => {
      const res = B.close(base, done ? actual : read());
      res.rows.forEach((r) => { $(`[data-diff="${r.id}"]`, bg).innerHTML = r.diff ? `<span class="${r.diff > 0 ? 'loss' : 'gain'}">${r.diff > 0 ? '+' : '−'}${C.formatShort(Math.abs(r.diff))}</span>` : '—'; });
      $('#cSum', bg).innerHTML = `<div class="row between"><span>Lệch tiền lẻ</span><b>${C.formatVND(res.diff, { sign: true })}</b></div>
        <div class="row between"><span>Tổng thực tế / ngân sách</span><b>${C.formatShort(res.actual)} / ${C.formatShort(res.total)}</b></div>
        <div class="row between"><span>${res.over ? 'Vượt ngân sách' : 'Tiền để dành'}</span><b class="${res.over ? 'loss' : 'gain'}">${C.formatVND(res.over || res.saved)}</b></div>`;
      return res;
    };
    calc();
    $$('[data-act]', bg).forEach((el) => el.addEventListener('input', calc));
    $('#cX', bg).addEventListener('click', close);
    $('#cS', bg)?.addEventListener('click', async (e) => {
      const bad = Object.values(read()).some((v) => !Number.isFinite(v) || v < 0);
      if (bad) return toast('Có ô số tiền chưa đúng', true);
      e.currentTarget.disabled = true;
      const res = calc();
      const today = C.todayISO();
      const date = lastDayOf(key) < today ? lastDayOf(key) : today;
      try {
        const adj = res.rows.filter((r) => r.diff).map((r) => ({ date, amount: r.diff, kind: 'expense', category_id: r.id, note: `Điều chỉnh tiền lẻ ${C.monthLabel(key).toLowerCase()}`, source: 'adjust' }));
        const saved = adj.length ? await S.store.addTransactions(adj) : [];
        S.txs.push(...saved.map((t) => ({ ...t, amount: Number(t.amount) })));
        const to = $('#cTo', bg)?.value || '';
        const a = to && res.saved > 0 ? S.assets.find((x) => x.id === to) : null;
        if (a) Object.assign(a, await S.store.saveAsset({ ...a, amount: a.amount + res.saved, start_date: today }));
        await saveSettings({ plans: { ...plans(), [key]: { ...(plan || { lines: linesOf(key) }), closed: {
          date: today, actual: Object.fromEntries(res.rows.map((r) => [r.id, r.actual])), diffs: Object.fromEntries(res.rows.filter((r) => r.diff).map((r) => [r.id, r.diff])),
          diff: res.diff, saved: res.saved, over: res.over, assetId: a?.id || null, adjIds: saved.map((t) => t.id),
        } } } });
        close();
        toast(res.saved ? `Đã chốt tháng, để dành ${C.formatVND(res.saved)}${a ? ` vào ${a.name}` : ''} ⋆˚𝜗𝜚˚⋆` : 'Đã chốt tháng');
        viewBudget();
      } catch (err) { toast(err.message, true); e.currentTarget.disabled = false; }
    });
    $('#cOpen', bg)?.addEventListener('click', async () => {
      if (!confirm('Mở lại tháng này? App sẽ xóa các khoản "Điều chỉnh tiền lẻ" đã thêm và trừ lại tiền để dành đã cộng vào tài khoản.')) return;
      try {
        for (const id of done.adjIds || []) { await S.store.deleteTransaction(id); S.txs = S.txs.filter((t) => t.id !== id); }
        const a = done.assetId ? S.assets.find((x) => x.id === done.assetId) : null;
        if (a && done.saved) Object.assign(a, await S.store.saveAsset({ ...a, amount: Math.max(0, a.amount - done.saved) }));
        const { closed: _c, ...rest } = plan;
        await saveSettings({ plans: { ...plans(), [key]: rest } });
        close();
        toast('Đã mở lại tháng');
        viewBudget();
      } catch (err) { toast(err.message, true); }
    });
  }

  // Dịp cố định: sinh nhật người nhà, Tết, dịp khác
  const evWhen = (e) => {
    if (e.type === 'tet') {
      const y = Number(C.todayISO().slice(0, 4));
      const g = [y, y + 1].map(B.tetGiftDate).find((d) => d && d >= C.todayISO());
      return `Tết âm lịch${g ? ` · lần tới tính vào ${C.monthLabel(g.slice(0, 7)).toLowerCase()}` : ''}`;
    }
    const d = `${e.day || 1}/${e.month}`;
    return e.type === 'birthday' ? `Sinh nhật ${d} hằng năm` : e.year ? `${d}/${e.year} (một lần)` : `${d} hằng năm`;
  };

  function budEvents() {
    const list = [...evList()].sort((a, b) => (a.type === 'tet' ? 0 : a.month * 40 + (a.day || 1)) - (b.type === 'tet' ? 0 : b.month * 40 + (b.day || 1)));
    const key = C.monthKey(C.todayISO());
    const upcoming = Array.from({ length: 12 }, (_, i) => evIn(C.shiftMonth(key, i))).flat().filter((e) => e.date >= C.todayISO());
    $('#budBody').innerHTML = `<div class="grid half">
      <div class="card ev-list"><h3 class="card-title"><span>Dịp cố định ${deco('୨ৎ')}</span><button class="btn ghost small" id="eAdd">${ICON.plus}Thêm</button></h3>
        ${list.length ? list.map((e) => `<div class="asset-row link" data-eedit="${e.id}"><div><div class="asset-name">${esc(e.name)}</div><div class="hint">${esc(evWhen(e))} · ${esc(e.category_id ? catName(e.category_id) : SPECIAL)}</div></div><div class="asset-val">${C.formatVND(e.amount)}</div></div>`).join('')
          : `<div class="empty">Chưa có dịp nào. Thêm sinh nhật người nhà, Tết... ${deco('♡')}</div>`}
        <div class="hint mt">Mỗi năm app tự cộng các dịp vào ngân sách đúng tháng. Tiền Tết tính vào tháng của ngày ${B.TET_LEAD_DAYS} ngày trước mùng 1, vì thường đưa trước Tết.</div>
      </div>
      <div class="card" style="align-self:start"><h3 class="card-title">12 tháng tới</h3>
        ${upcoming.length ? upcoming.map((e) => `<div class="cmp-row"><span>${fmtDate(e.date)}</span><span>${esc(e.name)}</span><b>${C.formatShort(e.amount)}</b></div>`).join('') : `<div class="empty">Chưa có ${deco('⋆˚✿˖°')}</div>`}
      </div></div>`;
    $('#eAdd').addEventListener('click', () => eventModal({ type: 'birthday', amount: 1000000, month: Number(C.todayISO().slice(5, 7)), day: 1 }));
    $$('[data-eedit]').forEach((r) => r.addEventListener('click', () => eventModal(evList().find((e) => e.id === r.dataset.eedit))));
  }

  function eventModal(ev) {
    let type = ev.type;
    const isNew = !ev.id;
    const monthOpts = (sel) => Array.from({ length: 12 }, (_, i) => `<option value="${i + 1}" ${i + 1 === Number(sel) ? 'selected' : ''}>Tháng ${i + 1}</option>`).join('');
    const envOpts = (sel) => `<option value="">${SPECIAL}</option>${catsOf('expense').filter((c) => budgetCatIds().includes(c.id) && c.id !== specialCat()?.id).map((c) => `<option value="${c.id}" ${c.id === sel ? 'selected' : ''}>${esc(c.name)}</option>`).join('')}`;
    const { bg, close } = modal(`
      <h3 class="card-title" style="margin:0">${isNew ? 'Thêm dịp' : 'Sửa dịp'}</h3>
      <div class="seg" id="eType"><button data-et="birthday">Sinh nhật</button><button data-et="tet">Tết</button><button data-et="custom">Dịp khác</button></div>
      <div class="field"><label for="eName">Tên</label><input class="input" id="eName" value="${esc(ev.name || '')}"></div>
      <div class="grid half" id="eDate" style="gap:10px">
        <div class="field"><label for="eDay">Ngày</label><input class="input" id="eDay" type="number" min="1" max="31" value="${ev.day || 1}"></div>
        <div class="field"><label for="eMonth">Tháng</label><select class="input" id="eMonth">${monthOpts(ev.month)}</select></div>
      </div>
      <label class="check-line" id="eOnceW"><input type="checkbox" id="eOnce" ${ev.year ? 'checked' : ''}> Chỉ năm <input class="input" id="eYear" type="number" style="width:90px" value="${ev.year || C.todayISO().slice(0, 4)}"></label>
      ${moneyField('eAmt', 'Số tiền', ev.amount)}
      <div class="field"><label for="eEnv">Tính vào phong bì</label><select class="input" id="eEnv">${envOpts(ev.category_id)}</select></div>
      <div class="row between">${isNew ? '<span></span>' : '<button class="btn danger" id="eDel">Xóa</button>'}<span class="row"><button class="btn ghost" id="eX">Hủy</button><button class="btn" id="eS">Lưu</button></span></div>`);
    bindMoneyHint('eAmt', bg);
    const setType = (t) => {
      const was = type;
      type = t;
      $$('#eType button', bg).forEach((b) => b.classList.toggle('on', b.dataset.et === t));
      $('#eDate', bg).hidden = t === 'tet';
      $('#eOnceW', bg).hidden = t !== 'custom';
      const name = $('#eName', bg), amt = $('#eAmt', bg);
      if (t === 'tet' && !name.value.trim()) name.value = 'Tết phụ gia đình';
      if (t === 'birthday' && !name.value.trim()) name.placeholder = 'Sinh nhật mẹ';
      if (was !== t && isNew) amt.value = plain(t === 'tet' ? 2000000 : t === 'birthday' ? 1000000 : C.parseVND(amt.value) || 0);
    };
    $$('#eType button', bg).forEach((b) => b.addEventListener('click', () => setType(b.dataset.et)));
    setType(type);
    $('#eX', bg).addEventListener('click', close);
    $('#eDel', bg)?.addEventListener('click', async () => {
      if (!confirm(`Xóa dịp "${ev.name}"?`)) return;
      await saveSettings({ events: evList().filter((e) => e.id !== ev.id) });
      close(); viewBudget();
    });
    $('#eS', bg).addEventListener('click', async () => {
      const name = $('#eName', bg).value.trim();
      const amount = B.roundUp(C.parseVND($('#eAmt', bg).value));
      const day = Number($('#eDay', bg).value), month = Number($('#eMonth', bg).value);
      if (!name) return toast('Chưa nhập tên', true);
      if (!(amount > 0)) return toast('Số tiền chưa đúng', true);
      if (type !== 'tet' && !(day >= 1 && day <= 31)) return toast('Ngày chưa đúng', true);
      const year = type === 'custom' && $('#eOnce', bg).checked ? Number($('#eYear', bg).value) || null : null;
      const category_id = $('#eEnv', bg).value || null;
      if (!category_id) await ensureCat(SPECIAL, 'expense');
      const row = { id: ev.id || newId(), name, type, amount, category_id, ...(type === 'tet' ? {} : { day, month }), ...(year ? { year } : {}) };
      const list = evList().filter((e) => e.id !== row.id);
      await saveSettings({ events: [...list, row] });
      close();
      toast(`Đã lưu ${name}`);
      viewBudget();
    });
  }

  // Tab Danh mục: đổi tên/thêm/xóa danh mục, hạn mức mặc định (dùng khi tháng chưa lập ngân sách)
  function budCats() {
    const spent = C.summarize(C.inMonth(S.txs, S.month)).byCategory;
    const total = catsOf('expense').reduce((s, c) => s + (Number(c.budget) || 0), 0);
    const catRow = (c) => `<div class="budget-row" style="grid-template-columns:1fr 140px auto;align-items:center">
        <div class="name"><i class="dot" style="background:${catColor(c.id)}"></i>${esc(c.name)}${c.kind === 'expense' && spent[c.id] ? `<span class="hint">${C.formatShort(spent[c.id])}</span>` : ''}</div>
        ${c.kind === 'expense' ? `<input class="input num" data-b="${c.id}" inputmode="decimal" value="${c.budget ? plain(c.budget) : ''}" placeholder="Mặc định" style="text-align:right">` : '<span></span>'}
        <div class="row" style="gap:0"><button class="icon-btn" data-ce="${c.id}" title="Đổi tên">${ICON.edit}</button><button class="icon-btn" data-cd="${c.id}" title="Xóa">${ICON.trash}</button></div>
      </div>`;
    $('#budBody').innerHTML = `
      <div class="toolbar"><span class="muted">Hạn mức mặc định <b style="color:var(--text)">${C.formatVND(total)}</b> · dùng khi một tháng chưa lập ngân sách</span></div>
      <div class="grid half">
        <div class="card"><h3 class="card-title">Danh mục chi<button class="btn ghost small" data-add="expense">${ICON.plus}Thêm</button></h3>${catsOf('expense').map(catRow).join('')}</div>
        <div class="card" style="align-self:start"><h3 class="card-title">Danh mục thu<button class="btn ghost small" data-add="income">${ICON.plus}Thêm</button></h3>${catsOf('income').map(catRow).join('')}</div>
      </div>`;
    $$('[data-b]').forEach((el) => el.addEventListener('change', async () => {
      const c = catById(el.dataset.b);
      const v = el.value.trim() ? C.parseVND(el.value) : 0;
      if (!Number.isFinite(v) || v < 0) return toast('Hạn mức chưa đúng', true);
      try { Object.assign(c, await S.store.saveCategory({ ...c, budget: v })); toast(`Hạn mức ${c.name}: ${C.formatVND(v)}`); viewBudget(); }
      catch (e) { toast(e.message, true); }
    }));
    $$('[data-ce]').forEach((b) => b.addEventListener('click', () => editCat(catById(b.dataset.ce))));
    $$('[data-add]').forEach((b) => b.addEventListener('click', () => editCat({ kind: b.dataset.add, icon: '', budget: 0, sort: S.cats.length })));
    $$('[data-cd]').forEach((b) => b.addEventListener('click', async () => {
      const c = catById(b.dataset.cd);
      const used = S.txs.filter((t) => t.category_id === c.id).length;
      if (!confirm(`Xóa danh mục "${c.name}"?${used ? ` ${used} giao dịch sẽ thành "Chưa phân loại".` : ''}`)) return;
      try {
        await S.store.deleteCategory(c.id);
        S.cats = S.cats.filter((x) => x.id !== c.id);
        S.txs.forEach((t) => { if (t.category_id === c.id) t.category_id = null; });
        viewBudget();
      } catch (e) { toast(e.message, true); }
    }));
  }

  function editCat(c) {
    const name = prompt('Tên danh mục:', c.name || '');
    if (!name || !name.trim()) return;
    S.store.saveCategory({ ...c, name: name.trim() })
      .then((row) => {
        const i = S.cats.findIndex((x) => x.id === row.id);
        if (i >= 0) S.cats[i] = { ...S.cats[i], ...row }; else S.cats.push({ ...row, budget: Number(row.budget) || 0 });
        viewBudget();
        toast('Đã lưu danh mục');
      })
      .catch((e) => toast(e.message, true));
  }

  // ---------- CÀI ĐẶT & SAO LƯU ----------
  function exportExcel(txs, filename) {
    const rows = [...txs].sort((a, b) => a.date.localeCompare(b.date)).map((t) => ({
      'Ngày': t.date, 'Loại': t.kind === 'income' ? 'Thu' : 'Chi', 'Số tiền': t.amount, 'Danh mục': catName(t.category_id), 'Ghi chú': t.note || '',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [{ wch: 12 }, { wch: 6 }, { wch: 14 }, { wch: 16 }, { wch: 40 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Giao dịch');
    XLSX.writeFile(wb, filename);
  }

  function download(name, text) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  }

  function viewSettings() {
    const isDemo = S.store.mode === 'demo';
    main.innerHTML = `
      <div class="grid half">
        <div class="card stack">
          <h3 class="card-title" style="margin:0"><span>Sao lưu ${deco('୨୧')}</span></h3>
          <div class="row"><button class="btn" id="bkJson">${ICON.download}Sao lưu JSON</button><button class="btn ghost" id="bkXls">${ICON.download}Xuất Excel</button>
            <label class="btn ghost" style="cursor:pointer">${ICON.upload}Khôi phục<input type="file" id="rsJson" accept=".json" hidden></label></div>
          <div class="hint">Khôi phục chỉ thêm giao dịch chưa có, không xóa dữ liệu hiện tại.</div>
        </div>
        <div class="card stack">
          <h3 class="card-title" style="margin:0"><span>Kế hoạch chi tiêu ${deco('୨ৎ')}</span></h3>
          <div class="muted">${cashPlan() ? `Đang dùng: <b style="color:var(--text)">${esc(cashPlan().scenario.name)}</b> (${fmtDate(cashPlan().start)} – ${fmtDate(cashPlan().end)})` : 'Chưa có kế hoạch. Nhập tệp .json mẫu vy-wallet-plan để có insight, mốc kiểm tra và báo đỏ.'}</div>
          <div class="row">${planFileInput('stPlan', cashPlan() ? 'Nhập tệp mới' : 'Nhập tệp kế hoạch')}${cashPlan() ? '<button class="btn ghost small" id="stPlanGo">Xem kế hoạch</button>' : ''}</div>
        </div>
        <div class="card stack">
          <h3 class="card-title" style="margin:0">Tài khoản</h3>
          <div class="muted">${isDemo ? 'Chế độ thử — dữ liệu lưu trên trình duyệt này' : `Đăng nhập: <b style="color:var(--text)">${esc(S.user || '')}</b>`}</div>
          <div class="muted">${S.txs.length} giao dịch · ${S.cats.length} danh mục</div>
          ${isDemo ? '<div class="row"><button class="btn ghost small" id="seed">Tạo dữ liệu mẫu</button><button class="btn danger small" id="wipe">Xóa dữ liệu thử</button></div>'
            : '<div><button class="btn ghost" id="logout">Đăng xuất</button></div>'}
        </div>
      </div>`;
    // Khoản thu/chi app tự ghi từ lệnh chứng khoán không đưa vào bản sao lưu: khi khôi phục, app ghi lại từ lệnh
    const stockTx = new Set(S.trades.map((t) => t.tx_id).filter(Boolean));
    $('#bkJson').addEventListener('click', () => download(`VyWallet-backup-${C.todayISO()}.json`, JSON.stringify({
      app: 'vy-wallet', version: 4, exported_at: new Date().toISOString(),
      assets: S.assets.map(({ id, created_at, user_id, ...rest }) => rest),
      categories: S.cats.map(({ name, kind, icon, budget, sort }) => ({ name, kind, icon, budget, sort })),
      transactions: S.txs.filter((t) => !stockTx.has(t.id)).map(({ date, amount, kind, category_id, note, source, debt_id }) => ({ date, amount, kind, category: catName(category_id), note, source, debt: S.debts.find((d) => d.id === debt_id)?.name || undefined })),
      debts: S.debts.map(({ id, created_at, user_id, ...rest }) => rest),
      stock_trades: S.trades.map(({ date, symbol, side, quantity, price, fee, tax, amount, note, source }) => ({ date, symbol, side, quantity, price, fee, tax, amount, note, source })),
      settings: S.settings,
    }, null, 2)));
    $('#bkXls').addEventListener('click', () => exportExcel(S.txs, `VyWallet-tat-ca-${C.todayISO()}.xlsx`));
    $('#rsJson').addEventListener('change', (e) => restore(e.target.files[0]));
    bindPlanFile('stPlan');
    $('#stPlanGo')?.addEventListener('click', () => { S.bud = { tab: 'plan' }; go('budget'); });
    $('#logout')?.addEventListener('click', async () => { await S.store.signOut(); location.reload(); });
    $('#seed')?.addEventListener('click', seedDemo);
    $('#wipe')?.addEventListener('click', () => { if (confirm('Xóa toàn bộ dữ liệu chế độ thử trên trình duyệt này? Không thể hoàn tác.')) { localStorage.removeItem('vywallet:v1'); location.reload(); } });
  }

  async function restore(file) {
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (data.app !== 'vy-wallet' || !Array.isArray(data.transactions)) throw new Error('File không phải bản sao lưu Vy Wallet');
      for (const c of data.categories || []) {
        if (!findCatByName(c.name, c.kind) && ['income', 'expense'].includes(c.kind)) S.cats.push(await S.store.saveCategory({ ...c, sort: S.cats.length }));
      }
      for (const d of data.debts || []) {
        if (d.name && !S.debts.some((x) => x.name === d.name)) S.debts.push(await S.store.saveDebt(d));
      }
      for (const a of data.assets || []) {
        if (a.name && VA.KINDS[a.type] && a.type !== 'stocks' && !S.assets.some((x) => x.name === a.name && x.type === a.type)) S.assets.push(await S.store.saveAsset(a));
      }
      if (data.settings && !Object.keys(S.settings).length) await saveSettings(data.settings, true);
      const rows = data.transactions
        .filter((t) => C.isValidISODate(t.date) && Number(t.amount) > 0 && ['income', 'expense'].includes(t.kind))
        .map((t) => ({ date: t.date, amount: Math.round(Number(t.amount)), kind: t.kind, category_id: (findCatByName(t.category || '', t.kind) || fallbackCat(t.kind))?.id, note: t.note || '', source: ['manual', 'image', 'import'].includes(t.source) ? t.source : 'import', debt_id: (t.debt && S.debts.find((d) => d.name === t.debt)?.id) || null }));
      const dups = C.findDuplicates(rows, S.txs);
      const fresh = rows.filter((_, i) => dups[i] !== 'exact');
      if (fresh.length) S.txs.push(...(await S.store.addTransactions(fresh)));
      const trades = (data.stock_trades || []).filter((t) => C.isValidISODate(t.date) && window.VyStock.validSymbol(t.symbol) && window.VyStock.SIDES[t.side]);
      const tDup = window.VyStock.findDuplicateTrades(trades, S.trades);
      const freshT = trades.filter((_, i) => !tDup[i]);
      if (freshT.length) await saveTrades(freshT.map((t) => ({ ...t, source: ['manual', 'image', 'import'].includes(t.source) ? t.source : 'import', tx_id: null })));
      toast(`Đã khôi phục ${fresh.length} giao dịch${freshT.length ? `, ${freshT.length} lệnh chứng khoán` : ''}, bỏ qua ${rows.length - fresh.length + trades.length - freshT.length} trùng`);
      viewSettings();
    } catch (e) { toast(e.message, true); }
  }

  async function seedDemo() {
    const today = C.todayISO();
    const key = C.monthKey(today);
    const id = (n, k) => findCatByName(n, k)?.id;
    const rows = [];
    // khoản nợ mẫu: dư nợ chốt ngày 1 của 3 tháng trước
    let demoDebt = S.debts.find((x) => x.name === 'Vay tiêu dùng (mẫu)');
    if (!demoDebt) {
      demoDebt = await S.store.saveDebt({ name: 'Vay tiêu dùng (mẫu)', lender: 'Ngân hàng', original_amount: 80000000, balance: 60000000, balance_date: `${C.shiftMonth(key, -2)}-01`, annual_rate: 13.5, monthly_payment: 3000000, pay_day: 10, prepay_fee: 2, note: '', closed: false });
      S.debts.push(demoDebt);
    }
    for (let back = 2; back >= 0; back--) {
      const m = C.shiftMonth(key, -back);
      const lastDay = back === 0 ? Number(today.slice(8, 10)) : C.daysInMonth(m);
      const d = (n) => `${m}-${String(Math.min(n, lastDay)).padStart(2, '0')}`;
      rows.push({ date: d(5), amount: 18000000, kind: 'income', category_id: id('Lương', 'income'), note: 'Lương tháng' });
      rows.push({ date: d(25), amount: 210000 + back * 15000, kind: 'income', category_id: id('Lãi tiết kiệm', 'income'), note: 'Lãi sổ 6 tháng' });
      rows.push({ date: d(10), amount: 3000000, kind: 'expense', category_id: id('Trả nợ', 'expense'), note: 'Trả góp dư nợ cũ', debt_id: demoDebt.id });
      rows.push({ date: d(3), amount: 650000, kind: 'expense', category_id: id('Hóa đơn', 'expense'), note: 'Điện nước internet' });
      for (let day = 1; day <= lastDay; day += 1) {
        rows.push({ date: d(day), amount: 45000 + ((day * 37 + back * 11) % 9) * 15000, kind: 'expense', category_id: id('Ăn uống', 'expense'), note: ['Cơm trưa', 'Trà sữa', 'Phở sáng', 'GrabFood', 'Cà phê'][day % 5] });
        if (day % 6 === 2) rows.push({ date: d(day), amount: 180000 + ((day * 53 + back * 7) % 7) * 70000, kind: 'expense', category_id: id('Shopee', 'expense'), note: ['Son kem lì', 'Váy hồng', 'Ốp điện thoại', 'Kẹp tóc', 'Serum'][day % 5] });
      }
      rows.push({ date: d(15), amount: 450000, kind: 'expense', category_id: id('Làm đẹp', 'expense'), note: 'Làm nail' });
      rows.push({ date: d(20), amount: 300000, kind: 'expense', category_id: id('Đi lại', 'expense'), note: 'Grab tháng' });
    }
    // một khoản Shopee lớn trong tháng này để thấy mục "Chi bất thường"
    rows.push({ date: `${key}-${String(Math.min(12, Number(today.slice(8, 10)))).padStart(2, '0')}`, amount: 1850000, kind: 'expense', category_id: id('Shopee', 'expense'), note: 'Máy sấy tóc' });
    const saved = await S.store.addTransactions(rows.map((r) => ({ ...r, source: 'manual' })));
    S.txs.push(...saved);
    // danh mục chứng khoán mẫu: số dư đầu 3 tháng trước, vài lệnh mua bán, cổ tức
    if (!S.trades.length) {
      const m0 = C.shiftMonth(key, -2), m1 = C.shiftMonth(key, -1);
      const K2 = window.VyStock;
      const t = (date, symbol, side, quantity, price, amount = 0) => {
        const c = K2.tradeCosts(side, quantity, price);
        return { date, symbol, side, quantity, price, fee: c.fee, tax: c.tax, amount, note: '', source: 'manual' };
      };
      const lst = [
        t(`${m0}-01`, 'FPT', 'opening', 300, 118500),
        t(`${m0}-01`, 'HPG', 'opening', 1000, 26800),
        t(`${m0}-01`, 'VNM', 'opening', 200, 64200),
        t(`${m0}-12`, 'MBB', 'buy', 500, 23150),
        t(`${m0}-20`, 'HPG', 'sell', 400, 28900),
        t(`${m1}-08`, 'FPT', 'buy', 100, 124000),
        t(`${m1}-18`, 'VNM', 'sell', 200, 61500),
        { ...t(`${m1}-25`, 'MBB', 'dividend_cash', 0, 0, 475000), tax: 25000 },
      ];
      await saveTrades(lst, { FPT: { price: 131200, date: today }, HPG: { price: 27650, date: today }, MBB: { price: 24400, date: today } });
    }
    // tài sản mẫu (Vòng 4)
    if (!S.assets.length) {
      const list = [
        { type: 'cash', name: 'Vietcombank', amount: 24500000, start_date: today },
        { type: 'cash', name: 'Quỹ dự phòng (Techcombank)', amount: 20000000, start_date: today, emergency: true },
        { type: 'cash', name: 'MoMo', amount: 1250000, start_date: today },
        { type: 'cash', name: 'Tiền mặt', amount: 2000000, start_date: today },
        { type: 'deposit', name: 'Sổ 6 tháng', amount: 50000000, rate: 5.8, term_months: 6, start_date: `${C.shiftMonth(key, -3)}-15` },
        { type: 'gold', name: 'Nhẫn trơn 9999', quantity: 5, unit: 'chỉ', buy_price: 8200000, buy_date: `${C.shiftMonth(key, -2)}-08` },
      ];
      for (const a of list) S.assets.push(await S.store.saveAsset(a));
      await saveSettings({ assetPrices: { ...assetPrices(), gold: { price: 8620000, date: today } } });
      await recordNet();
    }
    // dịp cố định và ngân sách tháng này (Vòng 5)
    if (!evList().length) {
      const gift = await ensureCat(SPECIAL, 'expense');
      const mm = Number(key.slice(5));
      const next = (mm % 12) + 1;
      const events = [
        { id: newId(), name: 'Sinh nhật mẹ', type: 'birthday', month: mm, day: 20, amount: 1000000, category_id: null },
        { id: newId(), name: 'Sinh nhật ba', type: 'birthday', month: next, day: 8, amount: 1000000, category_id: null },
        { id: newId(), name: 'Tết phụ gia đình', type: 'tet', amount: 2000000, category_id: null },
        { id: newId(), name: 'Mua sắm cuối năm', type: 'custom', month: 12, day: 1, amount: 2000000, category_id: id('Shopee', 'expense') },
      ];
      const g = await S.store.addTransactions([{ date: `${key}-${String(Math.min(20, Number(today.slice(8, 10)))).padStart(2, '0')}`, amount: 1000000, kind: 'expense', category_id: gift.id, note: 'Quà sinh nhật mẹ', source: 'manual' }]);
      S.txs.push(...g);
      await saveSettings({ events });
      await saveSettings({ plans: { ...plans(), [key]: { lines: suggestFormula(key).lines, created: today } } });
    }
    toast(`Đã tạo ${saved.length} giao dịch mẫu ⋆˚𝜗𝜚˚⋆`);
    go('dashboard');
  }

  // ---------- VAY & GỬI (Vòng 2) ----------
  const F = window.VyFin;
  const rates = () => S.settings.rates || F.SAMPLE_RATES;
  const rateFor = (m) => rates().terms.find((t) => t.months === m)?.rate ?? rates().terms[0]?.rate ?? 0;
  const fmtRate = (r) => `${String(Math.round(Number(r) * 100) / 100).replace('.', ',')}%`;
  const parseRate = (v) => { const n = parseFloat(String(v).replace(',', '.')); return Number.isFinite(n) && n >= 0 ? n : NaN; };
  const fmtDate = (iso) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
  const monthsText = (n) => {
    if (n < 12) return `${n} tháng`;
    const y = Math.floor(n / 12), m = n % 12;
    return `${y} năm${m ? ` ${m} tháng` : ''}`;
  };
  const debtPayments = (id) => S.txs.filter((t) => t.debt_id === id && t.kind === 'expense');
  const debtStatus = (d) => F.debtStatus(d, debtPayments(d.id), C.todayISO());
  const debtCatId = () => (findCatByName('Trả nợ', 'expense') || fallbackCat('expense'))?.id;
  // Giao dịch "Trả nợ" tự gắn vào khoản nợ khi chỉ có đúng một khoản đang trả
  function autoDebt(tx) {
    if (tx.kind !== 'expense' || tx.debt_id || catName(tx.category_id) !== 'Trả nợ') return tx;
    const open = S.debts.filter((d) => !d.closed);
    return open.length === 1 ? { ...tx, debt_id: open[0].id } : tx;
  }
  const moneyField = (id, label, val, hint = '') => `<div class="field"><label for="${id}">${label}</label><input class="input" id="${id}" inputmode="decimal" value="${val ? plain(val) : ''}" autocomplete="off"><span class="hint" id="${id}H">${hint}</span></div>`;
  const bindMoneyHint = (id, root = document) => {
    const el = $(`#${id}`, root);
    el?.addEventListener('input', () => { const v = C.parseVND(el.value); $(`#${id}H`, root).textContent = v > 0 ? C.formatVND(v) : ''; });
  };

  function viewFinance() {
    const tabs = [['debts', 'Khoản nợ'], ['saving', 'Gửi tiết kiệm'], ['loan', 'Tính khoản vay'], ['compare', 'Trả sớm hay gửi?']];
    main.innerHTML = `
      ${S.finErr ? `<div class="card mb note-box">Chưa đọc được bảng khoản nợ trên Supabase (${esc(S.finErr)}). Chị chạy lại file <b>supabase/schema.sql</b> trong SQL Editor rồi tải lại trang.</div>` : ''}
      <div class="seg fin-tabs" id="finTabs">${tabs.map(([k, l]) => `<button data-t="${k}" class="${S.fin.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div id="finBody"></div>`;
    $$('#finTabs button').forEach((b) => b.addEventListener('click', () => { S.fin.tab = b.dataset.t; viewFinance(); }));
    ({ debts: finDebts, saving: finSaving, loan: finLoan, compare: finCompare })[S.fin.tab]();
  }

  // --- Khoản nợ ---
  function finDebts() {
    const box = $('#finBody');
    const list = [...S.debts].sort((a, b) => a.closed - b.closed);
    const total = list.filter((d) => !d.closed).reduce((s, d) => s + debtStatus(d).balance, 0);
    box.innerHTML = list.length ? `
      <div class="toolbar"><span class="muted">Tổng còn nợ <b style="color:var(--text)">${C.formatVND(total)}</b></span><button class="btn" id="dAdd">${ICON.plus}Thêm khoản nợ</button></div>
      ${list.map(debtCard).join('')}
      <div class="hint mt">Dư nợ là số ước tính: lãi mỗi lần trả = dư nợ × lãi suất × số ngày / 365. Khi có sao kê ngân hàng, bấm Sửa và nhập dư nợ thực tế để app tính lại từ đó.</div>`
      : `<div class="card empty stack" style="align-items:center">
          <div>Chưa có khoản nợ nào ${deco('୨ৎ')}</div>
          <div class="hint">Thêm khoản đang trả góp để theo dõi còn nợ bao nhiêu, khi nào xong.</div>
          <button class="btn" id="dAdd">${ICON.plus}Thêm khoản nợ</button>
        </div>`;
    $('#dAdd').addEventListener('click', () => editDebt({}));
    $$('[data-dedit]').forEach((b) => b.addEventListener('click', () => editDebt(S.debts.find((d) => d.id === b.dataset.dedit))));
    $$('[data-dpay]').forEach((b) => b.addEventListener('click', () => payDebt(S.debts.find((d) => d.id === b.dataset.dpay))));
  }

  function debtCard(d) {
    const st = debtStatus(d);
    const plan = st.plan;
    const done = d.closed || st.balance === 0;
    const finish = done ? 'Đã trả xong' : plan.never ? '<span class="up">Số góp chưa đủ trả lãi</span>'
      : `${C.monthLabel(C.shiftMonth(C.monthKey(C.todayISO()), plan.months))} <span class="hint">(còn ${monthsText(plan.months)})</span>`;
    return `<div class="card mt debt">
      <div class="debt-head">
        <div><div class="debt-name">${esc(d.name)} ${d.closed ? '<span class="tag ok">Đã tất toán</span>' : ''}</div>
          <div class="hint">${d.lender ? `${esc(d.lender)} · ` : ''}${fmtRate(d.annual_rate)}/năm · góp ${C.formatShort(d.monthly_payment)}/tháng, ngày ${d.pay_day}</div></div>
        <button class="icon-btn" data-dedit="${d.id}" title="Sửa">${ICON.edit}</button>
      </div>
      <div class="debt-main">
        <div><div class="label">Còn nợ</div><div class="value">${C.formatVND(st.balance)}</div></div>
        ${done ? '' : `<button class="btn" data-dpay="${d.id}">Ghi trả nợ</button>`}
      </div>
      <div class="bar"><i style="width:${(st.progress * 100).toFixed(1)}%"></i></div>
      <div class="row between hint mt-xs"><span>Đã trả ${(st.progress * 100).toFixed(0)}% của ${C.formatShort(d.original_amount)}</span><span>${deco('♡')}</span></div>
      <div class="debt-stats">
        <div><span>Dự kiến trả xong</span><b>${finish}</b></div>
        <div><span>Lãi còn phải trả</span><b>${done ? '0' : plan.never ? '—' : `~${C.formatShort(plan.totalInterest)}`}</b></div>
        <div><span>Lãi đã trả</span><b>${C.formatShort(st.paidInterest)}</b></div>
        <div><span>Lãi đang chạy tới hôm nay</span><b>${C.formatShort(st.accrued)}</b></div>
      </div>
      ${st.rows.length ? `<details class="mt"><summary>Lịch sử trả (${st.rows.length} lần)</summary>
        <div class="table-wrap"><table class="sched"><thead><tr><th>Ngày</th><th>Trả</th><th>Lãi</th><th>Gốc</th><th>Còn nợ</th></tr></thead>
        <tbody>${st.rows.slice().reverse().map((r) => `<tr><td>${fmtDate(r.date)}</td><td>${C.formatShort(r.amount)}</td><td>${C.formatShort(r.interest)}</td><td>${C.formatShort(r.principal)}</td><td>${C.formatShort(r.balance)}</td></tr>`).join('')}</tbody></table></div></details>` : ''}
    </div>`;
  }

  function editDebt(d) {
    const isNew = !d.id;
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<div class="card modal stack">
      <h3 class="card-title" style="margin:0">${isNew ? 'Thêm khoản nợ' : 'Sửa khoản nợ'}</h3>
      <div class="field"><label for="dName">Tên khoản nợ</label><input class="input" id="dName" value="${esc(d.name || '')}" placeholder="Ví dụ: Vay tiêu dùng"></div>
      <div class="field"><label for="dLender">Ngân hàng / công ty tài chính</label><input class="input" id="dLender" value="${esc(d.lender || '')}"></div>
      <div class="grid half" style="gap:10px">
        ${moneyField('dOrig', 'Số tiền vay ban đầu', d.original_amount)}
        ${moneyField('dBal', 'Dư nợ hiện tại', d.balance, 'Để trống = bằng số vay ban đầu')}
      </div>
      <div class="grid half" style="gap:10px">
        <div class="field"><label for="dDate">Dư nợ tính đến ngày</label><input class="input" type="date" id="dDate" value="${d.balance_date || C.todayISO()}"></div>
        <div class="field"><label for="dRate">Lãi suất (%/năm)</label><input class="input" id="dRate" inputmode="decimal" value="${d.annual_rate != null ? String(d.annual_rate).replace('.', ',') : ''}" placeholder="Ví dụ: 13,5"></div>
      </div>
      <div class="grid half" style="gap:10px">
        ${moneyField('dPay', 'Góp mỗi tháng', d.monthly_payment)}
        <div class="field"><label for="dDay">Ngày trả hằng tháng</label><input class="input" id="dDay" inputmode="numeric" value="${d.pay_day || 10}"></div>
      </div>
      <div class="field"><label for="dFee">Phí trả trước hạn (% số tiền trả trước, nếu có)</label><input class="input" id="dFee" inputmode="decimal" value="${d.prepay_fee ? String(d.prepay_fee).replace('.', ',') : ''}" placeholder="0"></div>
      ${isNew ? '' : `<label class="row" style="gap:8px"><input type="checkbox" id="dClosed" ${d.closed ? 'checked' : ''}> Đã tất toán</label>`}
      <div class="row between">${isNew ? '<span></span>' : '<button class="btn danger" id="dDel">Xóa</button>'}<div class="row"><button class="btn ghost" id="dX">Hủy</button><button class="btn" id="dSave">Lưu</button></div></div>
    </div>`;
    document.body.appendChild(bg);
    ['dOrig', 'dBal', 'dPay'].forEach((id) => bindMoneyHint(id, bg));
    const close = () => bg.remove();
    bg.addEventListener('click', (e) => { if (e.target === bg) close(); });
    $('#dX', bg).addEventListener('click', close);
    $('#dDel', bg)?.addEventListener('click', async () => {
      const n = debtPayments(d.id).length;
      if (!confirm(`Xóa khoản nợ "${d.name}"?${n ? ` ${n} lần trả nợ vẫn giữ trong Giao dịch.` : ''}`)) return;
      try {
        await S.store.deleteDebt(d.id);
        S.debts = S.debts.filter((x) => x.id !== d.id);
        S.txs.forEach((t) => { if (t.debt_id === d.id) t.debt_id = null; });
        close(); finDebts(); toast('Đã xóa khoản nợ');
      } catch (e) { toast(e.message, true); }
    });
    $('#dSave', bg).addEventListener('click', async () => {
      const name = $('#dName', bg).value.trim();
      const orig = C.parseVND($('#dOrig', bg).value);
      const balRaw = $('#dBal', bg).value.trim();
      const bal = balRaw ? C.parseVND(balRaw) : orig;
      const date = $('#dDate', bg).value;
      const rate = parseRate($('#dRate', bg).value || '0');
      const pay = $('#dPay', bg).value.trim() ? C.parseVND($('#dPay', bg).value) : 0;
      const day = Math.round(Number($('#dDay', bg).value));
      const fee = parseRate($('#dFee', bg).value || '0');
      if (!name) return toast('Chưa nhập tên khoản nợ', true);
      if (!(orig > 0)) return toast('Số tiền vay ban đầu chưa đúng', true);
      if (!(bal >= 0) || bal > orig * 3) return toast('Dư nợ hiện tại chưa đúng', true);
      if (!C.isValidISODate(date)) return toast('Ngày chưa đúng', true);
      if (!Number.isFinite(rate) || rate > 100) return toast('Lãi suất chưa đúng', true);
      if (!(pay >= 0)) return toast('Số góp mỗi tháng chưa đúng', true);
      if (!(day >= 1 && day <= 31)) return toast('Ngày trả phải từ 1 đến 31', true);
      if (!Number.isFinite(fee) || fee > 20) return toast('Phí trả trước chưa đúng', true);
      try {
        const row = await S.store.saveDebt({ ...d, name, lender: $('#dLender', bg).value.trim(), original_amount: orig, balance: bal, balance_date: date, annual_rate: rate, monthly_payment: pay, pay_day: day, prepay_fee: fee, note: d.note || '', closed: $('#dClosed', bg)?.checked || false });
        const i = S.debts.findIndex((x) => x.id === row.id);
        if (i >= 0) S.debts[i] = row; else S.debts.push(row);
        close(); S.fin.tab = 'debts'; viewFinance();
        toast(isNew ? 'Đã thêm khoản nợ ୨ৎ' : 'Đã lưu khoản nợ');
      } catch (e) { toast(e.message, true); }
    });
  }

  function payDebt(d) {
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<div class="card modal stack">
      <h3 class="card-title" style="margin:0">Ghi trả nợ · ${esc(d.name)}</h3>
      ${moneyField('pAmt', 'Số tiền trả', d.monthly_payment, d.monthly_payment ? C.formatVND(d.monthly_payment) : '')}
      <div class="grid half" style="gap:10px">
        <div class="field"><label for="pDate">Ngày</label><input class="input" type="date" id="pDate" value="${C.todayISO()}"></div>
        <div class="field"><label for="pNote">Ghi chú</label><input class="input" id="pNote" value="Trả nợ ${esc(d.name)}"></div>
      </div>
      <div class="split" id="pSplit"></div>
      <div class="hint">Ghi thành một khoản chi "Trả nợ" trong Giao dịch.</div>
      <div class="row end"><button class="btn ghost" id="pX">Hủy</button><button class="btn" id="pSave">Lưu</button></div>
    </div>`;
    document.body.appendChild(bg);
    const close = () => bg.remove();
    bg.addEventListener('click', (e) => { if (e.target === bg) close(); });
    $('#pX', bg).addEventListener('click', close);
    const preview = () => {
      const amount = C.parseVND($('#pAmt', bg).value);
      const date = $('#pDate', bg).value;
      $('#pAmtH', bg).textContent = amount > 0 ? C.formatVND(amount) : '';
      if (!(amount > 0) || !C.isValidISODate(date)) { $('#pSplit', bg).innerHTML = ''; return; }
      const st = F.debtStatus(d, [...debtPayments(d.id), { id: '_', date, amount, created_at: '9' }], date);
      const r = st.rows.find((x) => x.id === '_');
      $('#pSplit', bg).innerHTML = r ? `<div><span>Lãi</span><b>~${C.formatVND(r.interest)}</b></div><div><span>Gốc</span><b>~${C.formatVND(r.principal)}</b></div><div><span>Còn nợ sau đó</span><b>~${C.formatVND(r.balance)}</b></div>`
        : '<div class="hint">Ngày này trước ngày chốt dư nợ nên không trừ vào dư nợ.</div>';
    };
    $('#pAmt', bg).addEventListener('input', preview);
    $('#pDate', bg).addEventListener('change', preview);
    preview();
    $('#pSave', bg).addEventListener('click', async () => {
      const amount = C.parseVND($('#pAmt', bg).value);
      const date = $('#pDate', bg).value;
      if (!(amount > 0)) return toast('Số tiền chưa đúng', true);
      if (!C.isValidISODate(date)) return toast('Ngày chưa đúng', true);
      try {
        const [row] = await S.store.addTransactions([{ date, amount, kind: 'expense', category_id: debtCatId(), note: $('#pNote', bg).value.trim(), source: 'manual', debt_id: d.id }]);
        S.txs.push(row);
        close(); finDebts();
        toast(`Đã ghi trả nợ ${C.formatVND(amount)} ♡`);
      } catch (e) { toast(e.message, true); }
    });
  }

  // --- Gửi tiết kiệm ---
  function finSaving() {
    const box = $('#finBody');
    const R = rates();
    const s = S.fin.sav;
    if (!R.terms.some((t) => t.months === s.months)) s.months = R.terms.find((t) => t.months === 12)?.months || R.terms[0]?.months || 12;
    const rate = s.rate ?? rateFor(s.months);
    const res = F.deposit({ amount: s.amount, annualPct: rate, months: s.months, payout: s.payout, periods: s.periods });
    const held = Math.max(1, Math.floor(s.months / 2));
    const early = F.earlyWithdraw({ amount: s.amount, nonTermPct: R.nonTerm, monthsHeld: held });
    const cmp = F.compareTerms(s.amount, R.terms, 12);
    const best = cmp.reduce((b, t) => (t.interest > (b?.interest ?? -1) ? t : b), null);
    box.innerHTML = `<div class="grid half">
      <div class="card stack">
        <h3 class="card-title" style="margin:0">Tính tiền lãi</h3>
        ${moneyField('sAmt', 'Số tiền gửi', s.amount, C.formatVND(s.amount))}
        <div class="grid half" style="gap:10px">
          <div class="field"><label for="sTerm">Kỳ hạn</label><select class="input" id="sTerm">${R.terms.map((t) => `<option value="${t.months}" ${t.months === s.months ? 'selected' : ''}>${t.months} tháng</option>`).join('')}</select></div>
          <div class="field"><label for="sRate">Lãi suất (%/năm)</label><input class="input" id="sRate" inputmode="decimal" value="${String(rate).replace('.', ',')}"></div>
        </div>
        <div class="grid half" style="gap:10px">
          <div class="field"><label for="sPay">Lĩnh lãi</label><select class="input" id="sPay"><option value="end" ${s.payout === 'end' ? 'selected' : ''}>Cuối kỳ</option><option value="monthly" ${s.payout === 'monthly' ? 'selected' : ''}>Hàng tháng</option></select></div>
          <div class="field"><label for="sPer">Gửi liên tiếp</label><select class="input" id="sPer">${[1, 2, 3, 4, 5].map((n) => `<option value="${n}" ${n === s.periods ? 'selected' : ''}>${n === 1 ? '1 kỳ' : `${n} kỳ (tái tục)`}</option>`).join('')}</select></div>
        </div>
        <div class="result">
          <div><span>Tiền lãi</span><b>${C.formatVND(res.interest)}</b></div>
          <div><span>Nhận về</span><b>${C.formatVND(res.final)}</b></div>
          <div><span>${s.payout === 'monthly' ? 'Lãi mỗi tháng' : 'Bình quân mỗi tháng'}</span><b>${C.formatVND(res.monthlyPayout)}</b></div>
        </div>
        <div class="hint">${s.payout === 'end' && s.periods > 1 ? 'Tái tục: lãi kỳ trước được nhập vào gốc kỳ sau. ' : ''}${s.payout === 'monthly' ? 'Lĩnh lãi hàng tháng thường có lãi suất thấp hơn lĩnh cuối kỳ một chút, chị sửa ô lãi suất theo ngân hàng. ' : ''}Nếu rút trước hạn sau ${held} tháng chỉ được khoảng <b>${C.formatVND(early)}</b> tiền lãi (lãi không kỳ hạn ${fmtRate(R.nonTerm)}).</div>
      </div>
      <div class="card">
        <h3 class="card-title">So sánh trong 12 tháng<small>cùng số tiền, tái tục gốc + lãi</small></h3>
        <div class="table-wrap"><table class="sched"><thead><tr><th>Kỳ hạn</th><th>Lãi suất</th><th style="text-align:right">Tiền lãi 12 tháng</th></tr></thead>
        <tbody>${cmp.map((t) => `<tr class="${t === best ? 'best' : ''}"><td>${t.months} tháng${t === best ? ` ${deco('♡')}` : ''}</td><td>${fmtRate(t.rate)}</td><td style="text-align:right"><b>${C.formatVND(t.interest)}</b></td></tr>`).join('')}</tbody></table></div>
        <div class="hint mt">Kỳ ngắn linh hoạt hơn nếu cần rút; kỳ dài thường lãi cao hơn.</div>
      </div>
    </div>
    <div class="card mt">
      <h3 class="card-title"><span>Bảng lãi suất</span><small>${S.settings.rates ? 'Lãi suất chị đã nhập' : `Mẫu tham khảo mặt bằng tháng ${R.asOf.slice(5)}/${R.asOf.slice(0, 4)}, chị sửa theo ngân hàng mình gửi`}</small></h3>
      <div class="rate-grid">
        <div class="field"><label for="rtNon">Không kỳ hạn</label><input class="input" id="rtNon" inputmode="decimal" value="${String(R.nonTerm).replace('.', ',')}"></div>
        ${R.terms.map((t) => `<div class="field"><label for="rt${t.months}">${t.months} tháng</label><input class="input" id="rt${t.months}" data-rt="${t.months}" inputmode="decimal" value="${String(t.rate).replace('.', ',')}"></div>`).join('')}
      </div>
      <div class="row end mt">${S.settings.rates ? '<button class="btn ghost small" id="rtReset">Dùng lại bảng mẫu</button>' : ''}<button class="btn small" id="rtSave">Lưu bảng lãi suất</button></div>
    </div>`;
    bindMoneyHint('sAmt');
    $('#sAmt').addEventListener('change', (e) => { const v = C.parseVND(e.target.value); if (v > 0) { s.amount = v; finSaving(); } else toast('Số tiền chưa đúng', true); });
    $('#sTerm').addEventListener('change', (e) => { s.months = Number(e.target.value); s.rate = null; finSaving(); });
    $('#sRate').addEventListener('change', (e) => { const r = parseRate(e.target.value); if (Number.isFinite(r) && r <= 100) { s.rate = r; finSaving(); } else toast('Lãi suất chưa đúng', true); });
    $('#sPay').addEventListener('change', (e) => { s.payout = e.target.value; finSaving(); });
    $('#sPer').addEventListener('change', (e) => { s.periods = Number(e.target.value); finSaving(); });
    $('#rtSave').addEventListener('click', async () => {
      const nonTerm = parseRate($('#rtNon').value);
      const terms = $$('[data-rt]').map((el) => ({ months: Number(el.dataset.rt), rate: parseRate(el.value) }));
      if (!Number.isFinite(nonTerm) || terms.some((t) => !Number.isFinite(t.rate) || t.rate > 100)) return toast('Có ô lãi suất chưa đúng', true);
      await saveSettings({ rates: { asOf: C.todayISO().slice(0, 7), nonTerm, terms } });
      s.rate = null; finSaving(); toast('Đã lưu bảng lãi suất ♡');
    });
    $('#rtReset')?.addEventListener('click', async () => {
      const { rates: _drop, ...rest } = S.settings;
      await saveSettings(rest, true);
      s.rate = null; finSaving(); toast('Đã dùng lại bảng mẫu');
    });
  }

  async function saveSettings(patch, replace = false) {
    const next = replace ? patch : { ...S.settings, ...patch };
    try { S.settings = await S.store.saveSettings(next); } catch (e) { toast(e.message, true); }
  }

  // --- Tính khoản vay ---
  function finLoan() {
    const box = $('#finBody');
    const l = S.fin.loan;
    const plans = Object.keys(F.METHODS).map((m) => ({ m, ...F.schedule({ principal: l.principal, annualPct: l.rate, months: l.months, method: m }) }));
    const cheapest = plans.reduce((b, p) => (p.totalInterest < b.totalInterest ? p : b));
    const sel = plans.find((p) => p.m === l.method);
    const rows = l.showAll ? sel.rows : sel.rows.slice(0, 12);
    const cell = (fn) => plans.map((p) => `<td class="${p === cheapest ? 'best' : ''}">${fn(p)}</td>`).join('');
    box.innerHTML = `<div class="grid two">
      <div class="card stack">
        <h3 class="card-title" style="margin:0">Khoản vay</h3>
        ${moneyField('lAmt', 'Số tiền vay', l.principal, C.formatVND(l.principal))}
        <div class="grid half" style="gap:10px">
          <div class="field"><label for="lMon">Thời hạn (tháng)</label><input class="input" id="lMon" inputmode="numeric" value="${l.months}"></div>
          <div class="field"><label for="lRate">Lãi suất (%/năm)</label><input class="input" id="lRate" inputmode="decimal" value="${String(l.rate).replace('.', ',')}"></div>
        </div>
        <div class="hint">Cùng một lãi suất, mỗi cách tính cho số tiền phải trả khác nhau. Hỏi ngân hàng đang tính theo cách nào trước khi ký.</div>
      </div>
      <div class="card">
        <h3 class="card-title">So sánh 3 cách tính</h3>
        <div class="table-wrap"><table class="sched cmp3"><thead><tr><th></th>${plans.map((p) => `<th>${F.METHODS[p.m]}</th>`).join('')}</tr></thead>
        <tbody>
          <tr><td>Tháng đầu trả</td>${cell((p) => C.formatShort(p.firstPayment))}</tr>
          <tr><td>Tháng cuối trả</td>${cell((p) => C.formatShort(p.lastPayment))}</tr>
          <tr><td>Tổng tiền lãi</td>${cell((p) => `<b>${C.formatShort(p.totalInterest)}</b>`)}</tr>
          <tr><td>Lãi suất thực</td>${cell((p) => `${fmtRate(p.effectiveRate)}/năm`)}</tr>
        </tbody></table></div>
        <div class="hint mt">"Lãi trên dư nợ ban đầu" nhìn lãi suất ghi trên giấy thấp nhưng lãi suất thực cao gần gấp đôi, vì tiền lãi vẫn tính trên số đã trả bớt.</div>
      </div>
    </div>
    <div class="card mt">
      <h3 class="card-title"><span>Lịch trả từng tháng</span>
        <span class="seg" id="lMeth">${plans.map((p) => `<button data-m="${p.m}" class="${p.m === l.method ? 'on' : ''}">${p.m === 'annuity' ? 'Góp đều' : p.m === 'declining' ? 'Gốc đều' : 'Lãi phẳng'}</button>`).join('')}</span></h3>
      <div class="table-wrap"><table class="sched"><thead><tr><th>Tháng</th><th>Trả</th><th>Gốc</th><th>Lãi</th><th>Còn nợ</th></tr></thead>
      <tbody>${rows.map((r) => `<tr><td>${r.month}</td><td><b>${C.formatShort(r.payment)}</b></td><td>${C.formatShort(r.principal)}</td><td>${C.formatShort(r.interest)}</td><td>${C.formatShort(r.balance)}</td></tr>`).join('')}</tbody></table></div>
      ${sel.rows.length > 12 ? `<div class="row end mt"><button class="btn ghost small" id="lAll">${l.showAll ? 'Thu gọn' : `Xem đủ ${sel.rows.length} tháng`}</button></div>` : ''}
    </div>`;
    bindMoneyHint('lAmt');
    $('#lAmt').addEventListener('change', (e) => { const v = C.parseVND(e.target.value); if (v > 0) { l.principal = v; finLoan(); } else toast('Số tiền chưa đúng', true); });
    $('#lMon').addEventListener('change', (e) => { const n = Math.round(Number(e.target.value)); if (n >= 1 && n <= 480) { l.months = n; finLoan(); } else toast('Thời hạn từ 1 đến 480 tháng', true); });
    $('#lRate').addEventListener('change', (e) => { const r = parseRate(e.target.value); if (Number.isFinite(r) && r <= 100) { l.rate = r; finLoan(); } else toast('Lãi suất chưa đúng', true); });
    $$('#lMeth button').forEach((b) => b.addEventListener('click', () => { l.method = b.dataset.m; finLoan(); }));
    $('#lAll')?.addEventListener('click', () => { l.showAll = !l.showAll; finLoan(); });
  }

  // --- Trả nợ sớm hay gửi tiết kiệm ---
  function finCompare() {
    const box = $('#finBody');
    const c = S.fin.cmp;
    const open = S.debts.filter((d) => !d.closed);
    if (c.debtId === undefined) c.debtId = open[0]?.id || '';
    if (c.debtId && !open.some((d) => d.id === c.debtId)) c.debtId = open[0]?.id || '';
    const key = C.monthKey(C.todayISO());
    const avgExp = F.avgMonthly(S.txs, key, 'expense') || C.summarize(C.inMonth(S.txs, key)).expense;
    const avgInc = F.avgMonthly(S.txs, key, 'income');
    if (c.extra == null) c.extra = Math.max(0, Math.round((avgInc - avgExp) / 100000) * 100000) || 2000000;
    const debt = open.find((d) => d.id === c.debtId);
    const m = c.manual;
    const inp = debt
      ? { balance: debtStatus(debt).balance, annualPct: debt.annual_rate, payment: debt.monthly_payment, prepayFeePct: debt.prepay_fee }
      : { balance: m.balance, annualPct: m.rate, payment: m.payment, prepayFeePct: m.fee };
    const savPct = rateFor(c.savMonths);
    const emFrom = emergencyFromAssets();
    const emCur = emergencyNow();
    const em = F.emergency({ avgExpense: avgExp, months: 3, current: emCur, monthlySurplus: c.extra });
    const results = [6, 12, 24].map((h) => ({ h, ...F.prepayVsSave({ ...inp, extra: c.extra, savingsPct: savPct, horizon: h }) }));
    const r12 = results[1];
    const ready = inp.balance > 0 && c.extra > 0;
    const verdict = !ready ? '' : r12.better === 'prepay'
      ? `<div class="verdict good"><b>Trả nợ sớm lợi hơn</b><span>Lãi vay ${fmtRate(inp.annualPct)}/năm cao hơn lãi gửi ${fmtRate(savPct)}/năm${inp.prepayFeePct ? ` (đã trừ phí trả trước ${fmtRate(inp.prepayFeePct)})` : ''}. Sau 12 tháng chị có lợi hơn khoảng <b>${C.formatVND(r12.diff)}</b>.</span></div>`
      : `<div class="verdict"><b>Gửi tiết kiệm lợi hơn</b><span>${inp.prepayFeePct && inp.annualPct > savPct ? `Phí trả trước ${fmtRate(inp.prepayFeePct)} ăn hết phần lãi tiết kiệm được khi trả sớm. ` : `Lãi gửi ${fmtRate(savPct)}/năm cao hơn lãi vay ${fmtRate(inp.annualPct)}/năm. `}Sau 12 tháng gửi tiết kiệm có lợi hơn khoảng <b>${C.formatVND(-r12.diff)}</b>; cứ góp nợ đúng lịch.</span></div>`;
    box.innerHTML = `<div class="grid half">
      <div class="card stack">
        <h3 class="card-title" style="margin:0">Thông tin</h3>
        <div class="field"><label for="cDebt">Khoản nợ</label><select class="input" id="cDebt">${open.map((d) => `<option value="${d.id}" ${d.id === c.debtId ? 'selected' : ''}>${esc(d.name)} · còn ${C.formatShort(debtStatus(d).balance)}</option>`).join('')}<option value="" ${!c.debtId ? 'selected' : ''}>Nhập tay</option></select></div>
        ${debt ? `<div class="hint">Lãi ${fmtRate(debt.annual_rate)}/năm · góp ${C.formatShort(debt.monthly_payment)}/tháng${debt.prepay_fee ? ` · phí trả trước ${fmtRate(debt.prepay_fee)}` : ''}</div>` : `
        <div class="grid half" style="gap:10px">
          ${moneyField('cBal', 'Dư nợ', m.balance)}
          <div class="field"><label for="cRate">Lãi vay (%/năm)</label><input class="input" id="cRate" inputmode="decimal" value="${String(m.rate).replace('.', ',')}"></div>
          ${moneyField('cPay', 'Góp mỗi tháng', m.payment)}
          <div class="field"><label for="cFee">Phí trả trước (%)</label><input class="input" id="cFee" inputmode="decimal" value="${String(m.fee).replace('.', ',')}"></div>
        </div>`}
        ${moneyField('cExtra', 'Tiền dư mỗi tháng', c.extra, `${C.formatVND(c.extra)}${avgInc ? ` · trung bình 3 tháng qua dư ${C.formatShort(avgInc - avgExp)}` : ''}`)}
        <div class="field"><label for="cSav">Nếu gửi tiết kiệm, kỳ hạn</label><select class="input" id="cSav">${rates().terms.map((t) => `<option value="${t.months}" ${t.months === c.savMonths ? 'selected' : ''}>${t.months} tháng · ${fmtRate(t.rate)}/năm</option>`).join('')}</select></div>
      </div>
      <div class="card stack">
        <h3 class="card-title" style="margin:0"><span>Bước 1 · Quỹ dự phòng</span>${em.gap ? '<span class="tag warn">Chưa đủ</span>' : '<span class="tag ok">Đã đủ ♡</span>'}</h3>
        <div class="muted">Nên giữ sẵn 3 tháng chi tiêu cho việc bất ngờ, gửi không kỳ hạn hoặc kỳ ngắn để rút được ngay.</div>
        <div class="result">
          <div><span>Chi tiêu trung bình</span><b>${C.formatShort(avgExp)}/tháng</b></div>
          <div><span>Cần có</span><b>${C.formatVND(em.target)}</b></div>
        </div>
        ${emFrom !== null ? `<div class="result"><div><span>Dự phòng đang có</span><b>${C.formatVND(emCur)}</b></div></div><div class="hint">Tính từ các tài khoản đánh dấu quỹ dự phòng ở trang Tài sản.</div>` : moneyField('cEm', 'Dự phòng đang có', emCur, C.formatVND(emCur))}
        <div class="${em.gap ? 'note-box' : 'hint'}">${em.gap ? `Còn thiếu <b>${C.formatVND(em.gap)}</b>. Nên dồn tiền dư vào quỹ này trước${em.monthsToFill ? `, khoảng ${monthsText(em.monthsToFill)}` : ''}, rồi mới trả nợ sớm hay gửi kỳ dài.` : 'Quỹ dự phòng đã đủ, tiền dư có thể dùng cho bước 2.'}</div>
      </div>
    </div>
    <div class="card mt">
      <h3 class="card-title"><span>Bước 2 · Tiền dư nên đi đâu</span>${em.gap ? '<small>áp dụng sau khi quỹ dự phòng đủ</small>' : ''}</h3>
      ${!ready ? '<div class="empty">Nhập dư nợ và tiền dư mỗi tháng để so sánh.</div>' : `
      ${verdict}
      <div class="table-wrap mt"><table class="sched"><thead><tr><th>Sau</th><th>Trả nợ sớm</th><th>Gửi tiết kiệm</th><th style="text-align:right">Chênh lệch</th></tr></thead>
      <tbody>${results.map((r) => `<tr><td>${monthsText(r.h)}</td>
        <td>${C.formatShort(r.prepay.net)}<div class="hint">nợ ${C.formatShort(r.prepay.debt)} · có ${C.formatShort(r.prepay.savings)}</div></td>
        <td>${C.formatShort(r.save.net)}<div class="hint">nợ ${C.formatShort(r.save.debt)} · có ${C.formatShort(r.save.savings)}</div></td>
        <td style="text-align:right"><b class="${r.diff >= 0 ? 'down' : 'up'}">${r.diff >= 0 ? 'Trả sớm +' : 'Gửi +'}${C.formatShort(Math.abs(r.diff))}</b></td></tr>`).join('')}</tbody></table></div>
      <div class="hint mt">Số trong bảng là "tài sản ròng" = tiền tiết kiệm có được − dư nợ còn lại. Cả hai cách đều chi cùng một số tiền mỗi tháng (góp ${C.formatShort(inp.payment)} + dư ${C.formatShort(c.extra)}); trả xong nợ thì toàn bộ chuyển sang gửi tiết kiệm.</div>
      ${r12.monthsEarlier ? `<div class="note-box mt">Nếu trả thêm ${C.formatShort(c.extra)}/tháng: trả xong sớm hơn <b>${monthsText(r12.monthsEarlier)}</b> (còn ${monthsText(r12.fast.months)} thay vì ${monthsText(r12.base.months)}), bớt tổng tiền lãi khoảng <b>${C.formatVND(r12.lifetimeSaved)}</b>.</div>` : ''}
      ${r12.base.never ? '<div class="note-box mt">Số góp hiện tại chưa đủ trả tiền lãi mỗi tháng, nợ sẽ không giảm. Nên tăng số góp.</div>' : ''}`}
    </div>`;
    $('#cDebt').addEventListener('change', (e) => { c.debtId = e.target.value; finCompare(); });
    const onMoney = (id, set) => { bindMoneyHint(id); $(`#${id}`)?.addEventListener('change', (e) => { const v = e.target.value.trim() ? C.parseVND(e.target.value) : 0; if (v >= 0) { set(v); finCompare(); } else toast('Số tiền chưa đúng', true); }); };
    onMoney('cExtra', (v) => { c.extra = v; });
    onMoney('cBal', (v) => { m.balance = v; });
    onMoney('cPay', (v) => { m.payment = v; });
    onMoney('cEm', (v) => { saveSettings({ emergencyCurrent: v }).then(finCompare); });
    [['cRate', 'rate'], ['cFee', 'fee']].forEach(([id, k]) => $(`#${id}`)?.addEventListener('change', (e) => { const r = parseRate(e.target.value || '0'); if (Number.isFinite(r) && r <= 100) { m[k] = r; finCompare(); } else toast('Lãi suất chưa đúng', true); }));
    $('#cSav').addEventListener('change', (e) => { c.savMonths = Number(e.target.value); finCompare(); });
  }

  // ---------- CHỨNG KHOÁN (Vòng 3) ----------
  const K = window.VyStock;
  const stkFees = () => ({ ...K.DEFAULT_FEES, ...(S.settings.stockFees || {}) });
  const stkPrices = () => S.settings.prices || {};
  const pfNow = () => K.portfolio(S.trades, stkPrices(), stkFees());
  const fmtPrice = (n) => (n ? plain(n) : '—');
  const gl = (n) => (n > 0 ? 'gain' : n < 0 ? 'loss' : '');
  const signed = (n) => `${n > 0 ? '+' : n < 0 ? '−' : ''}${C.formatShort(Math.abs(n))}`;
  const pctTxt = (x) => `${x > 0 ? '+' : x < 0 ? '−' : ''}${Math.abs(x * 100).toFixed(1).replace('.', ',')}%`;
  const symColor = (sym, list) => PALETTE[Math.max(0, list.indexOf(sym)) % PALETTE.length];

  // --- ghi lãi/lỗ bán và cổ tức vào sổ thu chi ---
  async function ensureCat(name, kind) {
    const c = S.cats.find((x) => x.kind === kind && C.normalize(x.name) === C.normalize(name));
    if (c) return c;
    const row = await S.store.saveCategory({ name, kind, icon: '', budget: 0, sort: S.cats.length });
    const cat = { ...row, budget: Number(row.budget) || 0 };
    S.cats.push(cat);
    return cat;
  }
  function wantedTx(t, pf) {
    if (t.side === 'sell') {
      const pnl = pf.realizedByTrade[t.id];
      if (!pnl) return null;
      return { date: t.date, amount: Math.abs(pnl), kind: pnl > 0 ? 'income' : 'expense', cat: pnl > 0 ? 'Chứng khoán' : 'Lỗ chứng khoán', note: `${pnl > 0 ? 'Lãi' : 'Lỗ'} bán ${t.quantity} ${t.symbol}` };
    }
    if (t.side === 'dividend_cash' && t.amount > 0) return { date: t.date, amount: t.amount, kind: 'income', cat: 'Cổ tức', note: `Cổ tức ${t.symbol}` };
    return null;
  }
  async function syncStockLedger() {
    const pf = K.portfolio(S.trades, {}, stkFees());
    for (const t of S.trades) {
      const w = wantedTx(t, pf);
      const tx = t.tx_id ? S.txs.find((x) => x.id === t.tx_id) : null;
      if (t.tx_id && !tx) continue; // chị đã xóa khoản này trong sổ thu chi → không ghi lại
      if (!w) {
        if (tx) {
          await S.store.deleteTransaction(tx.id);
          S.txs = S.txs.filter((x) => x !== tx);
          Object.assign(t, await S.store.updateTrade(t.id, { tx_id: null }));
        }
        continue;
      }
      const cat = await ensureCat(w.cat, w.kind);
      const patch = { date: w.date, amount: w.amount, kind: w.kind, category_id: cat.id, source: 'manual' };
      if (!tx) {
        const [row] = await S.store.addTransactions([{ ...patch, note: w.note }]);
        S.txs.push(row);
        Object.assign(t, await S.store.updateTrade(t.id, { tx_id: row.id }));
      } else if (tx.amount !== patch.amount || tx.kind !== patch.kind || tx.date !== patch.date || tx.category_id !== patch.category_id) {
        Object.assign(tx, await S.store.updateTransaction(tx.id, { ...patch, note: tx.note || w.note }));
      }
    }
  }
  async function saveTrades(rows, prices = {}) {
    const saved = rows.length ? await S.store.addTrades(rows) : [];
    S.trades.push(...saved);
    if (Object.keys(prices).length) await saveSettings({ prices: { ...stkPrices(), ...prices } });
    await syncStockLedger();
    return saved;
  }

  function viewStocks() {
    const tabs = [['port', 'Danh mục'], ['trades', 'Lệnh & nhập'], ['pnl', 'Lãi/lỗ đã chốt']];
    main.innerHTML = `
      ${S.stkErr ? `<div class="card mb note-box">Chưa đọc được bảng lệnh chứng khoán trên Supabase (${esc(S.stkErr)}). Chị chạy lại file <b>supabase/schema.sql</b> trong SQL Editor rồi tải lại trang.</div>` : ''}
      <div class="seg fin-tabs" id="stkTabs">${tabs.map(([k, l]) => `<button data-t="${k}" class="${S.stk.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div id="stkBody"></div>`;
    $$('#stkTabs button').forEach((b) => b.addEventListener('click', () => { S.stk.tab = b.dataset.t; viewStocks(); }));
    destroyCharts();
    ({ port: stkPortfolio, trades: stkTrades, pnl: stkPnl })[S.stk.tab]();
  }

  // --- Danh mục ---
  function stkPortfolio() {
    const box = $('#stkBody');
    if (!S.trades.length) {
      box.innerHTML = `<div class="card empty stack" style="align-items:center">
        <div>Chưa có cổ phiếu nào ${deco('୨ৎ')}</div>
        <div class="hint">Bắt đầu bằng cách nhập các mã đang giữ: số lượng và giá vốn trong app chứng khoán.</div>
        <div class="row" style="justify-content:center"><button class="btn" id="kOpen">${ICON.plus}Nhập danh mục đang giữ</button>${AI ? `<button class="btn ghost" id="kImg">${ICON.image}Đọc ảnh danh mục</button>` : ''}</div>
      </div>`;
      $('#kOpen').addEventListener('click', openingModal);
      $('#kImg')?.addEventListener('click', () => { S.stk.tab = 'trades'; viewStocks(); });
      return;
    }
    const pf = pfNow();
    const T = pf.totals;
    const year = C.todayISO().slice(0, 4);
    const ytd = K.bySymbol(pf.events, year).reduce((s, r) => ({ total: s.total + r.total, div: s.div + r.dividends }), { total: 0, div: 0 });
    const syms = pf.holdings.map((h) => h.symbol);
    const sellCost = pf.holdings.reduce((s, h) => s + h.sellCost, 0);
    box.innerHTML = `
      <div class="grid kpi">
        <div class="card kpi-card"><div class="label">Giá trị thị trường</div><div class="value">${C.formatVND(T.marketValue)}</div><div class="delta">${pf.holdings.length} mã đang giữ</div></div>
        <div class="card kpi-card"><div class="label">Vốn đang đầu tư</div><div class="value">${C.formatVND(T.cost)}</div><div class="delta">Gồm phí mua</div></div>
        <div class="card kpi-card primary"><div class="label">Lãi/lỗ tạm tính ${deco('𑣲⋆')}</div><div class="value">${T.unrealized === null ? '—' : `${T.unrealized > 0 ? '+' : ''}${C.formatVND(T.unrealized)}`}</div><div class="delta">${T.unrealized !== null && T.cost ? pctTxt(T.unrealized / T.cost) : 'Chưa có giá hiện tại'}</div></div>
        <div class="card kpi-card"><div class="label">Đã chốt năm ${year}</div><div class="value ${gl(ytd.total)}">${ytd.total ? `${ytd.total > 0 ? '+' : ''}${C.formatVND(ytd.total)}` : '0 ₫'}</div><div class="delta">${ytd.div ? `Gồm cổ tức ${C.formatShort(ytd.div)}` : 'Lãi/lỗ bán + cổ tức'}</div></div>
      </div>
      ${T.missingPrices.length ? `<div class="note-box mt">Chưa có giá hiện tại của <b>${T.missingPrices.join(', ')}</b> nên tạm tính theo giá vốn. Bấm <b>Cập nhật giá</b> hoặc đọc ảnh bảng giá.</div>` : ''}
      <div class="grid two mt">
        <div class="card">
          <h3 class="card-title hold-title"><span>Đang nắm giữ</span><span class="row" style="gap:6px;flex-wrap:nowrap"><button class="btn ghost small" id="kOpen">${ICON.plus}Số dư đầu</button><button class="btn small" id="kPrice">Cập nhật giá</button></span></h3>
          ${pf.holdings.length ? `<div class="table-wrap"><table class="sched hold">
            <thead><tr><th>Mã</th><th>KL</th><th>Giá vốn</th><th>Giá hiện tại</th><th class="col-val">Giá trị</th><th>Lãi/lỗ</th></tr></thead>
            <tbody>${pf.holdings.map((h) => `<tr>
              <td><span class="row" style="gap:6px;flex-wrap:nowrap"><i class="dot" style="background:${symColor(h.symbol, syms)}"></i><b>${esc(h.symbol)}</b></span></td>
              <td>${h.qty.toLocaleString('vi-VN')}</td>
              <td>${fmtPrice(h.avgPrice)}</td>
              <td>${h.marketPrice ? `${fmtPrice(h.marketPrice)}<div class="hint">${fmtDate(h.priceDate).slice(0, 5)}</div>` : '<span class="hint">chưa có</span>'}</td>
              <td class="col-val">${C.formatShort(h.marketValue)}<div class="hint">${(h.weight * 100).toFixed(0)}%</div></td>
              <td>${h.unrealized === null ? '—' : `<b class="${gl(h.unrealized)}">${signed(h.unrealized)}</b><div class="${gl(h.unrealized)} small">${pctTxt(h.unrealizedPct)}</div>`}</td>
            </tr>`).join('')}</tbody></table></div>` : '<div class="empty">Đã bán hết, không còn mã nào đang giữ.</div>'}
          <div class="hint mt">Lãi/lỗ tạm tính chưa trừ phí và thuế khi bán${sellCost ? ` (khoảng ${C.formatShort(sellCost)} nếu bán hết)` : ''}.</div>
        </div>
        <div class="card"><h3 class="card-title">Tỷ trọng</h3>${pf.holdings.length ? '<div class="chart-box"><canvas id="chAlloc"></canvas></div>' : '<div class="empty">—</div>'}</div>
      </div>
      <div class="footer-deco" aria-hidden="true">⋆ ♡ ୨ৎ ♡ ⋆</div>`;
    $('#kOpen').addEventListener('click', openingModal);
    $('#kPrice').addEventListener('click', priceModal);
    if (pf.holdings.length) {
      S.charts.alloc = new Chart($('#chAlloc'), {
        type: 'doughnut',
        data: { labels: syms, datasets: [{ data: pf.holdings.map((h) => h.marketValue), backgroundColor: syms.map((s) => symColor(s, syms)), borderColor: '#fff', borderWidth: 2 }] },
        options: baseOpts({
          cutout: '68%',
          plugins: {
            legend: { position: 'right', labels: { font: chartFont, color: TEXT, usePointStyle: true, pointStyle: 'circle', boxWidth: 6, boxHeight: 6, padding: 12 } },
            tooltip: { backgroundColor: TEXT, padding: 10, callbacks: { label: (ctx) => { const tot = ctx.dataset.data.reduce((s, v) => s + v, 0); return ` ${C.formatVND(ctx.parsed)} (${((ctx.parsed / tot) * 100).toFixed(0)}%)`; } } },
          },
        }),
      });
    }
  }

  function modal(html) {
    const bg = document.createElement('div');
    bg.className = 'modal-bg';
    bg.innerHTML = `<div class="card modal stack">${html}</div>`;
    document.body.appendChild(bg);
    const close = () => bg.remove();
    bg.addEventListener('click', (e) => { if (e.target === bg) close(); });
    return { bg, close };
  }

  function priceModal() {
    const pf = pfNow();
    if (!pf.holdings.length) return toast('Chưa có mã nào đang giữ', true);
    const { bg, close } = modal(`
      <h3 class="card-title" style="margin:0">Cập nhật giá hiện tại</h3>
      <div class="hint">Gõ theo nghìn đồng như trên app chứng khoán (128,5) hoặc đủ số (128.500) đều được.</div>
      ${pf.holdings.map((h) => `<div class="price-row"><div><b>${esc(h.symbol)}</b><div class="hint">Giá vốn ${fmtPrice(h.avgPrice)}</div></div>
        <input class="input" data-pr="${h.symbol}" inputmode="decimal" value="${h.marketPrice ? plain(h.marketPrice) : ''}" placeholder="Giá"></div>`).join('')}
      <div class="row end"><button class="btn ghost" id="prX">Hủy</button><button class="btn" id="prS">Lưu giá</button></div>`);
    $('#prX', bg).addEventListener('click', close);
    $('#prS', bg).addEventListener('click', async () => {
      const today = C.todayISO();
      const next = {};
      for (const el of $$('[data-pr]', bg)) {
        if (!el.value.trim()) continue;
        const p = K.parsePrice(el.value);
        if (!(p > 0)) return toast(`Giá ${el.dataset.pr} chưa đúng`, true);
        next[el.dataset.pr] = { price: p, date: today };
      }
      await saveSettings({ prices: { ...stkPrices(), ...next } });
      close(); viewStocks(); toast('Đã cập nhật giá ♡');
    });
  }

  function openingModal() {
    const rowHtml = () => `<div class="open-row"><input class="input" data-o="symbol" placeholder="Mã" autocapitalize="characters"><input class="input" data-o="qty" inputmode="numeric" placeholder="Số lượng"><input class="input" data-o="price" inputmode="decimal" placeholder="Giá vốn"></div>`;
    const { bg, close } = modal(`
      <h3 class="card-title" style="margin:0">Nhập danh mục đang giữ</h3>
      <div class="hint">Lấy số lượng và giá vốn bình quân trong mục Danh mục / Tài sản của app chứng khoán. Giá gõ 25,3 hoặc 25.300 đều được.</div>
      <div class="field"><label for="oDate">Tính đến ngày</label><input class="input" type="date" id="oDate" value="${C.todayISO()}"></div>
      <div class="open-row head"><span>Mã</span><span>Số lượng</span><span>Giá vốn</span></div>
      <div id="oRows">${rowHtml()}${rowHtml()}${rowHtml()}</div>
      <div><button class="btn ghost small" id="oMore">${ICON.plus}Thêm dòng</button></div>
      <div class="row end"><button class="btn ghost" id="oX">Hủy</button><button class="btn" id="oS">Lưu</button></div>`);
    $('#oMore', bg).addEventListener('click', () => $('#oRows', bg).insertAdjacentHTML('beforeend', rowHtml()));
    $('#oX', bg).addEventListener('click', close);
    $('#oS', bg).addEventListener('click', async () => {
      const date = $('#oDate', bg).value;
      if (!C.isValidISODate(date)) return toast('Ngày chưa đúng', true);
      const rows = [];
      for (const r of $$('.open-row:not(.head)', bg)) {
        const [s, q, p] = $$('input', r).map((i) => i.value.trim());
        if (!s && !q && !p) continue;
        const symbol = K.normSymbol(s);
        const quantity = Math.round(Number(String(q).replace(/[.,\s]/g, '')));
        const price = K.parsePrice(p);
        if (!K.validSymbol(symbol)) return toast(`Mã "${s}" chưa đúng`, true);
        if (!(quantity > 0)) return toast(`Số lượng ${symbol} chưa đúng`, true);
        if (!(price > 0)) return toast(`Giá vốn ${symbol} chưa đúng`, true);
        rows.push({ date, symbol, side: 'opening', quantity, price, fee: 0, tax: 0, amount: 0, note: 'Số dư đầu', source: 'manual' });
      }
      if (!rows.length) return toast('Chưa nhập mã nào', true);
      try {
        await saveTrades(rows);
        close(); S.stk.tab = 'port'; viewStocks();
        toast(`Đã lưu ${rows.length} mã ୨ৎ`);
      } catch (e) { toast(e.message, true); }
    });
  }

  function tradeModal(pre = {}) {
    let side = pre.side || 'buy';
    let feeTouched = false;
    const held = [...new Set(S.trades.map((t) => t.symbol))];
    const { bg, close } = modal(`
      <h3 class="card-title" style="margin:0">Thêm lệnh</h3>
      <div class="seg" id="tSide">${['buy', 'sell', 'dividend_cash', 'dividend_stock'].map((s) => `<button data-s="${s}" class="${s === side ? 'on' : ''}">${s === 'dividend_stock' ? 'Cổ tức CP' : K.SIDES[s]}</button>`).join('')}</div>
      <div class="grid half" style="gap:10px">
        <div class="field"><label for="tSym">Mã</label><input class="input" id="tSym" list="tSymList" autocapitalize="characters" value="${esc(pre.symbol || '')}"><datalist id="tSymList">${held.map((s) => `<option value="${s}">`).join('')}</datalist></div>
        <div class="field"><label for="tDate">Ngày</label><input class="input" type="date" id="tDate" value="${C.todayISO()}"></div>
      </div>
      <div id="tFields"></div>
      <div class="split" id="tSum"></div>
      <div class="row end"><button class="btn ghost" id="tX">Hủy</button><button class="btn" id="tS">Lưu</button></div>`);
    const fields = () => {
      const f = $('#tFields', bg);
      if (side === 'buy' || side === 'sell') {
        f.innerHTML = `<div class="grid half" style="gap:10px">
          <div class="field"><label for="tQty">Khối lượng</label><input class="input" id="tQty" inputmode="numeric"></div>
          <div class="field"><label for="tPrice">Giá khớp</label><input class="input" id="tPrice" inputmode="decimal" placeholder="25,3 hoặc 25.300"></div>
          <div class="field"><label for="tFee">Phí (${String(stkFees().feePct).replace('.', ',')}%)</label><input class="input" id="tFee" inputmode="decimal"></div>
          ${side === 'sell' ? `<div class="field"><label for="tTax">Thuế bán (${String(stkFees().sellTaxPct).replace('.', ',')}%)</label><input class="input" id="tTax" inputmode="decimal"></div>` : ''}
        </div>`;
      } else if (side === 'dividend_cash') {
        f.innerHTML = `<div class="grid half" style="gap:10px">
          <div class="field"><label for="tDps">Cổ tức mỗi cổ phiếu (đ)</label><input class="input" id="tDps" inputmode="decimal" placeholder="Ví dụ 1.000"></div>
          <div class="field"><label for="tAmt">Số tiền thực nhận</label><input class="input" id="tAmt" inputmode="decimal"></div>
        </div><div class="hint">Điền cổ tức mỗi cổ phiếu thì app tự tính số thực nhận (đã trừ thuế ${String(stkFees().divTaxPct).replace('.', ',')}%), hoặc gõ thẳng số tiền về tài khoản.</div>`;
      } else {
        f.innerHTML = '<div class="field"><label for="tQty">Số cổ phiếu nhận thêm</label><input class="input" id="tQty" inputmode="numeric"></div><div class="hint">Giá vốn tổng giữ nguyên, giá vốn bình quân sẽ giảm.</div>';
      }
      $$('input', f).forEach((el) => el.addEventListener('input', () => { if (el.id === 'tFee' || el.id === 'tTax') feeTouched = true; summary(); }));
      summary();
    };
    const num = (id) => { const el = $(`#${id}`, bg); return el && el.value.trim() ? Number(el.value.replace(/[.\s]/g, '').replace(',', '.')) : 0; };
    const read = () => {
      const symbol = K.normSymbol($('#tSym', bg).value);
      const date = $('#tDate', bg).value;
      const quantity = Math.round(num('tQty'));
      const price = $('#tPrice', bg)?.value.trim() ? K.parsePrice($('#tPrice', bg).value) : 0;
      return { symbol, date, quantity, price };
    };
    const summary = () => {
      const { symbol, date, quantity, price } = read();
      const sum = $('#tSum', bg);
      const have = K.validSymbol(symbol) && C.isValidISODate(date) ? K.heldAt(S.trades, symbol, date) : 0;
      if (side === 'buy' || side === 'sell') {
        const c = K.tradeCosts(side, quantity, price, stkFees());
        if (!feeTouched) { $('#tFee', bg).value = c.fee ? plain(c.fee) : ''; if ($('#tTax', bg)) $('#tTax', bg).value = c.tax ? plain(c.tax) : ''; }
        const fee = num('tFee'), tax = num('tTax');
        let pnlTxt = '';
        if (side === 'sell' && have && quantity && price) {
          const sim = K.portfolio([...S.trades, { id: '_', date, symbol, side: 'sell', quantity, price, fee, tax, created_at: '9' }], {}, stkFees());
          const pnl = sim.realizedByTrade._;
          pnlTxt = `<div><span>Lãi/lỗ ước tính</span><b class="${gl(pnl)}">${signed(pnl)}</b></div>`;
        }
        sum.innerHTML = c.value ? `<div><span>${side === 'buy' ? 'Tổng tiền trả' : 'Tiền về'}</span><b>${C.formatVND(side === 'buy' ? c.value + fee : c.value - fee - tax)}</b></div>
          ${side === 'sell' ? `<div><span>Đang có</span><b>${have.toLocaleString('vi-VN')} CP</b></div>` : ''}${pnlTxt}` : (side === 'sell' && have ? `<div><span>Đang có</span><b>${have.toLocaleString('vi-VN')} CP</b></div>` : '');
      } else if (side === 'dividend_cash') {
        const dps = num('tDps');
        if (dps && !feeTouched) {
          const d = K.cashDividend(have, dps, stkFees());
          $('#tAmt', bg).value = d.net ? plain(d.net) : '';
          sum.innerHTML = `<div><span>Đang có</span><b>${have.toLocaleString('vi-VN')} CP</b></div><div><span>Trước thuế</span><b>${C.formatVND(d.gross)}</b></div><div><span>Thuế</span><b>${C.formatVND(d.tax)}</b></div>`;
        } else sum.innerHTML = have ? `<div><span>Đang có</span><b>${have.toLocaleString('vi-VN')} CP</b></div>` : '';
      } else sum.innerHTML = have ? `<div><span>Đang có</span><b>${have.toLocaleString('vi-VN')} CP</b></div>` : '';
    };
    $$('#tSide button', bg).forEach((b) => b.addEventListener('click', () => { side = b.dataset.s; feeTouched = false; $$('#tSide button', bg).forEach((x) => x.classList.toggle('on', x === b)); fields(); }));
    $('#tSym', bg).addEventListener('input', summary);
    $('#tDate', bg).addEventListener('change', summary);
    $('#tX', bg).addEventListener('click', close);
    $('#tS', bg).addEventListener('click', async () => {
      const { symbol, date, quantity, price } = read();
      if (!K.validSymbol(symbol)) return toast('Mã chứng khoán chưa đúng', true);
      if (!C.isValidISODate(date)) return toast('Ngày chưa đúng', true);
      const row = { date, symbol, side, quantity: 0, price: 0, fee: 0, tax: 0, amount: 0, note: '', source: 'manual' };
      if (side === 'buy' || side === 'sell') {
        if (!(quantity > 0)) return toast('Khối lượng chưa đúng', true);
        if (!(price > 0)) return toast('Giá chưa đúng', true);
        Object.assign(row, { quantity, price, fee: Math.round(num('tFee')), tax: side === 'sell' ? Math.round(num('tTax')) : 0 });
        if (side === 'sell') {
          const have = K.heldAt(S.trades, symbol, date);
          if (quantity > have) return toast(`Ngày ${fmtDate(date)} chỉ đang có ${have.toLocaleString('vi-VN')} ${symbol}`, true);
        }
      } else if (side === 'dividend_cash') {
        const amount = C.parseVND($('#tAmt', bg).value);
        if (!(amount > 0)) return toast('Số tiền cổ tức chưa đúng', true);
        const dps = num('tDps');
        const tax = dps ? K.cashDividend(K.heldAt(S.trades, symbol, date), dps, stkFees()).tax : Math.round(amount / (1 - stkFees().divTaxPct / 100) - amount);
        Object.assign(row, { amount, tax });
      } else {
        if (!(quantity > 0)) return toast('Số cổ phiếu chưa đúng', true);
        row.quantity = quantity;
      }
      try {
        await saveTrades([row]);
        close(); viewStocks();
        toast(`Đã lưu ${K.SIDES[side].toLowerCase()} ${symbol} ♡`);
      } catch (e) { toast(e.message, true); }
    });
    fields();
  }

  // --- Lệnh & nhập liệu ---
  function stkTrades() {
    const box = $('#stkBody');
    const st = S.stk;
    const pf = K.portfolio(S.trades, {}, stkFees());
    const syms = [...new Set(S.trades.map((t) => t.symbol))].sort();
    const list = S.trades.filter((t) => !st.sym || t.symbol === st.sym).slice().sort((a, b) => b.date.localeCompare(a.date) || String(b.created_at).localeCompare(String(a.created_at)));
    const fees = stkFees();
    const result = (t) => {
      if (t.side === 'sell') { const p = pf.realizedByTrade[t.id] || 0; return `<b class="${gl(p)}">${signed(p)}</b>`; }
      if (t.side === 'dividend_cash') return `<b class="gain">+${C.formatShort(t.amount)}</b>`;
      if (t.side === 'buy' || t.side === 'opening') return `<span class="hint">${C.formatShort(t.quantity * t.price + t.fee)}</span>`;
      return '';
    };
    box.innerHTML = `<div class="grid two">
      <div class="card">
        <h3 class="card-title hold-title"><span>Lệnh & cổ tức</span><span class="row" style="gap:6px;flex-wrap:nowrap">
          ${syms.length > 1 ? `<select class="input small-select" id="kSym"><option value="">Tất cả mã</option>${syms.map((s) => `<option ${s === st.sym ? 'selected' : ''}>${s}</option>`).join('')}</select>` : ''}
          <button class="btn small" id="kAdd">${ICON.plus}Thêm lệnh</button></span></h3>
        ${pf.warnings.length ? `<div class="note-box mb">${pf.warnings.map((w) => esc(w.message)).join('<br>')}. Kiểm tra lại các lệnh của mã này.</div>` : ''}
        ${list.length ? `<div class="table-wrap"><table class="sched trades">
          <thead><tr><th>Ngày</th><th>Lệnh</th><th>KL × giá</th><th style="text-align:right">Kết quả</th><th></th></tr></thead>
          <tbody>${list.map((t) => `<tr>
            <td>${fmtDate(t.date).slice(0, 5)}<div class="hint">${t.date.slice(0, 4)}</div></td>
            <td><b>${esc(t.symbol)}</b><div><span class="side ${t.side}">${t.side === 'dividend_stock' ? 'Cổ tức CP' : K.SIDES[t.side]}</span></div></td>
            <td>${t.quantity ? `${t.quantity.toLocaleString('vi-VN')}${t.price ? ` × ${fmtPrice(t.price)}` : ' CP'}` : ''}${t.fee + t.tax ? `<div class="hint">Phí, thuế ${C.formatShort(t.fee + t.tax)}</div>` : ''}</td>
            <td style="text-align:right">${result(t)}</td>
            <td><button class="icon-btn" data-kdel="${t.id}" title="Xóa" aria-label="Xóa lệnh">${ICON.trash}</button></td></tr>`).join('')}</tbody></table></div>`
          : `<div class="empty">Chưa có lệnh nào ${deco('⋆🐾°')}</div>`}
      </div>
      <div class="stack">
        ${!AI ? `<div class="card stack">
          <h3 class="card-title" style="margin:0">Nhập file Excel/CSV</h3>
          <div class="muted">Cột: Ngày, Mã, Loại, Khối lượng, Giá. Xem lại trước khi lưu.</div>
          <div><label class="btn ghost small" style="cursor:pointer">${ICON.sheet}Chọn file Excel/CSV<input type="file" id="kXls" accept=".xlsx,.xls,.csv" hidden></label></div>
          ${noAiHint('mau-chung-khoan.csv')}
        </div>` : `<div class="card stack">
          <h3 class="card-title" style="margin:0">Đọc ảnh từ app chứng khoán</h3>
          <label class="drop" id="kDrop">${ICON.image}<b>Kéo thả, dán hoặc chọn ảnh</b><span>Sổ lệnh khớp, danh mục hoặc bảng giá</span><input type="file" id="kFile" accept="image/*" multiple hidden></label>
          <div class="thumbs" id="kThumbs"></div>
          <div class="row between">
            <label class="btn ghost small" style="cursor:pointer">${ICON.sheet}Nhập Excel/CSV<input type="file" id="kXls" accept=".xlsx,.xls,.csv" hidden></label>
            <button class="btn" id="kRead" ${st.images.length ? '' : 'disabled'}>${ICON.spark}Đọc ảnh</button>
          </div>
          ${S.store.mode === 'demo' ? '<div class="hint">Đọc ảnh cần kết nối Supabase.</div>' : ''}
        </div>`}
        <div class="card stack">
          <h3 class="card-title" style="margin:0">Phí & thuế</h3>
          <div class="grid three-col" style="gap:10px">
            <div class="field"><label for="fFee">Phí GD (%)</label><input class="input" id="fFee" inputmode="decimal" value="${String(fees.feePct).replace('.', ',')}"></div>
            <div class="field"><label for="fTax">Thuế bán (%)</label><input class="input" id="fTax" inputmode="decimal" value="${String(fees.sellTaxPct).replace('.', ',')}"></div>
            <div class="field"><label for="fDiv">Thuế cổ tức (%)</label><input class="input" id="fDiv" inputmode="decimal" value="${String(fees.divTaxPct).replace('.', ',')}"></div>
          </div>
          <div class="hint">${S.settings.stockFees ? 'Áp dụng cho các lệnh nhập sau khi lưu.' : 'Đang dùng phí mặc định 0,15%. Chị xem Biểu phí trong app chứng khoán rồi sửa cho đúng.'}</div>
          <div class="row end"><button class="btn ghost small" id="fSave">Lưu phí & thuế</button></div>
        </div>
      </div>
    </div>
    <div id="kPreview"></div>`;
    $('#kAdd').addEventListener('click', () => tradeModal({ symbol: st.sym }));
    $('#kSym')?.addEventListener('change', (e) => { st.sym = e.target.value; stkTrades(); });
    $$('[data-kdel]').forEach((b) => b.addEventListener('click', () => delTrade(b.dataset.kdel)));
    const drop = $('#kDrop');
    if (drop) {
      $('#kFile').addEventListener('change', (e) => addStkImages(e.target.files));
      ['dragenter', 'dragover'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.add('over'); }));
      ['dragleave', 'drop'].forEach((ev) => drop.addEventListener(ev, (e) => { e.preventDefault(); drop.classList.remove('over'); }));
      drop.addEventListener('drop', (e) => addStkImages(e.dataTransfer.files));
      $('#kRead').addEventListener('click', readStkImages);
    }
    $('#kXls').addEventListener('change', (e) => importStkSheet(e.target.files[0]));
    $('#fSave').addEventListener('click', async () => {
      const v = ['fFee', 'fTax', 'fDiv'].map((id) => parseRate($(`#${id}`).value));
      if (v.some((x) => !Number.isFinite(x) || x > 20)) return toast('Phí hoặc thuế chưa đúng', true);
      await saveSettings({ stockFees: { feePct: v[0], sellTaxPct: v[1], divTaxPct: v[2] } });
      stkTrades(); toast('Đã lưu phí & thuế');
    });
    drawStkThumbs();
    drawStkPreview();
  }

  async function delTrade(id) {
    const t = S.trades.find((x) => x.id === id);
    const tx = t.tx_id ? S.txs.find((x) => x.id === t.tx_id) : null;
    if (!confirm(`Xóa lệnh ${K.SIDES[t.side].toLowerCase()} ${t.symbol} ngày ${fmtDate(t.date)}?${tx ? ' Khoản ghi trong sổ thu chi cũng bị xóa.' : ''}`)) return;
    try {
      if (tx) { await S.store.deleteTransaction(tx.id); S.txs = S.txs.filter((x) => x !== tx); }
      await S.store.deleteTrade(id);
      S.trades = S.trades.filter((x) => x.id !== id);
      await syncStockLedger();
      stkTrades(); toast('Đã xóa lệnh');
    } catch (e) { toast(e.message, true); }
  }

  async function addStkImages(fileList) {
    const files = [...fileList].filter((f) => f && f.type.startsWith('image/'));
    if (!files.length) return;
    const room = 8 - S.stk.images.length;
    if (room <= 0) return toast('Tối đa 8 ảnh mỗi lần', true);
    try { S.stk.images.push(...(await Promise.all(files.slice(0, room).map(compress)))); drawStkThumbs(); } catch (e) { toast(e.message, true); }
  }
  function drawStkThumbs() {
    const box = $('#kThumbs');
    if (!box) return;
    box.innerHTML = S.stk.images.map((im, i) => `<div class="thumb"><img src="${im.preview}" alt="Ảnh ${i + 1}"><button data-krm="${i}" aria-label="Bỏ ảnh">✕</button></div>`).join('');
    $$('[data-krm]', box).forEach((b) => b.addEventListener('click', (e) => { e.preventDefault(); S.stk.images.splice(Number(b.dataset.krm), 1); drawStkThumbs(); }));
    $('#kRead').disabled = !S.stk.images.length;
  }

  async function readStkImages() {
    const btn = $('#kRead');
    btn.disabled = true;
    btn.innerHTML = '<span class="spinner"></span>Đang đọc';
    try {
      const today = C.todayISO();
      const { trades, holdings } = await S.store.extractStocks(S.stk.images.map(({ media_type, data }) => ({ media_type, data })), today);
      const rows = trades.map((t) => ({
        side: K.SIDES[t.side] ? t.side : 'buy',
        date: C.parseDate(t.date) || today,
        symbol: K.normSymbol(t.symbol),
        quantity: Math.round(Math.abs(Number(t.quantity)) || 0),
        price: Number(t.price) > 0 ? K.parsePrice(Number(t.price)) : 0,
        amount: Math.round(Math.abs(Number(t.amount)) || 0),
        source: 'image',
        confidence: t.confidence,
      }));
      const known = new Set(S.trades.map((t) => t.symbol));
      for (const h of holdings) {
        const symbol = K.normSymbol(h.symbol);
        const avg = Number(h.avg_price) > 0 ? K.parsePrice(Number(h.avg_price)) : 0;
        if (Number(h.quantity) > 0 && avg > 0 && !known.has(symbol)) {
          rows.push({ side: 'opening', date: today, symbol, quantity: Math.round(Number(h.quantity)), price: avg, amount: 0, source: 'image', confidence: h.confidence });
        }
        if (Number(h.market_price) > 0) S.stk.pendPrices[symbol] = K.parsePrice(Number(h.market_price));
      }
      addStkPending(rows.filter((r) => K.validSymbol(r.symbol)));
      const nPrices = Object.keys(S.stk.pendPrices).length;
      if (!rows.length && !nPrices) toast('Không tìm thấy lệnh hay giá trong ảnh', true);
      else toast(`Đọc được ${rows.length} dòng${nPrices ? `, ${nPrices} giá` : ''}`);
      S.stk.images = [];
      drawStkThumbs();
      drawStkPreview();
    } catch (e) { toast(e.message, true); } finally {
      btn.innerHTML = `${ICON.spark}Đọc ảnh`;
      btn.disabled = !S.stk.images.length;
    }
  }

  // Excel/CSV: Ngày | Mã | Loại | Khối lượng | Giá | Phí | Thuế | Số tiền
  async function importStkSheet(file) {
    if (!file) return;
    try {
      const wb = /\.csv$/i.test(file.name)
        ? XLSX.read((await file.text()).replace(/^\uFEFF/, ''), { type: 'string', raw: true })
        : XLSX.read(await file.arrayBuffer(), { cellDates: true });
      const raw = XLSX.utils.sheet_to_json(wb.Sheets[wb.SheetNames[0]], { defval: '' });
      const get = (r, keys) => { for (const k of Object.keys(r)) if (keys.includes(C.normalize(k))) return r[k]; return ''; };
      const rows = [];
      for (const r of raw) {
        const date = C.parseDate(get(r, ['ngay', 'date', 'ngay giao dich', 'ngay khop']));
        const symbol = K.normSymbol(get(r, ['ma', 'ma ck', 'ma chung khoan', 'symbol']));
        const side = K.parseSide(get(r, ['loai', 'side', 'type', 'loai lenh']));
        if (!date || !K.validSymbol(symbol) || !side) continue;
        const n = (v) => { const x = C.parseVND(v); return Number.isFinite(x) ? Math.abs(x) : 0; };
        const priceRaw = get(r, ['gia', 'price', 'gia khop', 'gia von']);
        rows.push({
          side, date, symbol,
          quantity: Math.round(n(get(r, ['khoi luong', 'so luong', 'kl', 'quantity']))),
          price: priceRaw !== '' ? K.parsePrice(priceRaw) || 0 : 0,
          fee: get(r, ['phi', 'fee']) !== '' ? n(get(r, ['phi', 'fee'])) : null,
          tax: get(r, ['thue', 'tax']) !== '' ? n(get(r, ['thue', 'tax'])) : null,
          amount: n(get(r, ['so tien', 'amount', 'tien'])),
          source: 'import',
        });
      }
      if (!rows.length) return toast('Không đọc được dòng nào. Cần các cột: Ngày, Mã, Loại, Khối lượng, Giá (xem file mau-chung-khoan.csv)', true);
      addStkPending(rows);
      toast(`Đã đọc ${rows.length} dòng`);
    } catch (e) { toast(`Lỗi đọc file: ${e.message}`, true); }
  }

  function addStkPending(rows) {
    const fees = stkFees();
    S.stk.pending.push(...rows.map((r) => {
      const c = K.tradeCosts(r.side, r.quantity, r.price, fees);
      return { ...r, fee: r.fee ?? c.fee, tax: r.tax ?? (r.side === 'dividend_cash' ? 0 : c.tax), include: true, _feeAuto: r.fee == null };
    }));
    markStkDups();
    drawStkPreview();
  }
  function markStkDups() {
    const d = K.findDuplicateTrades(S.stk.pending, S.trades);
    S.stk.pending.forEach((r, i) => { r.dup = d[i]; if (r.dup && r._auto !== false) { r.include = false; r._auto = true; } });
  }

  function drawStkPreview() {
    const box = $('#kPreview');
    if (!box) return;
    const P = S.stk.pending;
    const prices = Object.entries(S.stk.pendPrices);
    if (!P.length && !prices.length) { box.innerHTML = ''; return; }
    const n = P.filter((r) => r.include).length;
    const sideOpts = (sel) => Object.entries(K.SIDES).map(([k, l]) => `<option value="${k}" ${k === sel ? 'selected' : ''}>${l}</option>`).join('');
    box.innerHTML = `<div class="card mt">
      <h3 class="card-title"><span>Kiểm tra trước khi lưu ${deco('⋆౨ৎ˚⟡˖')}</span><span class="tag info">${n}/${P.length} dòng</span></h3>
      ${P.length ? `<div class="table-wrap"><table class="preview">
        <thead><tr><th></th><th>Ngày</th><th>Loại</th><th>Mã</th><th>Khối lượng</th><th>Giá</th><th>Tiền cổ tức</th><th></th></tr></thead>
        <tbody>${P.map((r, i) => `<tr class="${r.dup ? 'dup' : ''} ${r.include ? '' : 'off'}" data-i="${i}">
          <td><input type="checkbox" data-f="include" ${r.include ? 'checked' : ''} aria-label="Lưu dòng này"></td>
          <td><input class="input" type="date" data-f="date" value="${r.date}" style="min-width:130px"></td>
          <td><select class="input" data-f="side" style="min-width:110px">${sideOpts(r.side)}</select></td>
          <td><input class="input" data-f="symbol" value="${esc(r.symbol)}" style="width:80px"></td>
          <td><input class="input" data-f="quantity" inputmode="numeric" value="${r.quantity || ''}" style="width:90px;text-align:right"></td>
          <td><input class="input" data-f="price" inputmode="decimal" value="${r.price ? plain(r.price) : ''}" style="width:100px;text-align:right"></td>
          <td><input class="input" data-f="amount" inputmode="decimal" value="${r.amount ? plain(r.amount) : ''}" style="width:100px;text-align:right" ${r.side === 'dividend_cash' ? '' : 'disabled'}></td>
          <td>${r.dup ? '<span class="tag warn">Trùng</span>' : ''}${r.confidence === 'low' ? ' <span class="tag over">Không chắc</span>' : ''}</td>
        </tr>`).join('')}</tbody></table></div>` : ''}
      ${prices.length ? `<label class="row mt" style="gap:8px"><input type="checkbox" id="kpUse" ${S.stk.usePrices ? 'checked' : ''}> Cập nhật giá hiện tại: ${prices.map(([s, p]) => `<b>${esc(s)}</b> ${fmtPrice(p)}`).join(' · ')}</label>` : ''}
      <div class="hint mt">Phí và thuế tự tính theo mức chị đã đặt; lệnh "Số dư đầu" là mã đọc được từ màn hình danh mục mà app chưa có.</div>
      <div class="row end" style="margin-top:14px"><button class="btn ghost" id="kpClear">Bỏ hết</button><button class="btn" id="kpSave" ${n || (prices.length && S.stk.usePrices) ? '' : 'disabled'}>Lưu</button></div>
    </div>`;
    $$('tbody tr', box).forEach((tr) => {
      const r = P[Number(tr.dataset.i)];
      $$('[data-f]', tr).forEach((el) => el.addEventListener('change', () => {
        const f = el.dataset.f;
        if (f === 'include') { r.include = el.checked; r._auto = false; }
        else if (f === 'symbol') r.symbol = K.normSymbol(el.value);
        else if (f === 'quantity') r.quantity = Math.round(Number(el.value.replace(/[.,\s]/g, ''))) || 0;
        else if (f === 'price') r.price = K.parsePrice(el.value) || 0;
        else if (f === 'amount') r.amount = C.parseVND(el.value) || 0;
        else r[f] = el.value;
        if (r._feeAuto !== false) { const c = K.tradeCosts(r.side, r.quantity, r.price, stkFees()); r.fee = c.fee; r.tax = r.side === 'dividend_cash' ? r.tax : c.tax; }
        markStkDups();
        drawStkPreview();
      }));
    });
    $('#kpUse')?.addEventListener('change', (e) => { S.stk.usePrices = e.target.checked; drawStkPreview(); });
    $('#kpClear').addEventListener('click', () => { S.stk.pending = []; S.stk.pendPrices = {}; drawStkPreview(); });
    $('#kpSave').addEventListener('click', async (e) => {
      const rows = P.filter((r) => r.include);
      for (const r of rows) {
        if (!C.isValidISODate(r.date) || !K.validSymbol(r.symbol)) return toast('Có dòng sai ngày hoặc mã', true);
        if (['buy', 'sell', 'opening'].includes(r.side) && !(r.quantity > 0 && r.price > 0)) return toast(`Dòng ${r.symbol} thiếu khối lượng hoặc giá`, true);
        if (r.side === 'dividend_stock' && !(r.quantity > 0)) return toast(`Dòng ${r.symbol} thiếu số cổ phiếu`, true);
        if (r.side === 'dividend_cash' && !(r.amount > 0)) return toast(`Dòng ${r.symbol} thiếu tiền cổ tức`, true);
      }
      // bán quá số đang có
      const sim = K.portfolio([...S.trades, ...rows.map((r, i) => ({ ...r, id: `_${i}` }))]);
      if (sim.warnings.length) return toast(sim.warnings[0].message, true);
      e.currentTarget.disabled = true;
      const today = C.todayISO();
      const prices = S.stk.usePrices ? Object.fromEntries(Object.entries(S.stk.pendPrices).map(([s, p]) => [s, { price: p, date: today }])) : {};
      try {
        const saved = await saveTrades(rows.map(({ date, symbol, side, quantity, price, fee, tax, amount, source }) => ({ date, symbol, side, quantity: side === 'dividend_cash' ? 0 : quantity, price: ['dividend_cash', 'dividend_stock'].includes(side) ? 0 : price, fee: fee || 0, tax: tax || 0, amount: side === 'dividend_cash' ? amount : 0, note: '', source })), prices);
        S.stk.pending = []; S.stk.pendPrices = {};
        toast(`Đã lưu ${saved.length} lệnh${Object.keys(prices).length ? ` và ${Object.keys(prices).length} giá` : ''} ˚.🎀༘⋆`);
        stkTrades();
      } catch (err) { toast(err.message, true); e.currentTarget.disabled = false; }
    });
  }

  // --- Lãi/lỗ đã chốt ---
  function stkPnl() {
    const box = $('#stkBody');
    const pf = K.portfolio(S.trades, {}, stkFees());
    const years = [...new Set([C.todayISO().slice(0, 4), ...S.trades.map((t) => t.date.slice(0, 4))])].sort();
    const y = S.stk.year || C.todayISO().slice(0, 4);
    const months = K.monthly(pf.events, y);
    const sum = (k) => months.reduce((s, r) => s + r[k], 0);
    const bySym = K.bySymbol(pf.events, y);
    const total = sum('total');
    box.innerHTML = `
      <div class="toolbar"><div class="month-pick"><button class="icon-btn" data-y="-1" aria-label="Năm trước" ${y === years[0] ? 'disabled' : ''}>${ICON.left}</button><span>Năm ${y}</span><button class="icon-btn" data-y="1" aria-label="Năm sau" ${y === years[years.length - 1] ? 'disabled' : ''}>${ICON.right}</button></div></div>
      <div class="grid kpi">
        <div class="card kpi-card"><div class="label">Lãi/lỗ bán</div><div class="value ${gl(sum('sellPnl'))}">${signed(sum('sellPnl'))}</div><div class="delta">Đã trừ phí, thuế</div></div>
        <div class="card kpi-card"><div class="label">Cổ tức tiền</div><div class="value">${C.formatShort(sum('dividends'))}</div><div class="delta">Thực nhận sau thuế</div></div>
        <div class="card kpi-card"><div class="label">Phí + thuế đã trả</div><div class="value">${C.formatShort(sum('fees') + sum('taxes'))}</div><div class="delta">Phí ${C.formatShort(sum('fees'))} · thuế ${C.formatShort(sum('taxes'))}</div></div>
        <div class="card kpi-card primary"><div class="label">Tổng đã chốt ${deco('♡')}</div><div class="value">${total > 0 ? '+' : ''}${C.formatVND(total)}</div><div class="delta">Năm ${y}</div></div>
      </div>
      <div class="grid two mt">
        <div class="card"><h3 class="card-title">Theo tháng</h3><div class="chart-box"><canvas id="chPnl"></canvas></div></div>
        <div class="card"><h3 class="card-title">Theo mã</h3>
          ${bySym.length ? `<div class="table-wrap"><table class="sched">
            <thead><tr><th>Mã</th><th style="text-align:right">Lãi/lỗ bán</th><th style="text-align:right">Cổ tức</th><th style="text-align:right">Tổng</th></tr></thead>
            <tbody>${bySym.map((r) => `<tr><td><b>${esc(r.symbol)}</b></td><td style="text-align:right" class="${gl(r.sellPnl)}">${r.sellPnl ? signed(r.sellPnl) : '—'}</td><td style="text-align:right">${r.dividends ? C.formatShort(r.dividends) : '—'}</td><td style="text-align:right"><b class="${gl(r.total)}">${signed(r.total)}</b></td></tr>`).join('')}</tbody></table></div>`
            : `<div class="empty">Năm ${y} chưa chốt lãi/lỗ nào ${deco('୨ৎ')}</div>`}
        </div>
      </div>
      <div class="hint mt">Lãi/lỗ bán = tiền bán − phí bán − thuế bán ${String(stkFees().sellTaxPct).replace('.', ',')}% − giá vốn bình quân (giá vốn đã gồm phí mua). Lãi/lỗ bán và cổ tức được ghi tự động vào sổ thu chi (danh mục Chứng khoán, Lỗ chứng khoán, Cổ tức).</div>`;
    $$('[data-y]').forEach((b) => b.addEventListener('click', () => { const i = years.indexOf(y) + Number(b.dataset.y); if (years[i]) { S.stk.year = years[i]; stkPnl(); } }));
    const data = months.map((r) => r.total);
    S.charts.pnl = new Chart($('#chPnl'), {
      type: 'bar',
      data: { labels: months.map((r) => `T${r.month}`), datasets: [{ label: 'Đã chốt', data, backgroundColor: data.map((v) => (v >= 0 ? '#5c9a8a' : '#d4497f')), borderRadius: 4, maxBarThickness: 18 }] },
      options: baseOpts({ scales: { y: axisVND, x: axisCat } }),
    });
  }

  // ---------- TÀI SẢN (Vòng 4) ----------
  const VA = window.VyAsset;
  const KIND_COLOR = { cash: '#d4497f', deposit: '#7b5e7b', stocks: '#4f6d8f', gold: '#e5c07b', usd: '#5c9a8a', other: '#c7b8c0' };
  const assetPrices = () => S.settings.assetPrices || {};
  const debtsTotal = () => S.debts.filter((d) => !d.closed).reduce((s, d) => s + debtStatus(d).balance, 0);
  const stocksValue = () => (S.trades.length ? K.portfolio(S.trades, stkPrices(), stkFees()).totals.marketValue : 0);
  const nwNow = () => VA.netWorth({ assets: S.assets, prices: assetPrices(), stocksValue: stocksValue(), debts: debtsTotal(), today: C.todayISO() });
  const assetVal = (a) => VA.value(a, assetPrices(), C.todayISO());
  const fmtQty = (n) => Number(n).toLocaleString('vi-VN', { maximumFractionDigits: 2 });
  // "25,9" / "8,45" là số thập phân (nghìn đồng); "8.450" hay "86.500.000" là số có dấu phân cách hàng nghìn
  const looseNum = (s) => (/^\s*\d+[.,]\d{1,2}\s*$/.test(String(s)) ? Number(String(s).trim().replace(',', '.')) : C.parseVND(s));
  const bindPriceHint = (id, root, norm, suffix = '') => {
    const el = $(`#${id}`, root);
    el?.addEventListener('input', () => { const v = norm(looseNum(el.value)); $(`#${id}H`, root).textContent = v > 0 ? `${C.formatVND(v)}${suffix}` : ''; });
  };
  // Quỹ dự phòng: tổng các tài khoản/sổ được đánh dấu; chưa đánh dấu cái nào thì dùng số chị nhập ở Vay & Gửi
  const emergencyFromAssets = () => {
    const f = S.assets.filter((a) => a.emergency);
    return f.length ? f.reduce((s, a) => s + assetVal(a).value, 0) : null;
  };
  const emergencyNow = () => emergencyFromAssets() ?? (Number(S.settings.emergencyCurrent) || 0);
  async function recordNet() {
    if (!S.assets.length && !S.trades.length && !S.debts.length) return;
    const next = VA.snapshot(S.settings.netHistory || {}, C.monthKey(C.todayISO()), nwNow());
    if (next) await saveSettings({ netHistory: next });
  }
  const skipIds = () => [findCatByName('Trả nợ', 'expense')?.id, findCatByName('Lỗ chứng khoán', 'expense')?.id].filter(Boolean);
  const anomaliesFor = (key) => VA.anomalies(S.txs.filter((t) => t.source !== 'adjust'), key, C.todayISO(), { skip: skipIds() });
  function anomalyText(x) {
    const name = `<b>${esc(catName(x.category_id))}</b>`;
    if (x.type === 'rising') return `${name}: ${x.estimated ? 'dự kiến' : 'đã chi'} <b>${C.formatShort(x.projected)}</b> tháng này, cao hơn mức trung bình 3 tháng (${C.formatShort(x.avg)}) khoảng <span class="up">+${C.formatShort(x.diff)}</span>.`;
    if (x.type === 'big') return `Khoản chi lớn ở ${name}: <b>${C.formatShort(x.tx.amount)}</b>${x.tx.note ? ` "${esc(x.tx.note)}"` : ''} ngày ${fmtDate(x.tx.date).slice(0, 5)}, gấp ${Math.round(x.tx.amount / x.median)} lần một khoản thường (${C.formatShort(x.median)}).`;
    return `${name} mới xuất hiện: <b>${C.formatShort(x.spent)}</b>, 3 tháng trước chưa chi khoản này.`;
  }

  function viewAssets() {
    const tabs = [['net', 'Tài sản ròng'], ['idle', 'Nhàn rỗi'], ['unusual', 'Bất thường']];
    main.innerHTML = `
      ${S.astErr ? `<div class="card mb note-box">Chưa đọc được bảng tài sản trên Supabase (${esc(S.astErr)}). Chị chạy lại file <b>supabase/schema.sql</b> trong SQL Editor rồi tải lại trang.</div>` : ''}
      <div class="seg fin-tabs" id="astTabs">${tabs.map(([k, l]) => `<button data-t="${k}" class="${S.ast.tab === k ? 'on' : ''}">${l}</button>`).join('')}</div>
      <div id="astBody"></div>`;
    $$('#astTabs button').forEach((b) => b.addEventListener('click', () => { S.ast.tab = b.dataset.t; viewAssets(); }));
    destroyCharts();
    ({ net: astNet, idle: astIdle, unusual: astUnusual })[S.ast.tab]();
  }

  // --- Tài sản ròng ---
  function astNet() {
    const box = $('#astBody');
    const nw = nwNow();
    const today = C.todayISO();
    const hist = S.settings.netHistory || {};
    const prevKey = Object.keys(hist).filter((k) => k < C.monthKey(today)).sort().pop();
    const delta = prevKey ? nw.net - hist[prevKey].net : null;
    const P = assetPrices();
    const group = (type) => S.assets.filter((a) => a.type === type);
    const row = (a) => {
      const v = assetVal(a);
      let sub = '';
      if (a.type === 'cash') sub = `${a.start_date ? `Cập nhật ${fmtDate(a.start_date)}` : 'Số dư'}`;
      if (a.type === 'deposit') {
        const d = VA.depositValue(a, today);
        sub = `Gốc ${C.formatShort(a.amount)} · ${fmtRate(a.rate)} · ${a.term_months} tháng${d.maturity ? ` · ${d.matured ? '<span class="tag warn">Đã đáo hạn</span>' : `đáo hạn ${fmtDate(d.maturity)}`}` : ''}`;
      }
      if (a.type === 'gold' || a.type === 'usd') {
        sub = `${fmtQty(a.quantity)} ${VA.UNITS[a.type]} · vốn ${C.formatShort(v.cost)}${v.unrealized !== null && v.unrealized !== undefined ? ` · <span class="${gl(v.unrealized)}">${signed(v.unrealized)}</span>` : ''}`;
      }
      return `<div class="asset-row">
        <div class="asset-name"><b>${esc(a.name)}</b>${a.emergency ? ' <span class="tag info">Dự phòng</span>' : ''}<div class="hint">${sub}</div></div>
        <b class="asset-val">${C.formatVND(v.value)}</b>
        <button class="icon-btn" data-aedit="${a.id}" title="Sửa" aria-label="Sửa ${esc(a.name)}">${ICON.edit}</button>
      </div>`;
    };
    const section = (type) => {
      const list = group(type);
      if (!list.length) return '';
      return `<div class="asset-group"><div class="asset-head"><span>${VA.KINDS[type]}</span><span>${C.formatShort(nw.byKind[type])}</span></div>${list.map(row).join('')}</div>`;
    };
    const kinds = Object.keys(nw.byKind).filter((k) => nw.byKind[k] > 0);
    const histKeys = Object.keys(hist).sort();
    box.innerHTML = `
      <div class="grid kpi">
        <div class="card kpi-card primary"><div class="label">Tài sản ròng ${deco('♡')}</div><div class="value">${C.formatVND(nw.net)}</div><div class="delta">Tài sản − nợ</div></div>
        <div class="card kpi-card"><div class="label">Tổng tài sản</div><div class="value">${C.formatVND(nw.total)}</div><div class="delta">${kinds.length} loại</div></div>
        <div class="card kpi-card"><div class="label">Còn nợ</div><div class="value">${C.formatVND(nw.debts)}</div><div class="delta">${S.debts.filter((d) => !d.closed).length} khoản</div></div>
        <div class="card kpi-card"><div class="label">So với tháng trước ${deco('𑣲⋆')}</div><div class="value ${delta === null ? '' : gl(delta)}">${delta === null ? '—' : `${delta > 0 ? '+' : ''}${C.formatVND(delta)}`}</div><div class="delta">${delta === null ? 'Có số từ tháng sau' : C.monthLabel(prevKey)}</div></div>
      </div>
      ${nw.missing.length ? `<div class="note-box mt">Chưa có giá ${nw.missing.map((k) => (k === 'gold' ? 'vàng' : 'USD')).join(' và ')} hiện tại nên đang tính theo giá mua. Bấm <b>Cập nhật giá</b>.</div>` : ''}
      <div class="grid two mt">
        <div class="card">
          <h3 class="card-title hold-title"><span>Danh sách tài sản</span><span class="row" style="gap:6px;flex-wrap:nowrap"><button class="btn ghost small" id="aPrice">Cập nhật giá</button><button class="btn small" id="aAdd">${ICON.plus}Thêm</button></span></h3>
          ${S.assets.length || nw.byKind.stocks || nw.debts ? `
            ${['cash', 'deposit'].map(section).join('')}
            ${nw.byKind.stocks ? `<div class="asset-group"><div class="asset-head"><span>Chứng khoán</span><span>${C.formatShort(nw.byKind.stocks)}</span></div>
              <button class="asset-row link" data-go="stocks"><div class="asset-name"><b>Danh mục cổ phiếu</b><div class="hint">Theo giá hiện tại ở trang Chứng khoán</div></div><b class="asset-val">${C.formatVND(nw.byKind.stocks)}</b>${ICON.right}</button></div>` : ''}
            ${['gold', 'usd', 'other'].map(section).join('')}
            ${nw.debts ? `<div class="asset-group"><div class="asset-head"><span>Nợ</span><span class="up">−${C.formatShort(nw.debts)}</span></div>
              <button class="asset-row link" data-go="finance"><div class="asset-name"><b>Các khoản nợ đang trả</b><div class="hint">Dư nợ ước tính ở trang Vay & Gửi</div></div><b class="asset-val up">−${C.formatVND(nw.debts)}</b>${ICON.right}</button></div>` : ''}`
          : `<div class="empty stack" style="align-items:center"><div>Chưa có tài sản nào ${deco('୨ৎ')}</div><div class="hint">Thêm các tài khoản ngân hàng, ví, tiền mặt, sổ tiết kiệm, vàng... rồi mỗi tháng cập nhật số dư một lần.</div></div>`}
          <div class="price-line hint mt">Giá vàng nhẫn 9999: <b>${P.gold?.price ? `${C.formatVND(P.gold.price)}/chỉ` : 'chưa có'}</b>${P.gold?.date ? ` (${fmtDate(P.gold.date)})` : ''} · USD: <b>${P.usd?.price ? C.formatVND(P.usd.price) : 'chưa có'}</b>${P.usd?.date ? ` (${fmtDate(P.usd.date)})` : ''}</div>
        </div>
        <div class="stack">
          <div class="card"><h3 class="card-title">Cơ cấu tài sản</h3>${kinds.length ? '<div class="chart-box"><canvas id="chAst"></canvas></div>' : '<div class="empty">—</div>'}</div>
          <div class="card"><h3 class="card-title">Tài sản ròng theo tháng</h3>${histKeys.length >= 2 ? '<div class="chart-box sm"><canvas id="chNet"></canvas></div>' : `<div class="hint">App tự ghi lại tài sản ròng mỗi tháng. Từ tháng sau sẽ có biểu đồ ${deco('♡')}</div>`}</div>
        </div>
      </div>
      <div class="footer-deco" aria-hidden="true">⋆ ♡ ୨ৎ ♡ ⋆</div>`;
    $('#aAdd').addEventListener('click', () => editAsset({}));
    $('#aPrice').addEventListener('click', () => assetPriceModal());
    $$('[data-aedit]').forEach((b) => b.addEventListener('click', () => editAsset(S.assets.find((a) => a.id === b.dataset.aedit))));
    $$('[data-go]').forEach((b) => b.addEventListener('click', () => { if (b.dataset.go === 'finance') S.fin.tab = 'debts'; go(b.dataset.go); }));
    if (kinds.length) {
      S.charts.ast = new Chart($('#chAst'), {
        type: 'doughnut',
        data: { labels: kinds.map((k) => VA.KINDS[k]), datasets: [{ data: kinds.map((k) => nw.byKind[k]), backgroundColor: kinds.map((k) => KIND_COLOR[k]), borderColor: '#fff', borderWidth: 2 }] },
        options: baseOpts({
          cutout: '68%',
          plugins: {
            legend: { position: 'right', labels: { font: chartFont, color: TEXT, usePointStyle: true, pointStyle: 'circle', boxWidth: 6, boxHeight: 6, padding: 12 } },
            tooltip: { backgroundColor: TEXT, padding: 10, callbacks: { label: (ctx) => { const tot = ctx.dataset.data.reduce((s, v) => s + v, 0); return ` ${C.formatVND(ctx.parsed)} (${((ctx.parsed / tot) * 100).toFixed(0)}%)`; } } },
          },
        }),
      });
    }
    if (histKeys.length >= 2) {
      S.charts.net = new Chart($('#chNet'), {
        type: 'line',
        data: { labels: histKeys.map((k) => `T${Number(k.slice(5))}/${k.slice(2, 4)}`), datasets: [{ label: 'Tài sản ròng', data: histKeys.map((k) => hist[k].net), borderColor: COLOR_EXPENSE, backgroundColor: COLOR_EXPENSE, borderWidth: 2, tension: .3, pointRadius: 3 }] },
        options: baseOpts({ scales: { y: axisVND, x: axisCat } }),
      });
    }
    recordNet();
  }

  function editAsset(a) {
    const isNew = !a.id;
    let type = a.type || 'cash';
    const today = C.todayISO();
    const { bg, close } = modal(`
      <h3 class="card-title" style="margin:0">${isNew ? 'Thêm tài sản' : `Sửa ${esc(a.name)}`}</h3>
      ${isNew ? `<div class="seg" id="aType">${['cash', 'deposit', 'gold', 'usd', 'other'].map((t) => `<button data-at="${t}" class="${t === type ? 'on' : ''}">${{ cash: 'Tài khoản', deposit: 'Sổ TK', gold: 'Vàng', usd: 'USD', other: 'Khác' }[t]}</button>`).join('')}</div>` : ''}
      <div id="aFields" class="stack"></div>
      <div class="row between">${isNew ? '<span></span>' : '<button class="btn danger small" id="aDel">Xóa</button>'}<span class="row"><button class="btn ghost" id="aX">Hủy</button><button class="btn" id="aS">Lưu</button></span></div>`);
    const fields = () => {
      const f = $('#aFields', bg);
      const v = (k, d = '') => (a.type === type && a[k] != null ? a[k] : d);
      const em = `<label class="row" style="gap:8px"><input type="checkbox" id="aEm" ${v('emergency', false) ? 'checked' : ''}> Đây là quỹ dự phòng</label>`;
      if (type === 'cash') {
        f.innerHTML = `<div class="field"><label for="aName">Tên</label><input class="input" id="aName" value="${esc(v('name'))}" placeholder="Vietcombank, MoMo, Tiền mặt..."></div>
          ${moneyField('aAmt', 'Số dư hiện tại', v('amount', 0))}
          <div class="field"><label for="aDate">Ngày cập nhật</label><input class="input" type="date" id="aDate" value="${v('start_date') || today}"></div>${em}`;
      } else if (type === 'deposit') {
        const term = v('term_months', 12);
        f.innerHTML = `<div class="field"><label for="aName">Tên sổ</label><input class="input" id="aName" value="${esc(v('name'))}" placeholder="Sổ 12 tháng Techcombank"></div>
          ${moneyField('aAmt', 'Tiền gốc', v('amount', 0))}
          <div class="grid half" style="gap:10px">
            <div class="field"><label for="aTerm">Kỳ hạn</label><select class="input" id="aTerm">${rates().terms.map((t) => `<option value="${t.months}" ${t.months === Number(term) ? 'selected' : ''}>${t.months} tháng</option>`).join('')}</select></div>
            <div class="field"><label for="aRate">Lãi suất (%/năm)</label><input class="input" id="aRate" inputmode="decimal" value="${String(v('rate', rateFor(Number(term)))).replace('.', ',')}"></div>
          </div>
          <div class="field"><label for="aDate">Ngày gửi</label><input class="input" type="date" id="aDate" value="${v('start_date') || today}"></div>${em}`;
        $('#aTerm', f).addEventListener('change', (e) => { $('#aRate', f).value = String(rateFor(Number(e.target.value))).replace('.', ','); });
      } else if (type === 'gold' || type === 'usd') {
        const g = type === 'gold';
        f.innerHTML = `<div class="field"><label for="aName">Tên</label><input class="input" id="aName" value="${esc(v('name', g ? 'Nhẫn trơn 9999' : 'USD tiền mặt'))}"></div>
          <div class="grid half" style="gap:10px">
            <div class="field"><label for="aQty">${g ? 'Số chỉ' : 'Số USD'}</label><input class="input" id="aQty" inputmode="decimal" value="${v('quantity') ? String(v('quantity')).replace('.', ',') : ''}" placeholder="${g ? 'Ví dụ 2 hoặc 0,5' : 'Ví dụ 500'}"></div>
            ${moneyField('aBuy', g ? 'Giá mua mỗi chỉ' : 'Tỷ giá lúc mua', v('buy_price', 0))}
          </div>
          <div class="field"><label for="aDate">Ngày mua</label><input class="input" type="date" id="aDate" value="${v('buy_date') || today}"></div>
          <div class="hint">${g ? 'Giá gõ 8.450 (nghìn đồng) hay 8.450.000 đều được.' : 'Tỷ giá gõ 26,3 hay 26.300 đều được.'}</div>`;
      } else {
        f.innerHTML = `<div class="field"><label for="aName">Tên</label><input class="input" id="aName" value="${esc(v('name'))}" placeholder="Xe máy, tiền cho mượn..."></div>${moneyField('aAmt', 'Giá trị ước tính', v('amount', 0))}`;
      }
      bindMoneyHint('aAmt', bg);
      bindPriceHint('aBuy', bg, type === 'gold' ? VA.goldPerChi : VA.usdRate, type === 'gold' ? '/chỉ' : '');
    };
    $$('#aType button', bg).forEach((b) => b.addEventListener('click', () => { type = b.dataset.at; $$('#aType button', bg).forEach((x) => x.classList.toggle('on', x === b)); fields(); }));
    $('#aX', bg).addEventListener('click', close);
    $('#aDel', bg)?.addEventListener('click', async () => {
      if (!confirm(`Xóa "${a.name}" khỏi danh sách tài sản?`)) return;
      try { await S.store.deleteAsset(a.id); S.assets = S.assets.filter((x) => x.id !== a.id); close(); viewAssets(); toast('Đã xóa'); } catch (e) { toast(e.message, true); }
    });
    $('#aS', bg).addEventListener('click', async () => {
      const name = $('#aName', bg).value.trim();
      if (!name) return toast('Chưa nhập tên', true);
      const row = { id: a.id, type, name, quantity: 0, unit: '', buy_price: 0, buy_date: null, note: a.note || '', amount: 0, rate: 0, term_months: 0, start_date: null, emergency: !!$('#aEm', bg)?.checked };
      const date = $('#aDate', bg)?.value || null;
      if (date && !C.isValidISODate(date)) return toast('Ngày chưa đúng', true);
      if (type === 'gold' || type === 'usd') {
        const q = parseRate($('#aQty', bg).value);
        if (!(q > 0)) return toast(type === 'gold' ? 'Số chỉ chưa đúng' : 'Số USD chưa đúng', true);
        const raw = looseNum($('#aBuy', bg).value);
        Object.assign(row, { quantity: q, unit: VA.UNITS[type], buy_price: type === 'gold' ? VA.goldPerChi(raw) : VA.usdRate(raw), buy_date: date });
      } else {
        const amt = C.parseVND($('#aAmt', bg).value);
        if (!(amt >= 0) || !Number.isFinite(amt)) return toast('Số tiền chưa đúng', true);
        Object.assign(row, { amount: amt, start_date: date });
        if (type === 'deposit') {
          const r = parseRate($('#aRate', bg).value);
          if (!Number.isFinite(r) || r > 30) return toast('Lãi suất chưa đúng', true);
          Object.assign(row, { rate: r, term_months: Number($('#aTerm', bg).value) });
        }
      }
      try {
        const saved = await S.store.saveAsset(row);
        const i = S.assets.findIndex((x) => x.id === saved.id);
        if (i >= 0) S.assets[i] = saved; else S.assets.push(saved);
        close(); viewAssets(); toast(`Đã lưu ${name} ♡`);
      } catch (e) { toast(e.message, true); }
    });
    fields();
  }

  function assetPriceModal(pre = {}) {
    const P = assetPrices();
    const gold = pre.gold ?? P.gold?.price ?? 0;
    const usd = pre.usd ?? P.usd?.price ?? 0;
    const { bg, close } = modal(`
      <h3 class="card-title" style="margin:0">Cập nhật giá ${deco('⋆˚✿˖°')}</h3>
      ${pre.source !== undefined ? `<div class="note-box">AI đọc được từ ảnh${pre.source ? ` (${esc(pre.source)})` : ''}. Chị kiểm tra lại rồi bấm Lưu.</div>` : ''}
      ${moneyField('pGold', 'Vàng nhẫn 9999 — giá tiệm mua vào, 1 chỉ', gold, gold ? C.formatVND(gold) : 'Gõ 8.450 (nghìn đồng) hay 8.450.000 đều được')}
      ${moneyField('pUsd', 'USD — giá ngân hàng mua vào', usd, usd ? C.formatVND(usd) : 'Gõ 26,3 hay 26.300 đều được')}
      <div class="hint">Dùng giá <b>mua vào</b> (số tiền chị nhận được nếu bán lại) để tài sản không bị tính cao hơn thực tế.</div>
      <div class="row between">
        ${AI ? `<label class="btn ghost small" style="cursor:pointer">${ICON.image}Đọc ảnh bảng giá<input type="file" id="pImg" accept="image/*" hidden></label>` : '<span></span>'}
        <span class="row"><button class="btn ghost" id="pX">Hủy</button><button class="btn" id="pS">Lưu giá</button></span>
      </div>`);
    $('#pX', bg).addEventListener('click', close);
    bindPriceHint('pGold', bg, VA.goldPerChi, '/chỉ');
    bindPriceHint('pUsd', bg, VA.usdRate);
    $('#pImg', bg)?.addEventListener('change', async (e) => {
      const files = [...e.target.files].slice(0, 4);
      if (!files.length) return;
      try {
        toast('Đang đọc ảnh...');
        const imgs = await Promise.all(files.map(compress));
        const r = await S.store.extractPrices(imgs.map(({ media_type, data }) => ({ media_type, data })), C.todayISO());
        const g = r.gold_ring?.buy ? VA.goldPerChi(r.gold_ring.per === 'luong' ? r.gold_ring.buy / 10 : r.gold_ring.buy) : 0;
        const u = VA.usdRate(r.usd?.buy_cash || r.usd?.buy_transfer || 0);
        if (!g && !u) return toast('Không thấy giá vàng nhẫn 9999 hay USD trong ảnh', true);
        close();
        assetPriceModal({ gold: g || gold, usd: u || usd, source: r.source || '' });
      } catch (err) { toast(err.message, true); }
    });
    $('#pS', bg).addEventListener('click', async () => {
      const today = C.todayISO();
      const g = $('#pGold', bg).value.trim() ? VA.goldPerChi(looseNum($('#pGold', bg).value)) : 0;
      const u = $('#pUsd', bg).value.trim() ? VA.usdRate(looseNum($('#pUsd', bg).value)) : 0;
      const next = { ...P };
      if (g) next.gold = { price: g, date: today };
      if (u) next.usd = { price: u, date: today };
      await saveSettings({ assetPrices: next });
      close(); viewAssets(); toast('Đã cập nhật giá ♡');
    });
  }

  // --- Tiền nhàn rỗi ---
  function astIdle() {
    const box = $('#astBody');
    const today = C.todayISO();
    const key = C.monthKey(today);
    const avgExp = F.avgMonthly(S.txs, key, 'expense');
    const avgInc = F.avgMonthly(S.txs, key, 'income');
    const emFrom = emergencyFromAssets();
    const emCur = emergencyNow();
    const sav12 = rateFor(12);
    const liquid = S.assets.filter((a) => a.type === 'cash' && !a.emergency).reduce((s, a) => s + a.amount, 0);
    const r = VA.idle({ avgIncome: avgInc, avgExpense: avgExp, emergencyTarget: avgExp * 3, emergencyCurrent: emCur, liquid, savingsPct: sav12, nonTermPct: rates().nonTerm });
    const open = S.debts.filter((d) => !d.closed).sort((x, y) => y.annual_rate - x.annual_rate);
    const topDebt = open[0];
    const matured = S.assets.filter((a) => a.type === 'deposit' && VA.depositValue(a, today).matured);
    const tips = [];
    if (!avgExp) tips.push('Cần ít nhất một tháng trọn vẹn có ghi thu chi để app tính được tiền dư mỗi tháng.');
    else if (r.surplus <= 0) tips.push(`3 tháng qua chi trung bình <b>${C.formatShort(avgExp)}</b>, nhiều hơn thu <b>${C.formatShort(avgInc)}</b>. Xem tab <b>Chi bất thường</b> để tìm khoản có thể cắt bớt.`);
    if (avgExp && r.emergencyGap) tips.push(`Quỹ dự phòng còn thiếu <b>${C.formatVND(r.emergencyGap)}</b>. ${r.surplus > 0 ? `Dồn <b>${C.formatShort(r.toEmergency)}</b>/tháng vào quỹ này, khoảng <b>${monthsText(r.monthsToFill)}</b> là đủ.` : ''} Nên để ở tài khoản không kỳ hạn hoặc sổ kỳ hạn ngắn để rút được ngay.`);
    if (r.idleCash > 0) tips.push(`Khoảng <b>${C.formatVND(r.idleCash)}</b> đang nằm trong tài khoản (ngoài quỹ dự phòng, đã chừa 1 tháng chi tiêu). Nếu gửi kỳ hạn 12 tháng ${fmtRate(sav12)} thay vì không kỳ hạn ${fmtRate(rates().nonTerm)}, mỗi năm có thêm khoảng <b>${C.formatShort(r.lostPerYear)}</b> tiền lãi.`);
    if (topDebt && r.surplus > 0 && !r.emergencyGap) {
      tips.push(topDebt.annual_rate > sav12
        ? `Khoản nợ <b>${esc(topDebt.name)}</b> lãi ${fmtRate(topDebt.annual_rate)}/năm, cao hơn lãi gửi ${fmtRate(sav12)}. Phần dư <b>${C.formatShort(r.restSurplus)}</b>/tháng nên cân nhắc trả nợ sớm. <button class="link-btn" data-go="compare">Xem so sánh chi tiết</button>`
        : `Khoản nợ <b>${esc(topDebt.name)}</b> lãi ${fmtRate(topDebt.annual_rate)}/năm, không cao hơn lãi gửi ${fmtRate(sav12)}, nên giữ lịch trả bình thường và gửi tiết kiệm phần dư.`);
    } else if (!topDebt && r.restSurplus > 0) {
      tips.push(`Không còn nợ và quỹ dự phòng đã đủ: phần dư khoảng <b>${C.formatShort(r.restSurplus)}</b>/tháng có thể gửi tiết kiệm định kỳ (bảng lãi suất ở trang Vay & Gửi).`);
    }
    matured.forEach((a) => tips.push(`Sổ <b>${esc(a.name)}</b> đã đáo hạn ngày ${fmtDate(VA.depositValue(a, today).maturity)}. Kiểm tra ngân hàng đã tự tái tục chưa, rồi sửa ngày gửi trong app.`));
    box.innerHTML = `
      <div class="grid kpi">
        <div class="card kpi-card"><div class="label">Thu trung bình</div><div class="value">${C.formatShort(avgInc)}</div><div class="delta">3 tháng gần nhất</div></div>
        <div class="card kpi-card"><div class="label">Chi trung bình</div><div class="value">${C.formatShort(avgExp)}</div><div class="delta">Đã gồm trả nợ</div></div>
        <div class="card kpi-card primary"><div class="label">Dư mỗi tháng ${deco('♡')}</div><div class="value">${r.surplus > 0 ? '+' : ''}${C.formatShort(r.surplus)}</div><div class="delta">Thu − chi</div></div>
        <div class="card kpi-card"><div class="label">Tiền rảnh trong tài khoản</div><div class="value">${C.formatShort(r.idleCash)}</div><div class="delta">${liquid ? `Trên tổng ${C.formatShort(liquid)}` : 'Thêm tài khoản ở tab Tài sản ròng'}</div></div>
      </div>
      <div class="grid half mt">
        <div class="card stack">
          <h3 class="card-title" style="margin:0"><span>Quỹ dự phòng ${deco('୨ৎ')}</span>${avgExp ? (r.emergencyGap ? `<span class="tag warn">${Math.round(r.emergencyPct * 100)}%</span>` : '<span class="tag ok">Đã đủ ♡</span>') : ''}</h3>
          <div class="bar ${r.emergencyGap ? 'warn' : ''}"><i style="width:${(r.emergencyPct * 100).toFixed(1)}%"></i></div>
          <div class="result">
            <div><span>Đang có</span><b>${C.formatVND(emCur)}</b></div>
            <div><span>Mục tiêu (3 tháng chi)</span><b>${C.formatVND(avgExp * 3)}</b></div>
          </div>
          <div class="hint">${emFrom !== null ? 'Tính từ các tài khoản/sổ đánh dấu "quỹ dự phòng".' : 'Chưa đánh dấu tài khoản nào là quỹ dự phòng: đang dùng số nhập ở Vay & Gửi. Sửa một tài khoản và tick "Đây là quỹ dự phòng" để app tự tính.'}</div>
        </div>
        <div class="card">
          <h3 class="card-title">Gợi ý ${deco('𑣲⋆')}</h3>
          ${tips.length ? `<ol class="tips">${tips.map((t) => `<li>${t}</li>`).join('')}</ol>` : `<div class="empty">Mọi thứ đang ổn ${deco('♡')}</div>`}
          <div class="hint mt">Gợi ý dựa trên số liệu chị đã nhập, chỉ để tham khảo khi tự quyết định, không phải lời khuyên tài chính.</div>
        </div>
      </div>`;
    $('[data-go="compare"]')?.addEventListener('click', () => { S.fin.tab = 'compare'; go('finance'); });
  }

  // --- Chi bất thường ---
  function astUnusual() {
    const box = $('#astBody');
    const list = anomaliesFor(S.month);
    const hasHistory = S.txs.some((t) => t.date < `${S.month}-01`);
    box.innerHTML = `
      <div class="toolbar">${monthPicker()}</div>
      <div class="card">
        <h3 class="card-title">Chi tiêu bất thường ${deco('⋆˚✿˖°')}<small>so với trung bình 3 tháng trước</small></h3>
        ${!hasHistory ? '<div class="empty">Cần dữ liệu của các tháng trước để so sánh.</div>'
          : list.length ? `<ul class="tips">${list.map((x) => `<li class="anom ${x.type}">${anomalyText(x)}</li>`).join('')}</ul>`
          : `<div class="empty">${C.monthLabel(S.month)} chi tiêu bình thường ${deco('♡')}</div>`}
        <div class="hint mt">Danh mục được báo khi chi nhiều hơn trung bình từ 30% và 300k trở lên. Tháng đang chạy được ước tính tới cuối tháng theo nhịp chi (sau ngày 7). Không tính khoản trả nợ.</div>
      </div>`;
    bindMonthPicker();
  }

  // ---------- ĐĂNG NHẬP & KHỞI ĐỘNG ----------
  function viewLogin() {
    $('#nav').classList.add('hidden');
    main.innerHTML = `<div class="login-wrap"><form class="card login stack" id="loginForm">
      ${heroImg('login-art')}
      <h3 class="card-title" style="margin:0;justify-content:center">Đăng nhập ${deco('⋆˚𝜗𝜚˚⋆')}</h3>
      <div class="divider-deco" aria-hidden="true">──── ୨ৎ ────</div>
      <input class="input" type="email" id="lEmail" placeholder="Email" autocomplete="username" required>
      <input class="input" type="password" id="lPw" placeholder="Mật khẩu" autocomplete="current-password" required>
      <button class="btn" type="submit">Đăng nhập</button>
    </form></div>`;
    $('#loginForm').addEventListener('submit', async (e) => {
      e.preventDefault();
      try { await S.store.signIn($('#lEmail').value.trim(), $('#lPw').value); boot(); }
      catch (err) { toast(err.message === 'Invalid login credentials' ? 'Sai email hoặc mật khẩu' : err.message, true); }
    });
  }

  const VIEWS = { dashboard: viewDashboard, transactions: viewTransactions, add: viewAdd, budget: viewBudget, finance: viewFinance, stocks: viewStocks, assets: viewAssets, settings: viewSettings };

  async function boot() {
    $('#modeBadge').textContent = S.store.mode === 'demo' ? 'Chế độ thử' : 'Đã đồng bộ';
    main.innerHTML = '<div class="empty"><span class="spinner dark"></span></div>';
    try {
      const session = await S.store.session();
      if (!session) return viewLogin();
      S.user = session.user?.email;
      // Bảng của Vòng 2 có thể chưa được tạo trên Supabase: vẫn mở app, báo ở trang Vay & Gửi
      const soft = (p, fallback) => p.catch((e) => { S.finErr = e.message; return fallback; });
      [S.cats, S.txs, S.debts, S.settings, S.trades, S.assets] = await Promise.all([
        S.store.listCategories(), S.store.listTransactions(),
        soft(S.store.listDebts(), []), soft(S.store.getSettings(), {}),
        S.store.listTrades().catch((e) => { S.stkErr = e.message; return []; }),
        S.store.listAssets().catch((e) => { S.astErr = e.message; return []; }),
      ]);
      recordNet().catch(() => {});
      $('#nav').classList.remove('hidden');
      $('#gear').classList.remove('hidden');
      const v = location.hash.slice(1);
      go(VIEWS[v] ? v : 'dashboard');
    } catch (e) {
      main.innerHTML = `<div class="card empty">Không tải được dữ liệu: ${esc(e.message)}</div>`;
    }
  }

  if (!window.Chart || !window.XLSX) {
    main.innerHTML = '<div class="card empty">Không tải được thư viện. Kiểm tra kết nối mạng rồi tải lại trang.</div>';
  } else {
    Chart.defaults.font.family = chartFont.family;
    boot();
  }
})();
