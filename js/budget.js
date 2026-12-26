// Vy Wallet — Vòng 5: ngân sách theo tháng kiểu "phong bì", dịp đặc biệt, Tết, làm tròn 10.000đ, chốt tháng.
// Hàm thuần, có test trong tests/test.html
window.VyBudget = (() => {
  const STEP = 10000;
  const pad = (n) => String(n).padStart(2, '0');
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const dim = (key) => { const [y, m] = key.split('-').map(Number); return new Date(y, m, 0).getDate(); };
  const shift = (key, n) => { const [y, m] = key.split('-').map(Number); const d = new Date(y, m - 1 + n, 1); return `${d.getFullYear()}-${pad(d.getMonth() + 1)}`; };

  // Làm tròn LÊN tới bội số 10.000đ: 47.500 → 50.000; 40.000 giữ nguyên; số âm/0 → 0
  const roundUp = (n, step = STEP) => { const v = Math.round(Number(n) || 0); return v > 0 ? Math.ceil(v / step) * step : 0; };

  // Ngày mùng 1 Tết Nguyên đán (dương lịch, theo lịch Việt Nam)
  const TET = {
    2025: '2025-01-29', 2026: '2026-02-17', 2027: '2027-02-06', 2028: '2028-01-26', 2029: '2029-02-13',
    2030: '2030-02-03', 2031: '2031-01-23', 2032: '2032-02-11', 2033: '2033-01-31', 2034: '2034-02-19',
    2035: '2035-02-08', 2036: '2036-01-28', 2037: '2037-02-15', 2038: '2038-02-04', 2039: '2039-01-24', 2040: '2040-02-12',
  };
  const TET_LEAD_DAYS = 7; // tiền Tết thường đưa trước Tết: tính vào tháng của ngày (mùng 1 − 7 ngày)
  function tetGiftDate(year) {
    if (!TET[year]) return null;
    const [y, m, d] = TET[year].split('-').map(Number);
    return iso(new Date(y, m - 1, d - TET_LEAD_DAYS));
  }

  // Các dịp rơi vào tháng key. Dịp: { id, name, type: 'birthday'|'tet'|'custom', month, day, year?, amount, category_id? }
  // birthday/custom lặp lại mỗi năm; custom có year thì chỉ một lần.
  function eventsInMonth(events, key) {
    const [y, m] = key.split('-').map(Number);
    const out = [];
    for (const e of events || []) {
      if (!(Number(e.amount) > 0)) continue;
      let date = null;
      if (e.type === 'tet') {
        const g = tetGiftDate(y + (m === 12 ? 1 : 0));
        if (g && g.slice(0, 7) === key) date = g;
      } else if (Number(e.month) === m && (!e.year || Number(e.year) === y)) {
        date = `${key}-${pad(Math.min(Math.max(1, Number(e.day) || 1), dim(key)))}`;
      }
      if (date) out.push({ ...e, amount: Number(e.amount), date });
    }
    return out.sort((a, b) => a.date.localeCompare(b.date));
  }

  // Đề xuất theo công thức (dùng khi chưa có AI): trung bình các tháng trước đã có ghi chép (tối đa 3), làm tròn lên.
  // Danh mục chưa có lịch sử thì dùng fallback (hạn mức cũ). Danh mục "Dịp đặc biệt" do danh sách dịp quyết định.
  function suggest({ txs, key, catIds, fallback = {}, skip = [] }) {
    const months = [1, 2, 3].map((i) => shift(key, -i)).filter((k) => txs.some((t) => t.date.startsWith(k)));
    const lines = {}, basis = {};
    for (const id of catIds) {
      if (skip.includes(id)) continue;
      const per = months.map((k) => txs.filter((t) => t.kind === 'expense' && t.category_id === id && t.date.startsWith(k)).reduce((s, t) => s + Number(t.amount), 0));
      const avg = months.length ? per.reduce((s, v) => s + v, 0) / months.length : 0;
      lines[id] = months.length ? roundUp(avg) : roundUp(fallback[id] || 0);
      basis[id] = { avg: Math.round(avg), months: months.length, perMonth: per };
    }
    return { lines, basis, months };
  }

  // Mức cảnh báo một phong bì. lenient (ăn uống): chỉ báo khi đã vượt.
  function level(spent, total, lenient = false) {
    if (!(total > 0)) return spent > 0 ? 'unplanned' : 'none';
    if (spent > total) return 'over';
    if (!lenient && spent >= total * 0.8) return 'warn';
    return 'ok';
  }

  // Phong bì từng danh mục chi trong tháng: số chừa (lines) + các dịp gán vào danh mục đó − đã chi
  function envelopes({ lines = {}, events = [], txs, key, catIds, specialId = null, lenient = [] }) {
    const monthTx = txs.filter((t) => t.kind === 'expense' && t.date.startsWith(key));
    const rows = [];
    for (const id of catIds) {
      const evs = events.filter((e) => (e.category_id || specialId) === id);
      const planned = Number(lines[id]) || 0;
      const evSum = evs.reduce((s, e) => s + e.amount, 0);
      const total = planned + evSum;
      const items = monthTx.filter((t) => t.category_id === id && t.source !== 'adjust');
      const spent = monthTx.filter((t) => t.category_id === id).reduce((s, t) => s + Number(t.amount), 0);
      if (!total && !spent) continue;
      let lv = level(spent, total, lenient.includes(id));
      // Khoản trả một lần trong tháng (hóa đơn, trả nợ) mà chưa vượt thì không cần báo "sắp hết"
      if (lv === 'warn' && items.length <= 1) lv = 'ok';
      rows.push({ id, planned, events: evs, evSum, total, spent, left: total - spent, pct: total > 0 ? spent / total : null, level: lv, count: items.length });
    }
    const sum = (f) => rows.reduce((s, r) => s + r[f], 0);
    return { rows, total: sum('total'), spent: sum('spent'), left: sum('total') - sum('spent') };
  }

  // Còn được tiêu bao nhiêu mỗi ngày tới hết tháng (tính cả hôm nay). Tháng đã qua: null.
  function perDay(left, key, today) {
    const tk = today.slice(0, 7);
    if (key < tk) return null;
    const days = key === tk ? dim(key) - Number(today.slice(8, 10)) + 1 : dim(key);
    return { days, amount: left > 0 ? Math.floor(left / days / 1000) * 1000 : 0 };
  }

  // Thông báo sau khi lưu một khoản chi (null nếu chưa cần báo)
  function alertText(env, name) {
    if (!env) return null;
    const f = (n) => `${Math.round(n).toLocaleString('vi-VN')}đ`;
    if (env.level === 'over') return { err: true, text: `${name} đã vượt ${f(-env.left)} (chi ${f(env.spent)} / ${f(env.total)})` };
    if (env.level === 'warn') return { err: false, text: `${name} đã dùng ${Math.round(env.pct * 100)}%, còn ${f(env.left)}` };
    return null;
  }

  // Chốt tháng: chị nhập tổng chi thực tế từng danh mục → lệch tiền lẻ (thực tế − đã ghi) và tiền dư để dành
  function close(rows, actual) {
    const out = rows.map((r) => {
      const a = actual[r.id] === undefined || actual[r.id] === '' ? r.spent : Math.round(Number(actual[r.id]) || 0);
      return { id: r.id, total: r.total, recorded: r.spent, actual: a, diff: a - r.spent, left: r.total - a };
    });
    const total = out.reduce((s, r) => s + r.total, 0);
    const act = out.reduce((s, r) => s + r.actual, 0);
    return { rows: out, diff: out.reduce((s, r) => s + r.diff, 0), total, actual: act, saved: Math.max(0, total - act), over: Math.max(0, act - total) };
  }

  return { STEP, TET, TET_LEAD_DAYS, roundUp, tetGiftDate, eventsInMonth, suggest, level, envelopes, perDay, alertText, close };
})();
