// Vy Wallet — Vòng 4: tài sản ròng, vàng/USD, chi tiêu bất thường, tiền nhàn rỗi.
// Mọi số tiền tính bằng đồng, làm tròn tới đồng.
window.VyAsset = (() => {
  const round = Math.round;
  const DAY = 86400000;
  const toDate = (iso) => new Date(`${iso}T00:00:00Z`);
  const days = (a, b) => Math.round((toDate(b) - toDate(a)) / DAY);
  const addMonths = (iso, n) => {
    const d = toDate(iso);
    const day = d.getUTCDate();
    d.setUTCDate(1);
    d.setUTCMonth(d.getUTCMonth() + n);
    const last = new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 0)).getUTCDate();
    d.setUTCDate(Math.min(day, last));
    return d.toISOString().slice(0, 10);
  };

  const KINDS = {
    cash: 'Tiền & tài khoản',
    deposit: 'Sổ tiết kiệm',
    stocks: 'Chứng khoán',
    gold: 'Vàng nhẫn 9999',
    usd: 'USD',
    other: 'Tài sản khác',
  };
  const UNITS = { gold: 'chỉ', usd: 'USD' };

  // Sổ tiết kiệm: gốc + lãi dồn tích tới hôm nay (lãi đơn, số ngày/365), dừng ở ngày đáo hạn
  function depositValue(a, today) {
    const amount = Number(a.amount) || 0;
    if (!a.start_date || !a.term_months) return { value: amount, interest: 0, maturity: null, matured: false, atMaturity: amount };
    const maturity = addMonths(a.start_date, Number(a.term_months));
    const termDays = days(a.start_date, maturity);
    const elapsed = Math.max(0, Math.min(days(a.start_date, today), termDays));
    const rate = (Number(a.rate) || 0) / 100;
    const interest = round(amount * rate * elapsed / 365);
    return { value: amount + interest, interest, maturity, matured: today >= maturity, atMaturity: amount + round(amount * rate * termDays / 365) };
  }

  // Giá trị một tài sản. prices: { gold: { price, date }, usd: { price, date } }
  function value(a, prices = {}, today) {
    const qty = Number(a.quantity) || 0;
    if (a.type === 'deposit') return { value: depositValue(a, today).value, priced: true };
    if (a.type === 'gold' || a.type === 'usd') {
      const p = Number(prices[a.type]?.price) || 0;
      const cost = round(qty * (Number(a.buy_price) || 0));
      if (!p) return { value: cost, priced: false, cost, unrealized: null };
      const v = round(qty * p);
      return { value: v, priced: true, cost, unrealized: cost ? v - cost : null };
    }
    return { value: Number(a.amount) || 0, priced: true };
  }

  // Tài sản ròng = tổng tài sản − dư nợ còn lại
  function netWorth({ assets = [], prices = {}, stocksValue = 0, debts = 0, today }) {
    const byKind = { cash: 0, deposit: 0, stocks: round(stocksValue) || 0, gold: 0, usd: 0, other: 0 };
    const missing = new Set();
    for (const a of assets) {
      const v = value(a, prices, today);
      byKind[a.type] = (byKind[a.type] || 0) + v.value;
      if (!v.priced && (Number(a.quantity) || 0) > 0) missing.add(a.type);
    }
    const total = Object.values(byKind).reduce((s, v) => s + v, 0);
    const d = round(debts) || 0;
    return { byKind, total, debts: d, net: total - d, missing: [...missing] };
  }

  // Lưu lịch sử tài sản ròng theo tháng (giữ 60 tháng gần nhất)
  function snapshot(history = {}, monthKey, nw) {
    const prev = history[monthKey];
    if (prev && prev.net === nw.net && prev.total === nw.total && prev.debts === nw.debts) return null;
    const next = { ...history, [monthKey]: { total: nw.total, debts: nw.debts, net: nw.net } };
    const keys = Object.keys(next).sort();
    keys.slice(0, Math.max(0, keys.length - 60)).forEach((k) => delete next[k]);
    return next;
  }

  // ---------- Chi tiêu bất thường ----------
  const prevMonths = (key, n) => {
    const out = [];
    const [y, m] = key.split('-').map(Number);
    for (let k = 1; k <= n; k++) {
      const d = new Date(Date.UTC(y, m - 1 - k, 1));
      out.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
    }
    return out;
  };
  const median = (arr) => {
    const s = arr.slice().sort((a, b) => a - b);
    const n = s.length;
    return n ? (n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2) : 0;
  };

  // So tháng đang xem với trung bình 3 tháng trước.
  // Tháng hiện tại được ước tính tới cuối tháng theo nhịp chi (khi đã qua ít nhất 7 ngày).
  // skip: danh sách category_id không xét (ví dụ Trả nợ — đã có trang riêng).
  function anomalies(txs, monthKey, today, { ratio = 1.3, minDiff = 300000, bigMin = 1000000, bigTimes = 3, skip = [] } = {}) {
    const exp = txs.filter((t) => t.kind === 'expense' && !t.debt_id && !skip.includes(t.category_id));
    // Chỉ tính những tháng trước đã có ghi chép (tháng trước khi bắt đầu dùng app không bị coi là chi 0đ)
    const prev = prevMonths(monthKey, 3).filter((k) => txs.some((t) => t.date.startsWith(k)));
    if (!prev.length) return [];
    const isCurrent = today.slice(0, 7) === monthKey;
    const [y, m] = monthKey.split('-').map(Number);
    const dim = new Date(Date.UTC(y, m, 0)).getUTCDate();
    const elapsed = isCurrent ? Number(today.slice(8, 10)) : dim;
    const scale = isCurrent && elapsed >= 7 ? dim / elapsed : 1;
    const cur = exp.filter((t) => t.date.startsWith(monthKey));
    const out = [];
    const cats = [...new Set(cur.map((t) => t.category_id))];
    for (const id of cats) {
      const items = cur.filter((t) => t.category_id === id);
      const spent = items.reduce((s, t) => s + t.amount, 0);
      const perMonth = prev.map((k) => exp.filter((t) => t.category_id === id && t.date.startsWith(k)).reduce((s, t) => s + t.amount, 0));
      const months = perMonth.filter((v) => v > 0).length;
      const avg = round(perMonth.reduce((s, v) => s + v, 0) / prev.length);
      // Chỉ ước tính theo nhịp với khoản chi rải rác trong tháng (từ 4 lần); khoản cố định như hóa đơn giữ nguyên
      const projected = items.length >= 4 ? round(spent * scale) : spent;
      const est = items.length >= 4 && scale !== 1;
      if (months === 0) {
        if (spent >= 500000) out.push({ type: 'new', category_id: id, spent, projected, avg: 0, diff: spent });
        continue;
      }
      if (months >= Math.min(2, prev.length) && projected > avg * ratio && projected - avg >= minDiff) {
        out.push({ type: 'rising', category_id: id, spent, projected, avg, diff: projected - avg, pct: (projected - avg) / avg, estimated: est });
      }
    }
    // Khoản chi lớn bất thường trong tháng
    for (const t of cur) {
      if (t.amount < bigMin) continue;
      const hist = exp.filter((x) => x.category_id === t.category_id && prev.includes(x.date.slice(0, 7))).map((x) => x.amount);
      if (hist.length < 5) continue;
      const med = median(hist);
      if (t.amount >= med * bigTimes) out.push({ type: 'big', category_id: t.category_id, tx: t, median: round(med), diff: t.amount - round(med) });
    }
    const order = { rising: 0, big: 1, new: 2 };
    return out.sort((a, b) => order[a.type] - order[b.type] || b.diff - a.diff);
  }

  // ---------- Tiền nhàn rỗi ----------
  // surplus: tiền dư mỗi tháng (thu − chi; chi đã gồm khoản trả nợ hằng tháng).
  // liquid: tiền đang nằm ở tài khoản/ví (không kỳ hạn).
  // Thứ tự gợi ý: 1) lấp quỹ dự phòng; 2) phần tiền rảnh trong tài khoản vượt quỹ dự phòng + 1 tháng chi tiêu → nên gửi có kỳ hạn.
  function idle({ avgIncome = 0, avgExpense = 0, emergencyTarget = 0, emergencyCurrent = 0, liquid = 0, savingsPct = 0, nonTermPct = 0 }) {
    const surplus = round(avgIncome - avgExpense);
    const gap = Math.max(0, round(emergencyTarget - emergencyCurrent));
    const toEmergency = surplus > 0 ? Math.min(surplus, gap) : 0;
    const restSurplus = Math.max(0, surplus - toEmergency);
    // Tiền trong tài khoản không thuộc quỹ dự phòng, chừa 1 tháng chi tiêu để xoay vòng
    const idleCash = Math.max(0, round(liquid - avgExpense));
    const lostPerYear = round(idleCash * Math.max(0, savingsPct - nonTermPct) / 100);
    return {
      surplus,
      emergencyGap: gap,
      emergencyPct: emergencyTarget ? Math.min(1, emergencyCurrent / emergencyTarget) : 0,
      monthsToFill: gap ? (surplus > 0 ? Math.ceil(gap / surplus) : null) : 0,
      toEmergency,
      restSurplus,
      idleCash,
      lostPerYear,
    };
  }

  // Giá vàng 1 chỉ: gõ "8.450" (nghìn đồng) hay "8.450.000" đều được; số từ 50 triệu trở lên hiểu là giá 1 lượng (10 chỉ)
  function goldPerChi(v) {
    let n = Number(v) || 0;
    if (n <= 0) return 0;
    if (n < 100000) n *= 1000;
    if (n >= 50000000) n /= 10;
    return round(n);
  }
  // Tỷ giá USD: "26,3" (nghìn đồng) hay "26.300" đều được
  function usdRate(v) {
    let n = Number(v) || 0;
    if (n <= 0) return 0;
    if (n < 1000) n *= 1000;
    return round(n);
  }

  return { KINDS, UNITS, goldPerChi, usdRate, addMonths, depositValue, value, netWorth, snapshot, anomalies, idle, median };
})();
