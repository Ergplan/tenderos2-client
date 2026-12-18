"""The FDRE-X Arena's run queue: many HiGHS sizings (rtc_lp.solve) queued on the engine at once.

The Arena (web/src/fdrex/arena/) asks for 12 to 60 sizings: one per site and scenario, and, when its
agents may change the financing, one more for each tariff band a rider needs new financing for. A
browser cannot hold 60 streamed requests open for an hour, and the user may leave the page, so the
runs are queued here and polled:

  submit(payload, label)  -> run id; the payload is what /api/rtc/lp takes
  status(ids)             -> each run's state, live progress (Dinkelbach iteration, tariff) and its
                             key solver lines (the sizing's "highs" notes: iterations, timings,
                             the optimum; not HiGHS's own output), for the Arena's callouts
  get(id)                 -> the run with its result once done (the sizing without the hourly
                             dispatch and the solver log, which the Arena does not show)
  cancel(ids)             -> queued runs are dropped; a run already solving finishes unseen

Every rider starts at once: up to ARENA_WORKERS (default 12, the riders of 3 sites x 4 scenarios)
runs solve together. HiGHS releases the GIL, so they share the machine's cores; measured on 4 vCPU,
12 at once finish in the time of three rounds of 4 (about 32 s a plant either way) at about 300 MB
each. The Arena's threads run at a lower CPU priority (nice ARENA_NICE, default 10), so an
interactive sizing started during a race keeps its pace. A semaphore given to configure() caps them
further (tests). Runs and results are kept as JSON files for 24 hours
(ARENA_JOBS_DIR). The engine may run as several processes (uvicorn --workers 2): a run belongs to the
process that took it (its pid and start time, "owner"), any process answers for it from its file
(written at least every 2 s while it solves) and cancels it through a marker file; only a run whose
process has gone (the engine restarted) is reported as "lost", and the Arena submits it again.
ARENA_WORKERS applies per process.
"""

from __future__ import annotations

import json
import os
import queue
import re
import tempfile
import threading
import time
import uuid
from collections.abc import Callable
from datetime import UTC, datetime
from pathlib import Path
from typing import Any

from engine.sizing import rtc_lp as RLP

MAX_AGE_SECONDS = 24 * 3600
MAX_QUEUED = 200
_RUN_ID = re.compile(r"^[0-9a-f]{32}$")
_DROP = ("log", "hourly", "dispatch")  # heavy parts of a sizing the Arena does not use
KEYLOG_LINES = 40  # the key solver lines kept per run

_lock = threading.Lock()
_start_lock = threading.Lock()  # a worker counts the runs solving and claims a place in one step
_queue: queue.Queue[str] = queue.Queue()
_live: dict[str, dict] = {}  # runs of this process: id -> run (with "_payload" until it starts)
_workers: list[threading.Thread] = []
_slots: threading.Semaphore | None = None
_solve: Callable[..., dict] = RLP.solve


def _process_start(pid: int) -> str:
    """A process's start time (Linux /proc), so a reused pid after a restart is not taken for it."""
    try:
        stat = Path(f"/proc/{pid}/stat").read_text(encoding="utf-8")
        return stat.rsplit(")", 1)[1].split()[19]
    except (OSError, IndexError):
        return ""


# the engine may run as several processes (uvicorn --workers): each run names the process that
# holds it, so any process answers from its file and only a run whose process has gone is "lost"
_OWNER = f"{os.getpid()}:{_process_start(os.getpid())}"


def _owner_alive(owner: Any) -> bool:
    if not isinstance(owner, str) or ":" not in owner:
        return False
    pid_text, start = owner.split(":", 1)
    try:
        pid = int(pid_text)
        os.kill(pid, 0)
    except (ValueError, ProcessLookupError):
        return False
    except PermissionError:
        pass
    return _process_start(pid) == start


def configure(slots: threading.Semaphore | None = None, solve: Callable[..., dict] | None = None) -> None:
    """A cap on the runs solving at once besides ARENA_WORKERS (tests); `solve` replaced in tests."""
    global _slots, _solve
    if slots is not None:
        _slots = slots
    if solve is not None:
        _solve = solve


def jobs_dir() -> Path:
    path = Path(os.environ.get("ARENA_JOBS_DIR") or os.path.join(tempfile.gettempdir(), "tenderos_arena"))
    path.mkdir(parents=True, exist_ok=True)
    return path


def _now() -> str:
    return datetime.now(UTC).isoformat(timespec="seconds")


def _public(run: dict) -> dict:
    return {k: v for k, v in run.items() if not k.startswith("_")}


def _write(run: dict) -> None:
    run["updated_at"] = _now()
    handle, tmp = tempfile.mkstemp(prefix=".run-", suffix=".tmp", dir=jobs_dir())
    with os.fdopen(handle, "w", encoding="utf-8") as out:
        json.dump(_public(run), out, default=float)
    os.replace(tmp, jobs_dir() / f"{run['id']}.json")


