-- When each person last had the app open on screen (shown to their partner in chat).
alter table members add column last_active_at timestamp with time zone;
