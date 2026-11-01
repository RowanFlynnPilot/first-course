-- First Course: what went wrong on a cook.
--
-- A cook can say what went wrong, as troubles the recipe names in its
-- curriculum data. cook_logs gains troubles, the trouble ids of one cook.
-- Like recipe_id they are typed ids in app/src/curriculum with no foreign
-- key, and the app throws on one the curriculum no longer has: never rename
-- one. The change-cook form edits them, so troubles is granted for update;
-- insert is granted on the whole table (00008), so it covers the new column.
--
-- Every cook already logged gets none. An installed app keeps running the
-- JavaScript it loaded: it inserts without troubles (the default) and
-- updates only the date, rating and notes, so it keeps working.
--
-- Limits, as in 00008, so no one can write a row the app cannot read: at
-- most 5 troubles, no nulls, and each a trouble id, lowercase words joined
-- by single hyphens, at most 40 characters. A check constraint cannot hold a
-- subquery, so the format check joins the ids with spaces and splits them
-- again: the same array must come back, so no id holds a space, and nothing
-- was a null (array_to_string skips nulls) or a second dimension. The joined
-- string must then be ids separated by single spaces (an empty id leaves a
-- space with nothing on one side), with no run of 41 characters between
-- spaces.
--
-- No helper function: a function in a check constraint runs with the
-- privileges of the cook writing the row (tested: "permission denied for
-- function"), so it would need an execute grant to authenticated, which
-- 00010 gives no new function by default, and with it would be callable
-- through /rpc.

alter table public.cook_logs
  add column troubles text[] not null default '{}',
  add constraint cook_logs_troubles_count check (cardinality(troubles) <= 5),
  add constraint cook_logs_troubles_no_nulls check (array_position(troubles, null) is null),
  add constraint cook_logs_troubles_format check (
    string_to_array(array_to_string(troubles, ' '), ' ') = troubles
    and array_to_string(troubles, ' ') ~ '^([a-z0-9]+(-[a-z0-9]+)*( [a-z0-9]+(-[a-z0-9]+)*)*)?$'
    and array_to_string(troubles, ' ') !~ '[^ ]{41}'
  );

grant update (troubles) on public.cook_logs to authenticated;
