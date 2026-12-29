alter table public.users add column toefl_itp_level varchar(50);
grant update (toefl_itp_level) on public.users to authenticated;

create function public.student_dashboard()
returns table(level_label text, lessons_total bigint, lessons_done bigint, tasks_total bigint, tasks_done bigint)
language sql stable security invoker set search_path = ''
as $$
  with me as (
    select id,user_id,toefl_itp_level from public.users
    where user_id = (select auth.uid()) and portal_enabled and lower(role::text)='student'
  ), tasks as (
    select l.id lesson_id, exists (
      select 1 from public.submissions s where s.activity_id=a.id and s.student_id=u.id
        and lower(s.status::text) in ('submitted','graded','reviewed','accepted')
    ) done
    from me u cross join public.courses c
    join public.modules m on m.course_id=c.id and m.is_active
    join public.lessons l on l.module_id=m.id and l.is_active
    join public.activities a on a.lesson_id=l.id
    where c.is_active and exists (
      select 1 from public.enrollments e where e.course_id=c.id and e.student_id=u.user_id and e.status='active'
    )
  ), per_lesson as (
    select lesson_id,count(*) total,count(*) filter(where done) completed from tasks group by lesson_id
  )
  select u.toefl_itp_level::text,count(p.lesson_id),count(*) filter(where p.total=p.completed),
         coalesce(sum(p.total),0)::bigint,coalesce(sum(p.completed),0)::bigint
  from me u left join per_lesson p on true group by u.id,u.toefl_itp_level;
$$;
revoke all on function public.student_dashboard() from public,anon;
grant execute on function public.student_dashboard() to authenticated;
