-- Group recurring template rows created from one multi-day / multi-user rule.
ALTER TABLE public.task_templates ADD COLUMN IF NOT EXISTS group_id uuid;

-- Existing equivalent rows become one visible group while preserving their rows.
WITH grouped AS (
  SELECT title, category, quantity, time_allotted_minutes, is_mandatory,
         requires_proof, repeats_daily_until_cleared, gen_random_uuid() AS group_id
  FROM public.task_templates
  GROUP BY title, category, quantity, time_allotted_minutes, is_mandatory,
           requires_proof, repeats_daily_until_cleared
)
UPDATE public.task_templates t
SET group_id = g.group_id
FROM grouped g
WHERE t.title = g.title
  AND t.category = g.category
  AND t.quantity IS NOT DISTINCT FROM g.quantity
  AND t.time_allotted_minutes IS NOT DISTINCT FROM g.time_allotted_minutes
  AND t.is_mandatory = g.is_mandatory
  AND t.requires_proof = g.requires_proof
  AND t.repeats_daily_until_cleared = g.repeats_daily_until_cleared
  AND t.group_id IS NULL;

ALTER TABLE public.task_templates ALTER COLUMN group_id SET DEFAULT gen_random_uuid();
UPDATE public.task_templates SET group_id = gen_random_uuid() WHERE group_id IS NULL;
ALTER TABLE public.task_templates ALTER COLUMN group_id SET NOT NULL;
CREATE INDEX IF NOT EXISTS task_templates_group_id_idx ON public.task_templates (group_id);

ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS hidden_at timestamptz;
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS hidden_by uuid REFERENCES public.users (id) ON DELETE SET NULL;
ALTER TABLE public.tasks ADD COLUMN IF NOT EXISTS transferred_from uuid REFERENCES public.users (id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS tasks_hidden_at_idx ON public.tasks (hidden_at);

ALTER TYPE public.notification_type ADD VALUE IF NOT EXISTS 'follow_up';
