-- Many couples, each in their own private space. Every member belongs to one space, and every
-- item is stamped with its space, so a couple only ever sees (and is told about) their own.
-- The space that already exists becomes space ...0001, with everyone and everything in it.

create table spaces (
    id          uuid primary key,
    name        varchar(60) not null,
    start_date  date,
    invite_code varchar(16),
    created_at  timestamp with time zone not null
);
create unique index spaces_invite_code on spaces (invite_code);

insert into spaces (id, name, start_date, invite_code, created_at)
    select cast('00000000-0000-0000-0000-000000000001' as uuid), name, start_date, invite_code, created_at from our_space;

alter table members add column space_id uuid;
update members set space_id = cast('00000000-0000-0000-0000-000000000001' as uuid);
alter table members alter column space_id set not null;
alter table members add constraint members_space foreign key (space_id) references spaces (id) on delete cascade;
create index members_space on members (space_id);

alter table items add column space_id uuid;
update items set space_id = (select m.space_id from members m where m.id = items.owner_id);
alter table items alter column space_id set not null;
create index items_space_kind_created on items (space_id, kind, created_at);

drop table our_space;

-- A pending "I want to leave" request now lives per space.
update app_settings set setting_name = 'leave_request:00000000-0000-0000-0000-000000000001' where setting_name = 'leave_request';
