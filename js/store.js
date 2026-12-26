// Vy Wallet — lớp lưu trữ: LocalStore (chế độ thử, localStorage) hoặc CloudStore (Supabase)
window.VyStore = (() => {
  const DEFAULT_CATEGORIES = [
    { name: 'Lương', kind: 'income', icon: '💼', budget: 0 },
    { name: 'Lãi tiết kiệm', kind: 'income', icon: '🏦', budget: 0 },
    { name: 'Cổ tức', kind: 'income', icon: '📈', budget: 0 },
    { name: 'Chứng khoán', kind: 'income', icon: '💹', budget: 0 },
    { name: 'Thu khác', kind: 'income', icon: '✨', budget: 0 },
    { name: 'Ăn uống', kind: 'expense', icon: '🍰', budget: 4000000 },
    { name: 'Shopee', kind: 'expense', icon: '🛍️', budget: 2000000 },
    { name: 'Nhà ở', kind: 'expense', icon: '🏠', budget: 0 },
    { name: 'Đi lại', kind: 'expense', icon: '🚗', budget: 0 },
    { name: 'Hóa đơn', kind: 'expense', icon: '🧾', budget: 0 },
    { name: 'Trả nợ', kind: 'expense', icon: '💳', budget: 0 },
    { name: 'Sức khỏe', kind: 'expense', icon: '💊', budget: 0 },
    { name: 'Làm đẹp', kind: 'expense', icon: '💄', budget: 0 },
    { name: 'Giải trí', kind: 'expense', icon: '🎀', budget: 0 },
    { name: 'Khác', kind: 'expense', icon: '🌸', budget: 0 },
  ].map((c, i) => ({ ...c, sort: i }));

  const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random().toString(16).slice(2)}`);
  const pick = (o, keys) => Object.fromEntries(keys.filter((k) => k in o).map((k) => [k, o[k]]));
  const TX_FIELDS = ['date', 'amount', 'kind', 'category_id', 'note', 'source', 'debt_id'];
  const CAT_FIELDS = ['name', 'kind', 'icon', 'budget', 'sort'];
  const DEBT_FIELDS = ['name', 'lender', 'original_amount', 'balance', 'balance_date', 'annual_rate', 'monthly_payment', 'pay_day', 'prepay_fee', 'note', 'closed'];
  const DEBT_NUM = ['original_amount', 'balance', 'annual_rate', 'monthly_payment', 'pay_day', 'prepay_fee'];
  const numDebt = (r) => ({ ...r, ...Object.fromEntries(DEBT_NUM.map((k) => [k, Number(r[k]) || 0])) });
  const numTx = (r) => ({ ...r, amount: Number(r.amount), debt_id: r.debt_id ?? null });
  const TRADE_FIELDS = ['date', 'symbol', 'side', 'quantity', 'price', 'fee', 'tax', 'amount', 'note', 'source', 'tx_id'];
  const ASSET_FIELDS = ['type', 'name', 'quantity', 'unit', 'buy_price', 'buy_date', 'note', 'amount', 'rate', 'term_months', 'start_date', 'emergency'];
  const numAsset = (r) => ({ ...r, quantity: Number(r.quantity) || 0, buy_price: Number(r.buy_price) || 0, amount: Number(r.amount) || 0, rate: Number(r.rate) || 0, term_months: Number(r.term_months) || 0, start_date: r.start_date || null, buy_date: r.buy_date || null, emergency: !!r.emergency });
  const numTrade = (r) => ({ ...r, quantity: Number(r.quantity) || 0, price: Number(r.price) || 0, fee: Number(r.fee) || 0, tax: Number(r.tax) || 0, amount: Number(r.amount) || 0, tx_id: r.tx_id ?? null });

  class LocalStore {
    constructor() { this.mode = 'demo'; this.key = 'vywallet:v1'; }
    _load() {
      let d;
      try { d = JSON.parse(localStorage.getItem(this.key)); } catch { d = null; }
      if (!d) {
        d = { categories: DEFAULT_CATEGORIES.map((c) => ({ ...c, id: uid() })), transactions: [] };
        this._save(d);
      }
      return d;
    }
    _save(d) { localStorage.setItem(this.key, JSON.stringify(d)); }
    async session() { return { user: { email: 'chế độ thử' } }; }
    async signIn() {}
    async signOut() {}
    async listCategories() { return this._load().categories.sort((a, b) => a.sort - b.sort); }
    async saveCategory(c) {
      const d = this._load();
      const row = { ...pick(c, CAT_FIELDS), id: c.id || uid() };
      const i = d.categories.findIndex((x) => x.id === row.id);
      if (i >= 0) d.categories[i] = { ...d.categories[i], ...row }; else d.categories.push(row);
      this._save(d);
      return row;
    }
    async deleteCategory(id) {
      const d = this._load();
      d.categories = d.categories.filter((c) => c.id !== id);
      d.transactions.forEach((t) => { if (t.category_id === id) t.category_id = null; });
      this._save(d);
    }
    async listTransactions() { return this._load().transactions.map(numTx); }
    async addTransactions(arr) {
      const d = this._load();
      const rows = arr.map((t) => ({ ...pick(t, TX_FIELDS), id: uid(), created_at: new Date().toISOString() }));
      d.transactions.push(...rows);
      this._save(d);
      return rows;
    }
    async updateTransaction(id, patch) {
      const d = this._load();
      const t = d.transactions.find((x) => x.id === id);
      Object.assign(t, pick(patch, TX_FIELDS));
      this._save(d);
      return t;
    }
    async deleteTransaction(id) {
      const d = this._load();
      d.transactions = d.transactions.filter((t) => t.id !== id);
      this._save(d);
    }
    async listDebts() { return (this._load().debts || []).map(numDebt); }
    async saveDebt(debt) {
      const d = this._load();
      d.debts = d.debts || [];
      const row = numDebt({ ...pick(debt, DEBT_FIELDS), id: debt.id || uid() });
      const i = d.debts.findIndex((x) => x.id === row.id);
      if (i >= 0) d.debts[i] = { ...d.debts[i], ...row }; else d.debts.push({ ...row, created_at: new Date().toISOString() });
      this._save(d);
      return row;
    }
    async deleteDebt(id) {
      const d = this._load();
      d.debts = (d.debts || []).filter((x) => x.id !== id);
      d.transactions.forEach((t) => { if (t.debt_id === id) t.debt_id = null; });
      this._save(d);
    }
    async getSettings() { return this._load().settings || {}; }
    async saveSettings(data) { const d = this._load(); d.settings = data; this._save(d); return data; }
    async listAssets() { return (this._load().assets || []).map(numAsset); }
    async saveAsset(asset) {
      const d = this._load();
      d.assets = d.assets || [];
      const row = numAsset({ ...pick(asset, ASSET_FIELDS), id: asset.id || uid() });
      const i = d.assets.findIndex((x) => x.id === row.id);
      if (i >= 0) d.assets[i] = { ...d.assets[i], ...row }; else d.assets.push({ ...row, created_at: new Date().toISOString() });
      this._save(d);
      return row;
    }
    async deleteAsset(id) { const d = this._load(); d.assets = (d.assets || []).filter((x) => x.id !== id); this._save(d); }
    async extractPrices() {
      throw new Error('Đọc ảnh bảng giá cần kết nối Supabase và Claude API (xem README). Ở chế độ thử, chị nhập giá tay nhé.');
    }
    async suggestBudget() { throw new Error('AI đề xuất ngân sách cần kết nối Supabase và Claude API'); }
    async listTrades() { return (this._load().trades || []).map(numTrade); }
    async addTrades(arr) {
      const d = this._load();
      d.trades = d.trades || [];
      const rows = arr.map((t) => numTrade({ ...pick(t, TRADE_FIELDS), id: uid(), created_at: new Date().toISOString() }));
      d.trades.push(...rows);
      this._save(d);
      return rows;
    }
    async updateTrade(id, patch) {
      const d = this._load();
      const t = (d.trades || []).find((x) => x.id === id);
      Object.assign(t, pick(patch, TRADE_FIELDS));
      this._save(d);
      return numTrade(t);
    }
    async deleteTrade(id) { const d = this._load(); d.trades = (d.trades || []).filter((t) => t.id !== id); this._save(d); }
    async extractStocks() {
      throw new Error('Đọc ảnh chứng khoán cần kết nối Supabase và Claude API (xem README). Ở chế độ thử, chị nhập tay hoặc nhập file Excel nhé.');
    }
    async extract() {
      throw new Error('Đọc ảnh bằng AI cần kết nối Supabase và Claude API (xem README). Ở chế độ thử, chị nhập tay hoặc nhập file Excel nhé.');
    }
  }

  class CloudStore {
    constructor(url, key) {
      this.mode = 'cloud';
      this.sb = window.supabase.createClient(url, key);
    }
    _ok({ data, error }) { if (error) throw error; return data; }
    async session() { return this._ok(await this.sb.auth.getSession()).session; }
    async signIn(email, password) { this._ok(await this.sb.auth.signInWithPassword({ email, password })); }
    async signOut() { await this.sb.auth.signOut(); }
    async listCategories() {
      let rows = this._ok(await this.sb.from('categories').select('*').order('sort'));
      if (!rows.length) {
        rows = this._ok(await this.sb.from('categories').insert(DEFAULT_CATEGORIES).select());
        rows.sort((a, b) => a.sort - b.sort);
      }
      return rows.map((r) => ({ ...r, budget: Number(r.budget) }));
    }
    async saveCategory(c) {
      const row = pick(c, CAT_FIELDS);
      const q = c.id
        ? this.sb.from('categories').update(row).eq('id', c.id).select().single()
        : this.sb.from('categories').insert(row).select().single();
      return this._ok(await q);
    }
    async deleteCategory(id) { this._ok(await this.sb.from('categories').delete().eq('id', id)); }
    async listTransactions() {
      const all = [];
      for (let from = 0; ; from += 1000) {
        const rows = this._ok(await this.sb.from('transactions').select('*').order('date', { ascending: false }).range(from, from + 999));
        all.push(...rows);
        if (rows.length < 1000) break;
      }
      return all.map(numTx);
    }
    async addTransactions(arr) {
      const rows = this._ok(await this.sb.from('transactions').insert(arr.map((t) => pick(t, TX_FIELDS))).select());
      return rows.map(numTx);
    }
    async updateTransaction(id, patch) {
      const r = this._ok(await this.sb.from('transactions').update(pick(patch, TX_FIELDS)).eq('id', id).select().single());
      return numTx(r);
    }
    async deleteTransaction(id) { this._ok(await this.sb.from('transactions').delete().eq('id', id)); }
    async listDebts() { return this._ok(await this.sb.from('debts').select('*').order('created_at')).map(numDebt); }
    async saveDebt(debt) {
      const row = pick(debt, DEBT_FIELDS);
      const q = debt.id
        ? this.sb.from('debts').update(row).eq('id', debt.id).select().single()
        : this.sb.from('debts').insert(row).select().single();
      return numDebt(this._ok(await q));
    }
    async deleteDebt(id) { this._ok(await this.sb.from('debts').delete().eq('id', id)); }
    async listAssets() { return this._ok(await this.sb.from('assets').select('*').order('created_at')).map(numAsset); }
    async saveAsset(asset) {
      const row = pick(asset, ASSET_FIELDS);
      const q = asset.id
        ? this.sb.from('assets').update(row).eq('id', asset.id).select().single()
        : this.sb.from('assets').insert(row).select().single();
      return numAsset(this._ok(await q));
    }
    async deleteAsset(id) { this._ok(await this.sb.from('assets').delete().eq('id', id)); }
    async extractPrices(images, today) { return (await this._invoke({ images, today, mode: 'prices' })).prices || {}; }
    async getSettings() {
      const r = this._ok(await this.sb.from('user_settings').select('data').maybeSingle());
      return r?.data || {};
    }
    async saveSettings(data) {
      const s = await this.session();
      this._ok(await this.sb.from('user_settings').upsert({ user_id: s.user.id, data, updated_at: new Date().toISOString() }));
      return data;
    }
    async listTrades() {
      const all = [];
      for (let from = 0; ; from += 1000) {
        const rows = this._ok(await this.sb.from('stock_trades').select('*').order('date').range(from, from + 999));
        all.push(...rows);
        if (rows.length < 1000) break;
      }
      return all.map(numTrade);
    }
    async addTrades(arr) { return this._ok(await this.sb.from('stock_trades').insert(arr.map((t) => pick(t, TRADE_FIELDS))).select()).map(numTrade); }
    async updateTrade(id, patch) { return numTrade(this._ok(await this.sb.from('stock_trades').update(pick(patch, TRADE_FIELDS)).eq('id', id).select().single())); }
    async deleteTrade(id) { this._ok(await this.sb.from('stock_trades').delete().eq('id', id)); }
    async _invoke(body) {
      const { data, error } = await this.sb.functions.invoke('extract-transactions', { body });
      if (error) {
        let msg = error.message;
        try { msg = (await error.context.json()).error || msg; } catch { /* giữ thông báo gốc */ }
        throw new Error(msg);
      }
      return data;
    }
    async extract(images, today, categories) { return (await this._invoke({ images, today, categories })).transactions || []; }
    async suggestBudget(budget, today) { return (await this._invoke({ mode: 'budget', budget, today })).budget || {}; }
    async extractStocks(images, today) {
      const data = await this._invoke({ images, today, mode: 'stocks' });
      return { trades: data.trades || [], holdings: data.holdings || [] };
    }
  }

  function create(cfg) {
    if (cfg.SUPABASE_URL && cfg.SUPABASE_ANON_KEY && window.supabase) return new CloudStore(cfg.SUPABASE_URL, cfg.SUPABASE_ANON_KEY);
    return new LocalStore();
  }

  return { create, DEFAULT_CATEGORIES };
})();
