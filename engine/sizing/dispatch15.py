"""Fifteen-minute dispatch of a sized Tender-to-Bid plant, for every year of the PPA.

The sizing LP (engine.sizing.rtc_lp.solve) chooses the plant in hourly steps over representative years.
This module takes the sizes it chose and dispatches that plant in 15-minute time blocks (96 a
day, the scheduling block of the Indian Grid Code) for each PPA year, one HiGHS LP per year:

* biomass and other dispatchable plants (hydro, thermal) stay at or above their technical
  minimum in every block, and change by at most their ramp rate per block (ramp in %/min x 15);
* the battery charges from renewable output only (RE-RTC tenders: "Charges through RE only"),
  within its power and energy, and never charges and discharges in the same block;
* the tender's supply floors (annual, monthly, peak hours) are applied as in the sizing; a floor
  the plant cannot meet in a year is reported with its shortfall instead of failing the run;
* the schedule to the procurer is kept smooth: among dispatches of equal value, the one with the
  least change in delivery from block to block;
* each year uses that year's solar and wind degradation and battery capacity;
* SECI-FDRE-X, as in the sizing: power bought from the market (the payload's purchase) adds to the
  energy at the bus, priced at the hourly price plus charges, within a share of the year's
  required energy and never resold; the sale is closed where the saleMask is 0; a monthly rule
  with a tolerance needs (1 - tolerance) of the month's energy, and the energy short beyond it
  costs penaltyMultiple x the tariff.

Solar and wind profiles are hourly. Each hour is split into four 15-minute values along the
hour's trend (half the difference between the next and the previous hour), keeping the hour's
energy exactly and every value within [0, peak]; demand is the hour's value in each of its blocks.
Market prices are the exchange's own 15-minute prices when the request carries them
(ctx.surplusPrice15, purchase.prices15: 35,040 blocks, Rs/kWh), else the hour's price in each block.

The objective is the sizing LP's at fixed sizes: PPA revenue at the bid tariff, plus market
sales (worth at most just under the tariff when the PPA comes first), minus fuel and energy
costs, minus a large penalty per kWh of floor shortfall and a negligible cost per MWh of battery
throughput (which breaks ties that would otherwise cycle the battery for nothing).
"""

from __future__ import annotations

import csv
import io
import json
import math
import os
import re
import tempfile
import threading
import time
import uuid
import zipfile
from datetime import UTC, datetime
from pathlib import Path
from typing import Any, Callable

import numpy as np
import scipy.sparse as sp

from engine.sizing import dispatch_workbook as W
from engine.sizing import rtc_lp as RLP

try:
    import highspy
except ImportError:  # pragma: no cover - reported to the caller
    highspy = None

BLOCKS_PER_HOUR = 4
BLOCKS = RLP.HOURS * BLOCKS_PER_HOUR  # 35,040 a year
DT = 1 / BLOCKS_PER_HOUR  # hours per block
HOUR_OF_BLOCK = np.repeat(np.arange(RLP.HOURS), BLOCKS_PER_HOUR)
MONTH_OF_BLOCK = RLP.MONTH_OF_HOUR[HOUR_OF_BLOCK]
HOUR_OF_DAY_BLOCK = RLP.HOUR_OF_DAY[HOUR_OF_BLOCK]
SHORTFALL_PENALTY = 20.0  # x the tariff, per kWh short of a floor
THROUGHPUT_COST = 1e-3  # Rs/kWh charged or discharged: a tie-breaker only
SMOOTH_COST = 1e-3  # Rs/kWh per MW of change in delivery from one block to the next: a tie-breaker only
MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]


class DispatchError(ValueError):
    pass


def split_hourly(values: np.ndarray, peak: float | None = None) -> np.ndarray:
    """Four 15-minute values per hour that follow the hour's trend and average to the hour's value.

    Within hour h the blocks are v + s x (-3, -1, 1, 3)/8, with s the hour's slope (half the change
    from the previous to the next hour), limited so that every block stays within [0, peak].
    """
    v = np.asarray(values, float)
    top = float(peak if peak is not None else max(v.max(initial=0.0), 0.0))
    slope = (np.r_[v[1:], v[-1]] - np.r_[v[0], v[:-1]]) / 2
    room = np.maximum(0.0, np.minimum(v, top - v)) * 8 / 3
    slope = np.clip(slope, -room, room)
    blocks = v[:, None] + slope[:, None] * (np.array([-3.0, -1.0, 1.0, 3.0]) / 8)[None, :]
    return np.clip(blocks, 0.0, max(top, 0.0)).reshape(-1)  # the clip only removes rounding


def _blocks(values: Any, name: str) -> np.ndarray:
    """A series of 35,040 blocks (15-minute prices)."""
    a = np.asarray(values, dtype=float)
    if a.shape != (BLOCKS,) or not np.isfinite(a).all():
        raise DispatchError(f"{name} must have {BLOCKS} finite values (15-minute blocks)")
    return a


