import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { getCurrentActor } from "@/lib/auth/current-actor";
import { reportDateFromTimestamp, reportTaskDateFilter, resolveReportPeriod } from "@/lib/reports/date-range";
import { scopedUserIds } from "@/lib/server/access";
import { createAdminClient } from "@/lib/supabase/admin";
import { currentIstDate } from "@/lib/task-engine/ist-date";
import type { TaskStatus } from "@/lib/task-engine/types";
import { ReportTaskOrganizer } from "./report-task-organizer";

interface DetailTask { id: string; title: string; scheduled_date: string; created_at: string; updated_at: string; last_activity_at: string | null; status: TaskStatus; has_blocker: boolean; quantity_required: number | null; quantity_done: number; }
function value(input: string | string[] | undefined): string | undefined { return typeof input === "string" ? input : undefined; }

export default async function PersonReportPage({ params, searchParams }: { params: Promise<{ userId: string }>; searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const actor = await getCurrentActor();
  if (!actor) redirect("/login");
  const { userId } = await params;
  const query = await searchParams;
  const today = currentIstDate();
  const period = resolveReportPeriod({ range: value(query.range), start: value(query.start), end: value(query.end), today });
  const accessibleIds = await scopedUserIds(actor);
  if (!accessibleIds.includes(userId)) notFound();
  const admin = createAdminClient();
  const taskSelect = "id, title, scheduled_date, created_at, updated_at, last_activity_at, status, has_blocker, quantity_required, quantity_done";
  const tasksQuery = admin.from("tasks").select(taskSelect).eq("assigned_to", userId).or(reportTaskDateFilter(period)).order("updated_at", { ascending: false });
  const [{ data: person, error: personError }, { data: taskRows, error: tasksError }] = await Promise.all([
    admin.from("users").select("id, name").eq("id", userId).single(),
    tasksQuery,
  ]);
  if (personError || !person) notFound();
  if (tasksError) throw new Error(tasksError.message);
  const tasks = ((taskRows ?? []) as DetailTask[]).map((task) => {
    const activityDate = task.last_activity_at ? reportDateFromTimestamp(task.last_activity_at) : "";
    const activityDateIsInPeriod = Boolean(activityDate) && activityDate <= period.endDate && (!period.startDate || activityDate >= period.startDate);
    return { ...task, report_date: activityDateIsInPeriod ? activityDate : task.scheduled_date };
  });

  return <main className="dashboard-shell">
    <header className="dashboard-header"><div><p className="eyebrow">Individual performance</p><h1>{person.name}</h1><p className="dashboard-date">{period.label}</p></div><Link className="back-link" href={{ pathname: "/reports", query: { range: period.range, ...(period.startDate ? { start: period.startDate } : {}), end: period.endDate } }}>Back to reports</Link></header>
    <form className="filter-bar report-filters" method="get">
      <label>Time period<select name="range" defaultValue={period.range}><option value="all">All time</option><option value="week">Last 7 days</option><option value="month">Last month</option><option value="quarter">Last 3 months</option><option value="custom">Custom range</option></select></label>
      <label>From<input type="date" name="start" defaultValue={period.range === "custom" ? period.startDate ?? "" : ""} /></label>
      <label>To<input type="date" name="end" defaultValue={period.endDate} max={today} /></label>
      <button className="primary-action" type="submit">Apply filters</button>
    </form>
    <section className="report-section"><div className="section-heading"><div><h2>Day-by-day tasks</h2><p>Tasks started in the selected period. Customize the order and visibility for this view only.</p></div></div>{tasks.length ? <ReportTaskOrganizer tasks={tasks} isAdmin={actor.role === "admin"} /> : <p className="empty-state">No tasks were started in this period.</p>}</section>
  </main>;
}
