-- A photo's bytes may now live in the file store (bucket) instead; then this column is empty.
alter table photos alter column bytes drop not null;