def _inputs(payload: dict) -> dict:
    """The sizing request's inputs, parsed as rtc_lp.solve parses them."""
    ctx = payload.get("ctx") or {}
    plant = float(ctx.get("plantMw") or 0)
    if plant <= 0:
        raise DispatchError("plantMw must be positive")
    fin = payload.get("fin") or {}
    bess = payload.get("bess") or {}
    sell = bool(ctx.get("sellSurplus"))
    # evacuation from the 33 kV main bus (where the profiles are) to the 220 kV GSS billing meter, as
    # in rtc_lp: the dispatch runs at the bus with demand and capacity referred back to it (÷ poi);
    # delivery, sales and the contract are billed and reported at the meter (× poi). 1 when unset.
    poi = (1 - float(ctx.get("trafoLossPct") or 0)) * (1 - float(ctx.get("lineLossPct") or 0))
    if not 0.5 < poi <= 1:
        raise DispatchError("transformer and line losses must leave between 50% and 100% of the energy")
    rules = []
    for item in payload.get("compliance") or []:
        target = float(item.get("target") or 0)
        if target > 0:
            basis = item.get("basis") or "annual"
            mult = item.get("penaltyMultiple")
            if basis not in ("annual", "monthly", "block"):
                raise DispatchError("compliance basis must be 'annual', 'monthly' or 'block'")
            cap, share = item.get("max"), item.get("excessTariffShare")
            tol = float(item.get("tolerance") or 0)
            if tol and (basis != "monthly" or not 0 <= tol < 1):
                raise DispatchError("tolerance applies to monthly rules only, and is at least 0 and below 1")
            rules.append({"id": str(item.get("id") or f"rule{len(rules) + 1}"), "label": str(item.get("label") or ""),
                          "target": min(1.0, target), "hours": item.get("hours") or "all", "basis": basis,
                          "penalty": None if mult is None else max(0.0, float(mult)),
                          # Amendment-03: the most the PPA takes in the rule's blocks, and what power
                          # above it earns at most as a share of the tariff (as rtc_lp)
                          "max": None if cap is None or basis != "block" else min(1.0, max(target, float(cap))),
                          "share": None if share is None else min(1.0, max(0.0, float(share))),
                          # SECI-FDRE-X: the month's shortfall up to this share is free (as rtc_lp)
                          "tol": tol})
    if not rules:
        target = float(payload.get("dfrTarget") or 0)
        if target > 0:
            rules.append({"id": "dfr", "label": "Supply floor", "target": target, "hours": "all",
                          "basis": "monthly" if payload.get("dfrBasis") == "monthly" else "annual"})
    peak_mask = RLP._series(payload["peakMask"], "peakMask") > 0.5 if payload.get("peakMask") is not None else None
    solar_mask = RLP._series(payload["solarMask"], "solarMask") > 0.5 if payload.get("solarMask") is not None else None
    if solar_mask is None and any(r["hours"] in ("solar", "remaining") for r in rules):
        raise DispatchError("Solar and Remaining Hours rules need the solarMask")
    bio = payload.get("biomass") if isinstance(payload.get("biomass"), dict) else None
    plants = []
    for item in payload.get("plants") or []:
        pid = str(item.get("id") or "")
        if not re.fullmatch(r"[a-z][a-zA-Z0-9]{0,30}", pid) or pid in ("solar", "wind", "bess", "biomass"):
            raise DispatchError(f"plant id {pid!r} is not allowed")
        avail = min(1.0, max(0.0, float(item.get("availability") if item.get("availability") is not None else 1.0)))
        monthly_cuf = item.get("monthlyCuf")
        plants.append({
            "id": pid, "green": bool(item.get("green")), "avail": avail,
            "min": min(avail, max(0.0, float(item.get("minLoad") or 0))),
            "cuf": min(avail, max(0.0, float(item["cuf"]))) if item.get("cuf") is not None else None,
            "monthlyCuf": [min(avail, max(0.0, float(v))) for v in monthly_cuf] if monthly_cuf else None,
            "variable": max(0.0, float(item.get("energyRsPerKwh") or 0)) + max(0.0, float(item.get("recRsPerKwh") or 0)),
            "escalation": float(item.get("escalation") or 0),
            "ramp": min(1.0, max(0.0, float(item["rampPerHour"]))) if item.get("rampPerHour") is not None else None,
        })
    # SECI-FDRE-X: power bought within maxShare of the year's required energy, at the hourly price
    # plus charges, escalating; and the hours a sale is allowed in (as rtc_lp)
    purchase = payload.get("purchase") if isinstance(payload.get("purchase"), dict) else None
    buy = None
    if purchase and float(purchase.get("maxShare") or 0) > 0:
        buy = {"share": min(1.0, float(purchase["maxShare"])),
               "price": np.maximum(0.0, RLP._series(purchase.get("prices"), "purchase.prices")) + max(0.0, float(purchase.get("chargesRsPerKwh") or 0)),
               # the exchange's 15-minute prices, when given (else the hour's price in each block)
               "price15": np.maximum(0.0, _blocks(purchase["prices15"], "purchase.prices15")) + max(0.0, float(purchase.get("chargesRsPerKwh") or 0))
               if purchase.get("prices15") is not None else None,
               "esc": float(purchase.get("escalation") or 0),
               "cap": np.maximum(0.0, RLP._series(purchase.get("capMw"), "purchase.capMw")) if purchase.get("capMw") is not None else None}
    sale_mask = RLP._series(payload["saleMask"], "saleMask") > 0.5 if sell and payload.get("saleMask") is not None else None
    return {
        "buy": buy, "sale_mask": sale_mask,
        "plant": plant, "fin": fin, "bess": bess, "sell": sell, "rules": rules, "peak_mask": peak_mask, "solar_mask": solar_mask,
        "demand": RLP._series(ctx.get("demand"), "demand"),
        "solar_cf": RLP._series(ctx.get("solarCf"), "solarCf"),
        "wind_cf": RLP._series(ctx.get("windCf"), "windCf"),
        "loss": 1 - float(ctx.get("lossPct") or 0),
        "poi": poi,
        "extra": max(0.0, float(ctx.get("extraExportMw") or 0)),
        "price": RLP._series(ctx["surplusPrice"], "surplusPrice") if sell and ctx.get("surplusPrice") is not None else None,
        "price15": _blocks(ctx["surplusPrice15"], "surplusPrice15") if sell and ctx.get("surplusPrice15") is not None else None,
        "flat_price": float(fin.get("surplusPrice") or 0) if sell else 0.0,
        "sale_cap": RLP._series(ctx["surplusCapMw"], "surplusCapMw") if sell and ctx.get("surplusCapMw") is not None else None,
        "ppa_first": bool(payload.get("ppaFirst")) and sell,
        # the buyer's first right to every sale at a share of the tariff (as rtc_lp's saleTariffShare)
        "sale_share": min(1.0, max(0.0, float(payload["saleTariffShare"]))) if payload.get("saleTariffShare") is not None else None,
        # SECI-FDRE-X (RfS 8.1.f): nothing is sold on a day the supply is short; on a day met in full
        # the surplus earns the market price (see dispatch_years)
        "met_days": bool(payload.get("ppaFirst")) and sell and bool(payload.get("saleOnMetDays")),
        # the days the sizing met in full, by modelled year (rtc_lp's saleDayMask): where the search starts
        "day_masks": _day_masks(payload.get("saleDayMask")),
        "solar_only": sell and payload.get("exportSources") == "solar",
        "bio": bio, "plants": plants,
        "green_min": float(payload.get("greenShareMin") or 0),
    }


def _day_masks(given: Any) -> dict[int, np.ndarray]:
    """{ years: [...], masks: ["0101…" x 365, ...] } as { year: days met }; {} when absent or malformed."""
    if not isinstance(given, dict):
        return {}
    out = {}
    for year, mask in zip(given.get("years") or [], given.get("masks") or []):
        if isinstance(mask, str) and len(mask) == 365 and set(mask) <= {"0", "1"}:
            out[int(year)] = np.array([c == "1" for c in mask])
    return out


def _buy_price(buy: dict) -> np.ndarray:
    """What a MWh bought costs in each block (Rs/kWh, with the charges): the 15-minute price when given."""
    return buy["price15"] if buy.get("price15") is not None else np.repeat(buy["price"], BLOCKS_PER_HOUR)


def _block_mask(rule: dict, peak_mask_blocks: np.ndarray | None, solar_mask_blocks: np.ndarray | None = None) -> np.ndarray:
    """The 15-minute blocks a time-block floor applies to, each on its own (SECI RTC-TM: 90% in every
    peak block, 70% in every off-peak block; Amendment-03: the Solar Hours outside the Peak Hours,
    and the Remaining Hours, neither Solar nor Peak)."""
    peak = peak_mask_blocks if peak_mask_blocks is not None else np.zeros(BLOCKS, bool)
    if rule["hours"] in ("solar", "remaining"):
        solar = solar_mask_blocks if solar_mask_blocks is not None else np.zeros(BLOCKS, bool)
        return (solar if rule["hours"] == "solar" else ~solar) & ~peak
    if rule["hours"] == "peak" or rule["hours"] == "any":
        return peak if peak_mask_blocks is not None else np.ones(BLOCKS, bool)
    if rule["hours"] == "offpeak":
        return ~peak
    return np.ones(BLOCKS, bool)


def _rule_groups(rule: dict, peak_mask_blocks: np.ndarray | None) -> list[tuple[int, np.ndarray]]:
    """(month or -1, block mask) of each floor of a rule, as rtc_lp applies it per hour."""
    months = range(12) if rule["basis"] == "monthly" else [-1]
    in_month = lambda m: (MONTH_OF_BLOCK == m) if m >= 0 else np.ones(BLOCKS, bool)  # noqa: E731
    if rule["hours"] == "any":
        cand = peak_mask_blocks if peak_mask_blocks is not None else np.ones(BLOCKS, bool)
        return [(m, in_month(m) & (HOUR_OF_DAY_BLOCK == h) & cand) for m in months for h in sorted(set(HOUR_OF_DAY_BLOCK[cand].tolist()))]
    # the peak hours, the hours outside them (as rtc_lp's rule_hours), or every hour
    if rule["hours"] == "peak":
        hours = peak_mask_blocks
    elif rule["hours"] == "offpeak" and peak_mask_blocks is not None:
        hours = ~peak_mask_blocks
    else:
        hours = np.ones(BLOCKS, bool)
    return [(m, in_month(m) & hours) for m in months]


