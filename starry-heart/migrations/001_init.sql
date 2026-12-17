create table if not exists entries (
  id text primary key,
  date text not null,
  time text not null default '',
  cat text not null,
  kind text not null default '',
  amount double precision not null default 0,
  unit text not null default '',
  note text not null default '',
  created bigint not null default 0,
  updated bigint not null default 0,
  deleted boolean not null default false
);
create index if not exists entries_date_idx on entries (date);

create table if not exists notes (
  date text primary key,
  text text not null default '',
  updated bigint not null default 0
);

create table if not exists reminders (
  id text primary key,
  date text not null,
  time text not null,
  text text not null default '',
  repeat text not null default 'none',
  created bigint not null default 0,
  updated bigint not null default 0,
  deleted boolean not null default false
);

create table if not exists sessions (
  token_hash text primary key,
  password_fp text not null,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);

create table if not exists login_attempts (
  id bigserial primary key,
  ip text not null,
  at timestamptz not null default now()
);
create index if not exists login_attempts_ip_at_idx on login_attempts (ip, at);
