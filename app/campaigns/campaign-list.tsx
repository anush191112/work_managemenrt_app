"use client";

import Link from "next/link";
import { FormEvent, useMemo, useRef, useState } from "react";
import { Calendar } from "lucide-react";
import { MultiSelectDropdown } from "@/app/multi-select-dropdown";
import { formatDisplayDate } from "@/lib/format-date";

export type CampaignRow = { id: string; name: string; campaign_type: string; source: string; account: string; assigned_to: string | null; state: string | null; campaign_date: string; campaign_end_date: string | null; retarget_start_date: string | null; retarget_due_date: string | null; stage: "awaiting_completion" | "complete"; };
type User = { id: string; name: string };

function parseDisplayDate(value: string): string {
  const match = value.trim().match(/^(\d{2})-(\d{2})-(\d{2})$/);
  if (!match) return "";
  const day = Number(match[1]); const month = Number(match[2]); const year = 2000 + Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day ? `${year}-${match[2]}-${match[1]}` : "";
}

function DateFilterInput({ label, value, onChange }: { label: string; value: string; onChange: (value: string) => void }) {
  const pickerRef = useRef<HTMLInputElement>(null);
  return <label>{label}<span className="date-filter-control"><input type="text" inputMode="numeric" maxLength={8} value={value} onChange={(event) => onChange(event.target.value)} placeholder="DD-MM-YY" aria-label={`Campaign date ${label.toLowerCase()}`} /><button type="button" className="date-picker-button" onClick={() => pickerRef.current?.showPicker?.()} aria-label={`Choose campaign date ${label.toLowerCase()}`}><Calendar size={16} aria-hidden="true" /></button><input ref={pickerRef} className="date-picker-native" type="date" value={parseDisplayDate(value)} onChange={(event) => onChange(formatDisplayDate(event.target.value))} tabIndex={-1} aria-hidden="true" /></span></label>;
}

