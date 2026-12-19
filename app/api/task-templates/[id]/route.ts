import { NextResponse } from "next/server";
import { canManageTasks, getCurrentActor } from "@/lib/auth/current-actor";
import { createClient } from "@/lib/supabase/server";
import type { TaskCategory } from "@/lib/task-engine/types";

const CATEGORIES: TaskCategory[] = [
  "whatsapp_campaign", "email_campaign", "inbox_check", "instagram_post",
  "content_research", "lead_sheet", "catalog_revamp", "other",
];

interface RouteContext {
  params: Promise<{ id: string }>;
}

export async function PATCH(request: Request, { params }: RouteContext) {
  const actor = await getCurrentActor();
  if (!actor || !canManageTasks(actor)) {
    return NextResponse.json({ error: "Only admins and managers can manage templates" }, { status: 403 });
  }

  const body = await request.json().catch(() => null);
  const title = typeof body?.title === "string" ? body.title.trim() : "";
  const days = Array.isArray(body?.days_of_week) ? body.days_of_week : [body?.day_of_week];
  const assignees = Array.isArray(body?.assigned_to_ids) ? body.assigned_to_ids : [body?.assigned_to];
  if (!title) return NextResponse.json({ error: "Enter a task name.", field: "title" }, { status: 400 });
  if (!CATEGORIES.includes(body?.category)) return NextResponse.json({ error: "Choose a valid category.", field: "category" }, { status: 400 });
  if (!days.length) return NextResponse.json({ error: "Select at least one day.", field: "days_of_week" }, { status: 400 });
  if (days.some((day: unknown) => !Number.isInteger(day) || (day as number) < 0 || (day as number) > 6)) return NextResponse.json({ error: "One or more selected days are invalid.", field: "days_of_week" }, { status: 400 });
  if (!assignees.length) return NextResponse.json({ error: "Select at least one assignee.", field: "assigned_to_ids" }, { status: 400 });
  if (assignees.some((id: unknown) => typeof id !== "string")) return NextResponse.json({ error: "One or more assignees are invalid.", field: "assigned_to_ids" }, { status: 400 });

  const quantity = body.quantity === "" || body.quantity === null ? null : Number(body.quantity);
  const minutes = body.time_allotted_minutes === "" || body.time_allotted_minutes === null ? null : Number(body.time_allotted_minutes);
  if ((quantity !== null && (!Number.isInteger(quantity) || quantity < 0)) || (minutes !== null && (!Number.isInteger(minutes) || minutes <= 0))) {
    return NextResponse.json({ error: "Quantity must be zero or more and time must be positive.", field: quantity !== null && (!Number.isInteger(quantity) || quantity < 0) ? "quantity" : "time_allotted_minutes" }, { status: 400 });
  }
  if (body.repeats_daily_until_cleared === true && (quantity === null || quantity <= 0)) {
    return NextResponse.json({ error: "Repeating tasks need a positive required quantity.", field: "quantity" }, { status: 400 });
  }

  const { id } = await params;
  const supabase = await createClient();
  const { data: current, error: currentError } = await supabase.from("task_templates").select("group_id").eq("id", id).single();
  if (currentError || !current) return NextResponse.json({ error: currentError?.message ?? "Template not found" }, { status: 404 });
  const base = { title, category: body.category, quantity, time_allotted_minutes: minutes, is_mandatory: body.is_mandatory !== false, requires_proof: body.requires_proof === true, repeats_daily_until_cleared: body.repeats_daily_until_cleared === true };
  const { error: deleteError } = await supabase.from("task_templates").delete().eq("group_id", current.group_id);
  if (deleteError) return NextResponse.json({ error: deleteError.message }, { status: 400 });
  const rows = days.flatMap((day: number) => assignees.map((assignedTo: string) => ({ ...base, day_of_week: day, assigned_to: assignedTo, created_by: actor.id, group_id: current.group_id })));
  const { data, error } = await supabase.from("task_templates").insert(rows).select("id");

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  if (!data?.length) return NextResponse.json({ error: "Template not found or unavailable" }, { status: 404 });
  return NextResponse.json({ templates: data });
}

export async function DELETE(_: Request, { params }: RouteContext) {
  const actor = await getCurrentActor();
  if (!actor || !canManageTasks(actor)) {
    return NextResponse.json({ error: "Only admins and managers can manage templates" }, { status: 403 });
  }

  const { id } = await params;
  const supabase = await createClient();
  const { data: current } = await supabase.from("task_templates").select("group_id").eq("id", id).maybeSingle();
  const { data, error } = await supabase.from("task_templates").delete().eq(current?.group_id ? "group_id" : "id", current?.group_id ?? id).select("id");

  if (error) return NextResponse.json({ error: error.message }, { status: 400 });
  if (!data?.length) return NextResponse.json({ error: "Template not found or unavailable" }, { status: 404 });
  return NextResponse.json({ deleted: true, count: data.length });
}