def _build(inp: dict, sizes: dict, tariff: float, year: int) -> dict:
    """The year's LP: the matrix is the same every year (sizes are fixed); costs, bounds and
    right-hand sides carry the year's degradation and escalation."""
    fin, bess = inp["fin"], inp["bess"]
    f = RLP.year_factors(year, fin, bess)
    plant = inp["plant"]
    S = float(sizes.get("solarMw") or 0)
    W = float(sizes.get("windMw") or 0)
    P = float(sizes.get("bessMw") or 0)
    E = float(sizes.get("bessMwh") or 0)
    BM = float(sizes.get("biomassMw") or 0) if inp["bio"] is not None else 0.0
    eta = math.sqrt(min(1.0, max(0.5, float(bess.get("rte") or 0.87))))
    min_soc = float(bess.get("minSoc") or 0)
    max_soc = float(bess.get("maxSoc") or 1)
    init_soc = float(bess.get("initSoc") if bess.get("initSoc") is not None else 0.5)
    bf = f["bessFactor"]
    span = max(0.0, (max_soc - min_soc) * E * bf)

    poi = inp["poi"]
    dem = np.repeat(inp["demand"] * f["demandFactor"], BLOCKS_PER_HOUR) / poi  # at the bus
    target = np.minimum(dem, plant / poi)
    sgen = S * split_hourly(inp["solar_cf"], 1.0 if inp["solar_cf"].max(initial=0) <= 1 else None) * f["solarFactor"] * inp["loss"]
    wgen = W * split_hourly(inp["wind_cf"], 1.0 if inp["wind_cf"].max(initial=0) <= 1 else None) * f["windFactor"] * inp["loss"]
    ren = sgen + wgen
    peak_blocks = np.repeat(inp["peak_mask"], BLOCKS_PER_HOUR) if inp["peak_mask"] is not None else None
    solar_blocks = np.repeat(inp["solar_mask"], BLOCKS_PER_HOUR) if inp["solar_mask"] is not None else None
    share_b = np.full(BLOCKS, np.inf)  # the blocks whose sales earn at most a share of the tariff
    for rule in inp["rules"]:
        if rule["basis"] == "block" and rule["max"] is not None:  # the PPA takes at most max x demand
            mask = _block_mask(rule, peak_blocks, solar_blocks)
            target[mask] = np.minimum(target[mask], rule["max"] * dem[mask])
        if rule["basis"] == "block" and rule["share"] is not None:
            share_b[_block_mask(rule, peak_blocks, solar_blocks)] = rule["share"]
    if inp["sale_share"] is not None:
        share_b = np.minimum(share_b, inp["sale_share"])
    lam = tariff * (1 + float(fin.get("tariffEscalation") or 0)) ** (year - 1)

    # ---- columns, each a block of BLOCKS: dir, ch, dis, u (SoC above the floor), [ex], [bio], [plants]
    buy = inp["buy"]
    names = ["dir", "ch", "dis", "u"] + (["ex"] if inp["sell"] else []) + (["bio"] if BM > 0 else []) + (["buy"] if buy else [])
    pl_live = [pl for pl in inp["plants"] if float(sizes.get(f"{pl['id']}Mw") or 0) > 0]
    names += [f"pl:{pl['id']}" for pl in pl_live]
    col = {name: i * BLOCKS + np.arange(BLOCKS) for i, name in enumerate(names)}
    n_col = len(names) * BLOCKS
    lo = np.zeros(n_col)
    hi = np.full(n_col, np.inf)
    cost = np.zeros(n_col)
    hi[col["ch"]] = P
    hi[col["dis"]] = P
    hi[col["u"]] = span
    b = np.arange(BLOCKS)
    rows_i, rows_j, rows_v, rlo, rhi = [], [], [], [], []
    n_row = 0

    def add_rows(cols_coefs: list[tuple[np.ndarray, Any]], low: np.ndarray | float, high: np.ndarray | float, count: int) -> int:
        nonlocal n_row
        r = n_row + np.arange(count)
        for cols, coef in cols_coefs:
            rows_i.append(r)
            rows_j.append(np.asarray(cols))
            rows_v.append(np.broadcast_to(np.asarray(coef, float), (count,)).copy())
        rlo.append(np.broadcast_to(np.asarray(low, float), (count,)).copy())
        rhi.append(np.broadcast_to(np.asarray(high, float), (count,)).copy())
        n_row += count
        return r[0]

    def add_one(cols: np.ndarray, coefs: np.ndarray, low: float, high: float) -> int:
        nonlocal n_row
        rows_i.append(np.full(len(cols), n_row))
        rows_j.append(np.asarray(cols))
        rows_v.append(np.asarray(coefs, float))
        rlo.append(np.array([low]))
        rhi.append(np.array([high]))
        n_row += 1
        return n_row - 1

    def ramp(cols: np.ndarray, per_block: float) -> None:
        k = BLOCKS - 1
        add_rows([(cols[1:], 1.0), (cols[:-1], -1.0)], -per_block, per_block, k)

    # dispatchable plants: technical minimum and availability per block, ramp per block, energy limits
    if BM > 0:
        bio = inp["bio"]
        avail = min(1.0, max(0.0, float(bio.get("availability") if bio.get("availability") is not None else 0.9)))
        bmin = min(avail, max(0.0, float(bio.get("minLoad") or 0)))
        plf = min(avail, max(0.0, float(bio.get("maxPlf") if bio.get("maxPlf") is not None else avail)))
        lo[col["bio"]], hi[col["bio"]] = bmin * BM, avail * BM
        if bio.get("rampPerHour") is not None and float(bio["rampPerHour"]) < 1.0:
            ramp(col["bio"], max(0.0, float(bio["rampPerHour"])) / BLOCKS_PER_HOUR * BM)
        add_one(col["bio"], np.full(BLOCKS, DT * 1e-3), -np.inf, 1e-3 * plf * RLP.HOURS * BM)
        fuel = max(0.0, float(inp["fin"].get("biomassFuelRsPerKwh") or 0)) * (1 + float(inp["fin"].get("biomassFuelEscalation") or 0)) ** (year - 1)
        cost[col["bio"]] = fuel * DT
    for pl in pl_live:
        mw = float(sizes[f"{pl['id']}Mw"])
        c = col[f"pl:{pl['id']}"]
        lo[c], hi[c] = pl["min"] * mw, pl["avail"] * mw
        if pl["ramp"] is not None and pl["ramp"] < 1.0:
            ramp(c, pl["ramp"] / BLOCKS_PER_HOUR * mw)
        groups = [(MONTH_OF_BLOCK == m, pl["monthlyCuf"][m]) for m in range(12)] if pl["monthlyCuf"] else (
            [(np.ones(BLOCKS, bool), pl["cuf"])] if pl["cuf"] is not None and pl["cuf"] < pl["avail"] else [])
        for mask, share in groups:
            idx = b[mask]
            add_one(c[idx], np.full(idx.size, DT * 1e-3), -np.inf, 1e-3 * share * idx.size * DT * mw)
        cost[c] = pl["variable"] * (1 + pl["escalation"]) ** (year - 1) * DT

    gen_terms = [(col["bio"], -1.0)] if BM > 0 else []
    if buy:
        # bought power adds to the energy at the bus (it can be delivered or stored), within the
        # year's share of the required energy (GWh, for scaling); its cost is the hour's price plus
        # the charges, escalating
        gen_terms.append((col["buy"], -1.0))
        if buy["cap"] is not None:
            hi[col["buy"]] = np.repeat(buy["cap"], BLOCKS_PER_HOUR) / poi
        add_one(col["buy"], np.full(BLOCKS, DT * 1e-3), -np.inf, 1e-3 * buy["share"] * float(target.sum()) * DT)
        cost[col["buy"]] = _buy_price(buy) * (1 + buy["esc"]) ** (year - 1) * DT
    gen_terms += [(col[f"pl:{pl['id']}"], -1.0) for pl in pl_live]
    green_terms = ([(col["bio"], -1.0)] if BM > 0 else []) + [(col[f"pl:{pl['id']}"], -1.0) for pl in pl_live if pl["green"]]
    # generation: dir + ch + ex <= solar + wind + dispatchable output
    add_rows([(col["dir"], 1.0), (col["ch"], 1.0)] + ([(col["ex"], 1.0)] if inp["sell"] else []) + gen_terms, -np.inf, ren, BLOCKS)
    # the battery charges from renewable output only (needed only when a non-RE plant is in the bid)
    if any(not pl["green"] for pl in pl_live):
        add_rows([(col["ch"], 1.0)] + green_terms, -np.inf, ren, BLOCKS)
    # delivery to the PPA within the contract, and the connection shared with sales
    add_rows([(col["dir"], 1.0), (col["dis"], 1.0)], -np.inf, target, BLOCKS)
    if inp["sell"]:
        add_rows([(col["dir"], 1.0), (col["dis"], 1.0), (col["ex"], 1.0)], -np.inf, (plant + inp["extra"]) / poi, BLOCKS)
        if inp["solar_only"]:
            hi[col["ex"]] = sgen
        elif any(not pl["green"] for pl in pl_live):
            add_rows([(col["ex"], 1.0)] + green_terms, -np.inf, ren, BLOCKS)
        if inp["sale_cap"] is not None:
            hi[col["ex"]] = np.minimum(hi[col["ex"]], np.repeat(np.maximum(0.0, inp["sale_cap"]), BLOCKS_PER_HOUR) / poi)
        if inp["sale_mask"] is not None:  # no sale where there is no connectivity for it (FDRE-X: the solar hours)
            hi[col["ex"][~np.repeat(inp["sale_mask"], BLOCKS_PER_HOUR)]] = 0.0
        if buy and not inp["solar_only"]:  # bought power is not resold
            add_rows([(col["ex"], 1.0)] + [t for t in gen_terms if t[0] is not col["buy"]], -np.inf, ren, BLOCKS)
    # state of charge: u_b - u_(b-1) - eta*dt*ch + dt/eta*dis = 0, u_(-1) = (initSoc - minSoc) x E
    u0 = min(max(init_soc - min_soc, 0.0), max_soc - min_soc) * E * bf
    rhs = np.zeros(BLOCKS)
    rhs[0] = u0
    add_rows([(col["u"], 1.0), (col["ch"], -eta * DT), (col["dis"], DT / eta)], rhs, rhs, BLOCKS)
    rows_i.append(n_row - BLOCKS + np.arange(1, BLOCKS))
    rows_j.append(col["u"][:-1])
    rows_v.append(np.full(BLOCKS - 1, -1.0))
    # green share over the year: non-RE output <= (1 - greenShareMin) x delivered
    non_green = [pl for pl in pl_live if not pl["green"]]
    if non_green and inp["green_min"] > 0:
        cols = np.concatenate([col[f"pl:{pl['id']}"] for pl in non_green] + [col["dir"], col["dis"]])
        coefs = np.concatenate([np.full(BLOCKS * len(non_green), DT * 1e-3), np.full(2 * BLOCKS, -DT * 1e-3 * (1 - inp["green_min"]))])
        add_one(cols, coefs, -np.inf, 0.0)
    # supply floors, each with a shortfall column (MWh) so a floor the plant cannot meet is measured
    floor_rows = []
    for rule in inp["rules"]:
        if rule["basis"] == "block":
            continue
        for m, mask in _rule_groups(rule, peak_blocks):
            idx = b[mask]
            if idx.size == 0:
                continue
            floor_rows.append({"rule": rule["id"], "month": m, "mask": mask, "need": rule["target"] * (1 - rule.get("tol", 0.0)) * dem[idx].sum() * DT,
                               # a monthly rule with a penalty (FDRE-X): the energy short beyond the free
                               # tolerance costs penaltyMultiple x the tariff at the meter; a hard floor the
                               # large penalty, so a month it cannot meet is reported rather than failing
                               "price": rule["penalty"] * lam * poi if rule["penalty"] is not None and rule["basis"] == "monthly" else SHORTFALL_PENALTY * max(lam, 1.0)})
    n_short = len(floor_rows)
    short0 = n_col
    n_col += n_short
    lo = np.r_[lo, np.zeros(n_short)]
    hi = np.r_[hi, np.full(n_short, np.inf)]
    cost = np.r_[cost, np.array([fr["price"] for fr in floor_rows], float)]
    for k, fr in enumerate(floor_rows):
        idx = b[fr["mask"]]
        add_one(np.r_[col["dir"][idx], col["dis"][idx], short0 + k],
                np.r_[np.full(2 * idx.size, DT * 1e-3), 1e-3], 1e-3 * fr["need"], np.inf)
    # time-block floors: every block of the rule on its own, with a shortfall column per block that
    # costs penaltyMultiple x the tariff at the meter (SECI: 1.5); a hard floor (no multiple) gets the
    # large penalty, so a block it cannot meet is reported rather than failing the year
    block_cols = []
    for rule in inp["rules"]:
        if rule["basis"] != "block":
            continue
        idx = b[_block_mask(rule, peak_blocks, solar_blocks)]
        if idx.size == 0:
            continue
        c0 = n_col
        n_col += idx.size
        price = rule["penalty"] * lam * poi if rule["penalty"] is not None else SHORTFALL_PENALTY * max(lam, 1.0)
        lo = np.r_[lo, np.zeros(idx.size)]
        hi = np.r_[hi, np.full(idx.size, np.inf)]
        cost = np.r_[cost, np.full(idx.size, price * DT)]
        add_rows([(col["dir"][idx], 1.0), (col["dis"][idx], 1.0), (c0 + np.arange(idx.size), 1.0)], rule["target"] * dem[idx], np.inf, idx.size)
        block_cols.append((rule["id"], idx, c0))
    # a smooth schedule: delivery may move from block to block (up - down columns) at a negligible
    # cost, so energy the floors and revenue do not place is spread evenly, not in alternate blocks
    k = BLOCKS - 1
    up0 = n_col
    n_col += 2 * k
    lo = np.r_[lo, np.zeros(2 * k)]
    hi = np.r_[hi, np.full(2 * k, np.inf)]
    cost = np.r_[cost, np.full(2 * k, SMOOTH_COST * DT)]
    add_rows([(col["dir"][1:], 1.0), (col["dis"][1:], 1.0), (col["dir"][:-1], -1.0), (col["dis"][:-1], -1.0),
              (up0 + np.arange(k), -1.0), (up0 + k + np.arange(k), 1.0)], 0.0, 0.0, k)

    # objective (minimise, Rs thousand = MWh x Rs/kWh): costs - revenue, billed at the meter
    cost[col["dir"]] -= lam * DT * poi
    cost[col["dis"]] -= lam * DT * poi
    cost[col["ch"]] += THROUGHPUT_COST * DT
    cost[col["dis"]] += THROUGHPUT_COST * DT
    price_b = None
    if inp["sell"]:
        esc = (1 + float(fin.get("surplusEscalation") or 0)) ** (year - 1)
        price_b = (inp["price15"] if inp["price15"] is not None else np.repeat(inp["price"], BLOCKS_PER_HOUR) if inp["price"] is not None
                   else np.full(BLOCKS, inp["flat_price"])) * esc
        # a block whose excess the buyer may take at a share of the tariff earns at most that
        # (Amendment-03: the buyer's first right at 50%); elsewhere the PPA comes first if asked
        cap_b = np.where(np.isfinite(share_b), share_b, 0.995 if inp["ppa_first"] else np.inf) * lam
        worth = np.minimum(price_b, cap_b)
        cost[col["ex"]] -= worth * DT * poi

    A = sp.csc_matrix((np.concatenate(rows_v), (np.concatenate(rows_i), np.concatenate(rows_j))), shape=(n_row, n_col))
    A.sum_duplicates()
    return {"A": A, "cost": cost, "lo": lo, "hi": hi, "rlo": np.concatenate(rlo), "rhi": np.concatenate(rhi), "col": col,
            "short0": short0, "floor_rows": floor_rows, "block_cols": block_cols, "year": year, "dem": dem, "sgen": sgen, "wgen": wgen, "ren": ren,
            "eta": eta, "E": E, "bf": bf, "min_soc": min_soc, "BM": BM, "pl_live": pl_live, "peak_blocks": peak_blocks,
            "solar_blocks": solar_blocks, "share_lam": share_b * lam, "lam": lam,
            "price_b": price_b, "inp": inp, "sizes": sizes}


