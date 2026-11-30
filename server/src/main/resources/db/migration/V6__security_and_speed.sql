-- Invite codes now expire 7 days after they are made. Codes already waiting get a fresh 7 days.
alter table spaces add column invite_created_at timestamp with time zone;
update spaces set invite_created_at = current_timestamp where invite_code is not null;

-- Each photo's size, so a couple's storage can be counted without reading every photo.
alter table photos add column size_bytes integer;
update photos set size_bytes = octet_length(bytes);
alter table photos alter column size_bytes set not null;
create index photos_owner on photos (owner_id);

-- Finding sign-ins nobody has used for a long time (they expire).
create index auth_tokens_last_used on auth_tokens (last_used_at);
