create policy instructor_read_completions on public.lesson_completions
for select to authenticated using (
  exists (select from public.lessons l join public.modules m on m.id=l.module_id
    join public.enrollments e on e.course_id=m.course_id
    where l.id=lesson_completions.lesson_id and e.student_id=lesson_completions.student_id
      and portal_private.teaches(m.course_id))
);

create function public.instructor_progress(p_course bigint,p_student uuid)
returns table(module_name text,lesson_name text,completed boolean,assignments jsonb)
language sql stable security invoker set search_path=''
as $$
  select m.title::text,l.title::text,
    case when count(a.id)=0 then exists (
      select from public.lesson_completions lc where lc.student_id=p_student and lc.lesson_id=l.id
    ) else bool_and(sub.done) end,
    coalesce(jsonb_agg(jsonb_build_object('title',a.title,'submitted',sub.done)
      order by a.id) filter(where a.id is not null),'[]'::jsonb)
  from public.courses c
  join public.modules m on m.course_id=c.id and m.is_active
  join public.lessons l on l.module_id=m.id and l.is_active
  join public.users u on u.user_id=p_student and lower(u.role::text)='student'
  left join public.activities a on a.lesson_id=l.id
  cross join lateral (select exists (
    select from public.submissions s where s.activity_id=a.id and s.student_id=u.id
      and lower(s.status::text) in ('submitted','graded','reviewed','accepted')
  ) done) sub
  where c.id=p_course and c.teacher_id=(select auth.uid())
    and exists(select from public.enrollments e where e.student_id=p_student and e.course_id=c.id)
  group by m.id,l.id order by m.position,m.id,l.position,l.id;
$$;
revoke all on function public.instructor_progress(bigint,uuid) from public,anon;
grant execute on function public.instructor_progress(bigint,uuid) to authenticated;