def _result(m: dict, x: np.ndarray, status: str, seconds: float) -> dict:
    """Block series and checks of a solved year."""
    inp, sizes, col, year = m["inp"], m["sizes"], m["col"], m["year"]
    dem, sgen, wgen, ren, eta, E, bf, min_soc, BM = (m[k] for k in ("dem", "sgen", "wgen", "ren", "eta", "E", "bf", "min_soc", "BM"))
    pl_live, peak_blocks, price_b, short0, floor_rows, lo = m["pl_live"], m["peak_blocks"], m["price_b"], m["short0"], m["floor_rows"], m["lo"]
    solar_blocks, share_lam = m["solar_blocks"], m["share_lam"]
    out = {k: np.maximum(0.0, x[c]) for k, c in col.items()}
    ch, dis, direct = RLP.net_battery(out["ch"], out["dis"], out["dir"], eta)
    ex = out.get("ex", np.zeros(BLOCKS))
    biomass = out.get("bio", np.zeros(BLOCKS))
    pgen = {pl["id"]: out[f"pl:{pl['id']}"] for pl in pl_live}
    bought = out.get("buy", np.zeros(BLOCKS))
    gen = ren + biomass + sum(pgen.values(), np.zeros(BLOCKS))
    curtail = np.maximum(0.0, gen + bought - direct - ch - ex)
    delivered = direct + dis
    poi = inp["poi"]
    # sales the buyer takes at a share of the tariff: the blocks where that beats the market
    to_buyer = np.where(price_b > share_lam, ex, 0.0) if price_b is not None else np.zeros(BLOCKS)
    soc = (x[col["u"]] + min_soc * E * bf) / E if E > 1e-9 else np.zeros(BLOCKS)

    def share(mask: np.ndarray) -> float:
        need = dem[mask].sum()
        return float(delivered[mask].sum() / need) if need > 0 else 1.0

    rules_out = []
    for rule in inp["rules"]:
        if rule["basis"] == "block":
            # every block on its own: the share of the rule's blocks at the floor, the lowest block,
            # and the energy short of the floor (MU at the meter), as rtc_lp reports the hours
            mask = _block_mask(rule, peak_blocks, solar_blocks)
            ratio = delivered[mask] / np.maximum(1e-9, dem[mask])
            short = np.maximum(0.0, rule["target"] * dem[mask] - delivered[mask])
            met_share = float((ratio >= rule["target"] - 1e-6).mean()) if ratio.size else 1.0
            rules_out.append({"id": rule["id"], "label": rule["label"], "target": rule["target"], "basis": "block",
                              "achieved": float(ratio.min()) if ratio.size else 1.0, "hoursMet": met_share,
                              "met": met_share >= 1 - 1e-9, "shortfallMu": float(short.sum() * DT * poi / 1000),
                              "penaltyMultiple": rule["penalty"]})
            continue
        groups = [(m, mask) for m, mask in _rule_groups(rule, peak_blocks) if mask.any()]
        achieved = min(share(mask) for _, mask in groups) if groups else 1.0
        short = poi * sum(float(x[short0 + k]) for k, fr in enumerate(floor_rows) if fr["rule"] == rule["id"])
        tol = rule.get("tol", 0.0)
        rule_out = {"id": rule["id"], "label": rule["label"], "target": rule["target"], "achieved": achieved,
                    "met": achieved >= rule["target"] - 1e-6, "shortfallMu": short / 1000}
        if tol or (rule["penalty"] is not None and rule["basis"] == "monthly"):
            # FDRE-X: the worst month against its free share; the shortfall is the energy beyond it,
            # penalised at penaltyMultiple x the tariff
            rule_out.update({"tolerance": tol, "withinTolerance": achieved >= rule["target"] * (1 - tol) - 1e-6,
                             "penaltyMultiple": rule["penalty"], "penalisedMu": short / 1000})
        rules_out.append(rule_out)

    def plant_check(series: np.ndarray, mw: float) -> dict:
        step = np.abs(np.diff(series)) / mw if mw > 0 else np.zeros(1)
        return {"minPct": float(series.min() / mw) if mw > 0 else 0.0, "maxPct": float(series.max() / mw) if mw > 0 else 0.0,
                "maxStepPct": float(step.max(initial=0.0)), "mu": float(series.sum() * DT / 1000)}

    checks = {}
    if BM > 0:
        checks["biomass"] = {**plant_check(biomass, BM), "minLoad": lo[col["bio"][0]] / BM,
                             "rampPerBlock": float(inp["bio"]["rampPerHour"]) / BLOCKS_PER_HOUR if inp["bio"].get("rampPerHour") is not None else None}
    for pl in pl_live:
        mw = float(sizes[f"{pl['id']}Mw"])
        checks[pl["id"]] = {**plant_check(pgen[pl["id"]], mw), "minLoad": pl["min"],
                            "rampPerBlock": pl["ramp"] / BLOCKS_PER_HOUR if pl["ramp"] is not None else None}
    non_re = sum((pgen[pl["id"]] for pl in pl_live if not pl["green"]), np.zeros(BLOCKS))
    summary = {
        "year": year,
        "seconds": round(seconds, 1),
        "status": status,
        # at the meter: the contract, delivery, sales and discharge; generation, charging and
        # curtailment at the 33 kV bus
        "demandMu": float(dem.sum() * DT * poi / 1000),
        "deliveredMu": float(delivered.sum() * DT * poi / 1000),
        "annualShare": float(delivered.sum() / dem.sum()) if dem.sum() > 0 else 1.0,
        "solarMu": float(sgen.sum() * DT / 1000),
        "windMu": float(wgen.sum() * DT / 1000),
        "soldMu": float(ex.sum() * DT * poi / 1000),
        "toBuyerMu": float(to_buyer.sum() * DT * poi / 1000),
        "curtailedMu": float(curtail.sum() * DT / 1000),
        "chargedMu": float(ch.sum() * DT / 1000),
        "dischargedMu": float(dis.sum() * DT * poi / 1000),
        "evacuationEfficiency": poi,
        "evacuationLossMu": float((delivered + ex).sum() * DT * (1 - poi) / 1000),
        "greenShare": float(1 - non_re.sum() / delivered.sum()) if delivered.sum() > 0 else 1.0,
        "rules": rules_out,
        "shortfallMu": float(sum(r["shortfallMu"] for r in rules_out)),
        "allMet": all(r["met"] for r in rules_out),
        "plants": checks,
        "simultaneousBlocks": int(((ch > 1e-6) & (dis > 1e-6)).sum()),
    }
    if inp["buy"]:
        price_buy = _buy_price(inp["buy"]) * (1 + inp["buy"]["esc"]) ** (year - 1)
        summary["boughtMu"] = float(bought.sum() * DT * poi / 1000)  # at the meter, as rtc_lp reports it
        summary["boughtShare"] = float(bought.sum() / dem.sum()) if dem.sum() > 0 else 0.0
        summary["boughtCostCr"] = float((bought * price_buy).sum() * DT * 1e-4)  # MWh x Rs/kWh -> Rs crore
    if any("penalisedMu" in r for r in rules_out):
        summary["penalisedMu"] = float(sum(r.get("penalisedMu", 0.0) for r in rules_out))
    if price_b is not None:
        # what the market sale earns at each block's price (the year's escalation in it), at the
        # meter; the sales the buyer takes at a share of the tariff are priced by the financial model
        summary["soldRevenueCr"] = float(((ex - to_buyer) * price_b).sum() * DT * poi * 1e-4)  # MWh x Rs/kWh -> Rs crore
    series = {"demand": dem * poi, "solar": sgen, "wind": wgen, "biomass": biomass, **pgen, "charge": ch, "discharge": dis * poi,
              "soc": soc, "direct": direct * poi, "delivered": delivered * poi, "sold": ex * poi, "curtailed": curtail}
    if inp["buy"]:
        series["bought"] = bought * poi
    if np.isfinite(share_lam).any() and price_b is not None:
        series["toBuyer"] = to_buyer * poi
    if poi < 1:
        series["evacLoss"] = (delivered + ex) * (1 - poi)
    # each block's time-block floor (the highest rule over it) and the delivery short of it, at the meter
    block_rules = [r for r in inp["rules"] if r["basis"] == "block"]
    if block_rules:
        need = np.zeros(BLOCKS)
        for rule in block_rules:
            mask = _block_mask(rule, peak_blocks, solar_blocks)
            need[mask] = np.maximum(need[mask], rule["target"] * dem[mask])
        series["floor"] = need * poi
        series["floorShort"] = np.maximum(0.0, need - delivered) * poi
    if price_b is not None:
        series["price"] = price_b
    return {"summary": summary, "series": series}


