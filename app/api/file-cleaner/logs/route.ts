import { NextResponse } from "next/server";
import { getCurrentActor } from "@/lib/auth/current-actor";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const actor = await getCurrentActor();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const page = Math.max(1, Number(new URL(request.url).searchParams.get("page") ?? "1") || 1);
  const supabase = await createClient();
  const { data, error, count } = await supabase.from("file_cleaner_logs")
    .select("id, user_name, filename, rows_uploaded, rows_after_filter, status, error_message, created_at", { count: "exact" })
    .order("created_at", { ascending: false }).range((page - 1) * 25, page * 25 - 1);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ logs: data ?? [], page, totalPages: Math.max(1, Math.ceil((count ?? 0) / 25)) });
}

export async function POST(request: Request) {
  const actor = await getCurrentActor();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const body = await request.json().catch(() => null);
  if (!body || typeof body.filename !== "string" || !Number.isInteger(body.rowsUploaded) || !Number.isInteger(body.rowsAfterFilter) || !["success", "failed"].includes(body.status)) return NextResponse.json({ error: "Invalid log metadata" }, { status: 400 });
  const supabase = await createClient();
  const { error } = await supabase.from("file_cleaner_logs").insert({ user_id: actor.id, user_name: actor.name, filename: body.filename, rows_uploaded: body.rowsUploaded, rows_after_filter: body.rowsAfterFilter, status: body.status, error_message: typeof body.errorMessage === "string" ? body.errorMessage : null });
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
