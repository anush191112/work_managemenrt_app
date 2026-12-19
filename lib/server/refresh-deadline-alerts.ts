import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { classifyDeadlineAlert, currentIstMinutes, type DeadlineAlertType } from "@/lib/task-engine/deadline-alerts";
import { currentIstDate } from "@/lib/task-engine/ist-date";
import type { TaskStatus } from "@/lib/task-engine/types";

interface DeadlineTask {
  id: string;
  title: string;
  assigned_to: string;
  scheduled_date: string;
  deadline_time: string | null;
  status: TaskStatus;
  has_blocker: boolean;
  quantity_done: number;
  created_at: string;
  updated_at: string;
}

export async function refreshDeadlineAlerts() {
  const admin = createAdminClient();
  const date = currentIstDate();
  const nowMinutes = currentIstMinutes();
  const { data, error } = await admin.from("tasks")
    .select("id, title, assigned_to, scheduled_date, deadline_time, status, has_blocker, quantity_done, created_at, updated_at")
    .neq("status", "done");
  if (error || !data?.length) return;

  const alerts = (data as DeadlineTask[]).flatMap((task) => {
    const type = task.scheduled_date === date && task.deadline_time ? classifyDeadlineAlert(task.deadline_time, nowMinutes) : null;
    return type ? [{ task, type }] : [];
  });
  if (!alerts.length) return;

  const taskIds = alerts.map(({ task }) => task.id);
  const [{ data: users }, { data: existing }] = await Promise.all([
    admin.from("users").select("id, role, manager_id"),
    admin.from("notifications").select("user_id, related_task_id, type").in("related_task_id", taskIds).in("type", ["deadline_approaching", "deadline_missed"]),
  ]);
  const userRows = users ?? [];
  const managers = new Map(userRows.map((user) => [user.id, user.manager_id]));
  const adminIds = userRows.filter((user) => user.role === "admin").map((user) => user.id);
  const existingKeys = new Set((existing ?? []).map((notification) => `${notification.user_id}:${notification.related_task_id}:${notification.type}`));
  const notifications: Array<{ user_id: string; type: DeadlineAlertType; related_task_id: string; message: string }> = [];

  for (const { task, type } of alerts) {
    if (task.status === "not_started" || task.status === "in_progress") {
      await admin.from("tasks").update({ status: "at_risk" }).eq("id", task.id);
    }
    const recipients = new Set([task.assigned_to, managers.get(task.assigned_to), ...adminIds].filter((id): id is string => Boolean(id)));
    const message = type === "deadline_missed"
      ? `Deadline missed for task "${task.title}".`
      : `Deadline approaching for task "${task.title}".`;
    for (const userId of recipients) {
      const key = `${userId}:${task.id}:${type}`;
      if (!existingKeys.has(key)) notifications.push({ user_id: userId, type, related_task_id: task.id, message });
    }
  }
  if (notifications.length) await admin.from("notifications").insert(notifications);

  const followUpTasks = (data as DeadlineTask[]).filter((task) =>
    (task.has_blocker || task.status === "blocked" || task.status === "in_progress")
    && Date.now() - new Date(task.updated_at).getTime() >= 7 * 86400_000,
  );
  if (!followUpTasks.length) return;
  const followIds = followUpTasks.map((task) => task.id);
  const { data: existingFollowUps } = await admin.from("notifications").select("user_id, related_task_id").in("related_task_id", followIds).eq("type", "follow_up").gte("created_at", new Date(Date.now() - 7 * 86400_000).toISOString());
  const seen = new Set((existingFollowUps ?? []).map((item) => `${item.user_id}:${item.related_task_id}`));
  const followUps = followUpTasks.flatMap((task) => {
    const key = `${task.assigned_to}:${task.id}`;
    return seen.has(key) ? [] : [{ user_id: task.assigned_to, type: "follow_up" as const, related_task_id: task.id, message: `Follow up on "${task.title}" — please share the latest progress.` }];
  });
  if (followUps.length) await admin.from("notifications").insert(followUps);
}