def _highs(m: dict, time_limit: float):
    h = highspy.Highs()
    h.setOptionValue("output_flag", False)
    h.setOptionValue("time_limit", float(time_limit))
    h.setOptionValue("solver", "ipm")
    h.setOptionValue("run_crossover", "on")
    lp = highspy.HighsLp()
    lp.num_col_, lp.num_row_ = m["A"].shape[1], m["A"].shape[0]
    lp.col_cost_, lp.col_lower_, lp.col_upper_ = m["cost"], m["lo"], m["hi"]
    lp.row_lower_, lp.row_upper_ = m["rlo"], m["rhi"]
    lp.a_matrix_.format_ = highspy.MatrixFormat.kColwise
    lp.a_matrix_.start_, lp.a_matrix_.index_, lp.a_matrix_.value_ = m["A"].indptr, m["A"].indices, m["A"].data
    h.passModel(lp)
    return h


def _add_day_rows(h, m: dict, day_rows: list) -> None:
    """The day rows of met_days and their slack columns, after the model's own (off until used)."""
    col = m["col"]
    n_c, n_r = m["A"].shape[1], m["A"].shape[0]
    day_of = np.arange(BLOCKS) // (24 * BLOCKS_PER_HOUR)
    h.addCols(365, np.zeros(365), np.zeros(365), np.zeros(365), 0, np.zeros(365, dtype=np.int32), np.zeros(0, dtype=np.int32), np.zeros(0))
    per = 2 * 24 * BLOCKS_PER_HOUR + 1
    idx = np.concatenate([np.r_[col["dir"][day_of == d], col["dis"][day_of == d], n_c + d] for d in range(365)]).astype(np.int32)
    h.addRows(365, np.full(365, -highspy.kHighsInf), np.full(365, highspy.kHighsInf), int(idx.size),
              np.arange(365, dtype=np.int32) * per, idx, np.ones(idx.size))
    day_rows.clear()
    day_rows.append(np.arange(n_r, n_r + 365, dtype=np.int32))


