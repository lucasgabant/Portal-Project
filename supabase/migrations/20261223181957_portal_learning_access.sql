-- Course visibility comes from portal_courses. Helpers run as the caller.
CREATE FUNCTION portal_private.lesson_owner(lid bigint) RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
 SELECT EXISTS (SELECT FROM public.lessons l JOIN public.modules m ON m.id=l.module_id
 WHERE l.id=lid AND portal_private.teaches(m.course_id))
$$;
CREATE FUNCTION portal_private.can_submit(aid bigint) RETURNS boolean
LANGUAGE sql STABLE SECURITY INVOKER SET search_path = '' AS $$
 SELECT EXISTS (SELECT FROM public.activities a
 JOIN public.lessons l ON l.id=a.lesson_id JOIN public.modules m ON m.id=l.module_id
 JOIN public.enrollments e ON e.course_id=m.course_id
 JOIN public.users u ON u.user_id=e.student_id
 WHERE a.id=aid AND e.student_id=auth.uid() AND lower(e.status)='active'
 AND lower(u.role)='student' AND (a.due_at IS NULL OR now()<=a.due_at))
$$;
REVOKE ALL ON FUNCTION portal_private.lesson_owner(bigint), portal_private.can_submit(bigint) FROM PUBLIC,anon;
GRANT EXECUTE ON FUNCTION portal_private.lesson_owner(bigint), portal_private.can_submit(bigint) TO authenticated;

ALTER TABLE public.submissions ALTER COLUMN submitted_at SET DEFAULT now(), ALTER COLUMN status SET DEFAULT 'submitted';

ALTER TABLE public.modules ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.modules FROM anon, authenticated, PUBLIC;
GRANT SELECT, INSERT (course_id,title,description,position), UPDATE (title,description,position) ON public.modules TO authenticated;
CREATE INDEX IF NOT EXISTS portal_modules_course_id ON public.modules (course_id);
CREATE POLICY portal_read ON public.modules FOR SELECT TO authenticated USING (EXISTS (SELECT FROM public.courses p WHERE p.id=modules.course_id));
CREATE POLICY portal_create ON public.modules FOR INSERT TO authenticated WITH CHECK (portal_private.teaches(course_id));
CREATE POLICY portal_edit ON public.modules FOR UPDATE TO authenticated USING (portal_private.teaches(course_id)) WITH CHECK (portal_private.teaches(course_id));

ALTER TABLE public.lessons ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.lessons FROM anon, authenticated, PUBLIC;
GRANT SELECT, INSERT (module_id,title,description,position), UPDATE (title,description,position) ON public.lessons TO authenticated;
CREATE INDEX IF NOT EXISTS portal_lessons_module_id ON public.lessons (module_id);
CREATE POLICY portal_read ON public.lessons FOR SELECT TO authenticated USING (EXISTS (SELECT FROM public.modules p WHERE p.id=lessons.module_id));
CREATE POLICY portal_create ON public.lessons FOR INSERT TO authenticated WITH CHECK (EXISTS (SELECT FROM public.modules m WHERE m.id=module_id AND portal_private.teaches(m.course_id)));
CREATE POLICY portal_edit ON public.lessons FOR UPDATE TO authenticated USING (EXISTS (SELECT FROM public.modules m WHERE m.id=module_id AND portal_private.teaches(m.course_id))) WITH CHECK (EXISTS (SELECT FROM public.modules m WHERE m.id=module_id AND portal_private.teaches(m.course_id)));

ALTER TABLE public.materials ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.materials FROM anon, authenticated, PUBLIC;
GRANT SELECT, INSERT (lesson_id,title,material_type,external_url,storage_path), UPDATE (title,material_type,external_url) ON public.materials TO authenticated;
CREATE INDEX IF NOT EXISTS portal_materials_lesson_id ON public.materials (lesson_id);
CREATE POLICY portal_read ON public.materials FOR SELECT TO authenticated USING (EXISTS (SELECT FROM public.lessons p WHERE p.id=materials.lesson_id));
CREATE POLICY portal_create ON public.materials FOR INSERT TO authenticated WITH CHECK (portal_private.lesson_owner(lesson_id) AND (storage_path IS NULL OR split_part(storage_path,'/',1)=lesson_id::text) AND (external_url IS NULL OR external_url LIKE 'https://%'));
CREATE POLICY portal_edit ON public.materials FOR UPDATE TO authenticated USING (portal_private.lesson_owner(lesson_id)) WITH CHECK (portal_private.lesson_owner(lesson_id) AND (storage_path IS NULL OR split_part(storage_path,'/',1)=lesson_id::text) AND (external_url IS NULL OR external_url LIKE 'https://%'));

