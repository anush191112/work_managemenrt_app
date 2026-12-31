ALTER TABLE public.users
  ADD COLUMN IF NOT EXISTS is_active boolean NOT NULL DEFAULT true,
  ADD COLUMN IF NOT EXISTS retired_at timestamptz;
CREATE INDEX IF NOT EXISTS users_is_active_idx ON public.users (is_active);

-- updated_at also changes during maintenance. Reports use this field only for
-- explicit work mutations made through the task workflow.
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS last_activity_at timestamptz;

CREATE OR REPLACE FUNCTION public.transfer_and_retire_user(
  p_source_user_id uuid, p_destination_user_id uuid, p_actor_id uuid
)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_source_name text; v_destination_name text; v_open_tasks integer; v_campaigns integer; v_templates integer;
BEGIN
  IF p_source_user_id = p_destination_user_id THEN RAISE EXCEPTION 'Choose a different person to receive the work'; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.users WHERE id = p_actor_id AND role = 'admin' AND is_active) THEN RAISE EXCEPTION 'Only active admins can retire users'; END IF;
  SELECT name INTO v_source_name FROM public.users WHERE id = p_source_user_id AND is_active FOR UPDATE;
  IF v_source_name IS NULL THEN RAISE EXCEPTION 'The person being retired was not found or is already retired'; END IF;
  SELECT name INTO v_destination_name FROM public.users WHERE id = p_destination_user_id AND is_active;
  IF v_destination_name IS NULL THEN RAISE EXCEPTION 'Choose an active person to receive the work'; END IF;

  UPDATE public.tasks SET assigned_to = p_destination_user_id, transferred_from = p_source_user_id
    WHERE assigned_to = p_source_user_id AND status <> 'done';
  GET DIAGNOSTICS v_open_tasks = ROW_COUNT;
  UPDATE public.task_templates SET assigned_to = p_destination_user_id WHERE assigned_to = p_source_user_id;
  GET DIAGNOSTICS v_templates = ROW_COUNT;
  UPDATE public.campaigns SET assigned_to = p_destination_user_id, is_shared = false WHERE assigned_to = p_source_user_id;
  GET DIAGNOSTICS v_campaigns = ROW_COUNT;
  UPDATE public.weekly_lead_sheets SET owner_id = p_destination_user_id WHERE owner_id = p_source_user_id;
  UPDATE public.lead_sheet_backlogs SET owner_id = p_destination_user_id, is_shared = false WHERE owner_id = p_source_user_id;
  UPDATE public.users SET is_active = false, retired_at = now() WHERE id = p_source_user_id;

  INSERT INTO public.audit_log (entity_type, entity_id, action, actor_id, detail)
  VALUES ('user', p_source_user_id, 'retired_and_work_transferred', p_actor_id,
    jsonb_build_object('destination_user_id', p_destination_user_id, 'open_tasks', v_open_tasks, 'campaigns', v_campaigns, 'task_templates', v_templates));
  RETURN jsonb_build_object('source_name', v_source_name, 'destination_name', v_destination_name,
    'open_tasks', v_open_tasks, 'campaigns', v_campaigns, 'task_templates', v_templates);
END;
$$;
REVOKE ALL ON FUNCTION public.transfer_and_retire_user(uuid, uuid, uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.transfer_and_retire_user(uuid, uuid, uuid) TO service_role;
