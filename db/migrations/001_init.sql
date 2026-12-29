create table settings (key text primary key, value jsonb not null);
create table admins (id serial primary key, email text unique not null, name text not null, role text not null check (role in ('owner','operations','finance')), password_hash text not null, active boolean not null default true);
create table categories (id serial primary key, slug text unique not null, name text not null, description text not null default '', trade text not null, sort int not null default 0, visible boolean not null default true);
create table services (
  id serial primary key, category_id int not null references categories(id), slug text unique not null, name text not null,
  subcategory text not null default '', short text not null default '', description text not null default '',
  included text not null default '', excluded text not null default '', conditions text not null default '',
  price_type text not null check (price_type in ('fixed','starting','inspection')), price int not null check (price >= 0),
  duration_min int, status text not null default 'coming_soon' check (status in ('available','unavailable','coming_soon','enquiry')),
  featured boolean not null default false, popular boolean not null default false, sort int not null default 0,
  image text, max_qty int not null default 10, needs_issue boolean not null default false, active boolean not null default true);
create table service_options (id serial primary key, service_id int not null references services(id) on delete cascade, grp text not null, label text not null, price_delta int not null default 0, sort int not null default 0);
create table addons (id serial primary key, service_id int not null references services(id) on delete cascade, name text not null, price int not null check (price >= 0), active boolean not null default true);
create table faqs (id serial primary key, service_id int references services(id) on delete cascade, question text not null, answer text not null, sort int not null default 0);
create table areas (id serial primary key, city text not null default 'Tirupati', name text not null, pincodes text not null default '', surcharge int not null default 0, active boolean not null default true);
create table area_prices (id serial primary key, service_id int not null references services(id) on delete cascade, area_id int not null references areas(id) on delete cascade, price int not null check (price >= 0), unique (service_id, area_id));
create table customers (id serial primary key, phone text unique not null, name text not null default '', email text not null default '', created_at timestamptz not null default now());
create table addresses (id serial primary key, customer_id int not null references customers(id), data jsonb not null, created_at timestamptz not null default now());
create table carts (customer_id int primary key references customers(id), items jsonb not null, updated_at timestamptz not null default now());
create table otps (phone text primary key, code_hash text not null, expires_at timestamptz not null, attempts int not null default 0, sent_at timestamptz not null default now(), sends int not null default 1);
create table technicians (id serial primary key, name text not null, phone text not null, skills text not null default '', area_ids text not null default '', available boolean not null default true, active boolean not null default true, token text unique not null default md5(random()::text || clock_timestamp()::text));
create table coupons (id serial primary key, code text unique not null, type text not null check (type in ('percent','flat')), value int not null check (value > 0), min_order int not null default 0, max_discount int, expires_on date, usage_limit int, active boolean not null default true);
create sequence booking_seq;
create table bookings (
  id serial primary key, code text unique not null default 'GRH-' || lpad(nextval('booking_seq')::text, 4, '0'),
  customer_id int not null references customers(id), name text not null, phone text not null, email text not null default '',
  address jsonb not null, area_id int not null references areas(id), status text not null,
  payment_method text not null check (payment_method in ('online','after_service')),
  breakdown jsonb not null, total int not null, final_amount int not null, coupon_code text,
  instructions text not null default '', internal_notes text not null default '',
  access_token text not null, idempotency_key text unique not null, created_at timestamptz not null default now());
create table booking_items (id serial primary key, booking_id int not null references bookings(id), service_id int not null references services(id), name text not null, trade text not null, price_type text not null, unit_price int not null, qty int not null, line_total int not null, config text not null default '', addons jsonb not null default '[]', instructions text not null default '', issue text not null default '', images jsonb not null default '[]');
create table appointments (id serial primary key, booking_id int not null references bookings(id), trade text not null, date date not null, slot text not null, duration_min int not null default 60, technician_id int references technicians(id));
create table booking_events (id serial primary key, booking_id int not null references bookings(id), status text not null, note text not null default '', actor text not null, created_at timestamptz not null default now());
create table quotes (id serial primary key, booking_id int not null references bookings(id), trade text not null default '', status text not null check (status in ('draft','sent','approved','rejected')), lines jsonb not null, total int not null, visit_credit int not null default 0, note text not null default '', created_by text not null, created_at timestamptz not null default now(), decided_at timestamptz);
create table payments (id serial primary key, booking_id int not null references bookings(id), provider text not null, order_id text unique, payment_id text unique, amount int not null check (amount > 0), status text not null check (status in ('created','pending','paid','failed')), method text not null default '', created_at timestamptz not null default now(), paid_at timestamptz);
create table refunds (id serial primary key, booking_id int not null references bookings(id), payment_id int references payments(id), amount int not null check (amount > 0), status text not null check (status in ('requested','processing','processed','rejected')), reason text not null default '', provider_ref text, created_at timestamptz not null default now());
create table webhook_events (id text primary key, received_at timestamptz not null default now());
create table payouts (id serial primary key, technician_id int not null references technicians(id), booking_id int references bookings(id), amount int not null check (amount > 0), paid_on date not null default current_date, note text not null default '');
create table expenses (id serial primary key, spent_on date not null default current_date, description text not null, amount int not null check (amount > 0));
create table enquiries (id serial primary key, type text not null, name text not null, phone text not null, message text not null default '', status text not null default 'new' check (status in ('new','contacted','closed')), created_at timestamptz not null default now());
create table feedback (id serial primary key, booking_id int unique not null references bookings(id), rating int not null check (rating between 1 and 5), comment text not null default '', created_at timestamptz not null default now());
create table testimonials (id serial primary key, name text not null, quote text not null, published boolean not null default false);
create table pages (id serial primary key, slug text unique not null, title text not null, body text not null);
create table audit_logs (id serial primary key, actor text not null, action text not null, detail jsonb not null default '{}', created_at timestamptz not null default now());
create index on bookings (customer_id);
create index on appointments (date, slot, trade);