def _cleanup() -> None:
    cutoff = time.time() - MAX_AGE_SECONDS
    for path in [*jobs_dir().glob("*.json"), *jobs_dir().glob("*.cancel")]:
        try:
            if path.stat().st_mtime < cutoff:
                path.unlink()
        except OSError:
            continue


def _lower_priority() -> None:
    """This thread yields the CPU to the interactive sizing (Linux: nice applies per thread)."""
    try:
        nice = int(os.environ.get("ARENA_NICE") or 10)
        tid = threading.get_native_id()
        os.setpriority(os.PRIO_PROCESS, tid, max(os.getpriority(os.PRIO_PROCESS, tid), nice))
    except (AttributeError, OSError, ValueError):
        pass


def workers() -> int:
    """How many Arena runs one engine process solves at once."""
    try:
        return max(1, int(os.environ.get("ARENA_WORKERS") or 12))
    except ValueError:
        return 12


def max_total() -> int:
    """How many Arena runs solve at once on the machine, all engine processes together (memory:
    about 300-380 MB a sizing)."""
    try:
        return max(1, int(os.environ.get("ARENA_MAX_TOTAL") or 16))
    except ValueError:
        return 16


def parallel() -> int:
    """Runs that start together: what the Arena tells the browser."""
    return min(workers(), max_total())


def _running_path(run_id: str) -> Path:
    return jobs_dir() / f"{run_id}.running"


def _running_total() -> int:
    """Arena runs solving now on this machine (every engine process); markers of a gone process are dropped."""
    n = 0
    for path in jobs_dir().glob("*.running"):
        try:
            owner = path.read_text(encoding="utf-8").strip()
        except OSError:
            continue
        if _owner_alive(owner):
            n += 1
        else:
            path.unlink(missing_ok=True)
    return n


def _work(index: int) -> None:
    _lower_priority()
    while True:
        if index >= workers():  # ARENA_WORKERS lowered: the surplus workers retire
            return
        try:
            run_id = _queue.get(timeout=1.0)
        except queue.Empty:
            continue
        with _lock:
            run = _live.get(run_id)
            if run is None or run["status"] != "queued":
                continue
            if _cancel_marked(run_id):  # cancelled through another engine process
                run["status"] = "cancelled"
                run.pop("_payload", None)
                run["finished_at"] = _now()
                _write(run)
                continue
        # the machine-wide cap (all engine processes): count and claim in one step in this process;
        # the run stays queued meanwhile
        while True:
            with _start_lock:
                with _lock:
                    if run["status"] != "queued" or _cancel_marked(run_id):
                        break
                if _running_total() < max_total():
                    _running_path(run_id).write_text(_OWNER, encoding="utf-8")
                    break
            time.sleep(1.0)
        with _lock:
            if run["status"] != "queued" or _cancel_marked(run_id):
                if run["status"] == "queued":
                    run["status"] = "cancelled"
                    run.pop("_payload", None)
                    run["finished_at"] = _now()
                    _write(run)
                _running_path(run_id).unlink(missing_ok=True)
                continue
            payload = run.pop("_payload")
            run["status"] = "running"
            run["started_at"] = _now()
            _write(run)
        last = [0.0]

        def on_log(line: dict) -> None:
            # the sizing's own notes (stage "highs"); HiGHS's raw output ("highs-log") is left out
            if isinstance(line, dict) and line.get("stage") == "highs":
                with _lock:
                    keylog = run.setdefault("keylog", [])
                    keylog.append(str(line.get("msg") or "")[:240])
                    del keylog[:-KEYLOG_LINES]
                    if time.time() - last[0] > 2:  # other engine processes read the file
                        last[0] = time.time()
                        _write(run)

        def on_progress(p: dict) -> None:
            with _lock:
                run["progress"] = {k: p.get(k) for k in ("iteration", "tariff", "stage") if p.get(k) is not None}
                if time.time() - last[0] > 2:  # the file at most every 2 s; status() reads memory
                    last[0] = time.time()
                    _write(run)

        checked = [0.0, False]

        def should_stop() -> bool:
            """Cancelled here, or through another engine process (its marker, looked at once a second)."""
            if checked[1] or run["status"] == "cancelled":
                return True
            now = time.time()
            if now - checked[0] > 1.0:
                checked[0] = now
                checked[1] = _cancel_marked(run_id)
            return checked[1]

        try:
            if _slots is not None:
                _slots.acquire()
            try:
                result = _solve(payload, on_log=on_log, on_progress=on_progress, should_stop=should_stop)
            finally:
                if _slots is not None:
                    _slots.release()
            for key in _DROP:
                result.pop(key, None)
            with _lock:
                if run["status"] == "running" and _cancel_marked(run_id):
                    run["status"] = "cancelled"
                elif run["status"] == "running":
                    run["status"] = "done"
                    run["result"] = result
                run["finished_at"] = _now()
                _write(run)
        except RLP.SolveStopped:
            with _lock:
                run["status"] = "cancelled"
                run["finished_at"] = _now()
                _write(run)
        except Exception as exc:  # noqa: BLE001 - reported to the poller, as /api/rtc/lp does
            with _lock:
                run["status"] = "failed"
                run["error"] = (str(exc) if isinstance(exc, RLP.LpInputError) else f"HiGHS run failed: {exc}")[:1000]
                run["finished_at"] = _now()
                _write(run)
        finally:
            _running_path(run_id).unlink(missing_ok=True)


