// Vy Wallet — Vòng 2: tính toán khoản nợ, khoản vay, gửi tiết kiệm và so sánh "trả nợ sớm hay gửi tiết kiệm".
// Mọi số tiền làm tròn tới đồng. Lãi suất nhập theo %/năm.
window.VyFin = (() => {
  const round = (n) => Math.round(n);
  const monthly = (annualPct) => (Number(annualPct) || 0) / 100 / 12;

  // Bảng lãi suất tiết kiệm mẫu (gửi online, mặt bằng chung tháng 12/2026). Chỉ để tham khảo — chị sửa theo ngân hàng mình gửi.
  const SAMPLE_RATES = {
    asOf: '2026-12',
    nonTerm: 0.2, // không kỳ hạn — áp dụng khi rút trước hạn
    terms: [
      { months: 1, rate: 4.0 },
      { months: 3, rate: 4.5 },
      { months: 6, rate: 5.8 },
      { months: 9, rate: 5.9 },
      { months: 12, rate: 6.2 },
      { months: 18, rate: 6.3 },
      { months: 24, rate: 6.4 },
    ],
  };

  const METHODS = {
    annuity: 'Góp đều mỗi tháng',
    declining: 'Gốc đều, lãi giảm dần',
    flat: 'Lãi trên dư nợ ban đầu',
  };

  // Góp đều mỗi tháng (gốc + lãi bằng nhau) theo công thức niên kim
  function annuityPayment(principal, annualPct, months) {
    const i = monthly(annualPct);
    if (!months) return 0;
    return i ? (principal * i) / (1 - (1 + i) ** -months) : principal / months;
  }

  // Lịch trả nợ cho khoản vay mới. method: annuity | declining | flat
  function schedule({ principal, annualPct, months, method = 'declining' }) {
    const i = monthly(annualPct);
    const pay = annuityPayment(principal, annualPct, months);
    const rows = [];
    let bal = principal;
    for (let k = 1; k <= months; k++) {
      const interest = method === 'flat' ? principal * i : bal * i;
      let princ = method === 'annuity' ? pay - interest : principal / months;
      if (k === months) princ = bal;
      bal -= princ;
      rows.push({ month: k, payment: round(princ + interest), principal: round(princ), interest: round(interest), balance: Math.max(0, round(bal)) });
    }
    const totalInterest = rows.reduce((s, r) => s + r.interest, 0);
    return {
      rows,
      totalInterest,
      totalPaid: principal + totalInterest,
      firstPayment: rows[0]?.payment || 0,
      lastPayment: rows[rows.length - 1]?.payment || 0,
      effectiveRate: method === 'flat' ? effectiveRate(principal, rows[0]?.payment || 0, months) : Number(annualPct) || 0,
    };
  }

  // Lãi suất thực %/năm của một khoản góp đều: tìm r sao cho niên kim với r ra đúng số tiền góp mỗi tháng
  function effectiveRate(principal, payment, months) {
    if (!(principal > 0) || !(months > 0) || payment * months <= principal) return 0;
    let lo = 0, hi = 500;
    for (let n = 0; n < 100; n++) {
      const mid = (lo + hi) / 2;
      if (annuityPayment(principal, mid, months) > payment) hi = mid; else lo = mid;
    }
    return Math.round(((lo + hi) / 2) * 100) / 100;
  }

  // Trả một khoản nợ đang có với số góp cố định mỗi tháng (+ trả thêm). Lãi tính trên dư nợ còn lại.
  function payoff({ balance, annualPct, payment, extra = 0, maxMonths = 600 }) {
    const i = monthly(annualPct);
    const pay = (Number(payment) || 0) + (Number(extra) || 0);
    let bal = balance;
    const rows = [];
    if (bal <= 0) return { months: 0, totalInterest: 0, rows, never: false };
    if (pay <= bal * i) return { months: Infinity, totalInterest: Infinity, rows, never: true };
    let totalInterest = 0;
    for (let k = 1; k <= maxMonths && bal > 0.5; k++) {
      const interest = bal * i;
      const p = Math.min(pay, bal + interest);
      bal = bal + interest - p;
      totalInterest += interest;
      rows.push({ month: k, payment: round(p), interest: round(interest), principal: round(p - interest), balance: Math.max(0, round(bal)) });
    }
    return { months: rows.length, totalInterest: round(totalInterest), rows, never: false };
  }

  const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86400000);

  // Tình trạng khoản nợ: từ dư nợ đã biết (balance tại balance_date), trừ dần các lần trả nợ sau ngày đó.
  // Lãi mỗi lần trả = dư nợ × lãi suất × số ngày / 365 (cách ngân hàng Việt Nam thường tính).
  function debtStatus(debt, payments, today) {
    const rate = (Number(debt.annual_rate) || 0) / 100;
    let bal = Number(debt.balance) || 0;
    let last = debt.balance_date;
    let paidPrincipal = 0, paidInterest = 0;
    const list = payments.filter((p) => p.date > debt.balance_date).sort((a, b) => a.date.localeCompare(b.date) || String(a.created_at).localeCompare(String(b.created_at)));
    const rows = list.map((p) => {
      const interest = round(bal * rate * Math.max(0, daysBetween(last, p.date)) / 365);
      const principal = p.amount - interest;
      bal = Math.max(0, bal - principal);
      last = p.date;
      paidPrincipal += principal; paidInterest += interest;
      return { id: p.id, date: p.date, amount: p.amount, interest, principal, balance: round(bal) };
    });
    const accrued = round(bal * rate * Math.max(0, daysBetween(last, today)) / 365);
    const original = Number(debt.original_amount) || Number(debt.balance) || 0;
    const plan = payoff({ balance: bal, annualPct: debt.annual_rate, payment: debt.monthly_payment });
    return {
      balance: round(bal),
      accrued,
      paidPrincipal: round(paidPrincipal),
      paidInterest: round(paidInterest),
      progress: original > 0 ? Math.min(1, Math.max(0, (original - bal) / original)) : 0,
      rows,
      plan,
    };
  }

  // Gửi tiết kiệm. payout: 'end' (lĩnh cuối kỳ) | 'monthly' (lĩnh lãi hàng tháng). periods: số kỳ tái tục liên tiếp.
  // Lĩnh cuối kỳ + tái tục: lãi kỳ trước nhập vào gốc kỳ sau. Lĩnh hàng tháng: lãi rút ra, không nhập gốc.
  function deposit({ amount, annualPct, months, payout = 'end', periods = 1 }) {
    const r = (Number(annualPct) || 0) / 100;
    const perTerm = r * months / 12;
    if (payout === 'monthly') {
      const monthlyPayout = round(amount * r / 12);
      const interest = monthlyPayout * months * periods;
      return { interest, final: amount + interest, monthlyPayout };
    }
    const final = round(amount * (1 + perTerm) ** periods);
    return { interest: final - amount, final, monthlyPayout: round((final - amount) / (months * periods)) };
  }

  // Rút trước hạn: chỉ hưởng lãi không kỳ hạn cho số tháng đã gửi
  const earlyWithdraw = ({ amount, nonTermPct, monthsHeld }) => round(amount * (Number(nonTermPct) || 0) / 100 * monthsHeld / 12);

  // So sánh các kỳ hạn trong cùng một khoảng thời gian (tái tục gốc + lãi)
  function compareTerms(amount, terms, horizon = 12) {
    return terms
      .filter((t) => t.months <= horizon && horizon % t.months === 0)
      .map((t) => ({ ...t, interest: deposit({ amount, annualPct: t.rate, months: t.months, periods: horizon / t.months }).interest }));
  }

  // Có dư mỗi tháng `extra`: trả nợ sớm hay gửi tiết kiệm? Mô phỏng từng tháng trong `horizon` tháng.
  // Cả hai cách đều chi đúng (góp + dư) mỗi tháng, chỉ khác chỗ để phần dư:
  //   prepay — trả thêm vào nợ (mất phí trả trước nếu có); trả xong nợ thì toàn bộ chuyển sang gửi tiết kiệm.
  //   save   — góp nợ đúng lịch, phần dư gửi tiết kiệm (lãi nhập gốc hàng tháng).
  // So sánh "tài sản ròng" cuối kỳ = tiền tiết kiệm − dư nợ còn lại.
  function simulate(mode, { balance, annualPct, payment, extra, savingsPct, prepayFeePct, horizon }) {
    const i = monthly(annualPct);
    const sr = monthly(savingsPct);
    const f = (Number(prepayFeePct) || 0) / 100;
    let bal = balance, sav = 0, interestPaid = 0, fees = 0, paidOffAt = null;
    for (let k = 1; k <= horizon; k++) {
      sav += sav * sr;
      let left = payment + extra;
      if (bal > 0) {
        const interest = bal * i;
        bal += interest;
        interestPaid += interest;
        const regular = Math.min(payment, bal);
        bal -= regular;
        left -= regular;
        if (mode === 'prepay' && bal > 0) {
          const pp = Math.min(bal, left / (1 + f));
          bal -= pp;
          fees += pp * f;
          left -= pp * (1 + f);
        }
        if (bal < 0.5) { bal = 0; paidOffAt = paidOffAt ?? k; }
      }
      sav += left;
    }
    return { savings: round(sav), debt: round(bal), net: round(sav - bal), interestPaid: round(interestPaid), fees: round(fees), paidOffAt };
  }

  function prepayVsSave({ balance, annualPct, payment, extra, savingsPct, prepayFeePct = 0, horizon = 12 }) {
    const args = { balance, annualPct, payment: Number(payment) || 0, extra: Number(extra) || 0, savingsPct, prepayFeePct, horizon };
    const prepay = simulate('prepay', args);
    const save = simulate('save', args);
    const base = payoff({ balance, annualPct, payment });
    const fast = payoff({ balance, annualPct, payment, extra });
    return {
      prepay,
      save,
      diff: prepay.net - save.net, // > 0: trả nợ sớm có lợi hơn
      better: prepay.net >= save.net ? 'prepay' : 'save',
      monthsEarlier: base.never || fast.never ? null : base.months - fast.months,
      lifetimeSaved: base.never || fast.never ? null : base.totalInterest - fast.totalInterest,
      base,
      fast,
    };
  }

  // Chi tiêu trung bình mỗi tháng của n tháng gần nhất đã kết thúc (bỏ tháng hiện tại chưa hết)
  function avgMonthly(txs, currentKey, kind = 'expense', n = 3) {
    const keys = [];
    for (let k = 1; k <= n; k++) {
      const [y, m] = currentKey.split('-').map(Number);
      const d = new Date(Date.UTC(y, m - 1 - k, 1));
      keys.push(`${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, '0')}`);
    }
    const sums = keys.map((key) => txs.filter((t) => t.kind === kind && t.date.startsWith(key)).reduce((s, t) => s + t.amount, 0));
    const used = sums.filter((v) => v > 0);
    return used.length ? round(used.reduce((s, v) => s + v, 0) / used.length) : 0;
  }

  // Quỹ dự phòng khẩn cấp
  function emergency({ avgExpense, months = 3, current = 0, monthlySurplus = 0 }) {
    const target = round(avgExpense * months);
    const gap = Math.max(0, target - (Number(current) || 0));
    return { target, gap, monthsToFill: gap && monthlySurplus > 0 ? Math.ceil(gap / monthlySurplus) : gap ? null : 0 };
  }

  return { SAMPLE_RATES, METHODS, annuityPayment, schedule, effectiveRate, payoff, debtStatus, deposit, earlyWithdraw, compareTerms, prepayVsSave, avgMonthly, emergency, daysBetween };
})();
