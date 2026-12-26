// Vy Wallet — các hàm tính toán thuần (không đụng giao diện), có test trong tests/test.html
window.VyCalc = (() => {
  const pad = (n) => String(n).padStart(2, '0');

  function todayISO(d = new Date()) {
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  const monthKey = (iso) => String(iso).slice(0, 7);

  function shiftMonth(key, n) {
    let [y, m] = key.split('-').map(Number);
    m += n;
    y += Math.floor((m - 1) / 12);
    m = ((((m - 1) % 12) + 12) % 12) + 1;
    return `${y}-${pad(m)}`;
  }

  function lastNMonths(key, n) {
    const out = [];
    for (let i = n - 1; i >= 0; i--) out.push(shiftMonth(key, -i));
    return out;
  }

  function daysInMonth(key) {
    const [y, m] = key.split('-').map(Number);
    return new Date(y, m, 0).getDate();
  }

  function monthLabel(key) {
    const [y, m] = key.split('-');
    return `Tháng ${Number(m)}/${y}`;
  }

  function formatVND(n, { sign = false } = {}) {
    const v = Math.round(Number(n) || 0);
    const s = Math.abs(v).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    const prefix = v < 0 ? '-' : sign && v > 0 ? '+' : '';
    return `${prefix}${s} ₫`;
  }

  function formatShort(n) {
    const v = Math.abs(Number(n) || 0);
    const sgn = n < 0 ? '-' : '';
    if (v >= 1e9) return `${sgn}${+(v / 1e9).toFixed(2)} tỷ`;
    if (v >= 1e6) return `${sgn}${+(v / 1e6).toFixed(1)} tr`;
    if (v >= 1e3) return `${sgn}${Math.round(v / 1e3)}k`;
    return `${sgn}${v}`;
  }

  // "1.250.000" → 1250000; "150k" → 150000; "1,5tr" → 1500000; "2 triệu" → 2000000
  function parseVND(input) {
    if (typeof input === 'number') return Number.isFinite(input) ? Math.round(input) : NaN;
    let s = String(input ?? '').toLowerCase().replace(/\s+/g, '').replace(/(vnđ|vnd|đ|₫|d)$/u, '');
    if (!s) return NaN;
    let mult = 1;
    const suf = s.match(/(k|nghìn|ngàn|tr|triệu|m|tỷ|ty|b)$/u);
    if (suf) {
      const u = suf[1];
      mult = ['k', 'nghìn', 'ngàn'].includes(u) ? 1e3 : ['tỷ', 'ty', 'b'].includes(u) ? 1e9 : 1e6;
      s = s.slice(0, -u.length).replace(',', '.');
      if ((s.match(/\./g) || []).length > 1) s = s.replace(/\./g, '');
    } else {
      s = s.replace(/[.,]/g, '');
    }
    if (!/^-?\d+(\.\d+)?$/.test(s)) return NaN;
    return Math.round(parseFloat(s) * mult);
  }

  function summarize(txs) {
    let income = 0, expense = 0;
    const byCategory = {};
    for (const t of txs) {
      const a = Number(t.amount) || 0;
      if (t.kind === 'income') income += a;
      else {
        expense += a;
        const k = t.category_id || 'none';
        byCategory[k] = (byCategory[k] || 0) + a;
      }
    }
    const net = income - expense;
    return { income, expense, net, savingsRate: income > 0 ? net / income : null, byCategory };
  }

  const inMonth = (txs, key) => txs.filter((t) => monthKey(t.date) === key);

  function budgetLevel(spent, budget) {
    if (!budget || budget <= 0) return 'none';
    const r = spent / budget;
    if (r >= 1) return 'over';
    if (r >= 0.8) return 'warn';
    return 'ok';
  }

  function pctChange(cur, prev) {
    if (!prev) return null;
    return (cur - prev) / prev;
  }

  // Tuần trong tháng: ngày 1–7 → 0, 8–14 → 1, 15–21 → 2, 22–28 → 3, 29–31 → 4
  const weekIndex = (iso) => Math.min(4, Math.floor((Number(String(iso).slice(8, 10)) - 1) / 7));

  function weeklyByCategory(txs, key, categoryId) {
    const out = [0, 0, 0, 0, 0];
    for (const t of txs) {
      if (t.kind !== 'expense' || monthKey(t.date) !== key || t.category_id !== categoryId) continue;
      out[weekIndex(t.date)] += Number(t.amount) || 0;
    }
    return daysInMonth(key) > 28 ? out : out.slice(0, 4);
  }

  // Ngân sách đã dùng bao nhiêu so với số ngày đã trôi qua trong tháng
  function budgetPace(spent, budget, key, today = todayISO()) {
    if (!budget) return null;
    const dim = daysInMonth(key);
    let day = dim;
    if (monthKey(today) === key) day = Number(today.slice(8, 10));
    else if (key > monthKey(today)) day = 0;
    const expected = (budget * day) / dim;
    return { expected, ahead: spent - expected, projected: day ? (spent / day) * dim : 0 };
  }

  const normalize = (s) =>
    String(s ?? '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, ' ').trim();

  function fingerprint(t) {
    return `${t.date}|${t.kind}|${Math.round(Number(t.amount))}|${normalize(t.note).slice(0, 40)}`;
  }

  // Với mỗi giao dịch mới: 'exact' (trùng hẳn), 'possible' (cùng ngày, loại, số tiền), hoặc null
  function findDuplicates(newTxs, existing) {
    const exact = new Set(existing.map(fingerprint));
    const loose = new Set(existing.map((t) => `${t.date}|${t.kind}|${Math.round(Number(t.amount))}`));
    const seen = new Set();
    return newTxs.map((t) => {
      const fp = fingerprint(t);
      const lk = `${t.date}|${t.kind}|${Math.round(Number(t.amount))}`;
      let r = null;
      if (exact.has(fp) || seen.has(fp)) r = 'exact';
      else if (loose.has(lk)) r = 'possible';
      seen.add(fp);
      return r;
    });
  }

  function isValidISODate(s) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(s))) return false;
    const [y, m, d] = s.split('-').map(Number);
    const dt = new Date(y, m - 1, d);
    return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
  }

  // "25/12/2026", "25-12-2026", "2026-12-25", số ngày của Excel → "2026-12-25"
  function parseDate(v) {
    if (v instanceof Date && !isNaN(v)) return todayISO(v);
    if (typeof v === 'number' && v > 20000 && v < 80000) {
      const d = new Date(Math.round((v - 25569) * 86400 * 1000));
      return `${d.getUTCFullYear()}-${pad(d.getUTCMonth() + 1)}-${pad(d.getUTCDate())}`;
    }
    const s = String(v ?? '').trim();
    let m = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
    if (m) { const r = `${m[1]}-${pad(m[2])}-${pad(m[3])}`; return isValidISODate(r) ? r : null; }
    m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/);
    if (m) {
      const y = m[3].length === 2 ? `20${m[3]}` : m[3];
      const r = `${y}-${pad(m[2])}-${pad(m[1])}`;
      return isValidISODate(r) ? r : null;
    }
    return null;
  }

  return {
    todayISO, monthKey, shiftMonth, lastNMonths, daysInMonth, monthLabel,
    formatVND, formatShort, parseVND, summarize, inMonth, budgetLevel, pctChange,
    weekIndex, weeklyByCategory, budgetPace, normalize, fingerprint, findDuplicates,
    isValidISODate, parseDate,
  };
})();
