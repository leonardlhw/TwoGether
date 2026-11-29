-- A short display name (nickname) next to the full name. The full name stays in display_name,
-- used where it matters (emergencies, leaving our space); the short one is shown everywhere else.
alter table members add column nickname varchar(40);