def dispatch_years(inp: dict, sizes: dict, tariff: float, years: list[int], on_year: Callable[[dict], None] | None = None,
                   time_limit: float = 600.0) -> list[dict]:
    """Dispatch the plant in 15-minute blocks for each year. The first year is solved from scratch
    (interior point, then crossover to a basis); each later year changes only costs, bounds and
    right-hand sides, so dual simplex restarts from the previous year's basis."""
    if highspy is None:
        raise DispatchError("HiGHS (highspy) is not installed in the engine")
    out = []
    h = None
    day_rows: list[np.ndarray] = []  # the rows that hold a day's supply in full (met_days), added once
    for year in years:
        m = _build(inp, sizes, tariff, year)
        t0 = time.perf_counter()
        n_c, n_r = m["A"].shape[1], m["A"].shape[0]
        if h is None:
            h = _highs(m, time_limit)
            if inp["met_days"]:
                _add_day_rows(h, m, day_rows)
        else:
            n_col, n_row = m["A"].shape[1], m["A"].shape[0]
            cols = np.arange(n_col, dtype=np.int32)
            h.changeColsCost(n_col, cols, m["cost"])
            h.changeColsBounds(n_col, cols, m["lo"], m["hi"])
            h.changeRowsBounds(n_row, np.arange(n_row, dtype=np.int32), m["rlo"], m["rhi"])
            h.setOptionValue("solver", "simplex")
        status = "Optimal"
        x = None
        if not inp["met_days"]:
            h.run()
            if h.getModelStatus() != highspy.HighsModelStatus.kOptimal and len(out):
                h = _highs(m, time_limit)  # the warm start failed: solve this year from scratch
                h.run()
            status = h.modelStatusToString(h.getModelStatus())
            if h.getModelStatus() != highspy.HighsModelStatus.kOptimal:
                raise DispatchError(f"Year {year}: HiGHS stopped with status '{status}'")
            x = np.asarray(h.getSolution().col_value)[:n_c]
        sale_days = None
        if inp["met_days"]:
            # A row per day: the day's delivery plus a slack covers the day's need. The days to hold
            # in full are the sizing's for the nearest modelled year (day_masks); without them, the
            # days a solve with every day's slack priced at 10 x the tariff meets. Solved with those
            # days' slack priced so, sales at the market price on those days alone: a day still
            # short is released and the year solved again; so is a year in which five or more other
            # days turn out met (they may sell too).
            col, dem, lam_y = m["col"], m["dem"], m["lam"]
            day_of = np.arange(BLOCKS) // (24 * BLOCKS_PER_HOUR)
            need = np.bincount(day_of, weights=dem, minlength=365)
            need_lo = need * (1 - 1e-6)
            u_cols = np.arange(n_c, n_c + 365, dtype=np.int32)
            ex = np.asarray(col["ex"], dtype=np.int32)
            market = m["price_b"] * DT * inp["poi"]
            worth = np.where(np.isfinite(m["share_lam"]), np.minimum(m["price_b"], m["share_lam"]) * DT * inp["poi"], market)
            inf = np.full(365, highspy.kHighsInf)

            def met_in(xx: np.ndarray) -> np.ndarray:
                got = np.bincount(day_of, weights=np.minimum(xx[col["dir"]] + xx[col["dis"]], dem), minlength=365)
                return got >= need_lo - 1e-6

            def solve(days: np.ndarray, what: str) -> np.ndarray:
                """The year with these days' supply held (their slack priced) and only they selling."""
                h.changeColsBounds(365, u_cols, np.zeros(365), np.where(days, need, 0.0))
                h.changeRowsBounds(365, day_rows[0], np.where(days, need_lo, -highspy.kHighsInf), inf)
                h.changeColsBounds(int(ex.size), ex, np.zeros(ex.size), np.where(days[day_of], m["hi"][ex], 0.0))
                h.run()
                if h.getModelStatus() != highspy.HighsModelStatus.kOptimal:
                    raise DispatchError(f"Year {year}: HiGHS stopped with status '{h.modelStatusToString(h.getModelStatus())}' ({what})")
                return np.asarray(h.getSolution().col_value)[:n_c]

            h.changeColsCost(int(ex.size), ex, -worth)
            h.changeColsCost(365, u_cols, np.full(365, 10.0 * lam_y * DT * inp["poi"]))
            masks = inp["day_masks"]
            if masks:
                days = masks[min(masks, key=lambda y: abs(y - year))].copy()
            else:
                # every day met if it can be (sales on every day for this solve only)
                days = met_in(solve(np.ones(365, dtype=bool), "every day met if it can be"))
            for attempt in range(8):
                x = solve(days, "sales only on the days met")
                met = met_in(x)
                short = days & ~met
                more = met & ~days if attempt < 2 else np.zeros(365, dtype=bool)
                if not short.any() and more.sum() < 5:
                    break
                days = (days & ~short) | more
            else:
                raise DispatchError(f"Year {year}: the days met in full did not settle")
            sale_days = days
        res = _result(m, x, status, time.perf_counter() - t0)
        if sale_days is not None:
            res["summary"]["saleDays"] = int(sale_days.sum())
            res["summary"]["shortDays"] = int(365 - sale_days.sum())
        out.append(res)
        if on_year:
            on_year(res)
    return out