def _ensure_workers() -> None:
    n = workers()
    with _lock:
        _workers[:] = [w for w in _workers if w.is_alive()]
        taken = {int(w.name.rsplit("-", 1)[1]) for w in _workers}
        for index in range(n):
            if index not in taken:
                w = threading.Thread(target=_work, args=(index,), name=f"arena-{index}", daemon=True)
                w.start()
                _workers.append(w)


def submit(payload: Any, label: str = "") -> str:
    """Queue one sizing; returns its id."""
    if not isinstance(payload, dict):
        raise ValueError("payload must be the sizing request (a JSON object)")
    with _lock:
        waiting = sum(1 for r in _live.values() if r["status"] == "queued")
        if waiting >= MAX_QUEUED:
            raise ValueError(f"{waiting} runs are already queued on this engine; wait for them or cancel some")
    _cleanup()
    run_id = uuid.uuid4().hex
    run = {"id": run_id, "label": str(label)[:200], "status": "queued", "progress": {}, "keylog": [], "error": None, "result": None,
           "created_at": _now(), "owner": _OWNER, "_payload": payload}
    with _lock:
        _live[run_id] = run
        _write(run)
    _ensure_workers()
    _queue.put(run_id)
    return run_id


def _read(run_id: str) -> dict | None:
    path = jobs_dir() / f"{run_id}.json"
    for _ in range(3):
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except FileNotFoundError:
            return None
        except (json.JSONDecodeError, OSError):
            time.sleep(0.05)
    return None


def get(run_id: str) -> dict | None:
    """The run (with its result when done); None when unknown. A run held by another engine process
    is read from its file; one whose process has gone (the engine restarted) is "lost"."""
    if not isinstance(run_id, str) or not _RUN_ID.match(run_id):
        return None
    with _lock:
        if run_id in _live:
            run = json.loads(json.dumps(_public(_live[run_id]), default=float))
        else:
            run = None
    if run is None:
        run = _read(run_id)
    if run is not None and run.get("status") in ("queued", "running"):
        if _cancel_marked(run_id):
            run["status"] = "cancelled"
        elif not _owner_alive(run.get("owner")):
            run["status"] = "lost"
            run["error"] = "The engine restarted before this run finished."
    return run


def status(ids: list[str]) -> dict[str, dict]:
    """Each run's state without its result: { id: {status, progress, keylog, error} } (unknown: "missing")."""
    out: dict[str, dict] = {}
    for run_id in ids[:300]:
        run = get(run_id) if isinstance(run_id, str) else None
        if run is None:
            out[str(run_id)] = {"status": "missing", "progress": {}, "error": "No such run (runs are kept for 24 hours)."}
        else:
            out[run_id] = {"status": run["status"], "progress": run.get("progress") or {}, "keylog": run.get("keylog") or [], "error": run.get("error"),
                           "started_at": run.get("started_at"), "finished_at": run.get("finished_at")}
    return out


def _cancel_path(run_id: str) -> Path:
    return jobs_dir() / f"{run_id}.cancel"


def _cancel_marked(run_id: str) -> bool:
    return _cancel_path(run_id).exists()


def cancel(ids: list[str]) -> int:
    """Drop queued runs (a running one finishes but is marked cancelled). Returns how many changed.
    A run another engine process holds gets a marker its worker obeys."""
    n = 0
    for run_id in ids:
        if not isinstance(run_id, str) or not _RUN_ID.match(run_id):
            continue
        with _lock:
            run = _live.get(run_id)
            if run is not None:
                if run["status"] in ("queued", "running"):
                    run["status"] = "cancelled"
                    run.pop("_payload", None)
                    run["finished_at"] = _now()
                    _write(run)
                    n += 1
                continue
        other = _read(run_id)
        if other is not None and other.get("status") in ("queued", "running") and _owner_alive(other.get("owner")):
            _cancel_path(run_id).touch()
            n += 1
    return n


def queued() -> int:
    """Runs of this process waiting or solving."""
    with _lock:
        return sum(1 for r in _live.values() if r["status"] in ("queued", "running"))
