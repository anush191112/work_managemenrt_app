import { NextResponse } from "next/server";
import { getCurrentActor } from "@/lib/auth/current-actor";
import { scopedUserIds } from "@/lib/server/access";
import { createAdminClient } from "@/lib/supabase/admin";

export async function GET() {
  const actor = await getCurrentActor();
  if (!actor) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const userIds = await scopedUserIds(actor);
  const { data, error } = await createAdminClient()
    .from("file_cleaner_logs")
    .select("status")
    .in("user_id", userIds);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });

  const logs = data ?? [];
  return NextResponse.json({
    uploaded: logs.length,
    successful: logs.filter((log) => log.status === "success").length,
    errors: logs.filter((log) => log.status === "failed").length,
  });
}
