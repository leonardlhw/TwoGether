-- Photos (pets for now), stored in the database because the host's disk is wiped on every restart.
create table photos (
    id           uuid primary key,
    owner_id     uuid not null references members (id) on delete cascade,
    content_type varchar(40) not null,
    bytes        bytea not null,
    created_at   timestamp with time zone not null
);

-- Phones that asked for notifications. One row per phone (endpoint), owned by a member.
create table push_subscriptions (
    endpoint   varchar(1000) primary key,
    member_id  uuid not null references members (id) on delete cascade,
    p256dh     varchar(200) not null,
    auth       varchar(100) not null,
    lang       varchar(8) not null,
    origin     varchar(200) not null,
    created_at timestamp with time zone not null
);

-- Small server settings, such as the notification signing keys (made once, on first use).
create table app_settings (
    setting_name  varchar(60) primary key,
    setting_value varchar(2000) not null
);