def dispatch_year(inp: dict, sizes: dict, tariff: float, year: int, time_limit: float = 600.0) -> dict:
    """Dispatch the plant in 15-minute blocks for one PPA year. Returns the block series and checks."""
    return dispatch_years(inp, sizes, tariff, [year], time_limit=time_limit)[0]


# ----------------------------------------------------------------------------- files

def _day_block_labels() -> tuple[np.ndarray, np.ndarray, np.ndarray, list[str]]:
    day = np.arange(BLOCKS) // 96 + 1
    block = np.arange(BLOCKS) % 96 + 1
    month_day = np.concatenate([np.arange(1, d + 1) for d in RLP.MONTH_DAYS])
    times = [f"{(k * 15) // 60:02d}:{(k * 15) % 60:02d}-{((k + 1) * 15) // 60 % 24:02d}:{((k + 1) * 15) % 60:02d}" for k in range(96)]
    return day, block, np.repeat(month_day, 96), times


def year_csv(series: dict, year: int) -> str:
    """One row per 15-minute block of the year (MW averages over the block)."""
    day, block, mday, times = _day_block_labels()
    cols = [("demand", "Contracted supply MW"), ("solar", "Solar output MW"), ("wind", "Wind output MW"),
            ("biomass", "Biomass output MW")]
    cols += [(k, f"{k.capitalize()} output MW") for k in series if k not in
             ("demand", "solar", "wind", "biomass", "charge", "discharge", "soc", "direct", "delivered", "sold", "curtailed", "price", "evacLoss",
              "floor", "floorShort", "toBuyer", "bought")]
    if "bought" in series:
        cols.append(("bought", "Bought power (green market, bilateral) MW"))
    cols += [("charge", "Battery charging MW"), ("discharge", "Battery discharging MW"), ("soc", "Battery state of charge %"),
             ("direct", "Direct to PPA MW"), ("delivered", "Delivered to PPA MW"), ("sold", "Sold in market MW"),
             ("curtailed", "Curtailed MW")]
    if "toBuyer" in series:
        cols.append(("toBuyer", "Of which sold to the buyer at a share of the tariff MW"))
    if "evacLoss" in series:
        cols.append(("evacLoss", "Power transformer and line losses MW"))
    if "floor" in series:
        cols += [("floor", "Time-block floor MW"), ("floorShort", "Short of the floor MW")]
    if "price" in series:
        cols.append(("price", "Market price Rs/kWh"))
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator="\n")
    w.writerow(["PPA year", "Day", "Month", "Date", "Block", "Time"] + [label for _, label in cols])
    # three decimals for the price and for the losses: a near-flat loss would round with a bias
    digits = {k: 3 if k in ("price", "evacLoss", "floorShort") else 2 for k, _ in cols}
    data = [np.round(series[k] * (100 if k == "soc" else 1), digits[k]) for k, _ in cols]
    month_idx = MONTH_OF_BLOCK
    for i in range(BLOCKS):
        w.writerow([year, int(day[i]), MONTHS[month_idx[i]], f"{int(mday[i]):02d}-{MONTHS[month_idx[i]]}", int(block[i]), times[block[i] - 1]]
                   + [f"{float(d[i]):.{digits[k]}f}" for (k, _), d in zip(cols, data)])
    return buf.getvalue()


def summary_csv(summaries: list[dict]) -> str:
    buf = io.StringIO()
    w = csv.writer(buf, lineterminator="\n")
    rule_ids = [r["id"] for r in summaries[0]["rules"]] if summaries else []
    plant_ids = list(summaries[0]["plants"]) if summaries else []
    head = ["PPA year", "Delivered MU", "Contracted MU", "Annual supply %"]
    head += [f"{rid} floor achieved %" for rid in rule_ids] + [f"{rid} floor met" for rid in rule_ids]
    head += [f"{rid} blocks at the floor %" for rid in rule_ids]
    head += ["Shortfall MU", "Solar MU", "Wind MU", "Sold MU", "Curtailed MU", "Battery charged MU", "Battery discharged MU", "Green share %"]
    buying = bool(summaries) and "boughtMu" in summaries[0]
    if buying:
        head += ["Bought MU", "Bought % of the contracted energy", "Bought cost Rs crore"]
    for pid in plant_ids:
        head += [f"{pid} MU", f"{pid} lowest output % of MW", f"{pid} technical minimum %", f"{pid} largest 15-min change % of MW", f"{pid} ramp limit per block %"]
    w.writerow(head)
    for s in summaries:
        row = [s["year"], round(s["deliveredMu"], 2), round(s["demandMu"], 2), round(100 * s["annualShare"], 2)]
        row += [round(100 * r["achieved"], 2) for r in s["rules"]] + ["yes" if r["met"] else "NO" for r in s["rules"]]
        row += [round(100 * r["hoursMet"], 2) if r.get("hoursMet") is not None else "" for r in s["rules"]]
        row += [round(s["shortfallMu"], 3), round(s["solarMu"], 2), round(s["windMu"], 2), round(s["soldMu"], 2), round(s["curtailedMu"], 2),
                round(s["chargedMu"], 2), round(s["dischargedMu"], 2), round(100 * s["greenShare"], 2)]
        if buying:
            row += [round(s["boughtMu"], 3), round(100 * s["boughtShare"], 3), round(s["boughtCostCr"], 3)]
        for pid in plant_ids:
            c = s["plants"][pid]
            row += [round(c["mu"], 2), round(100 * c["minPct"], 2), round(100 * c["minLoad"], 2), round(100 * c["maxStepPct"], 2),
                    round(100 * c["rampPerBlock"], 2) if c["rampPerBlock"] is not None else ""]
        w.writerow(row)
    return buf.getvalue()


