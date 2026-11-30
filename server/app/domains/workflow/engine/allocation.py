"""Deterministic task order and time allocation shared by both graphs."""

from datetime import UTC, datetime, timedelta

from app.core.errors import Conflict
from app.domains.planning.schemas import Window
from app.domains.workflow.schemas import GoalRequest

from .schemas import Proposal


def task_order(r):
    tasks = {t.id: t for t in r.tasks}
    ordered, done = [], set()
    while len(done) < len(tasks):
        ready = [t for t in tasks.values() if t.id not in done and set(t.depends_on) <= done]
        far_future = datetime.max.replace(tzinfo=UTC)
        if r.mode == "rush":
            ready.sort(key=lambda t: (t.deadline or far_future, -t.importance, t.id))
        else:
            ready.sort(key=lambda t: (-t.importance, t.deadline or far_future, t.id))
        chosen = ready[0]
        ordered.append(chosen)
        done.add(chosen.id)
    return ordered


def free_windows(windows, busy):
    free = sorted(windows, key=lambda w: w.start)
    for blocked in sorted(busy, key=lambda b: b.start):
        parts = []
        for w in free:
            if blocked.end <= w.start or blocked.start >= w.end:
                parts.append(w)
            else:
                if w.start < blocked.start:
                    parts.append(Window(start=w.start, end=blocked.start))
                if blocked.end < w.end:
                    parts.append(Window(start=blocked.end, end=w.end))
        free = parts
    return free


def allocate(request, proposal, busy):
    """Code controls dependencies, deadlines and non-overlapping time slots."""
    r = GoalRequest.model_validate(request)
    p = Proposal.model_validate(proposal)
    tasks = {t.id: t for t in r.tasks}
    ids = [s.id for s in p.steps]
    if len(ids) != len(set(ids)) or {s.task_id for s in p.steps} != set(tasks):
        raise Conflict("INVALID_STEP_REFERENCES")
    for task in tasks.values():
        if sum(s.minutes for s in p.steps if s.task_id == task.id) != task.minutes:
            raise Conflict("TASK_DURATION_CHANGED")
    ordered = [s for task in task_order(r) for s in p.steps if s.task_id == task.id]
    free = free_windows(r.windows, busy)
    result, cursor = [], None
    for step in ordered:
        task = tasks[step.task_id]
        chosen = None
        for w in free:
            start = max(w.start, cursor) if cursor else w.start
            end = start + timedelta(minutes=step.minutes)
            if end <= w.end and (task.deadline is None or end <= task.deadline):
                chosen = (start, end)
                break
        if chosen is None:
            raise Conflict("INSUFFICIENT_TIME")
        cursor = chosen[1]
        result.append(
            {**step.model_dump(), "start": chosen[0].isoformat(), "end": chosen[1].isoformat()}
        )
    for task in tasks:
        group = [s for s in result if s["task_id"] == task]
        total, spent = sum(range(1, len(group) + 1)), 0
        for i, step in enumerate(group, 1):
            step["points"] = 80 - spent if i == len(group) else 80 * i // total
            spent += step["points"]
    return result
