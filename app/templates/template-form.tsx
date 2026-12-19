"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";

const CATEGORIES = [
  ["whatsapp_campaign", "WhatsApp campaigns"], ["email_campaign", "Email campaigns"],
  ["inbox_check", "Inbox check"], ["instagram_post", "Instagram post"],
  ["content_research", "Content research"], ["lead_sheet", "Lead sheet"],
  ["catalog_revamp", "Catalog revamp"], ["other", "Other"],
];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

export function TemplateForm({ users }: { users: Array<{ id: string; name: string }> }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const fields = new FormData(form);
    setBusy(true);
    setError(null);
    const response = await fetch("/api/task-templates", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title: fields.get("title"), category: fields.get("category"),
        days_of_week: fields.getAll("days_of_week").map(Number), assigned_to_ids: fields.getAll("assigned_to_ids"),
        quantity: fields.get("quantity"), time_allotted_minutes: fields.get("time_allotted_minutes"),
        is_mandatory: fields.get("is_mandatory") === "on", requires_proof: fields.get("requires_proof") === "on",
        repeats_daily_until_cleared: fields.get("repeats_daily_until_cleared") === "on",
      }),
    });
    const result = await response.json();
    setBusy(false);
    if (!response.ok) {
      setError(result.error ?? "Could not save template");
      return;
    }
    form.reset();
    router.refresh();
  }

  return <form className="template-form" onSubmit={submit}>
    <label>Task name<input name="title" required placeholder="e.g. WhatsApp campaigns" /></label>
    <label>Category<select name="category" defaultValue="whatsapp_campaign">{CATEGORIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
    <fieldset className="multi-choice-group"><legend>Days</legend><div className="multi-choice-grid">{DAYS.map((day, index) => <label className="choice-chip" key={day}><input type="checkbox" name="days_of_week" value={index} defaultChecked={index === 1} /><span>{day}</span></label>)}</div></fieldset>
    <fieldset className="multi-choice-group"><legend>Assigned to</legend><div className="multi-choice-grid">{users.map((user) => <label className="choice-chip" key={user.id}><input type="checkbox" name="assigned_to_ids" value={user.id} /><span>{user.name}</span></label>)}</div></fieldset>
    <label>Required quantity<input name="quantity" type="number" min="0" placeholder="Optional" /></label>
    <label className="checkbox-label"><input name="repeats_daily_until_cleared" type="checkbox" /> Repeats daily until cleared</label>
    <label>Time allotted (minutes)<input name="time_allotted_minutes" type="number" min="1" placeholder="Optional" /></label>
    <label className="checkbox-label"><input name="is_mandatory" type="checkbox" defaultChecked /> Mandatory task</label>
    <label className="checkbox-label"><input name="requires_proof" type="checkbox" /> Require proof</label>
    {error ? <p className="error" role="alert">{error}</p> : null}
    <button type="submit" className="primary-action" disabled={busy}>{busy ? "Saving" : "Add template"}</button>
  </form>;
}
