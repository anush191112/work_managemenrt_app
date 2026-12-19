CREATE TABLE public.file_cleaner_logs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.users (id) ON DELETE CASCADE,
  user_name text NOT NULL,
  filename text NOT NULL,
  rows_uploaded integer NOT NULL,
  rows_after_filter integer NOT NULL,
  status text NOT NULL CHECK (status IN ('success', 'failed')),
  error_message text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX file_cleaner_logs_created_at_idx ON public.file_cleaner_logs (created_at DESC);
CREATE INDEX file_cleaner_logs_user_id_idx ON public.file_cleaner_logs (user_id);
ALTER TABLE public.file_cleaner_logs ENABLE ROW LEVEL SECURITY;

CREATE POLICY file_cleaner_logs_insert ON public.file_cleaner_logs FOR INSERT TO authenticated WITH CHECK (user_id = auth.uid());
CREATE POLICY file_cleaner_logs_select ON public.file_cleaner_logs FOR SELECT TO authenticated USING (public.is_admin_or_manager() OR user_id = auth.uid());
GRANT SELECT, INSERT ON TABLE public.file_cleaner_logs TO authenticated, service_role;
