"use client";

import JSZip from "jszip";
import { FileDown, LoaderCircle, Upload, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { transformFailedMessages } from "@/lib/file-cleaner/transform";

type Status = "waiting" | "processing" | "done" | "error";
type SelectedFile = { id: string; file: File; status: Status; rowsUploaded?: number; rowsAfterFilter?: number; error?: string; csvText?: string };
type LogRow = { id: string; user_name: string; filename: string; rows_uploaded: number; rows_after_filter: number; status: "success" | "failed"; created_at: string };
type Metrics = { uploaded: number; successful: number; errors: number };

function istDate() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
}

function downloadBlob(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url; anchor.download = filename; anchor.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function zipName(filename: string, seen: Map<string, number>) {
  const count = (seen.get(filename) ?? 0) + 1;
  seen.set(filename, count);
  if (count === 1) return filename;
  return `${filename.replace(/\.csv$/i, "")} (${count}).csv`;
}

export default function FileCleanerClient() {
  const [files, setFiles] = useState<SelectedFile[]>([]);
  const [dragging, setDragging] = useState(false);
  const [running, setRunning] = useState(false);
  const [notice, setNotice] = useState<{ text: string; error?: boolean } | null>(null);
  const [lastDownload, setLastDownload] = useState<{ files: Array<{ name: string; csvText: string }> } | null>(null);
  const [logs, setLogs] = useState<LogRow[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [metrics, setMetrics] = useState<Metrics>({ uploaded: 0, successful: 0, errors: 0 });
  const inputRef = useRef<HTMLInputElement>(null);

  const loadLogs = useCallback(async (nextPage = page) => {
    const response = await fetch(`/api/file-cleaner/logs?page=${nextPage}`);
    if (!response.ok) return;
    const result = await response.json();
    setLogs(result.logs); setPage(result.page); setTotalPages(result.totalPages);
  }, [page]);

  const loadMetrics = useCallback(async () => {
    const response = await fetch("/api/file-cleaner/metrics");
    if (!response.ok) return;
    setMetrics(await response.json());
  }, []);

  useEffect(() => { void loadLogs(1); void loadMetrics(); }, [loadLogs, loadMetrics]);

  function addFiles(list: FileList | File[]) {
    const selected = Array.from(list);
    const invalid = selected.find((file) => !file.name.toLowerCase().endsWith(".csv"));
    if (invalid) { setNotice({ text: `${invalid.name} was rejected. Only CSV files are accepted.`, error: true }); return; }
    setNotice(null);
    setFiles((current) => [...current, ...selected.map((file) => ({ id: crypto.randomUUID(), file, status: "waiting" as const }))]);
  }

  function removeFile(id: string) { setFiles((current) => current.filter((item) => item.id !== id)); }

  async function processFiles() {
    if (!files.length || running) return;
    setRunning(true); setNotice(null);
    const successful: Array<{ name: string; csvText: string }> = [];
    for (const item of files) {
      setFiles((current) => current.map((entry) => entry.id === item.id ? { ...entry, status: "processing" } : entry));
      let rowsUploaded = 0; let rowsAfterFilter = 0; let status: "success" | "failed" = "success"; let errorMessage: string | undefined;
      try {
        const result = transformFailedMessages(await item.file.text());
        if ("error" in result) throw new Error(result.error);
        rowsUploaded = result.rowsUploaded; rowsAfterFilter = result.rowsAfterFilter;
        successful.push({ name: item.file.name, csvText: result.csvText });
        setFiles((current) => current.map((entry) => entry.id === item.id ? { ...entry, status: "done", rowsUploaded, rowsAfterFilter, csvText: result.csvText } : entry));
      } catch (cause) {
        status = "failed"; errorMessage = cause instanceof Error ? cause.message : "Could not process this file";
        setFiles((current) => current.map((entry) => entry.id === item.id ? { ...entry, status: "error", rowsUploaded, rowsAfterFilter, error: errorMessage } : entry));
      }
      await fetch("/api/file-cleaner/logs", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ filename: item.file.name, rowsUploaded, rowsAfterFilter, status, errorMessage }) });
    }
    if (successful.length) {
      setLastDownload({ files: successful });
      await downloadFiles(successful);
      setNotice({ text: `${successful.length} file${successful.length === 1 ? "" : "s"} ready to download.` });
    } else setNotice({ text: "No files were processed successfully. Fix the errors and try again.", error: true });
    setRunning(false); void loadLogs(1); void loadMetrics();
  }

  async function downloadFiles(items: Array<{ name: string; csvText: string }>) {
    if (items.length === 1) { downloadBlob(new Blob([items[0].csvText], { type: "text/csv;charset=utf-8" }), items[0].name); return; }
    const zip = new JSZip(); const seen = new Map<string, number>();
    for (const item of items) zip.file(zipName(item.name, seen), item.csvText);
    downloadBlob(await zip.generateAsync({ type: "blob" }), `cleaned-files-${istDate()}.zip`);
  }

  return <main>
    <header className="page-header"><div><p className="eyebrow">Browser-only utility</p><h1>Retarget File Cleaner</h1><p className="dashboard-date">Upload your Interakt CSV reports. You'll get back only the failed rows with Name, Country Code and Phone Number.</p></div></header>
    <section className="file-cleaner-panel">
      <div className={`file-cleaner-drop-zone ${dragging ? "is-dragging" : ""}`} onDragOver={(event) => { event.preventDefault(); setDragging(true); }} onDragLeave={() => setDragging(false)} onDrop={(event) => { event.preventDefault(); setDragging(false); addFiles(event.dataTransfer.files); }}>
        <Upload size={28} aria-hidden="true" /><strong>Drop CSV files here</strong><span>or choose files from your computer</span><button className="secondary-button" type="button" onClick={() => inputRef.current?.click()}>Choose CSV files</button><input ref={inputRef} className="sr-only" type="file" accept=".csv,text/csv" multiple onChange={(event) => { if (event.target.files) addFiles(event.target.files); event.target.value = ""; }} />
      </div>
      <p className="field-helper">Files stay in your browser and are never uploaded. A file over 50 MB may use substantial browser memory.</p>
      {files.some((item) => item.file.size > 50 * 1024 * 1024) ? <p className="inline-notice warning-notice" role="status">One or more files is over 50 MB. Processing happens in browser memory and may be slower.</p> : null}
      {notice ? <p className={`inline-notice ${notice.error ? "warning-notice" : "success-notice"}`} role="status">{notice.text}</p> : null}
      {files.length ? <div className="file-cleaner-list"><div className="section-heading"><h2>Selected files</h2><p>{files.length} file{files.length === 1 ? "" : "s"}</p></div>{files.map((item) => <div className="file-cleaner-row" key={item.id}><div><strong>{item.file.name}</strong><span>{(item.file.size / 1024 / 1024).toFixed(1)} MB</span></div><div className={`file-cleaner-status ${item.status}`} aria-live="polite">{item.status === "processing" ? <LoaderCircle className="progress-spinner" size={16} /> : null}{item.status === "done" ? `${item.rowsAfterFilter} of ${item.rowsUploaded} rows kept` : item.status === "error" ? item.error : item.status}</div>{item.status === "waiting" ? <button className="icon-button" type="button" aria-label={`Remove ${item.file.name}`} onClick={() => removeFile(item.id)}><X size={17} /></button> : null}</div>)}</div> : null}
      <div className="file-cleaner-actions"><button className="primary-action" type="button" disabled={!files.length || running} onClick={() => void processFiles()}>{running ? <LoaderCircle className="progress-spinner" size={17} /> : <FileDown size={17} />}Process files</button>{lastDownload ? <button className="secondary-button" type="button" onClick={() => void downloadFiles(lastDownload.files)}>Download again</button> : null}</div>
    </section>
    <section className="file-cleaner-metrics" aria-label="File cleaner metrics"><div><span>Files uploaded</span><strong>{metrics.uploaded}</strong></div><div><span>Successfully processed</span><strong>{metrics.successful}</strong></div><div><span>Errors</span><strong>{metrics.errors}</strong></div></section>
    <section className="file-cleaner-logs"><div className="section-heading"><div><h2>Recent runs</h2><p className="field-helper">Logs are deleted after 30 days.</p></div></div><div className="report-table-wrap"><table className="report-table"><thead><tr><th>Date and time</th><th>User</th><th>Filename</th><th>Rows uploaded</th><th>Rows in downloaded file</th><th>Status</th></tr></thead><tbody>{logs.length ? logs.map((log) => <tr key={log.id}><td>{new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short", timeZone: "Asia/Kolkata" }).format(new Date(log.created_at))}</td><td>{log.user_name}</td><td>{log.filename}</td><td>{log.rows_uploaded}</td><td>{log.rows_after_filter}</td><td><span className={`status-pill ${log.status === "success" ? "status-done" : "status-blocked"}`}>{log.status}</span></td></tr>) : <tr><td className="empty-table" colSpan={6}>No recent runs yet.</td></tr>}</tbody></table></div><div className="pagination"><button className="secondary-button" type="button" disabled={page <= 1} onClick={() => void loadLogs(page - 1)}>Previous</button><span>Page {page} of {totalPages}</span><button className="secondary-button" type="button" disabled={page >= totalPages} onClick={() => void loadLogs(page + 1)}>Next</button></div></section>
  </main>;
}
