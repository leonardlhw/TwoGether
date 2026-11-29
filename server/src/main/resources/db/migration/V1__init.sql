-- TwoGether keeps exactly one space (ours) and at most two members.
-- Written to run on both PostgreSQL (hosted) and H2 in PostgreSQL mode (local).

create table members (
    id            uuid primary key,
    username      varchar(40)  not null unique,
    password_hash varchar(100) not null,
    display_name  varchar(40)  not null,
    birthday      date,
    created_at    timestamp with time zone not null
);

-- A single row (id = 1): our space's name, the day we got together, and the invite code
-- that stays set only until the second partner joins.
create table our_space (
    id          integer primary key check (id = 1),
    name        varchar(60) not null,
    start_date  date,
    invite_code varchar(16),
    created_at  timestamp with time zone not null
);

-- Sign-in tokens. Only a SHA-256 hash is stored, so a database leak does not leak sessions.
create table auth_tokens (
    token_hash   char(64) primary key,
    member_id    uuid not null references members (id) on delete cascade,
    created_at   timestamp with time zone not null,
    last_used_at timestamp with time zone not null
);
create index auth_tokens_member on auth_tokens (member_id);

-- Every record in the app (mood, nudge, countdown, and later expenses, goals, food places).
-- `kind` says what it is; `data` is its fields as JSON text.
create table items (
    id         uuid primary key,
    kind       varchar(32) not null,
    owner_id   uuid not null references members (id) on delete cascade,
    visibility varchar(8)  not null check (visibility in ('shared', 'private')),
    data       text not null,
    created_at timestamp with time zone not null,
    updated_at timestamp with time zone not null
);
create index items_kind_created on items (kind, created_at);
