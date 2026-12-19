-- Keep the denormalized blocker flag aligned with the workflow status.
-- Older rows may have been marked blocked from the status selector without
-- raising a task_blockers record, which made the Today count incorrect.
UPDATE public.tasks
SET has_blocker = true
WHERE status = 'blocked'::public.task_status
  AND has_blocker = false;

CREATE OR REPLACE FUNCTION public.sync_blocked_task_flag()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF NEW.status = 'blocked'::public.task_status THEN
    NEW.has_blocker := true;
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS tasks_sync_blocked_task_flag ON public.tasks;
CREATE TRIGGER tasks_sync_blocked_task_flag
  BEFORE INSERT OR UPDATE OF status ON public.tasks
  FOR EACH ROW
  EXECUTE FUNCTION public.sync_blocked_task_flag();