ALTER TABLE public.activities ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.activities FROM anon, authenticated, PUBLIC;
GRANT SELECT, INSERT (lesson_id,title,description,instructions,due_at), UPDATE (title,description,instructions,due_at) ON public.activities TO authenticated;
CREATE INDEX IF NOT EXISTS portal_activities_lesson_id ON public.activities (lesson_id);
CREATE POLICY portal_read ON public.activities FOR SELECT TO authenticated USING (EXISTS (SELECT FROM public.lessons p WHERE p.id=activities.lesson_id));
CREATE POLICY portal_create ON public.activities FOR INSERT TO authenticated WITH CHECK (portal_private.lesson_owner(lesson_id));
CREATE POLICY portal_edit ON public.activities FOR UPDATE TO authenticated USING (portal_private.lesson_owner(lesson_id)) WITH CHECK (portal_private.lesson_owner(lesson_id));

ALTER TABLE public.submissions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.submissions FROM anon, authenticated, PUBLIC;
GRANT SELECT, INSERT (activity_id,student_id,file_path,answer_text) ON public.submissions TO authenticated;
CREATE INDEX IF NOT EXISTS portal_submissions_activity_id ON public.submissions (activity_id);
CREATE POLICY portal_read ON public.submissions FOR SELECT TO authenticated USING (EXISTS (SELECT FROM public.activities a WHERE a.id=submissions.activity_id AND (portal_private.lesson_owner(a.lesson_id) OR submissions.student_id=(SELECT id FROM public.users WHERE user_id=(SELECT auth.uid())))));
CREATE POLICY portal_create ON public.submissions FOR INSERT TO authenticated WITH CHECK (student_id=(SELECT id FROM public.users WHERE user_id=(SELECT auth.uid()) AND lower(role)='student') AND portal_private.can_submit(activity_id) AND (nullif(btrim(answer_text),'') IS NOT NULL OR file_path IS NOT NULL) AND (file_path IS NULL OR (split_part(file_path,'/',1)=activity_id::text AND split_part(file_path,'/',2)=(SELECT auth.uid())::text)));


ALTER TABLE public.feedbacks ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.feedbacks FROM anon, authenticated, PUBLIC;
GRANT SELECT, INSERT (submission_id,comment,grade,additional_comments,teacher_id), UPDATE (comment,grade,additional_comments) ON public.feedbacks TO authenticated;
CREATE INDEX IF NOT EXISTS portal_feedbacks_submission_id ON public.feedbacks (submission_id);
CREATE POLICY portal_read ON public.feedbacks FOR SELECT TO authenticated USING (EXISTS (SELECT FROM public.submissions p WHERE p.id=feedbacks.submission_id));
CREATE POLICY portal_create ON public.feedbacks FOR INSERT TO authenticated WITH CHECK (teacher_id=(SELECT id FROM public.users WHERE user_id=(SELECT auth.uid())) AND EXISTS (SELECT FROM public.submissions s JOIN public.activities a ON a.id=s.activity_id WHERE s.id=submission_id AND portal_private.lesson_owner(a.lesson_id)));
CREATE POLICY portal_edit ON public.feedbacks FOR UPDATE TO authenticated USING (teacher_id=(SELECT id FROM public.users WHERE user_id=(SELECT auth.uid())) AND EXISTS (SELECT FROM public.submissions s JOIN public.activities a ON a.id=s.activity_id WHERE s.id=submission_id AND portal_private.lesson_owner(a.lesson_id))) WITH CHECK (teacher_id=(SELECT id FROM public.users WHERE user_id=(SELECT auth.uid())) AND EXISTS (SELECT FROM public.submissions s JOIN public.activities a ON a.id=s.activity_id WHERE s.id=submission_id AND portal_private.lesson_owner(a.lesson_id)));

INSERT INTO storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
SELECT b,b,false,20971520,ARRAY['application/pdf','audio/mpeg','audio/mp4','audio/wav','audio/webm','audio/ogg','image/png','image/jpeg','video/mp4']::text[]
FROM unnest(ARRAY['course-materials','student-submissions']) b;
CREATE POLICY portal_upload ON storage.objects FOR INSERT TO authenticated WITH CHECK (
 (bucket_id='course-materials' AND EXISTS (SELECT FROM public.lessons l WHERE l.id::text=split_part(name,'/',1) AND portal_private.lesson_owner(l.id)))
 OR (bucket_id='student-submissions' AND split_part(name,'/',2)=(SELECT auth.uid())::text AND EXISTS (SELECT FROM public.activities a WHERE a.id::text=split_part(name,'/',1) AND portal_private.can_submit(a.id)))
);
CREATE POLICY portal_download ON storage.objects FOR SELECT TO authenticated USING (
 (bucket_id='course-materials' AND EXISTS (SELECT FROM public.materials m WHERE m.storage_path=objects.name))
 OR (bucket_id='student-submissions' AND EXISTS (SELECT FROM public.submissions s WHERE s.file_path=objects.name))
);
