"use client";

import { FormEvent, useState } from "react";
import { Pencil, Trash2 } from "lucide-react";
import { useRouter } from "next/navigation";
import type { TaskCategory } from "@/lib/task-engine/types";

const CATEGORIES: Array<[TaskCategory, string]> = [
  ["whatsapp_campaign", "WhatsApp campaigns"], ["email_campaign", "Email campaigns"],
  ["inbox_check", "Inbox check"], ["instagram_post", "Instagram post"],
  ["content_research", "Content research"], ["lead_sheet", "Lead sheet"],
  ["catalog_revamp", "Catalog revamp"], ["other", "Other"],
];
const DAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

interface Template {
  id: string;
  group_id: string;
  title: string;
  category: TaskCategory;
  day_of_week: number;
  assigned_to: string;
  quantity: number | null;
  time_allotted_minutes: number | null;
  is_mandatory: boolean;
  requires_proof: boolean;
  repeats_daily_until_cleared: boolean;
}

export function TemplateList({ templates, users }: { templates: Template[]; users: Array<{ id: string; name: string }> }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);
  const names = new Map(users.map((user) => [user.id, user.name]));
  const groups = Array.from(new Map(templates.map((template) => [template.group_id, templates.filter((item) => item.group_id === template.group_id)])).values());

  function markInvalid(form: HTMLFormElement, fields: string[]) {
    form.querySelectorAll("[aria-invalid]").forEach((element) => element.removeAttribute("aria-invalid"));
    fields.forEach((name) => form.querySelectorAll(`[name="${name}"]`).forEach((element) => element.setAttribute("aria-invalid", "true")));
  }

  async function save(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const fields = new FormData(event.currentTarget);
    const form = event.currentTarget;
    const title = String(fields.get("title") ?? "").trim();
    const days = fields.getAll("days_of_week").map(Number);
    const assignees = fields.getAll("assigned_to_ids");
    const missingFields = [
      ...(!title ? ["title"] : []),
      ...(days.length === 0 ? ["days_of_week"] : []),
      ...(assignees.length === 0 ? ["assigned_to_ids"] : []),
    ];
    if (missingFields.length) {
      markInvalid(form, missingFields);
      setError(`Please complete: ${missingFields.map((field) => field === "title" ? "Task name" : field === "days_of_week" ? "at least one day" : "at least one assignee").join(", ")}.`);
      return;
    }
    markInvalid(form, []);
    setBusyId(id);
    setError(null);
    const response = await fetch(`/api/task-templates/${id}`, {
      method: "PATCH",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        title, category: fields.get("category"),
        days_of_week: days, assigned_to_ids: assignees,
        quantity: fields.get("quantity"), time_allotted_minutes: fields.get("time_allotted_minutes"),
        is_mandatory: fields.get("is_mandatory") === "on", requires_proof: fields.get("requires_proof") === "on",
        repeats_daily_until_cleared: fields.get("repeats_daily_until_cleared") === "on",
      }),
    });
    const result = await response.json();
    setBusyId(null);
    if (!response.ok) {
      if (result.field) markInvalid(form, [result.field]);
      return setError(result.error ?? "Could not update template");
    }
    router.refresh();
  }

  async function remove(id: string) {
    if (!window.confirm("Delete this recurring task template? Existing generated tasks will remain.")) return;
    setBusyId(id);
    setError(null);
    const response = await fetch(`/api/task-templates/${id}`, { method: "DELETE" });
    const result = await response.json();
    setBusyId(null);
    if (!response.ok) return setError(result.error ?? "Could not delete template");
    router.refresh();
  }

  if (!templates.length) return <p className="empty-state">No templates yet. Add a weekly task, then return to Today and generate tasks.</p>;

  return <div className="template-list">
    {error ? <p className="error" role="alert">{error}</p> : null}
    {groups.map((group) => { const template = group[0]; return <details className="template-item" key={template.group_id}>
      <summary className="template-summary">
        <span><strong>{template.title}</strong><small>{group.map((item) => DAYS[item.day_of_week]).join(", ")} · {Array.from(new Set(group.map((item) => names.get(item.assigned_to) ?? "Team member"))).join(", ")}</small></span>
        <span>{template.quantity ?? "No count"} · {template.is_mandatory ? "Mandatory" : "Flexible"}{template.repeats_daily_until_cleared ? " · Repeats daily" : ""}{template.requires_proof ? " · Proof" : ""}</span>
      </summary>
      <form className="template-edit-form" onSubmit={(event) => save(event, template.id)}>
        <label>Task name<input name="title" required defaultValue={template.title} /></label>
        <label>Category<select name="category" defaultValue={template.category}>{CATEGORIES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}</select></label>
        <fieldset className="multi-choice-group"><legend>Days</legend><div className="multi-choice-grid">{DAYS.map((day, index) => <label className="choice-chip" key={day}><input type="checkbox" name="days_of_week" value={index} defaultChecked={group.some((item) => item.day_of_week === index)} /><span>{day}</span></label>)}</div></fieldset>
        <fieldset className="multi-choice-group"><legend>Assigned to</legend><div className="multi-choice-grid">{users.map((user) => <label className="choice-chip" key={user.id}><input type="checkbox" name="assigned_to_ids" value={user.id} defaultChecked={group.some((item) => item.assigned_to === user.id)} /><span>{user.name}</span></label>)}</div></fieldset>
        <label>Required quantity<input name="quantity" type="number" min="0" defaultValue={template.quantity ?? ""} /></label>
        <label className="checkbox-label"><input name="repeats_daily_until_cleared" type="checkbox" defaultChecked={template.repeats_daily_until_cleared} /> Repeats daily until cleared</label>
        <label>Time allotted (minutes)<input name="time_allotted_minutes" type="number" min="1" defaultValue={template.time_allotted_minutes ?? ""} /></label>
        <label className="checkbox-label"><input name="is_mandatory" type="checkbox" defaultChecked={template.is_mandatory} /> Mandatory task</label>
        <label className="checkbox-label"><input name="requires_proof" type="checkbox" defaultChecked={template.requires_proof} /> Require proof</label>
        <div className="template-actions">
          <button className="primary-action" type="submit" disabled={busyId === template.id}><Pencil size={16} aria-hidden="true" />{busyId === template.id ? "Saving" : "Save changes"}</button>
          <button className="icon-button" type="button" onClick={() => remove(template.id)} disabled={busyId === template.id} title="Delete template" aria-label="Delete template"><Trash2 size={17} aria-hidden="true" /></button>
        </div>
      </form>
    </details>; })}
  </div>;
}
