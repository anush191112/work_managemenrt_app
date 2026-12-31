"use client";

import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import type { UserRole } from "@/lib/task-engine/types";

export interface ManagedUser { id: string; name: string; email: string; role: UserRole; manager_id: string | null; work_days: number[]; is_active: boolean; retired_at: string | null; }
const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

export function CreateUserForm() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); const form = event.currentTarget; const fields = new FormData(form);
    setBusy(true); setError(null); setMessage(null);
    const response = await fetch("/api/admin/users", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ name: fields.get("name"), email: fields.get("email"), password: fields.get("password"), role: fields.get("role") }) });
    const result = await response.json(); setBusy(false);
    if (!response.ok) { setError(result.error ?? "Could not create user"); return; }
    setMessage(result.restored ? "The existing sign-in was restored and is ready to use." : "User created successfully.");
    form.reset(); router.refresh();
  }
  return <form className="create-user-form" onSubmit={submit}>
    <label>Name<input name="name" required /></label><label>Email<input name="email" type="email" required /></label><label>Temporary password<input name="password" type="password" minLength={8} required /></label><label>Access level<select name="role" defaultValue="employee"><option value="employee">Employee</option><option value="manager">Manager</option><option value="admin">Admin</option></select></label>
    {error ? <p className="error" role="alert">{error}</p> : null}{message ? <p className="success-message" role="status">{message}</p> : null}<button className="primary-action" disabled={busy}>{busy ? "Creating" : "Create user"}</button>
  </form>;
}

export function UserList({ users }: { users: ManagedUser[] }) {
  const router = useRouter(); const [error, setError] = useState<string | null>(null); const [message, setMessage] = useState<string | null>(null); const [busyId, setBusyId] = useState<string | null>(null); const [transferTargets, setTransferTargets] = useState<Record<string, string>>({});
  async function update(id: string, body: Record<string, unknown>) {
    setBusyId(id); setError(null); const response = await fetch(`/api/admin/users/${id}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) }); const result = await response.json(); setBusyId(null);
    if (!response.ok) { setError(result.error ?? "Could not update user"); return; } router.refresh();
  }
  async function retire(user: ManagedUser) {
    const destinationId = transferTargets[user.id];
    if (!destinationId) return;
    setBusyId(user.id); setError(null); setMessage(null);
    const response = await fetch(`/api/admin/users/${user.id}`, { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ transfer_to: destinationId }) });
    const result = await response.json(); setBusyId(null);
    if (!response.ok) { setError(result.error ?? "Could not retire user"); return; }
    setMessage(`${user.name} was retired. ${result.transfer.open_tasks} open task(s) and ${result.transfer.campaigns} campaign(s) moved to ${result.transfer.destination_name}.`); router.refresh();
  }
  return <div className="user-list">{error ? <p className="error" role="alert">{error}</p> : null}{message ? <p className="success-message" role="status">{message}</p> : null}{users.map((user) => <article className={`user-row${user.is_active ? "" : " is-retired"}`} key={user.id}>
    <div><strong>{user.name}{user.is_active ? "" : " (Retired)"}</strong><span>{user.email}</span></div>
    {user.is_active ? <>
    <label>Role<select value={user.role} disabled={busyId === user.id} onChange={(event) => update(user.id, { role: event.target.value })}><option value="admin">Admin</option><option value="manager">Manager</option><option value="employee">Employee</option></select></label>
    <label>Manager<select value={user.manager_id ?? ""} disabled={busyId === user.id} onChange={(event) => update(user.id, { manager_id: event.target.value || null })}><option value="">None</option>{users.filter((candidate) => candidate.id !== user.id && (candidate.role === "manager" || candidate.role === "admin")).map((manager) => <option key={manager.id} value={manager.id}>{manager.name}{manager.role === "admin" ? " (Admin)" : ""}</option>)}</select></label>
    <label>Work days<div className="workdays">{DAYS.map((day, index) => <label key={day}><input type="checkbox" defaultChecked={user.work_days.includes(index)} onChange={(event) => { const days = new Set(user.work_days); event.target.checked ? days.add(index) : days.delete(index); if (days.size) update(user.id, { work_days: [...days].sort() }); }} disabled={busyId === user.id} />{day}</label>)}</div></label><label>Transfer open work to<select value={transferTargets[user.id] ?? ""} onChange={(event) => setTransferTargets((current) => ({ ...current, [user.id]: event.target.value }))} disabled={busyId === user.id}><option value="">Choose a person</option>{users.filter((candidate) => candidate.is_active && candidate.id !== user.id).map((candidate) => <option key={candidate.id} value={candidate.id}>{candidate.name}</option>)}</select></label><button type="button" className="secondary-button" disabled={busyId === user.id || !transferTargets[user.id]} onClick={() => retire(user)}>Retire and transfer work</button></> : <span>Historical records retained</span>}
  </article>)}</div>;
}