export function CampaignList({ campaigns, users, canBulkDelete }: { campaigns: CampaignRow[]; users: User[]; canBulkDelete: boolean }) {
  const [search, setSearch] = useState(""); const [state, setState] = useState(""); const [status, setStatus] = useState(""); const [campaignStartInput, setCampaignStartInput] = useState(""); const [campaignEndInput, setCampaignEndInput] = useState(""); const [type, setType] = useState(""); const [source, setSource] = useState("");
  const [accounts, setAccounts] = useState<string[]>([]); const [assignedUsers, setAssignedUsers] = useState<string[]>([]);
  const [selected, setSelected] = useState<string[]>([]); const [message, setMessage] = useState<string | null>(null); const [deleting, setDeleting] = useState(false);
  const states = [...new Set(campaigns.map((campaign) => campaign.state).filter((value): value is string => Boolean(value)))].sort();
  const accountOptions = [...new Set(campaigns.map((campaign) => campaign.account))].sort();
  const campaignStartDate = parseDisplayDate(campaignStartInput);
  const campaignEndDate = parseDisplayDate(campaignEndInput);
  const hasActiveFilters = Boolean(search.trim() || state || status || campaignStartInput || campaignEndInput || type || source || accounts.length || assignedUsers.length);
  const shown = useMemo(() => {
    const query = search.trim().toLocaleLowerCase();
    return campaigns.filter((campaign) => {
      const matchesSearch = !query || [campaign.name, campaign.campaign_type, campaign.source, campaign.account, campaign.state ?? "", campaign.campaign_date, campaign.campaign_end_date ?? "", campaign.retarget_start_date ?? "", campaign.retarget_due_date ?? "", campaign.stage.replace("_", " ")].some((value) => value.toLocaleLowerCase().includes(query));
      return matchesSearch && (!state || campaign.state === state) && (!status || campaign.stage === status) && (!accounts.length || accounts.includes(campaign.account)) && (!assignedUsers.length || (campaign.assigned_to !== null && assignedUsers.includes(campaign.assigned_to))) && (!type || campaign.campaign_type === type) && (!source || campaign.source === source) && (!campaignStartDate || campaign.campaign_date >= campaignStartDate) && (!campaignEndDate || campaign.campaign_date <= campaignEndDate);
    });
  }, [accounts, assignedUsers, campaignEndDate, campaignStartDate, campaigns, search, source, state, status, type]);
  const shownIds = shown.map((campaign) => campaign.id); const allShownSelected = shownIds.length > 0 && shownIds.every((id) => selected.includes(id));

  function toggleCampaign(id: string) { setSelected((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]); }
  function toggleAll() { setSelected(allShownSelected ? (current) => current.filter((id) => !shownIds.includes(id)) : (current) => [...new Set([...current, ...shownIds])]); }
  async function deleteSelected(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selected.length || !window.confirm(`Delete ${selected.length} selected campaign${selected.length === 1 ? "" : "s"}? This cannot be undone.`)) return;
    setDeleting(true); setMessage(null);
    const response = await fetch("/api/campaigns/bulk-delete", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ ids: selected }) });
    const result = await response.json(); setDeleting(false);
    if (!response.ok) { setMessage(result.error ?? "Could not delete selected campaigns"); return; }
    window.location.reload();
  }

  return <>
    <div className="filter-bar campaign-filters">
      <label className="campaign-search">Search campaigns<input type="search" value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Name, date, state, account, type..." /></label>
      <label>State<select value={state} onChange={(event) => setState(event.target.value)}><option value="">All states</option>{states.map((value) => <option key={value}>{value}</option>)}</select></label>
      <div className="filter-field"><span className="filter-label">Account</span><MultiSelectDropdown label="Account" options={accountOptions.map((value) => ({ value, label: value }))} selected={accounts} onChange={setAccounts} emptyLabel="All accounts" /><span className="field-helper">Select one or more accounts.</span></div>
      <div className="filter-field"><span className="filter-label">Assigned user</span><MultiSelectDropdown label="Assigned user" options={users.map((user) => ({ value: user.id, label: user.name }))} selected={assignedUsers} onChange={setAssignedUsers} emptyLabel="All users" /><span className="field-helper">Select one or more people.</span></div>
      <label>Type<select value={type} onChange={(event) => setType(event.target.value)}><option value="">All types</option><option value="whatsapp">WhatsApp</option><option value="email">Email</option></select></label>
      <label>Source<select value={source} onChange={(event) => setSource(event.target.value)}><option value="">All sources</option><option value="state_wise">State-wise</option><option value="birthday">Birthday</option></select></label>
      <label>Status<select value={status} onChange={(event) => setStatus(event.target.value)}><option value="">All statuses</option><option value="awaiting_completion">Awaiting completion</option><option value="complete">Complete</option></select></label>
      <div className="filter-field date-range-filter"><span className="filter-label">Campaign date range</span><div className="date-range-inputs"><DateFilterInput label="From" value={campaignStartInput} onChange={setCampaignStartInput} /><DateFilterInput label="To" value={campaignEndInput} onChange={setCampaignEndInput} /></div><span className="field-helper">Enter DD-MM-YY or use the calendar.</span></div>
    </div>
    <section className="campaign-count" aria-live="polite"><div><span>{hasActiveFilters ? "Matching campaigns" : "Total campaigns"}</span><strong>{shown.length}</strong></div>{hasActiveFilters ? <span className="field-helper">Showing {shown.length} of {campaigns.length} campaigns</span> : null}</section>
    {canBulkDelete ? <form className="bulk-actions" onSubmit={deleteSelected}><span>{selected.length ? `${selected.length} selected` : "Select campaigns to delete"}</span><button className="danger-action" disabled={!selected.length || deleting}>{deleting ? "Deleting campaigns" : "Delete selected"}</button>{message ? <p className="error" role="alert">{message}</p> : null}</form> : null}
    <div className="table-wrap"><table className="report-table"><thead><tr>{canBulkDelete ? <th scope="col"><input type="checkbox" aria-label="Select all shown campaigns" checked={allShownSelected} onChange={toggleAll} /></th> : null}<th scope="col">Campaign</th><th scope="col">Type</th><th scope="col">Assigned to</th><th scope="col">State</th><th scope="col">Campaign date</th><th scope="col">Retarget end date</th><th scope="col">Status</th></tr></thead><tbody>{shown.length ? shown.map((campaign) => <tr key={campaign.id}>{canBulkDelete ? <td><input type="checkbox" aria-label={`Select ${campaign.name}`} checked={selected.includes(campaign.id)} onChange={() => toggleCampaign(campaign.id)} /></td> : null}<th scope="row"><Link className="back-link" href={`/campaigns/${campaign.id}`} title={campaign.name}>{campaign.name}</Link></th><td><span className="type-badge">{campaign.campaign_type}</span></td><td>{users.find((user) => user.id === campaign.assigned_to)?.name ?? "Shared"}</td><td>{campaign.state ?? "Birthday"}</td><td>{formatDisplayDate(campaign.campaign_date)}</td><td>{campaign.campaign_type === "email" ? "-" : formatDisplayDate(campaign.retarget_due_date)}</td><td><span className={`status-pill ${campaign.stage === "complete" ? "status-done" : "status-in_progress"}`}>{campaign.stage.replace("_", " ")}</span></td></tr>) : <tr><td className="empty-table" colSpan={canBulkDelete ? 8 : 7}>No campaigns match these filters.</td></tr>}</tbody></table></div>
  </>;
}
