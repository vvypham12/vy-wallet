// Vy Wallet — Vòng 3: tính danh mục cổ phiếu Việt Nam.
// Giá vốn bình quân gia quyền (gồm phí mua), như cách các công ty chứng khoán Việt Nam hiển thị.
// Mọi số tiền tính bằng đồng, làm tròn tới đồng.
window.VyStock = (() => {
  const round = Math.round;

  // Mặc định: phí giao dịch 0,15%/lệnh, thuế bán 0,1% giá trị bán, thuế cổ tức tiền mặt 5%
  const DEFAULT_FEES = { feePct: 0.15, sellTaxPct: 0.1, divTaxPct: 5 };

  const SIDES = {
    opening: 'Số dư đầu',
    buy: 'Mua',
    sell: 'Bán',
    dividend_cash: 'Cổ tức tiền',
    dividend_stock: 'Cổ tức cổ phiếu',
  };

  const normSymbol = (s) => String(s || '').toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 10);
  const validSymbol = (s) => /^[A-Z0-9]{2,10}$/.test(s);

  // Giá cổ phiếu: app chứng khoán thường hiện theo nghìn đồng ("25,3" = 25.300 đ).
  // "25.300" / "25,300" (có dấu phân cách hàng nghìn) = 25.300 đ. Số dưới 1.000 hiểu là nghìn đồng.
  function parsePrice(v) {
    if (typeof v === 'number') return v > 0 ? round(v < 1000 ? v * 1000 : v) : NaN;
    const s = String(v ?? '').trim().toLowerCase().replace(/\s|đ|vnd/g, '');
    if (!s) return NaN;
    let n;
    if (/^\d{1,3}([.,]\d{3})+$/.test(s)) n = Number(s.replace(/[.,]/g, ''));
    else if (/^\d+([.,]\d+)?$/.test(s)) n = Number(s.replace(',', '.'));
    else return NaN;
    if (!(n > 0)) return NaN;
    return round(n < 1000 ? n * 1000 : n);
  }

  // Phí và thuế của một lệnh
  function tradeCosts(side, quantity, price, fees = DEFAULT_FEES) {
    const value = (Number(quantity) || 0) * (Number(price) || 0);
    const fee = side === 'buy' || side === 'sell' ? round(value * fees.feePct / 100) : 0;
    const tax = side === 'sell' ? round(value * fees.sellTaxPct / 100) : 0;
    return { value, fee, tax };
  }

  // Cổ tức tiền mặt: tổng trước thuế và thực nhận
  function cashDividend(shares, perShare, fees = DEFAULT_FEES) {
    const gross = round((Number(shares) || 0) * (Number(perShare) || 0));
    const tax = round(gross * fees.divTaxPct / 100);
    return { gross, tax, net: gross - tax };
  }

  const order = (a, b) => a.date.localeCompare(b.date) || String(a.created_at || '').localeCompare(String(b.created_at || ''));

  // Tính danh mục từ toàn bộ lệnh. prices: { MÃ: { price, date } }.
  function portfolio(trades, prices = {}, fees = DEFAULT_FEES, upTo = null) {
    const pos = {};
    const events = []; // lãi/lỗ đã chốt và cổ tức, phục vụ báo cáo
    const realizedByTrade = {};
    const warnings = [];
    const list = trades.filter((t) => !upTo || t.date <= upTo).slice().sort(order);
    for (const t of list) {
      const sym = t.symbol;
      const p = (pos[sym] = pos[sym] || { symbol: sym, qty: 0, cost: 0, realized: 0, dividends: 0, fees: 0, taxes: 0 });
      const q = Number(t.quantity) || 0;
      const price = Number(t.price) || 0;
      const fee = Number(t.fee) || 0;
      const tax = Number(t.tax) || 0;
      if (t.side === 'opening' || t.side === 'buy') {
        p.qty += q;
        p.cost += q * price + fee;
        p.fees += fee;
        if (fee) events.push({ date: t.date, symbol: sym, type: 'fee', pnl: 0, fee, tax: 0, id: t.id });
      } else if (t.side === 'sell') {
        const sold = Math.min(q, p.qty);
        if (q > p.qty) warnings.push({ id: t.id, symbol: sym, message: `Bán ${q} ${sym} nhưng chỉ đang có ${p.qty}` });
        const avg = p.qty ? p.cost / p.qty : 0;
        const costOut = avg * sold;
        const pnl = round(sold * price - fee - tax - costOut);
        p.cost -= costOut;
        p.qty -= sold;
        if (p.qty === 0) p.cost = 0;
        p.realized += pnl;
        p.fees += fee; p.taxes += tax;
        realizedByTrade[t.id] = pnl;
        events.push({ date: t.date, symbol: sym, type: 'sell', pnl, fee, tax, id: t.id });
      } else if (t.side === 'dividend_cash') {
        const amt = Number(t.amount) || 0;
        p.dividends += amt;
        p.taxes += tax;
        realizedByTrade[t.id] = amt;
        events.push({ date: t.date, symbol: sym, type: 'dividend', pnl: amt, fee: 0, tax, id: t.id });
      } else if (t.side === 'dividend_stock') {
        p.qty += q; // giá vốn tổng giữ nguyên, giá vốn bình quân giảm
      }
    }
    const holdings = Object.values(pos).filter((p) => p.qty > 0).map((p) => {
      const mp = Number(prices[p.symbol]?.price) || null;
      const marketValue = round(p.qty * (mp ?? p.cost / p.qty));
      const cost = round(p.cost);
      const unrealized = mp ? marketValue - cost : null;
      return {
        symbol: p.symbol,
        qty: p.qty,
        cost,
        avgPrice: round(p.cost / p.qty),
        marketPrice: mp,
        priceDate: prices[p.symbol]?.date || null,
        marketValue,
        unrealized,
        unrealizedPct: unrealized !== null && cost ? unrealized / cost : null,
        sellCost: round(marketValue * (fees.feePct + fees.sellTaxPct) / 100), // phí + thuế nếu bán hết
      };
    }).sort((a, b) => b.marketValue - a.marketValue);
    const totalValue = holdings.reduce((s, h) => s + h.marketValue, 0);
    holdings.forEach((h) => { h.weight = totalValue ? h.marketValue / totalValue : 0; });
    const sum = (k) => holdings.reduce((s, h) => s + (h[k] || 0), 0);
    return {
      holdings,
      positions: pos,
      events,
      realizedByTrade,
      warnings,
      totals: {
        cost: sum('cost'),
        marketValue: totalValue,
        unrealized: holdings.some((h) => h.unrealized !== null) ? sum('unrealized') : null,
        realized: Object.values(pos).reduce((s, p) => s + p.realized, 0),
        dividends: Object.values(pos).reduce((s, p) => s + p.dividends, 0),
        missingPrices: holdings.filter((h) => !h.marketPrice).map((h) => h.symbol),
      },
    };
  }

  // Số cổ phiếu đang giữ của một mã tính đến một ngày
  const heldAt = (trades, symbol, date) => portfolio(trades.filter((t) => t.symbol === symbol), {}, DEFAULT_FEES, date).positions[symbol]?.qty || 0;

  // Báo cáo theo tháng trong một năm
  function monthly(events, year) {
    const rows = Array.from({ length: 12 }, (_, i) => ({ month: i + 1, sellPnl: 0, dividends: 0, fees: 0, taxes: 0 }));
    for (const e of events) {
      if (!e.date.startsWith(`${year}-`)) continue;
      const r = rows[Number(e.date.slice(5, 7)) - 1];
      if (e.type === 'sell') r.sellPnl += e.pnl;
      if (e.type === 'dividend') r.dividends += e.pnl;
      r.fees += e.fee; r.taxes += e.tax;
    }
    rows.forEach((r) => { r.total = r.sellPnl + r.dividends; });
    return rows;
  }

  // Lãi/lỗ đã chốt theo mã trong một năm (year null = mọi năm)
  function bySymbol(events, year = null) {
    const out = {};
    for (const e of events) {
      if (year && !e.date.startsWith(`${year}-`)) continue;
      const r = (out[e.symbol] = out[e.symbol] || { symbol: e.symbol, sellPnl: 0, dividends: 0, costs: 0 });
      if (e.type === 'sell') r.sellPnl += e.pnl;
      if (e.type === 'dividend') r.dividends += e.pnl;
      r.costs += e.fee + e.tax;
    }
    return Object.values(out).map((r) => ({ ...r, total: r.sellPnl + r.dividends })).sort((a, b) => b.total - a.total);
  }

  // Lệnh trùng: cùng ngày, mã, loại, khối lượng, giá
  const tradeKey = (t) => [t.date, t.symbol, t.side, Number(t.quantity) || 0, Number(t.price) || 0, Number(t.amount) || 0].join('|');
  function findDuplicateTrades(newTrades, existing) {
    const seen = new Set(existing.map(tradeKey));
    return newTrades.map((t) => { const k = tradeKey(t); const d = seen.has(k); seen.add(k); return d; });
  }

  // Đọc chữ "Loại" trong file Excel/CSV
  function parseSide(s) {
    const n = String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/gi, 'd').toLowerCase().trim();
    if (/^(mua|buy|b)$/.test(n)) return 'buy';
    if (/^(ban|sell|s)$/.test(n)) return 'sell';
    if (/co tuc (tien|tien mat)|cash/.test(n)) return 'dividend_cash';
    if (/co tuc (cp|co phieu)|thuong co phieu|stock div/.test(n)) return 'dividend_stock';
    if (/dau ky|so du|opening/.test(n)) return 'opening';
    return null;
  }

  return { DEFAULT_FEES, SIDES, normSymbol, validSymbol, parsePrice, tradeCosts, cashDividend, portfolio, heldAt, monthly, bySymbol, findDuplicateTrades, parseSide };
})();
