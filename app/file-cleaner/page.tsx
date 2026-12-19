import { redirect } from "next/navigation";
import { getCurrentActor } from "@/lib/auth/current-actor";
import FileCleanerClient from "./file-cleaner-client";

export default async function FileCleanerPage() {
  if (!await getCurrentActor()) redirect("/login");
  return <FileCleanerClient />;
}
