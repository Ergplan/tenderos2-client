"""The FDRE-X Arena's run queue (engine/sizing/arena.py) and its routes: runs are queued, solved in
order on the worker threads, report progress, keep their result without the hourly dispatch and the
log, can be cancelled while queued, survive as files, and one real FDRE-X sizing goes through it."""
from __future__ import annotations

import threading
import time

import pytest
from fastapi.testclient import TestClient

from engine.sizing import arena as A
from engine.sizing import rtc_lp as RLP


@pytest.fixture(autouse=True)
def _isolated(tmp_path, monkeypatch):
    monkeypatch.setenv("ARENA_JOBS_DIR", str(tmp_path))
    monkeypatch.setenv("ARENA_WORKERS", "1")
    saved = A._solve
    yield
    A.configure(solve=saved)
    # back to one worker for the next test: the surplus ones retire (they look every second)
    monkeypatch.setenv("ARENA_WORKERS", "1")
    end = time.time() + 5
    while len([w for w in A._workers if w.is_alive()]) > 1 and time.time() < end:
        time.sleep(0.05)


def _wait(run_id, states=("done", "failed", "cancelled"), timeout=60.0):
    end = time.time() + timeout
    while time.time() < end:
        run = A.get(run_id)
        if run and run["status"] in states:
            return run
        time.sleep(0.02)
    raise AssertionError(f"run {run_id} still {A.get(run_id)['status']}")


def test_every_rider_starts_at_once_up_to_arena_workers(monkeypatch):
    monkeypatch.setenv("ARENA_WORKERS", "4")
    gate = threading.Event()
    started = []

    def fake(payload, on_log, on_progress, **_):
        started.append(payload["n"])
        gate.wait(10)
        return {"tariff": 6.0}

    A.configure(solve=fake)
    ids = [A.submit({"n": n}) for n in range(5)]
    end = time.time() + 10
    while len(started) < 4 and time.time() < end:
        time.sleep(0.02)
    time.sleep(0.2)
    st = A.status(ids)
    assert sorted(started) == [0, 1, 2, 3], "four solve together"
    assert [st[i]["status"] for i in ids] == ["running"] * 4 + ["queued"], "the fifth waits for a worker"
    gate.set()
    assert [_wait(i)["status"] for i in ids] == ["done"] * 5
    assert A.workers() == 4
    monkeypatch.setenv("ARENA_WORKERS", "1")  # back to one: the surplus workers retire
    end = time.time() + 5
    while len([w for w in A._workers if w.is_alive()]) > 1 and time.time() < end:
        time.sleep(0.05)
    assert len([w for w in A._workers if w.is_alive()]) <= 1


def test_the_engine_says_how_it_runs_a_race(monkeypatch):
    from engine.app import app

    monkeypatch.setenv("ARENA_WORKERS", "12")
    info = TestClient(app).get("/api/rtc/arena/info").json()
    assert info["parallel"] == 12 and info["cpus"] >= 1
    monkeypatch.delenv("ARENA_WORKERS")
    assert A.workers() == 12, "every rider of 3 sites x 4 scenarios by default"


def test_the_machine_wide_cap_holds_runs_back(monkeypatch):
    monkeypatch.setenv("ARENA_WORKERS", "4")
    monkeypatch.setenv("ARENA_MAX_TOTAL", "2")
    gate = threading.Event()

    def fake(payload, on_log, on_progress, **_):
        gate.wait(10)
        return {"tariff": 6.0}

    A.configure(solve=fake)
    ids = [A.submit({"n": n}) for n in range(4)]
    time.sleep(1.5)
    assert sorted(A.status(ids)[i]["status"] for i in ids) == ["queued", "queued", "running", "running"]
    assert A.parallel() == 2
    gate.set()
    assert [_wait(i)["status"] for i in ids] == ["done"] * 4
    assert not list(A.jobs_dir().glob("*.running")), "no marker left once runs end"
    monkeypatch.setenv("ARENA_WORKERS", "1")


def test_a_run_held_by_another_engine_process_is_not_lost():
    """uvicorn --workers 2: the process asked may not be the one solving the run."""
    import json
    import os

    def foreign(owner, status="running"):
        run_id = __import__("uuid").uuid4().hex
        (A.jobs_dir() / f"{run_id}.json").write_text(json.dumps({"id": run_id, "status": status, "progress": {"iteration": 2}, "keylog": ["x"], "owner": owner}))
        return run_id

    parent = os.getppid()
    alive = foreign(f"{parent}:{A._process_start(parent)}")
    gone = foreign("999999999:1")
    reused = foreign(f"{parent}:not-its-start-time")
    st = A.status([alive, gone, reused])
    assert st[alive]["status"] == "running" and st[alive]["progress"] == {"iteration": 2}, "read from its file"
    assert st[gone]["status"] == "lost" and st[reused]["status"] == "lost"
    assert A.cancel([alive, gone]) == 1, "the live one gets a marker its own process obeys"
    assert A.status([alive])[alive]["status"] == "cancelled"
    assert (A.jobs_dir() / f"{alive}.cancel").exists()