README = """15-minute dispatch, every PPA year (Tender to Bid)

dispatch_15min_year_NN.csv  one row per 15-minute block (96 a day, 35,040 a year); MW are block averages
summary_by_year.csv         energy, each supply floor (achieved and met), shortfall, and each plant's
                            lowest output and largest 15-minute change against its technical minimum
                            and ramp limit
request.json                the plant sizes, tariff and inputs used

How it is computed
* The plant sizes are those of the sizing (HiGHS, hourly). Each PPA year is dispatched by its own
  HiGHS LP in 15-minute blocks, with that year's solar and wind degradation and battery capacity.
* Biomass and other dispatchable plants stay at or above their technical minimum in every block and
  change by no more than their ramp rate per block (ramp %/min x 15 minutes).
* The battery charges from renewable output only, within its power and energy, and does not charge
  and discharge in the same block.
* The tender's supply floors are applied as in the sizing (peak hours: every hour of the day, each
  month, when the procurer picks the hours). A floor that cannot be met is reported with its shortfall.
* A time-block floor (SECI RTC-TM: 90% in every peak block, 70% in every off-peak block) applies to
  every 15-minute block on its own; a block short of it costs the penalty multiple x the tariff
  (SECI: 1.5) on the energy short. The summary gives the share of blocks at the floor, the lowest
  block ("achieved") and the energy short.
* Solar, wind and the battery are dispatched at the 33 kV main bus bar, where the profiles are.
  When the power transformer and line losses are set, what is injected at the bus loses them on the
  way to the 220 kV billing meter: the contract, delivery, sales and battery discharge are given at
  the meter; generation, charging and curtailment at the bus.
* SECI-FDRE-X: the contract is the buyer's four hours each day; power bought from the market adds
  to the energy at the bus within the tender's share of the year's energy (never resold), priced at
  the hour's price plus the charges; nothing is sold in the hours without connectivity for a sale;
  each month needs (1 - the free tolerance) of its energy, and the energy short beyond it costs the
  penalty multiple x the tariff ("Shortfall MU" is that energy; "met" in full and within the
  tolerance are both in the request's rule).
* Solar and wind profiles are hourly: each hour is split into four 15-minute values along the hour's
  trend, keeping the hour's energy. Demand takes the hour's value in each block; market prices are
  the exchange's own 15-minute prices (IEX GDAM, DAM or RTM, built into the app) when the request
  carries them, else the hour's price in each block.
* Days are numbered from 1 January of the profile year; PPA year N uses year N's degradation.
"""


# ----------------------------------------------------------------------------- jobs

MAX_AGE_SECONDS = 24 * 3600
_JOB_ID = re.compile(r"^[0-9a-f]{32}$")
_lock = threading.Lock()
_slots = threading.Semaphore(1)  # one 15-minute dispatch at a time per engine process


def jobs_dir() -> Path:
    path = Path(os.environ.get("DISPATCH15_JOBS_DIR") or os.path.join(tempfile.gettempdir(), "tenderos_dispatch15"))
    path.mkdir(parents=True, exist_ok=True)
    return path


def _write(job: dict) -> None:
    job["updated_at"] = datetime.now(UTC).isoformat(timespec="seconds")
    handle, tmp = tempfile.mkstemp(prefix=".job-", suffix=".tmp", dir=jobs_dir())
    with os.fdopen(handle, "w", encoding="utf-8") as out:
        json.dump(job, out, default=float)
    os.replace(tmp, jobs_dir() / f"{job['job_id']}.json")


def _cleanup() -> None:
    cutoff = time.time() - MAX_AGE_SECONDS
    for path in jobs_dir().glob("*"):
        try:
            if path.is_file() and path.stat().st_mtime < cutoff:
                path.unlink()
        except OSError:
            continue


def run(payload: dict, sizes: dict, tariff: float, years: list[int] | None = None,
        progress: Callable[[int, int, dict | None], None] | None = None, zip_path: Path | None = None,
        xlsx_path: Path | None = None) -> dict:
    """Dispatch every requested year; write the ZIP and the workbook (when their paths are given);
    return the summaries."""
    inp = _inputs(payload)
    n = int(inp["fin"].get("years") or 25)
    years = years or list(range(1, n + 1))
    if not all(isinstance(y, int) and 1 <= y <= n for y in years):
        raise DispatchError(f"years must be within 1..{n}")
    if not (isinstance(tariff, (int, float)) and math.isfinite(tariff) and tariff > 0):
        raise DispatchError("tariff must be a positive number (Rs/kWh)")
    summaries = []
    hourly: dict[int, dict] = {}  # year -> hourly series, for the workbook
    zf = zipfile.ZipFile(zip_path, "w", compression=zipfile.ZIP_DEFLATED) if zip_path else None
    try:
        if progress:
            progress(0, len(years), None)

        def on_year(res: dict) -> None:
            summaries.append(res["summary"])
            if zf:
                zf.writestr(f"dispatch_15min_year_{res['summary']['year']:02d}.csv", year_csv(res["series"], res["summary"]["year"]))
            if xlsx_path:
                hourly[res["summary"]["year"]] = W.hourly_of(res["series"])
            if progress:
                progress(len(summaries), len(years), res["summary"])

        dispatch_years(inp, sizes, float(tariff), years, on_year)
        if zf:
            zf.writestr("summary_by_year.csv", summary_csv(summaries))
            zf.writestr("README.txt", README)
            zf.writestr("request.json", json.dumps({"sizes": sizes, "tariff": tariff, "years": years,
                                                    "payload": {k: v for k, v in payload.items() if k not in ("ctx", "peakMask")}}, indent=2, default=float))
        if xlsx_path:
            W.write(xlsx_path, sorted(summaries, key=lambda x: x["year"]), hourly, sizes=sizes, tariff=float(tariff),
                    poi=inp["poi"], rules=inp["rules"])
    finally:
        if zf:
            zf.close()
    return {"years": summaries, "allMet": all(s["allMet"] for s in summaries)}


def start(payload: dict, sizes: dict, tariff: float, years: list[int] | None = None) -> str:
    """Queue a 25-year 15-minute dispatch in a daemon thread. Returns the job id."""
    _inputs(payload)  # fail fast on a malformed request
    if not (isinstance(tariff, (int, float)) and math.isfinite(tariff) and tariff > 0):
        raise DispatchError("tariff must be a positive number (Rs/kWh)")
    for key, value in sizes.items():
        if not (isinstance(value, (int, float)) and math.isfinite(value) and value >= 0):
            raise DispatchError(f"size {key} must be a number of MW or MWh")
    _cleanup()
    job_id = uuid.uuid4().hex
    job: dict[str, Any] = {"job_id": job_id, "status": "queued", "progress": {"done": 0, "total": len(years or []) or int((payload.get("fin") or {}).get("years") or 25)},
                           "years": [], "error": None, "created_at": datetime.now(UTC).isoformat(timespec="seconds")}
    _write(job)

    def progress(done: int, total: int, summary: dict | None) -> None:
        with _lock:
            job["status"] = "running"
            job["progress"] = {"done": done, "total": total}
            if summary is not None:
                job["years"].append(summary)
            _write(job)

    def work() -> None:
        path = jobs_dir() / f"{job_id}.zip"
        try:
            with _slots:
                out = run(payload, sizes, tariff, years, progress, zip_path=path, xlsx_path=path.with_suffix(".xlsx"))
            with _lock:
                job["status"] = "done"
                job["allMet"] = out["allMet"]
                _write(job)
        except Exception as exc:  # noqa: BLE001 - reported to the poller
            with _lock:
                job["status"] = "failed"
                job["error"] = str(exc)[:1000]
                _write(job)

    threading.Thread(target=work, name=f"dispatch15-{job_id[:8]}", daemon=True).start()
    return job_id


def get(job_id: str) -> dict | None:
    if not isinstance(job_id, str) or not _JOB_ID.match(job_id):
        return None
    path = jobs_dir() / f"{job_id}.json"
    for _ in range(3):
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except FileNotFoundError:
            return None
        except (json.JSONDecodeError, OSError):
            time.sleep(0.05)
    return None


def zip_file(job_id: str) -> Path | None:
    if not isinstance(job_id, str) or not _JOB_ID.match(job_id):
        return None
    path = jobs_dir() / f"{job_id}.zip"
    return path if path.is_file() else None


def xlsx_file(job_id: str) -> Path | None:
    if not isinstance(job_id, str) or not _JOB_ID.match(job_id):
        return None
    path = jobs_dir() / f"{job_id}.xlsx"
    return path if path.is_file() else None
