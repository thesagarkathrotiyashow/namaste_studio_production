-- Namaste Studio Bookings — Neon Postgres schema.
-- Safe to run more than once. `npm run db:migrate` runs this file.

create table if not exists admins (
  id            text primary key,
  name          text not null,
  email         text not null unique,
  password_hash text not null,
  role          text not null check (role in ('super_admin', 'admin')),
  active        boolean not null default true,
  created_at    bigint not null,
  created_by    text,
  last_login_at bigint
);

create table if not exists sessions (
  token      text primary key,
  admin_id   text not null references admins(id) on delete cascade,
  created_at bigint not null,
  expires_at bigint not null
);
create index if not exists sessions_admin_idx on sessions (admin_id);

-- One row. Holds the whole price list and studio details as JSON,
-- in the same shape the app has always used.
create table if not exists settings (
  id         int primary key default 1 check (id = 1),
  data       jsonb not null,
  updated_at bigint not null,
  updated_by text
);

create table if not exists bookings (
  id            text primary key,
  -- The client's own secret link: "<id>-<random token>". It is what a client
  -- opens from WhatsApp, so a nearby booking id alone reveals nothing.
  link          text not null unique,
  at            bigint not null,
  name          text not null,
  mobile        text not null,
  email         text not null default '',
  room          text not null check (room in ('aura', 'void', 'outdoor')),
  svc_id        text not null,
  svc_name      text not null,
  rate          double precision not null default 0,
  unit          text not null default 'hour',
  date          text not null,
  start_min     integer not null,
  end_min       integer not null,
  items         jsonb not null default '[]'::jsonb,
  travel        double precision not null default 0,
  disc_type     text not null default 'pct' check (disc_type in ('pct', 'amt')),
  disc_val      double precision not null default 0,
  gst           boolean not null default false,
  full_disc     jsonb,
  promo         jsonb,
  status        text not null default 'active' check (status in ('active', 'cancelled')),
  option        text check (option in ('full', 'half')),
  rejected      boolean not null default false,
  data_delivery jsonb,
  created_by    text,
  updated_at    bigint
);
alter table bookings add column if not exists sessions jsonb;
-- Staff can waive the full-payment discount on one booking without losing what
-- it was worth: full_disc keeps the frozen value, this flag turns it off.
alter table bookings add column if not exists full_disc_waived boolean not null default false;
create index if not exists bookings_link_idx on bookings (link);
create index if not exists bookings_date_idx on bookings (date);
create index if not exists bookings_room_date_idx on bookings (room, date);
create index if not exists bookings_mobile_idx on bookings (mobile);

create table if not exists payments (
  id          text primary key,
  booking_id  text not null references bookings(id) on delete cascade,
  amount      double precision not null,
  method      text not null check (method in ('upsure', 'akash', 'cash')),
  by_who      text not null check (by_who in ('client', 'admin')),
  verified    boolean not null default false,
  at          bigint not null,
  verified_at bigint,
  verified_by text,
  -- Cloudinary URL and public id. Both are cleared when the admin
  -- deletes the screenshot after verifying the payment.
  shot_url    text,
  shot_id     text
);
alter table payments add column if not exists group_id text;
alter table payments add column if not exists note text;
-- Tax the client deducted at source. `amount` stays the gross the booking is
-- credited with; tds_amount is what the client held back, so the money that
-- actually reached the account is amount - tds_amount. Null on every payment
-- where nothing was deducted, which is all of them before this column existed.
alter table payments add column if not exists tds_pct double precision;
alter table payments add column if not exists tds_amount double precision;
alter table payments add column if not exists tds_section text;
create index if not exists payments_booking_idx on payments (booking_id);
create index if not exists payments_unverified_idx on payments (verified) where verified = false;

-- A sign-in code waiting to be typed in. One row per sign-in attempt that
-- reached the code step; it is deleted the moment the code is used, and
-- expired rows are swept away whenever a new one is made.
create table if not exists login_codes (
  id         text primary key,
  admin_id   text not null references admins(id) on delete cascade,
  code_hash  text not null,
  created_at bigint not null,
  expires_at bigint not null,
  tries      integer not null default 0,
  sends      integer not null default 1
);
create index if not exists login_codes_admin_idx on login_codes (admin_id);
create index if not exists login_codes_expiry_idx on login_codes (expires_at);

-- Daily full JSON snapshots of bookings, payments, settings and staff accounts.
create table if not exists backups (
  id          text primary key,
  backup_date text not null,
  created_at  bigint not null,
  trigger     text not null check (trigger in ('auto', 'manual')),
  counts      jsonb not null,
  data        jsonb not null,
  size_bytes  integer not null,
  emailed_to  text,
  created_by  text
);
create index if not exists backups_date_idx on backups (backup_date desc, created_at desc);

-- Activity trail: records every create, edit, payment action, settings update
-- and permanent deletion with before/after snapshots.
create table if not exists audit_logs (
  id          text primary key,
  at          bigint not null,
  actor_id    text,
  actor_name  text not null,
  actor_role  text,
  action      text not null,
  entity_type text not null,
  entity_id   text not null,
  summary     text not null,
  before_data jsonb,
  after_data  jsonb
);
create index if not exists audit_logs_at_idx on audit_logs (at desc);
create index if not exists audit_logs_entity_idx on audit_logs (entity_type, entity_id);
