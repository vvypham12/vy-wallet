// Vy Wallet — kế hoạch chi tiêu nhập từ tệp JSON (Vòng 6): insight, mốc kiểm tra, câu hỏi, phong bì theo hạn mức ngày, quy tắc báo đỏ
window.VyPlan = (() => {
  const C = window.VyCalc;
  const B = window.VyBudget;
  const SEV = { critical: 0, warning: 1, info: 2 };
  const iso = (s) => (C.isValidISODate(s) ? s : null);
  const str = (s, n = 300) => String(s ?? '').trim().slice(0, n);
  const num = (v) => (Number.isFinite(Number(v)) ? Math.round(Number(v)) : 0);
  const arr = (a) => (Array.isArray(a) ? a : []);
  const monthEnd = (key) => `${key}-${String(C.daysInMonth(key)).padStart(2, '0')}`;

  // Đọc và làm sạch tệp kế hoạch. Chỉ giữ phần app cần (không lưu số dư từng tài khoản).
  function parse(data) {
    if (!data || typeof data !== 'object' || data.app !== 'vy-wallet-plan') throw new Error('Tệp này không phải kế hoạch Vy Wallet (cần "app": "vy-wallet-plan")');
    const start = iso(data.meta?.period?.start), end = iso(data.meta?.period?.end);
    if (!start || !end || end < start) throw new Error('Tệp thiếu thời gian kế hoạch (meta.period.start / end)');
    const scs = arr(data.scenarios);
    const sc = scs.find((s) => s?.id === data.activeScenarioId) || scs.find((s) => s?.recommended) || scs[0];
    if (!sc) throw new Error('Tệp chưa có phương án nào (scenarios)');
    const bal = Object.entries(sc.expectedBalanceExcludingCakeAndCimb || {}).filter(([d, v]) => iso(d) && Number.isFinite(Number(v)));
    const low = bal.length ? bal.reduce((m, [d, v]) => (Number(v) < m.amount ? { date: d, amount: num(v) } : m), { date: bal[0][0], amount: num(bal[0][1]) }) : null;
    const map = {};
    for (const [k, v] of Object.entries(data.categoryMap || {})) if (typeof v === 'string') map[str(k, 40)] = str(v, 40);
    return {
      version: 1,
      asOf: iso(data.meta?.asOf) || start,
      start, end,
      cutoff: iso(data.cutoff),
      scenario: {
        id: str(sc.id, 60), name: str(sc.name, 120) || 'Kế hoạch',
        food: num(sc.dailyLimitByCategory?.food), other: num(sc.dailyLimitByCategory?.other), daily: num(sc.dailyLimit),
        canKeepCake: sc.canKeepCake === true ? true : sc.canKeepCake === false ? false : null,
        low,
      },
      budgets: arr(sc.budgets).map((b) => ({ start: iso(b?.start), end: iso(b?.end), days: num(b?.days), food: num(b?.food), other: num(b?.other) })).filter((b) => b.start && b.end),
      planned: arr(sc.plannedTransactions).map((t) => ({ id: str(t?.id, 60), date: iso(t?.date), name: str(t?.name, 120), category: str(t?.category, 40), amount: num(t?.amount), status: str(t?.status, 20) })).filter((t) => t.date && t.amount),
      insights: arr(data.insights).map((x) => ({ severity: SEV[x?.severity] !== undefined ? x.severity : 'info', text: str(x?.text, 400) })).filter((x) => x.text),
      checkpoints: arr(data.checkpoints).map((c) => ({ date: iso(c?.date), check: str(c?.check, 300), ifFailed: str(c?.ifFailed, 400) })).filter((c) => c.date && c.check).sort((a, b) => a.date.localeCompare(b.date)),
      questions: arr(data.openQuestions).map((q) => str(q, 300)).filter(Boolean),
      rules: arr(data.rules).map((r) => ({ id: str(r?.id, 60), name: str(r?.name, 120), until: iso(r?.until), alert: str(r?.alert, 200) })).filter((r) => r.name && r.until),
      categoryMap: map,
      fixedCategories: arr(data.fixedCategories).map((s) => str(s, 40)).filter(Boolean),
      foodCategories: arr(data.foodCategories).map((s) => str(s, 40)).filter(Boolean),
      lockedNote: str(data.lockedNote, 120),
    };
  }

  const active = (p, today) => !!p && today <= p.end;
  const sortInsights = (list) => [...arr(list)].sort((a, b) => SEV[a.severity] - SEV[b.severity]);

  // Mốc kiểm tra: khóa theo ngày + nội dung để nhập tệp mới vẫn giữ dấu tick
  const cpKey = (c) => `${c.date}|${c.check}`;
  function cpStatus(c, state, today) {
    if (state?.[cpKey(c)]?.done) return 'done';
    return c.date < today ? 'overdue' : c.date === today ? 'today' : 'upcoming';
  }
  const nextCheckpoint = (p, state, today) => arr(p?.checkpoints).find((c) => cpStatus(c, state, today) !== 'done') || null;

  // Tháng được kế hoạch phủ trọn (từ ngày 1 đến ngày cuối): chỉ những tháng này mới tự lập phong bì
  const fullMonths = (p) => arr(p?.budgets).filter((b) => b.start.endsWith('-01') && b.end === monthEnd(b.start.slice(0, 7))).map((b) => b.start.slice(0, 7));

  // Phong bì một tháng: ăn uống theo hạn mức ngày, phần chi khác chia theo tỷ lệ chi 3 tháng gần nhất,
  // cộng thêm các khoản chi cố định của kế hoạch (tiền nhà, trả góp, bảo hiểm...) vào đúng danh mục.
  function monthLines({ plan, key, foodId, flexIds, weights, fallbackId, catIdOf }) {
    const b = arr(plan?.budgets).find((x) => x.start.slice(0, 7) === key);
    const lines = {}, reasons = {};
    if (!b) return { lines, reasons };
    const daily = (v) => (b.days ? `${C.formatVND(Math.round(v / b.days))}/ngày × ${b.days} ngày` : C.formatVND(v));
    if (foodId && b.food > 0) { lines[foodId] = B.roundUp(b.food); reasons[foodId] = `Kế hoạch: ${daily(b.food)}`; }
    const ids = arr(flexIds).filter((id) => id !== foodId);
    const wsum = ids.reduce((s, id) => s + Math.max(0, weights?.[id] || 0), 0);
    if (b.other > 0) {
      if (wsum > 0) {
        for (const id of ids) {
          const w = Math.max(0, weights[id] || 0);
          if (!w) continue;
          lines[id] = (lines[id] || 0) + B.roundUp((b.other * w) / wsum);
          reasons[id] = `Chi khác ${daily(b.other)}, phần ${Math.round((w / wsum) * 100)}%`;
        }
      } else if (fallbackId) {
        lines[fallbackId] = (lines[fallbackId] || 0) + B.roundUp(b.other);
        reasons[fallbackId] = `Chi khác ${daily(b.other)}`;
      }
    }
    for (const t of arr(plan.planned)) {
      if (t.amount >= 0 || !t.date.startsWith(key)) continue;
      const id = catIdOf(plan.categoryMap[t.category] || 'Khác');
      if (!id) continue;
      lines[id] = (lines[id] || 0) + B.roundUp(-t.amount);
      const note = `${t.name} ${C.formatShort(-t.amount)}`;
      reasons[id] = reasons[id] ? `${reasons[id]} + ${note}` : `Kế hoạch: ${note}`;
    }
    return { lines, reasons };
  }

  // Khoản chi cố định của kế hoạch trong tháng mà chưa thấy giao dịch trả (cùng danh mục, cùng tháng, số tiền từ 90% trở lên).
  // Dùng để tính "Mỗi ngày còn" không lẫn tiền nhà, trả góp, phẫu thuật... chưa trả.
  function unpaidFixed({ plan, key, txs, catIdOf }) {
    const used = new Set();
    const out = [];
    for (const t of arr(plan?.planned)) {
      if (t.amount >= 0 || !t.date.startsWith(key)) continue;
      const id = catIdOf(plan.categoryMap[t.category] || 'Khác');
      const need = -t.amount;
      const paid = arr(txs).find((x, i) => !used.has(i) && x.kind === 'expense' && x.source !== 'adjust' && x.category_id === id && String(x.date).startsWith(key) && Number(x.amount) >= need * 0.9 && used.add(i));
      if (!paid) out.push({ ...t, category_id: id, amount: need });
    }
    return out;
  }

  // Kế hoạch có khoản Tết riêng thì dịp Tết cố định trong thời gian kế hoạch bị thay bằng số của kế hoạch
  const hasTet = (p) => arr(p?.planned).some((t) => t.id === 'tet' || /\btet\b/.test(C.normalize(t.name)));

  // Từ khóa nhận biết giao dịch vi phạm quy tắc (so trên ghi chú + tên danh mục, đã bỏ dấu)
  const RULE_KEYS = {
    bnpl: { any: ['tra sau', 'paylater', 'spaylater', 'spay later', 'lazpaylater', 'kredivo', 'fundiin', 'muadee', 'atome', 'mua truoc tra sau'], skipCats: ['tra no'] },
    'lock-cake': { all: [['cake'], ['rut', 'tat toan', 'rut truoc', 'rut so']] },
    'no-stock': { all: [['nap', 'chuyen', 'nop'], ['chung khoan', 'ck', 'ssi', 'vps', 'tcbs', 'vndirect', 'hsc', 'mbs', 'dnse', 'entrade', 'vcbs', 'fpts', 'kis']] },
    'no-trip-deposit': { all: [['coc', 'dat coc', 'tour', 've may bay', 've'], ['han', 'han quoc', 'korea', 'seoul', 'busan', 'jeju', 'incheon']] },
  };
  const has = (text, kw) => ` ${text} `.includes(` ${kw} `);
  function matchRule(rule, text, cat) {
    const k = RULE_KEYS[rule.id];
    if (!k) return false;
    if (k.skipCats?.includes(cat)) return false;
    if (k.any) return k.any.some((w) => has(text, w));
    return k.all.every((group) => group.some((w) => has(text, w)));
  }
  // Quy tắc bị vi phạm bởi một giao dịch (chỉ tính giao dịch trong thời gian quy tắc còn hiệu lực)
  function ruleHits(p, tx, catName = '') {
    if (!p || !tx?.date || tx.source === 'adjust') return [];
    const cat = C.normalize(catName);
    const text = C.normalize(`${tx.note || ''} ${catName}`);
    return arr(p.rules).filter((r) => tx.date >= p.start && tx.date <= r.until && matchRule(r, text, cat));
  }

  return { parse, active, sortInsights, cpKey, cpStatus, nextCheckpoint, fullMonths, monthLines, unpaidFixed, hasTet, ruleHits, RULE_KEYS };
})();
