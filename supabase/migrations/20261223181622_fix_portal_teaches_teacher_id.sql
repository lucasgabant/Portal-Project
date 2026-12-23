CREATE OR REPLACE FUNCTION portal_private.teaches(target bigint)
RETURNS boolean
LANGUAGE sql STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.courses c
    JOIN public.users u ON u.user_id = c.teacher_id
    WHERE c.id = target AND c.teacher_id = auth.uid()
      AND lower(u.role) IN ('teacher', 'admin')
  )
$$;
REVOKE ALL ON FUNCTION portal_private.teaches(bigint) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION portal_private.teaches(bigint) TO authenticated;
