create table public.lesson_completions (
  student_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  lesson_id bigint not null references public.lessons(id) on delete cascade,
  completed_at timestamptz not null default now(),
  primary key(student_id,lesson_id)
);
create index lesson_completions_lesson_idx on public.lesson_completions(lesson_id);
alter table public.lesson_completions enable row level security;
revoke all on public.lesson_completions from anon,authenticated,public;
grant select, delete, insert(lesson_id) on public.lesson_completions to authenticated;
create policy own_completion on public.lesson_completions for all to authenticated
using (student_id=(select auth.uid()) and exists(select from public.lessons l where l.id=lesson_id))
with check (student_id=(select auth.uid())
 and exists(select from public.users u where u.user_id=(select auth.uid()) and lower(u.role::text)='student' and u.portal_enabled)
 and exists(select from public.lessons l where l.id=lesson_id and l.is_active)
 and not exists(select from public.activities a where a.lesson_id=lesson_completions.lesson_id));

create or replace function public.student_dashboard()
returns table(level_label text, lessons_total bigint, lessons_done bigint, tasks_total bigint, tasks_done bigint)
language sql stable security invoker set search_path = ''
as $$
  with me as (
    select id,user_id,toefl_itp_level from public.users
    where user_id = (select auth.uid()) and portal_enabled and lower(role::text)='student'
  ), tasks as (
    select l.id lesson_id,a.id task_id, exists (
      select 1 from public.submissions s where s.activity_id=a.id and s.student_id=u.id
        and lower(s.status::text) in ('submitted','graded','reviewed','accepted')
    ) done
    from me u cross join public.courses c
    join public.modules m on m.course_id=c.id and m.is_active
    join public.lessons l on l.module_id=m.id and l.is_active
    left join public.activities a on a.lesson_id=l.id
    where c.is_active and exists (
      select 1 from public.enrollments e where e.course_id=c.id and e.student_id=u.user_id and e.status='active'
    )
  ), per_lesson as (
    select t.lesson_id,count(task_id) total,count(*) filter(where done) completed,
      case when count(task_id)=0 then exists (
        select from public.lesson_completions lc where lc.lesson_id=t.lesson_id and lc.student_id=(select auth.uid())
      ) else bool_and(done) end finished
    from tasks t group by t.lesson_id
  )
  select u.toefl_itp_level::text,count(p.lesson_id),count(*) filter(where p.finished),
         coalesce(sum(p.total),0)::bigint,coalesce(sum(p.completed),0)::bigint
  from me u left join per_lesson p on true group by u.id,u.toefl_itp_level;
$$;
revoke all on function public.student_dashboard() from public,anon;
grant execute on function public.student_dashboard() to authenticated;
