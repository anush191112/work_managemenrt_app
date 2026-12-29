'use client';

import { ChevronDown, ChevronUp, Eye, EyeOff, GripVertical, RotateCcw } from "lucide-react";
import { useMemo, useState } from "react";
import type { TaskStatus } from "@/lib/task-engine/types";
import { DeleteTaskButton } from "@/app/tasks/delete-task-button";

export interface ReportTaskForOrganizer {
  id: string;
  title: string;
  scheduled_date: string;
  created_at: string;
  updated_at: string;
  report_date: string;
  status: TaskStatus;
  has_blocker: boolean;
  quantity_required: number | null;
  quantity_done: number;
}

const STATUS_LABELS: Record<TaskStatus, string> = {
  not_started: "Not started",
  in_progress: "In progress",
  done: "Completed",
  at_risk: "At risk",
  blocked: "Blocked",
};

function moveItem(ids: string[], from: number, to: number): string[] {
  if (to < 0 || to >= ids.length) return ids;
  const next = [...ids];
  const [item] = next.splice(from, 1);
  next.splice(to, 0, item);
  return next;
}

export function ReportTaskOrganizer({ tasks, isAdmin }: { tasks: ReportTaskForOrganizer[]; isAdmin: boolean }) {
  const [orderedIds, setOrderedIds] = useState(() => tasks.map((task) => task.id));
  const [hiddenIds, setHiddenIds] = useState<Set<string>>(() => new Set());
  const [draggedId, setDraggedId] = useState<string | null>(null);

  const tasksById = useMemo(() => new Map(tasks.map((task) => [task.id, task])), [tasks]);
  const orderedTasks = orderedIds.map((id) => tasksById.get(id)).filter((task): task is ReportTaskForOrganizer => Boolean(task));
  const dates = [...new Set(orderedTasks.map((task) => task.report_date))].sort((a, b) => b.localeCompare(a));
  const visibleCount = tasks.length - hiddenIds.size;

  function moveWithinDate(taskId: string, direction: -1 | 1) {
    const task = tasksById.get(taskId);
    if (!task) return;
    const dateIds = orderedIds.filter((id) => tasksById.get(id)?.report_date === task.report_date && !hiddenIds.has(id));
    const currentIndex = dateIds.indexOf(taskId);
    const targetId = dateIds[currentIndex + direction];
    if (!targetId) return;
    setOrderedIds((current) => {
      const from = current.indexOf(taskId);
      const to = current.indexOf(targetId);
      return moveItem(current, from, to);
    });
  }

  function moveDraggedTask(targetId: string) {
    if (!draggedId || draggedId === targetId) return;
    const source = tasksById.get(draggedId);
    const target = tasksById.get(targetId);
    if (!source || !target || source.report_date !== target.report_date) return;
    setOrderedIds((current) => moveItem(current, current.indexOf(draggedId), current.indexOf(targetId)));
    setDraggedId(null);
  }

  function toggleHidden(taskId: string) {
    setHiddenIds((current) => {
      const next = new Set(current);
      if (next.has(taskId)) next.delete(taskId);
      else next.add(taskId);
      return next;
    });
  }

  function resetView() {
    setOrderedIds(tasks.map((task) => task.id));
    setHiddenIds(new Set());
  }

  return <div className="report-task-organizer">
    <div className="report-organizer-toolbar">
      <div>
        <strong>Arrange this view</strong>
        <p>Drag tasks or use the arrows to reorder them within a day. Hide anything you don’t want in your screenshot.</p>
      </div>
      <div className="report-organizer-actions">
        {hiddenIds.size ? <button className="secondary-button" type="button" onClick={() => setHiddenIds(new Set())}><Eye size={16} />Show hidden ({hiddenIds.size})</button> : null}
        <button className="secondary-button" type="button" onClick={resetView} disabled={!hiddenIds.size && orderedIds.every((id, index) => id === tasks[index]?.id)}><RotateCcw size={16} />Reset view</button>
      </div>
    </div>
    <p className="report-organizer-count">Showing {visibleCount} of {tasks.length} tasks</p>
    {dates.map((date) => {
      const dateTasks = orderedTasks.filter((task) => task.report_date === date);
      const visibleDateTasks = dateTasks.filter((task) => !hiddenIds.has(task.id));
      return <section className="report-day-group" key={date}>
        <div className="report-day-heading"><h3>{formatDay(date)}</h3><span>{visibleDateTasks.length} shown{visibleDateTasks.length !== dateTasks.length ? ` · ${dateTasks.length - visibleDateTasks.length} hidden` : ""}</span></div>
        {visibleDateTasks.length ? <div className="report-table-wrap"><table className="report-table report-organizer-table"><thead><tr><th scope="col"><span className="sr-only">Reorder</span></th><th scope="col">Task</th><th scope="col">Created</th><th scope="col">Last updated</th><th scope="col">Status</th><th scope="col">Progress</th><th scope="col">Blocker</th><th scope="col"><span className="sr-only">Actions</span></th></tr></thead><tbody>{visibleDateTasks.map((task, index) => <tr key={task.id} draggable onDragStart={() => setDraggedId(task.id)} onDragEnd={() => setDraggedId(null)} onDragOver={(event) => event.preventDefault()} onDrop={() => moveDraggedTask(task.id)} className={draggedId === task.id ? "is-dragging" : undefined}>
          <td className="report-drag-cell"><GripVertical size={18} aria-hidden="true" /><span className="sr-only">Drag to reorder</span></td>
          <th scope="row">{task.title}</th>
          <td>{formatDate(task.created_at)}</td>
          <td>{formatUpdated(task.updated_at)}</td>
          <td><span className={`status-pill status-${task.status}`}>{STATUS_LABELS[task.status]}</span></td>
          <td>{task.quantity_required === null ? "-" : `${task.quantity_done} of ${task.quantity_required}`}</td>
          <td>{task.has_blocker || task.status === "blocked" ? "Yes" : "No"}</td>
          <td><div className="report-row-actions"><button className="icon-button" type="button" onClick={() => moveWithinDate(task.id, -1)} disabled={index === 0} aria-label={`Move ${task.title} up`} title="Move up"><ChevronUp size={18} /></button><button className="icon-button" type="button" onClick={() => moveWithinDate(task.id, 1)} disabled={index === visibleDateTasks.length - 1} aria-label={`Move ${task.title} down`} title="Move down"><ChevronDown size={18} /></button><button className="icon-button report-hide-button" type="button" onClick={() => toggleHidden(task.id)} aria-label={`Hide ${task.title}`} title="Hide from this view"><EyeOff size={18} /></button>{isAdmin ? <DeleteTaskButton taskId={task.id} taskTitle={task.title} /> : null}</div></td>
        </tr>)}</tbody></table></div> : <p className="report-hidden-day">All tasks for this day are hidden. Use “Show hidden” to bring them back.</p>}
      </section>;
    })}
  </div>;
}

function formatDay(date: string): string {
  return new Intl.DateTimeFormat(undefined, { weekday: "long", month: "short", day: "numeric", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T00:00:00Z`));
}

function formatUpdated(timestamp: string): string {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric", hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" }).format(new Date(timestamp));
}

function formatDate(timestamp: string): string {
  return new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric", year: "numeric", timeZone: "Asia/Kolkata" }).format(new Date(timestamp));
}