def test_runs_are_solved_in_order_with_progress_and_a_slim_result():
    order = []
    gate = threading.Event()

    def fake(payload, on_log, on_progress, **_):
        order.append(payload["n"])
        on_log({"stage": "highs", "msg": f"Dinkelbach iteration 1 for run {payload['n']}"})
        on_log({"stage": "highs-log", "msg": "HiGHS's own output line"})
        on_progress({"iteration": 1, "tariff": 7.0 - payload["n"]})
        if payload["n"] == 0:
            gate.wait(5)
        return {"tariff": 7.0 - payload["n"], "sizes": {"solarMw": 10}, "hourly": {"x": [1]}, "log": ["a"], "dispatch": {"y": 1}}

    A.configure(solve=fake)
    ids = [A.submit({"n": n}, f"run {n}") for n in range(3)]
    st = A.status(ids)
    assert st[ids[0]]["status"] in ("queued", "running") and st[ids[2]]["status"] == "queued"
    gate.set()
    runs = [_wait(i) for i in ids]
    assert order == [0, 1, 2]
    assert [r["status"] for r in runs] == ["done"] * 3
    assert runs[1]["result"] == {"tariff": 6.0, "sizes": {"solarMw": 10}}, "hourly, log and dispatch are dropped"
    assert runs[2]["progress"]["tariff"] == 5.0 and runs[2]["label"] == "run 2"
    assert "result" not in A.status(ids)[ids[0]]
    assert A.status(ids)[ids[1]]["keylog"] == ["Dinkelbach iteration 1 for run 1"], "the sizing's key lines, not HiGHS's output"


def test_a_queued_run_can_be_cancelled_and_a_failure_is_reported():
    gate = threading.Event()

    def fake(payload, on_log, on_progress, **_):
        if payload.get("bad"):
            raise RLP.LpInputError("ctx.demand must have 8760 hours")
        gate.wait(5)
        return {"tariff": 6.0}

    A.configure(solve=fake)
    first = A.submit({"n": 0})
    second = A.submit({"n": 1})
    bad = A.submit({"bad": True})
    assert A.cancel([second]) == 1
    gate.set()
    assert _wait(first)["status"] == "done"
    assert _wait(second)["status"] == "cancelled"
    failed = _wait(bad)
    assert failed["status"] == "failed" and "8760" in failed["error"]


def test_unknown_lost_and_bad_requests(tmp_path):
    assert A.get("not-an-id") is None
    missing = "0" * 32
    assert A.status([missing])[missing]["status"] == "missing"
    # a run another process left queued (the engine restarted) is reported as lost
    (tmp_path / f"{'a' * 32}.json").write_text('{"id": "%s", "status": "queued", "progress": {}}' % ("a" * 32))
    assert A.get("a" * 32)["status"] == "lost"
    with pytest.raises(ValueError):
        A.submit(["not", "a", "payload"])


def test_routes():
    from engine.app import app

    A.configure(solve=lambda payload, on_log, on_progress, **_: {"tariff": 6.5, "sizes": {"windMw": 90}})
    client = TestClient(app)
    res = client.post("/api/rtc/arena/runs", json={"payload": {"ctx": {}}, "label": "Site A · Base"})
    assert res.status_code == 200
    run_id = res.json()["id"]
    _wait(run_id)
    st = client.post("/api/rtc/arena/status", json={"ids": [run_id]}).json()
    assert st["runs"][run_id]["status"] == "done"
    got = client.get(f"/api/rtc/arena/runs/{run_id}").json()
    assert got["result"]["sizes"]["windMw"] == 90 and got["label"] == "Site A · Base"
    assert client.get(f"/api/rtc/arena/runs/{'b' * 32}").status_code == 404
    assert client.post("/api/rtc/arena/cancel", json={"ids": [run_id]}).json() == {"cancelled": 0}


@pytest.mark.skipif(RLP.highspy is None, reason="highspy not installed")
def test_a_real_fdrex_sizing_through_the_queue():
    from tests.engine.test_fdrex_lp import _payload

    A.configure(solve=RLP.solve)
    payload = _payload(buy_share=0.05)
    direct = RLP.solve(payload)
    run = _wait(A.submit(payload, "real"), timeout=600)
    assert run["status"] == "done", run.get("error")
    assert run["result"]["tariff"] == pytest.approx(direct["tariff"], rel=1e-6)
    assert run["result"]["sizes"] == pytest.approx(direct["sizes"], rel=1e-6)
    assert "hourly" not in run["result"]
    assert any("Dinkelbach" in line for line in run["keylog"]) and any(line.startswith("Optimal") for line in run["keylog"])


def test_cancelling_a_running_sizing_stops_highs():
    """Stop or New race: the runs already solving stop too, rather than holding the cores."""
    from tests.engine.test_fdrex_lp import _payload

    A.configure(solve=RLP.solve)
    run_id = A.submit(_payload(buy_share=0.05), "to stop")
    _wait(run_id, states=("running",), timeout=30)
    time.sleep(1.0)  # into the HiGHS solve
    t = time.time()
    assert A.cancel([run_id]) == 1
    run = _wait(run_id, states=("cancelled", "done", "failed"), timeout=30)
    assert run["status"] == "cancelled"
    end = time.time() + 30
    while list(A.jobs_dir().glob("*.running")) and time.time() < end:
        time.sleep(0.05)
    assert not list(A.jobs_dir().glob("*.running")), "the solve ended, its place freed"
    assert time.time() - t < 20, "stopped within seconds, not at the end of the solve"


def test_should_stop_interrupts_a_direct_solve():
    from tests.engine.test_fdrex_lp import _payload

    t = time.time()
    with pytest.raises(RLP.SolveStopped):
        RLP.solve(_payload(buy_share=0.05), should_stop=lambda: time.time() - t > 1.0)
    assert time.time() - t < 15
