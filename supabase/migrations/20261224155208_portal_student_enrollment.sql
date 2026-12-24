-- One enrollment per student/course. Re-enrollment reactivates the same record.
create unique index portal_student_course on public.enrollments(student_id,course_id);

create policy portal_teaching_roster on public.users for select to authenticated
using (lower(role)='student' and exists (
  select 1 from public.enrollments e
  where e.student_id=users.user_id and portal_private.teaches(e.course_id)
));

-- Service-only functions. The Edge Function derives the actor from a verified session.
create function public.portal_enrollment_target(actor uuid, address text, course_ids bigint[])
returns uuid language plpgsql security definer set search_path='' as $$
declare target uuid;
begin
  if not exists (select 1 from public.users where user_id=actor and lower(role) in ('teacher','admin'))
    or coalesce(cardinality(course_ids),0) not between 1 and 100
    or (select count(*) from public.courses c where c.id=any(course_ids) and c.teacher_id=actor)<>cardinality(course_ids)
  then raise exception 'invalid instructor or course_ids' using errcode='42501'; end if;
  select id into target from auth.users where lower(email)=lower(address);
  if target is not null and not exists (select 1 from public.users where user_id=target and lower(role)='student')
  then raise exception 'not a student account' using errcode='22023'; end if;
  return target;
end $$;
revoke all on function public.portal_enrollment_target(uuid,text,bigint[]) from public,anon,authenticated;
grant execute on function public.portal_enrollment_target(uuid,text,bigint[]) to service_role;

create function public.portal_enroll(actor uuid, address text, course_ids bigint[], student uuid, full_name text)
returns void language plpgsql security definer set search_path='' as $$
begin
  if full_name is not null then
    insert into public.users(user_id,user_name,email,role)
    select id,full_name,email,'student' from auth.users where id=student and lower(email)=lower(address);
  end if;
  perform 1 from public.courses where id=any(course_ids) for share;
  if student is null or public.portal_enrollment_target(actor,address,course_ids) is distinct from student
  then raise exception 'invalid student'; end if;
  insert into public.enrollments(student_id,course_id,status,enrolled_at)
  select student,cid,'active',now() from unnest(course_ids) cid
  on conflict(student_id,course_id) do update set status='active',enrolled_at=now()
  where lower(enrollments.status) is distinct from 'active';
end $$;
revoke all on function public.portal_enroll(uuid,text,bigint[],uuid,text) from public,anon,authenticated;
grant execute on function public.portal_enroll(uuid,text,bigint[],uuid,text) to service_role;
