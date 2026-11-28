-- Run once on your existing project. Lets admins choose the order courses
-- appear in on the learner Courses page (Admin > Courses > up/down arrows).
-- New courses default to the bottom of the list.
alter table courses add column if not exists sort_order integer not null default 1000000;

-- Keep today's order (oldest first) for the courses you already have.
with ranked as (
  select id, row_number() over (order by created_at, id) - 1 as rn
  from courses
)
update courses c set sort_order = ranked.rn from ranked where c.id = ranked.id;
