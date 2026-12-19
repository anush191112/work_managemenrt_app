import Link from "next/link";
import { redirect } from "next/navigation";
import { getCurrentActor } from "@/lib/auth/current-actor";
import { createClient } from "@/lib/supabase/server";
import { currentIstDate } from "@/lib/task-engine/ist-date";
import { HolidayDeleteButton, HolidayForm, OffDayRequestForm, OffDayRequests, type OffDayItem } from "./calendar-client";
import { formatDisplayDate } from "@/lib/format-date";

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ months?: string }> }) {
  const actor = await getCurrentActor();
  if (!actor) redirect("/login");
  const canApprove = actor.role !== "employee";
  const today = currentIstDate();
  const params = await searchParams;
  const months = [3, 6, 12].includes(Number(params.months)) ? Number(params.months) : 3;
  const start = new Date(`${today}T00:00:00Z`); start.setUTCMonth(start.getUTCMonth() - months); const startDate = start.toISOString().slice(0, 10);
  const supabase = await createClient();
  const [{ data: requestRows }, { data: holidayRows }, { data: users }] = await Promise.all([
    supabase.from("off_day_requests").select("id, user_id, date, reason, status").gte("date", startDate).order("date").limit(200),
    supabase.from("holidays").select("id, date, label, applies_to").gte("date", startDate).order("date").limit(200),
    supabase.from("users").select("id, name"),
  ]);
  const names = new Map((users ?? []).map((user) => [user.id, user.name]));
  const requests: OffDayItem[] = (requestRows ?? []).map((request) => ({ ...request, name: names.get(request.user_id) ?? "Team member" })) as OffDayItem[];

  return <main className="dashboard-shell">
    <header className="dashboard-header"><div><p className="eyebrow">Availability</p><h1>Calendar</h1></div><Link className="back-link" href="/dashboard">Back to today</Link></header>
    <div className="calendar-layout">
      <section><h2>Request an off-day</h2><OffDayRequestForm /></section>
    <section><form className="calendar-range" method="get"><label>Show availability history<select name="months" defaultValue={String(months)}><option value="3">Past 3 months</option><option value="6">Past 6 months</option><option value="12">Past year</option></select></label><button type="submit">Apply</button></form>{canApprove ? <><h2>Add holiday</h2><HolidayForm users={users ?? []} canCreateCompanyHoliday={actor.role === "admin"} /></> : null}</section>
    </div>
    <section className="holidays-section"><h2>Holidays in selected range</h2>{holidayRows?.length ? <div className="holiday-list">{holidayRows.map((holiday) => <div key={holiday.id}><strong>{formatDisplayDate(holiday.date)}</strong><span>{holiday.label}{holiday.applies_to ? ` · ${holiday.applies_to.map((id: string) => names.get(id) ?? "Team member").join(", ")}` : " · Everyone"}</span>{canApprove ? <HolidayDeleteButton id={holiday.id} /> : null}</div>)}</div> : <p className="empty-state">No holidays in this range.</p>}</section>
    <section className="requests-section"><h2>{canApprove ? "Off-day requests" : "My off-day requests"}</h2><OffDayRequests items={requests} canApprove={canApprove} currentUserId={actor.id} /></section>
  </main>;
}
