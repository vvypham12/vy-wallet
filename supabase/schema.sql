-- Vy Wallet — cấu trúc dữ liệu Supabase
-- Chạy toàn bộ file này một lần trong Supabase Dashboard → SQL Editor.
-- Chạy lại nhiều lần vẫn an toàn (không xóa dữ liệu) — ví dụ khi nâng cấp lên Vòng 2, 3, 4, 5.
-- Mọi bảng đều bật Row Level Security: chỉ chủ tài khoản đọc/ghi được dữ liệu của mình.

create extension if not exists pgcrypto;

-- Danh mục thu/chi (kèm hạn mức ngân sách tháng cho danh mục chi)
create table if not exists public.categories (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name       text not null,
  kind       text not null check (kind in ('income', 'expense')),
  icon       text default '💎',
  budget     numeric(15, 0) not null default 0 check (budget >= 0),
  sort       int not null default 0,
  created_at timestamptz not null default now()
);

-- Giao dịch thu/chi
create table if not exists public.transactions (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date        date not null,
  amount      numeric(15, 0) not null check (amount > 0),
  kind        text not null check (kind in ('income', 'expense')),
  category_id uuid references public.categories(id) on delete set null,
  note        text default '',
  source      text not null default 'manual' check (source in ('manual', 'image', 'import')),
  created_at  timestamptz not null default now()
);
create index if not exists transactions_user_date_idx on public.transactions (user_id, date desc);

-- Vòng 2: khoản nợ đang trả. balance là dư nợ đã biết tại ngày balance_date (theo sao kê);
-- app tự trừ dần các lần trả nợ (giao dịch có debt_id) sau ngày đó.
create table if not exists public.debts (
  id              uuid primary key default gen_random_uuid(),
  user_id         uuid not null default auth.uid() references auth.users(id) on delete cascade,
  name            text not null,
  lender          text default '',
  original_amount numeric(15, 0) not null check (original_amount > 0),
  balance         numeric(15, 0) not null check (balance >= 0),
  balance_date    date not null,
  annual_rate     numeric(6, 3) not null default 0 check (annual_rate >= 0),
  monthly_payment numeric(15, 0) not null default 0 check (monthly_payment >= 0),
  pay_day         int not null default 10 check (pay_day between 1 and 31),
  prepay_fee      numeric(5, 2) not null default 0 check (prepay_fee >= 0),
  note            text default '',
  closed          boolean not null default false,
  created_at      timestamptz not null default now()
);

-- Mỗi lần trả nợ là một giao dịch chi (danh mục Trả nợ) gắn với khoản nợ
alter table public.transactions add column if not exists debt_id uuid references public.debts(id) on delete set null;

-- Cài đặt riêng (bảng lãi suất tiết kiệm, quỹ dự phòng...)
create table if not exists public.user_settings (
  user_id    uuid primary key default auth.uid() references auth.users(id) on delete cascade,
  data       jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

-- Vòng 3: lệnh chứng khoán. side: opening (số dư đầu) | buy | sell | dividend_cash | dividend_stock.
-- price, fee, tax, amount tính bằng đồng. tx_id: giao dịch thu/chi app đã ghi cho lãi/lỗ bán hoặc cổ tức
-- (không đặt khóa ngoại: nếu chị xóa giao dịch đó trong sổ, app hiểu là không muốn ghi lại).
create table if not exists public.stock_trades (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  date       date not null,
  symbol     text not null check (symbol ~ '^[A-Z0-9]{2,10}$'),
  side       text not null check (side in ('opening', 'buy', 'sell', 'dividend_cash', 'dividend_stock')),
  quantity   numeric(15, 0) not null default 0 check (quantity >= 0),
  price      numeric(15, 0) not null default 0 check (price >= 0),
  fee        numeric(15, 0) not null default 0 check (fee >= 0),
  tax        numeric(15, 0) not null default 0 check (tax >= 0),
  amount     numeric(15, 0) not null default 0 check (amount >= 0),
  note       text default '',
  source     text not null default 'manual' check (source in ('manual', 'image', 'import')),
  tx_id      uuid,
  created_at timestamptz not null default now()
);
create index if not exists stock_trades_user_date_idx on public.stock_trades (user_id, date);

-- Tài sản khác (vàng, USD...) — dựng sẵn cho Vòng 4, chưa dùng ở Vòng 1
create table if not exists public.assets (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid() references auth.users(id) on delete cascade,
  type       text not null check (type in ('gold', 'usd', 'other')),
  name       text not null,
  quantity   numeric(18, 4) not null default 0,
  unit       text default '',
  buy_price  numeric(15, 0) default 0,
  buy_date   date,
  note       text default '',
  created_at timestamptz not null default now()
);

-- Vòng 4: tài sản gồm tài khoản/ví (cash), sổ tiết kiệm (deposit), vàng (gold, tính theo chỉ), USD, khác.
-- amount: số dư (cash/other) hoặc tiền gốc (deposit). quantity + buy_price: vàng (chỉ, giá/chỉ), USD (số USD, tỷ giá mua).
-- emergency: tài khoản/sổ này là quỹ dự phòng.
alter table public.assets add column if not exists amount      numeric(15, 0) not null default 0;
alter table public.assets add column if not exists rate        numeric(6, 3) not null default 0;
alter table public.assets add column if not exists term_months int not null default 0;
alter table public.assets add column if not exists start_date  date;
alter table public.assets add column if not exists emergency   boolean not null default false;
alter table public.assets drop constraint if exists assets_type_check;
alter table public.assets add constraint assets_type_check check (type in ('cash', 'deposit', 'gold', 'usd', 'other'));

-- Vòng 5: khoản "Điều chỉnh tiền lẻ" khi chốt tháng (source = 'adjust') được phép âm,
-- vì khoản chi ghi nhanh đã làm tròn lên nên số thực tế thường thấp hơn. Ngân sách tháng lưu trong user_settings.
alter table public.transactions drop constraint if exists transactions_amount_check;
alter table public.transactions add constraint transactions_amount_check check (amount > 0 or (source = 'adjust' and amount <> 0));
alter table public.transactions drop constraint if exists transactions_source_check;
alter table public.transactions add constraint transactions_source_check check (source in ('manual', 'image', 'import', 'adjust'));

alter table public.categories   enable row level security;
alter table public.transactions enable row level security;
alter table public.assets       enable row level security;
alter table public.debts        enable row level security;
alter table public.user_settings enable row level security;
alter table public.stock_trades enable row level security;

drop policy if exists "own rows" on public.categories;
drop policy if exists "own rows" on public.transactions;
drop policy if exists "own rows" on public.assets;
drop policy if exists "own rows" on public.debts;
drop policy if exists "own rows" on public.user_settings;
drop policy if exists "own rows" on public.stock_trades;

create policy "own rows" on public.stock_trades
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "own rows" on public.debts
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on public.user_settings
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

create policy "own rows" on public.categories
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on public.transactions
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own rows" on public.assets
  for all using (user_id = auth.uid()) with check (user_id = auth.uid());

-- Quyền đọc/ghi qua API cho người đã đăng nhập (dự án Supabase mới không tự cấp).
-- Row Level Security ở trên vẫn bảo đảm mỗi người chỉ thấy dòng của mình. Khách chưa đăng nhập (anon) không có quyền gì.
grant usage on schema public to authenticated;
grant select, insert, update, delete on public.categories, public.transactions, public.debts, public.user_settings, public.stock_trades, public.assets to authenticated;