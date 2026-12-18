"""Round-the-clock (RTC) plant sizing as a linear programme solved with HiGHS.

Chooses solar MW, wind MW and battery MW (battery MWh follows the discharge duration, or is
free within a duration window) that minimise the 25-year tariff at the target equity IRR,
subject to the delivery-for-requirement (DFR) floor in every modelled year.

The model mirrors the browser engine (web/src/rtc/engine.js):

* Hourly (8,760 h) dispatch for a set of representative PPA years. Each year applies its own
  solar/wind degradation, battery fade after augmentation and demand growth. The years always
  include year 1 and every "worst" year (no other year is worse on every factor at once), so
  meeting the DFR in them means meeting it in all years. ``years="all"`` models all 25.
* Delivery is capped at min(demand, plant MW). Surplus charges the battery, is exported
  within spare plant capacity plus extra export MW (if sold) or is curtailed.
* Battery: power limit, SoC window scaled by the year's capacity factor, round-trip
  efficiency split evenly between charge and discharge, starting SoC as in the engine.
* Objective: the tariff T that makes equity NPV zero at the target equity IRR. With tax
  taken as linear (losses credited in the year rather than carried forward), equity NPV is
  linear in the design, so T = cost(x) / energy(x) is a linear-fractional programme. It is
  solved exactly by Dinkelbach iterations: min cost(x) − λ·energy(x), λ ← cost/energy, with
  HiGHS re-solving from the previous basis each time.

Energy in years between two representative years is interpolated linearly. The browser
engine re-prices the HiGHS design (and its neighbours) with the exact financial model, so
tax losses carried forward and DSCR effects are accounted for in the final answer.
"""
from __future__ import annotations

import math
import re
import time
from typing import Any

import numpy as np
import scipy.sparse as sp

try:  # optional at import time so the rest of the engine still starts without it
    import highspy
except ImportError:  # pragma: no cover - reported by solve()
    highspy = None

HOURS = 8760
MONTH_DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31]
MONTH_OF_HOUR = np.repeat(np.arange(12), [d * 24 for d in MONTH_DAYS])
HOUR_OF_DAY = np.tile(np.arange(24), 365)
RS_CR_PER_MWH_AT_1RS = 1e-4  # 1 MWh at Rs 1/kWh = Rs 1,000 = 1e-4 crore
VAR_KEYS = ("solarMw", "windMw", "bessMw", "bessMwh")
THROUGHPUT_COST = 1e-3  # Rs/kWh charged or discharged: a tie-breaker only (dispatch15 has the same)


class LpInputError(ValueError):
    pass


class SolveStopped(RuntimeError):
    """The caller's should_stop() asked HiGHS to stop (an Arena run cancelled)."""


# ----------------------------------------------------------------------------- years

def year_factors(year: int, fin: dict, bess: dict) -> dict:
    """Same as yearFactors() in engine.js."""
    solar = (1 - float(fin.get("solarDegradation") or 0)) ** (year - 1)
    wind = (1 - float(fin.get("windDegradation") or 0)) ** (year - 1)
    demand = (1 + float(fin.get("demandGrowth") or 0)) ** (year - 1)
    deg = float(bess.get("annualDegradation") or 0)
    aug = bess.get("augmentation", "annual")
    b = 1.0
    if aug == "none":
        b = max(0.4, 1 - deg * (year - 1))
    elif aug == "oneTime":
        ay = int(bess.get("augmentationYear") or 0)
        since = year - ay if year >= ay else year - 1
        b = max(0.4, 1 - deg * since)
    return {"solarFactor": solar, "windFactor": wind, "bessFactor": b, "demandFactor": demand}


def representative_years(fin: dict, bess: dict, mode: str = "representative") -> list[int]:
    n = int(fin.get("years") or 25)
    if mode == "all":
        return list(range(1, n + 1))
    f = {y: year_factors(y, fin, bess) for y in range(1, n + 1)}

    def worse_or_equal(a: dict, b: dict) -> bool:  # a is at least as hard as b on every factor
        return (a["solarFactor"] <= b["solarFactor"] + 1e-12 and a["windFactor"] <= b["windFactor"] + 1e-12
                and a["bessFactor"] <= b["bessFactor"] + 1e-12 and a["demandFactor"] >= b["demandFactor"] - 1e-12)

    worst = []
    for y in range(1, n + 1):
        dominated = any(o != y and worse_or_equal(f[o], f[y]) and not worse_or_equal(f[y], f[o]) for o in f)
        if not dominated:
            worst.append(y)
    # of years with identical factors keep the last (latest cost weight is lowest; any works)
    uniq: dict[tuple, int] = {}
    for y in worst:
        uniq[tuple(round(v, 12) for v in f[y].values())] = y
    if len({tuple(round(v, 12) for v in f[y].values()) for y in f}) == 1:
        return [1]  # no ageing and no growth: every year is the same
    years = {1, n, *uniq.values()}
    if bess.get("augmentation") == "oneTime":
        ay = int(bess.get("augmentationYear") or 0)
        if 1 < ay <= n:
            years.update({ay - 1, ay})
    return sorted(years)


def interpolation_weights(rep: list[int], n: int) -> np.ndarray:
    """w[y-1, j]: share of year y's energy taken from representative year rep[j]."""
    w = np.zeros((n, len(rep)))
    for y in range(1, n + 1):
        if y in rep:
            w[y - 1, rep.index(y)] = 1.0
            continue
        if y > rep[-1]:  # after the last modelled year: same as it
            w[y - 1, len(rep) - 1] = 1.0
            continue
        hi = next(j for j, r in enumerate(rep) if r > y)
        lo = hi - 1
        th = (y - rep[lo]) / (rep[hi] - rep[lo])
        w[y - 1, lo] = 1 - th
        w[y - 1, hi] = th
    return w


# ----------------------------------------------------------------------------- finance

def net_battery(charge: np.ndarray, discharge: np.ndarray, direct: np.ndarray, eta: float):
    """Remove simultaneous charging and discharging without changing the state of charge or the
    energy delivered: the overlap is served directly instead (it needs less generation)."""
    ch, dis, dr = (np.array(a, float) for a in (charge, discharge, direct))
    both = (ch > 1e-6) & (dis > 1e-6)
    e2 = eta * eta
    a = both & (ch * e2 >= dis)  # charging wins: keep the net charge
    dr[a] += dis[a]
    ch[a] -= dis[a] / e2
    dis[a] = 0.0
    b = both & ~a  # discharging wins: keep the net discharge
    dr[b] += e2 * ch[b]
    dis[b] -= e2 * ch[b]
    ch[b] = 0.0
    return np.maximum(ch, 0.0), np.maximum(dis, 0.0), dr


def _crf(rate: float, n: int) -> float:
    if rate <= 0:
        return 1 / n
    f = (1 + rate) ** n
    return rate * f / (f - 1)


def _debt_per_crore(fin: dict, n: int) -> tuple[np.ndarray, np.ndarray, float]:
    """Interest and principal by year per crore of capex, and debt left after year n."""
    d = float(fin["debtFraction"])
    i = float(fin["interestRate"])
    tenor = min(n, max(1, round(float(fin["tenorYears"]))))
    annuity = d * _crf(i, tenor)
    interest = np.zeros(n + 1)
    principal = np.zeros(n + 1)
    debt = d
    for y in range(1, n + 1):
        interest[y] = debt * i
        if y <= tenor and debt > 1e-12:
            principal[y] = min(debt, annuity - interest[y]) if fin.get("repayment") == "annuity" else min(debt, d / tenor)
        debt -= principal[y]
    return interest, principal, debt


def _dep_capex(fin: dict, n: int) -> np.ndarray:
    """Tax depreciation of the initial capex by year, per crore (engine.js cashflows())."""
    salvage = float(fin.get("salvagePct") or 0)
    w = float(fin.get("wdvRate") or 0)
    life = max(1, int(fin.get("bookLifeYears") or n))
    wdv = fin.get("taxDepreciation") == "wdv"
    return np.array([0.0] + [w * (1 - w) ** (y - 1) if wdv else ((1 - salvage) / life if y <= life else 0.0) for y in range(1, n + 1)])


def _dep_aug(fin: dict, n: int, a: int) -> np.ndarray:
    """Tax depreciation by year of one crore of augmentation spent in year a."""
    w = float(fin.get("wdvRate") or 0)
    wdv = fin.get("taxDepreciation") == "wdv"
    out = np.zeros(n + 1)
    for y in range(a, n + 1):
        out[y] = w * (1 - w) ** (y - a) if wdv else 1 / max(1, n - a + 1)
    return out


def tax_timing(fin: dict, taxable_by_year: np.ndarray | None) -> np.ndarray:
    """Year in which a marginal change to year y's taxable income is taxed (0 = never).

    Losses are carried forward (engine.js), so a deduction in a loss year only saves tax once
    the loss pool is used up. Without a reference (None) every year is taxed in the year.
    """
    n = int(fin.get("years") or 25)
    z = np.arange(n + 1)
    if taxable_by_year is None:
        return z
    pays = np.zeros(n + 2, bool)
    pool = 0.0
    for y in range(1, n + 1):
        t = float(taxable_by_year[y])
        if t > 0:
            use = min(pool, t)
            pool -= use
            pays[y] = t - use > 1e-9
        else:
            pool -= t
    nxt = 0
    for y in range(n, 0, -1):
        if pays[y]:
            nxt = y
        z[y] = nxt
    return z


def tariff_weights(fin: dict, taxed_in: np.ndarray | None = None) -> dict:
    """Equity NPV at the target IRR, per crore of each cash item, linear in the design.

    NPV = Σ rev[y]·Revenue_y − Σ opex[y]·Opex_y − Σ aug[y]·AugCapex_y − capex·Capex
    (the cash flow structure of cashflows() in engine.js). ``taxed_in[y]`` is the year in
    which year y's taxable income is taxed (see tax_timing); by default the same year.
    """
    n = int(fin.get("years") or 25)
    k = float(fin["targetEquityIrr"])
    tau = float(fin["taxRate"])
    d = float(fin["debtFraction"])
    days = float(fin.get("receivableDays") or 0) / 365
    salvage = float(fin.get("salvagePct") or 0)
    v = np.array([(1 + k) ** -y for y in range(0, n + 2)])  # v[y]
    z = np.arange(n + 1) if taxed_in is None else taxed_in
    vt = np.array([v[z[y]] if z[y] > 0 else 0.0 for y in range(n + 1)])  # discount of year y's tax
    vt[0] = 0.0

    rev = np.zeros(n + 1)
    opex = np.zeros(n + 1)
    aug = np.zeros(n + 1)
    for y in range(1, n + 1):
        opex[y] = v[y] - tau * vt[y]
        rev[y] = v[y] - tau * vt[y] - (days * (v[y] - v[y + 1]) if y < n else 0.0)

    interest, principal, debt_left = _debt_per_crore(fin, n)
    capex = (1 - d) + float(v[1:n + 1] @ (interest[1:] + principal[1:])) - tau * float(vt[1:] @ interest[1:])
    capex += v[n] * (debt_left - salvage)
    capex -= tau * float(vt[1:] @ _dep_capex(fin, n)[1:])
    for a in range(1, n + 1):
        aug[a] = v[a] - tau * float(vt[1:] @ _dep_aug(fin, n, a)[1:])
    return {"rev": rev, "opex": opex, "aug": aug, "capex": capex, "years": n, "taxedIn": z}


def reference_taxable(fin: dict, costs: dict, bess: dict, sizes: dict, delivered_mwh: np.ndarray,
                      export_mwh: np.ndarray, tariff: float, biomass_mwh: np.ndarray | None = None,
                      export_revenue_cr: np.ndarray | None = None, plants: list | None = None,
                      plant_mwh: dict | None = None) -> np.ndarray:
    """Taxable income by year (before loss set-off) for a design, as in engine.js."""
    n = int(fin.get("years") or 25)
    y = np.arange(1, n + 1)
    bio_mw = float(sizes.get("biomassMw") or 0)
    plants = plants or []
    hard = (sizes["solarMw"] * costs["solarCrPerMw"] + sizes["windMw"] * costs["windCrPerMw"]
            + sizes["bessMwh"] * costs["bessCrPerMwh"] + sizes["bessMw"] * float(costs.get("bessPcsCrPerMw") or 0)
            + bio_mw * float(costs.get("biomassCrPerMw") or 0)
            + sum(float(sizes.get(f"{pl['id']}Mw") or 0) * pl["capex"] for pl in plants)
            + float(costs.get("evacuationCr") or 0))
    capex = hard * (1 + float(costs.get("preopPct") or 0))
    esc = (1 + float(fin.get("omEscalation") or 0)) ** (y - 1)
    om = (sizes["solarMw"] * fin["solarOmLakhPerMw"] + sizes["windMw"] * fin["windOmLakhPerMw"]
          + sizes["bessMwh"] * fin["bessOmLakhPerMwh"] + bio_mw * float(fin.get("biomassOmLakhPerMw") or 0)) / 100 * esc
    opex = om + hard * float(fin.get("insurancePct") or 0) + float(fin.get("otherFixedCr") or 0) * esc
    if biomass_mwh is not None:  # fuel for the biomass plant, Rs/kWh generated
        fuel_esc = (1 + float(fin.get("biomassFuelEscalation") or 0)) ** (y - 1)
        opex = opex + biomass_mwh * float(fin.get("biomassFuelRsPerKwh") or 0) * fuel_esc * RS_CR_PER_MWH_AT_1RS
    for pl in plants:  # hydro, thermal: fixed charge per MW and energy cost per kWh, escalating
        pl_esc = (1 + pl["escalation"]) ** (y - 1)
        mw = float(sizes.get(f"{pl['id']}Mw") or 0)
        mwh = (plant_mwh or {}).get(pl["id"])
        opex = opex + mw * pl["fixed"] / 100 * pl_esc
        if mwh is not None:
            opex = opex + mwh * pl["variable"] * pl_esc * RS_CR_PER_MWH_AT_1RS
    trf = tariff * (1 + float(fin.get("tariffEscalation") or 0)) ** (y - 1)
    sell = float(fin.get("surplusPrice") or 0) if fin.get("sellSurplus") else 0.0
    if export_revenue_cr is not None:  # surplus sold at hourly market prices
        revenue = delivered_mwh * trf * RS_CR_PER_MWH_AT_1RS + export_revenue_cr
    else:
        revenue = delivered_mwh * trf * RS_CR_PER_MWH_AT_1RS + export_mwh * sell * RS_CR_PER_MWH_AT_1RS
    interest, _, _ = _debt_per_crore(fin, n)
    aug = aug_cost_per_mwh(costs, bess, n) * sizes["bessMwh"]
    dep = capex * _dep_capex(fin, n)
    for a in range(1, n + 1):
        if aug[a]:
            dep = dep + aug[a] * _dep_aug(fin, n, a)
    out = np.zeros(n + 1)
    out[1:] = revenue - opex - interest[1:] * capex - dep[1:]
    return out


def aug_cost_per_mwh(costs: dict, bess: dict, n: int) -> np.ndarray:
    """Augmentation capex (Rs cr) per MWh of installed battery energy, by year (engine.js)."""
    out = np.zeros(n + 1)
    deg = float(bess.get("annualDegradation") or 0)
    price = lambda y: float(costs["bessCrPerMwh"]) * (1 - float(bess.get("costDeclinePct") or 0)) ** (y - 1)
    if not deg:
        return out
    if bess.get("augmentation") == "annual":
        for y in range(2, n + 1):
            out[y] = deg * price(y)
    elif bess.get("augmentation") == "oneTime":
        y = int(bess.get("augmentationYear") or 0)
        if 1 < y <= n:
            out[y] = min(0.6, deg * (y - 1)) * price(y)
    return out


# ----------------------------------------------------------------------------- model

def _series(values: Any, name: str) -> np.ndarray:
    arr = np.asarray(values, dtype=float)
    if arr.shape != (HOURS,) or not np.all(np.isfinite(arr)):
        raise LpInputError(f"{name} must be {HOURS} finite hourly values")
    return arr


def _bounds(spec: dict | None, default_max: float) -> tuple[float, float, bool]:
    spec = spec or {}
    if spec.get("locked"):
        val = max(0.0, float(spec.get("value") or 0))
        return val, val, True
    lo = max(0.0, float(spec.get("min") or 0))
    hi = max(lo, float(spec.get("max") if spec.get("max") is not None else default_max))
    return lo, hi, False


def solve(payload: dict, on_log=None, on_progress=None, log_limit: int = 1500, should_stop=None) -> dict:
    """Build and solve the sizing LP. ``payload`` follows the browser engine's names.

    ``on_log(line)`` receives every log line as it happens (HiGHS output included) and
    ``on_progress(dict)`` each Dinkelbach iteration, for streaming to the browser.
    ``should_stop()``, when given, is asked while HiGHS iterates: True interrupts the solve and
    raises SolveStopped (HiGHS asks thousands of times a second, so it must be cheap).
    """
    started = time.perf_counter()
    lines: list[dict] = []

    def note(stage: str, msg: str) -> None:
        line = {"t": round((time.perf_counter() - started) * 1000), "stage": stage, "msg": msg}
        if len(lines) < log_limit:
            lines.append(line)
        if on_log:
            on_log(line)

    if highspy is None:
        raise LpInputError("HiGHS (highspy) is not installed in the engine")

    ctx = payload.get("ctx") or {}
    demand = _series(ctx.get("demand"), "demand")
    solar_cf = _series(ctx.get("solarCf"), "solarCf")
    wind_cf = _series(ctx.get("windCf"), "windCf")
    plant = float(ctx.get("plantMw") or 0)
    if plant <= 0:
        raise LpInputError("plantMw must be positive")
    loss = 1 - float(ctx.get("lossPct") or 0)
    # evacuation from the 33 kV main bus (where the profiles are) to the 220 kV GSS billing meter:
    # the dispatch runs at the bus with demand and capacity referred back to it (÷ poi); energy is
    # billed, sold and reported at the meter (× poi), as in engine.js simulate(). 1 when unset.
    poi = (1 - float(ctx.get("trafoLossPct") or 0)) * (1 - float(ctx.get("lineLossPct") or 0))
    if not 0.5 < poi <= 1:
        raise LpInputError("transformer and line losses must leave between 50% and 100% of the energy")
    sell = bool(ctx.get("sellSurplus"))
    extra = max(0.0, float(ctx.get("extraExportMw") or 0))
    bess = payload.get("bess") or {}
    costs = payload.get("costs") or {}
    fin = payload.get("fin") or {}
    dfr_target = float(payload.get("dfrTarget") or 0)
    monthly = payload.get("dfrBasis") == "monthly"
    variables = payload.get("vars") or {}
    mode = payload.get("years") or "representative"
    n = int(fin.get("years") or 25)

    eta = math.sqrt(min(1.0, max(0.5, float(bess.get("rte") or 0.87))))
    min_soc = float(bess.get("minSoc") or 0)
    max_soc = float(bess.get("maxSoc") or 1)
    init_soc = float(bess.get("initSoc") if bess.get("initSoc") is not None else 0.5)
    duration = float(bess.get("durationH") or 0) or None

    # Optional split sites: solar and wind on separate sites, each with its own battery. A battery
    # charges only from its own site: solar charges the solar-site battery, wind the wind-site
    # battery, never the other way round. HiGHS decides how much battery goes on each site. The
    # single battery columns are the solar site's.
    sites = payload.get("sites") if isinstance(payload.get("sites"), dict) else {}
    split = bool(sites.get("split"))

    s_lo, s_hi, _ = _bounds(variables.get("solarMw"), 5 * plant)
    w_lo, w_hi, _ = _bounds(variables.get("windMw"), 5 * plant)
    p_lo, p_hi, _ = _bounds(variables.get("bessMw"), 2 * plant)
    e_lo, e_hi, _ = _bounds(variables.get("bessMwh"), 12 * plant)

    # Optional biomass plant (Tender to Bid): a dispatchable generator with its own size column
    # and an hourly output column per modelled year. Absent from Round-the-clock payloads.
    bio = payload.get("biomass") if isinstance(payload.get("biomass"), dict) else None
    if bio is not None and variables.get("biomassMw") is not None:
        bm_lo, bm_hi, _ = _bounds(variables.get("biomassMw"), plant)
        has_bio = bm_hi > 0
    else:
        bm_lo = bm_hi = 0.0
        has_bio = False
    if has_bio:
        bio_avail = min(1.0, max(0.0, float(bio.get("availability") if bio.get("availability") is not None else 0.9)))
        bio_min = min(bio_avail, max(0.0, float(bio.get("minLoad") or 0)))
        bio_plf = min(bio_avail, max(0.0, float(bio.get("maxPlf") if bio.get("maxPlf") is not None else bio_avail)))
        # rampPerHour: the most the output may change from one hour to the next, as a share of
        # capacity (a steam plant's ramp rate, e.g. 1%/min = 0.6 per hour); absent: no limit
        bio_ramp = min(1.0, max(0.0, float(bio["rampPerHour"]))) if bio.get("rampPerHour") is not None else None
        fuel = max(0.0, float(fin.get("biomassFuelRsPerKwh") or 0))
        fuel_esc = (1 + float(fin.get("biomassFuelEscalation") or 0)) ** (np.arange(1, n + 1) - 1)

    # Optional dispatchable plants (Tender to Bid): hydro and thermal, each with a size column
    # (vars["<id>Mw"]) and an hourly output column per modelled year. Output is limited by the
    # hourly availability, a minimum load, and its CUF (energy per year, or per month when
    # monthlyCuf is given). Costs: capex per MW, a fixed charge per MW per year and an energy
    # cost per kWh (with RECs for non-RE), escalating yearly. green: renewable (counts towards
    # the green share); non-RE output is capped by greenShareMin and is never sold.
    plants = []
    for item in payload.get("plants") or []:
        pid = str(item.get("id") or "")
        if not re.fullmatch(r"[a-z][a-zA-Z0-9]{0,30}", pid) or pid in ("solar", "wind", "bess", "biomass"):
            raise LpInputError(f"plant id {pid!r} is not allowed")
        spec = variables.get(f"{pid}Mw")
        if spec is None:
            continue
        lo, hi, _ = _bounds(spec, plant)
        if hi <= 0:
            continue
        avail = min(1.0, max(0.0, float(item.get("availability") if item.get("availability") is not None else 1.0)))
        cuf = item.get("cuf")
        monthly_cuf = item.get("monthlyCuf")
        if monthly_cuf is not None:
            monthly_cuf = [min(avail, max(0.0, float(v))) for v in monthly_cuf]
            if len(monthly_cuf) != 12:
                raise LpInputError(f"{pid}: monthlyCuf needs 12 values")
        plants.append({
            "id": pid, "lo": lo, "hi": hi, "green": bool(item.get("green")), "avail": avail,
            "min": min(avail, max(0.0, float(item.get("minLoad") or 0))),
            "cuf": min(avail, max(0.0, float(cuf))) if cuf is not None else None, "monthlyCuf": monthly_cuf,
            "capex": max(0.0, float(item.get("capexCrPerMw") or 0)),
            "fixed": max(0.0, float(item.get("fixedLakhPerMw") or 0)),
            "variable": max(0.0, float(item.get("energyRsPerKwh") or 0)) + max(0.0, float(item.get("recRsPerKwh") or 0)),
            "escalation": float(item.get("escalation") or 0),
            "ramp": min(1.0, max(0.0, float(item["rampPerHour"]))) if item.get("rampPerHour") is not None else None,
        })
    green_min = float(payload.get("greenShareMin") or 0)
    non_green = [pl for pl in plants if not pl["green"]]

    # Optional supply rules (Tender to Bid): each is a floor on delivered ÷ demand over all hours,
    # the peak hours (peakMask) or the off-peak hours, for the year or for every month; or, with
    # basis "block", in every hour on its own (a time-block floor, e.g. SECI RTC-TM: 90% in each
    # peak block, 70% in each off-peak block). A block rule with a penaltyMultiple may fall short:
    # the shortfall costs penaltyMultiple x the year's tariff per kWh (SECI: 1.5); without one the
    # floor is hard. When given, the rules replace the single DFR floor.
    rules = []
    for item in payload.get("compliance") or []:
        target = float(item.get("target") or 0)
        if target <= 0:
            continue
        hours = item.get("hours") or "all"
        # "any": the floor must hold in whichever hours are chosen (the procurer decides the peak
        # hours): it is applied to every hour of the day on its own, within peakMask if given
        # "solar" and "remaining" (SECI FDRE-RTC-V, Amendment-03): the Solar Hours (solarMask) that
        # are not Peak Hours, and the hours that are neither Solar nor Peak Hours
        if hours not in ("all", "peak", "offpeak", "any", "solar", "remaining"):
            raise LpInputError("compliance hours must be 'all', 'peak', 'offpeak', 'any', 'solar' or 'remaining'")
        basis = item.get("basis") or "annual"
        if basis not in ("annual", "monthly", "block"):
            raise LpInputError("compliance basis must be 'annual', 'monthly' or 'block'")
        mult = item.get("penaltyMultiple")
        if mult is not None and (basis not in ("block", "monthly") or float(mult) < 0):
            raise LpInputError("penaltyMultiple applies to block and monthly rules only, and is 0 or more")
        # tolerance (SECI-FDRE-X): a monthly rule's shortfall up to this share of the month's
        # requirement is free; only the energy short beyond it carries the penalty
        tol = item.get("tolerance")
        if tol is not None and (basis != "monthly" or not 0 <= float(tol) < 1):
            raise LpInputError("tolerance applies to monthly rules only, and is at least 0 and below 1")
        if hours in ("solar", "remaining") and basis != "block":
            raise LpInputError("Solar and Remaining Hours rules are per time-block (basis 'block')")
        # max: the most the PPA takes in the rule's hours, as a share of the contract (Amendment-03:
        # 60% in the Solar Hours); excessTariffShare: what power above it earns at most, as a share
        # of the tariff (the buyer's first right at 50% of the tariff)
        cap = item.get("max")
        share = item.get("excessTariffShare")
        if cap is not None and not (target <= float(cap) <= 1 and basis == "block"):
            raise LpInputError("a rule's max is a block rule's share of the contract, at or above its target")
        if share is not None and not 0 <= float(share) <= 1:
            raise LpInputError("excessTariffShare is between 0 and 1")
        rules.append({"id": str(item.get("id") or f"rule{len(rules) + 1}"), "label": str(item.get("label") or ""),
                      "target": min(1.0, target), "hours": hours, "basis": basis,
                      "penalty": None if mult is None else float(mult), "tol": float(tol or 0),
                      "max": None if cap is None else float(cap), "share": None if share is None else float(share)})
    peak_mask = None
    if any(r["hours"] == "any" for r in rules) and payload.get("peakMask") is not None:
        peak_mask = _series(payload.get("peakMask"), "peakMask") > 0.5
    if any(r["hours"] in ("peak", "offpeak", "remaining") for r in rules):
        peak_mask = _series(payload.get("peakMask"), "peakMask") > 0.5
        if not peak_mask.any():
            raise LpInputError("peakMask marks no peak hours")
    solar_mask = None
    if any(r["hours"] in ("solar", "remaining") for r in rules):
        solar_mask = _series(payload.get("solarMask"), "solarMask") > 0.5
        if not solar_mask.any():
            raise LpInputError("solarMask marks no Solar Hours")

    rep = representative_years(fin, bess, mode)
    weights = interpolation_weights(rep, n)
    aug_mwh = aug_cost_per_mwh(costs, bess, n)
    years_arr = np.arange(1, n + 1)
    tariff_esc = (1 + float(fin.get("tariffEscalation") or 0)) ** (years_arr - 1)
    om_esc = (1 + float(fin.get("omEscalation") or 0)) ** (years_arr - 1)
    surplus_price = float(fin.get("surplusPrice") or 0) if sell else 0.0
    sale_share = payload.get("saleTariffShare")
    if sale_share is not None:
        sale_share = float(sale_share)
        if not 0 <= sale_share <= 1:
            raise LpInputError("saleTariffShare is between 0 and 1")
    # Optional hourly market price for surplus (Rs/kWh, e.g. IEX GDAM), escalating yearly; when
    # absent the flat surplusPrice applies (Round the clock)
    price_series = _series(ctx.get("surplusPrice"), "surplusPrice") if sell and ctx.get("surplusPrice") is not None else None
    surplus_esc = (1 + float(fin.get("surplusEscalation") or 0)) ** (years_arr - 1)
    # Optional hourly limit on surplus sold (MW), e.g. a share of the market's cleared volume, so
    # a price-taker does not sell more than the market can absorb
    sale_cap = np.maximum(0.0, _series(ctx.get("surplusCapMw"), "surplusCapMw")) if sell and ctx.get("surplusCapMw") is not None else None
    # ppaFirst (Tender to Bid): the PPA is supplied before anything is sold, so the optimizer
    # never values a sale above the tariff it would earn on the PPA (it gains nothing by
    # diverting); sale revenue is still booked at the actual price. exportSources "solar": only
    # solar output may be sold (a tender that lets the mandated solar be scheduled in the market)
    ppa_first = bool(payload.get("ppaFirst")) and sell
    # saleOnMetDays (SECI-FDRE-X): selling elsewhere while the day's supply is short is a breach,
    # penalised at 1.5 x the day's highest exchange rate on the volume sold (RfS 8.1.f). So a day is
    # either met in full, and its surplus is sold at the market price, or it may fall short and
    # sells nothing. Which days are which is searched after the model is built (see "the days");
    # sales are then worth the market price, not capped at the tariff: on a day met in full nothing
    # sold could have gone to the PPA.
    met_days_rule = ppa_first and bool(payload.get("saleOnMetDays"))
    uncapped = met_days_rule
    # Optional purchases (SECI-FDRE-X: up to 5% of a year's energy from the green market or a
    # bilateral agreement, supplied directly or through the battery): an hourly column per modelled
    # year that adds to the energy at the bus, priced at the hourly price plus charges (Rs/kWh,
    # escalating yearly), within maxShare of the year's required energy. Bought power is never sold.
    purchase = payload.get("purchase") if isinstance(payload.get("purchase"), dict) else None
    has_buy = bool(purchase) and float(purchase.get("maxShare") or 0) > 0
    if has_buy:
        buy_share = min(1.0, float(purchase["maxShare"]))
        buy_price = np.maximum(0.0, _series(purchase.get("prices"), "purchase.prices")) + max(0.0, float(purchase.get("chargesRsPerKwh") or 0))
        buy_esc = (1 + float(purchase.get("escalation") or 0)) ** (years_arr - 1)
        buy_cap = np.maximum(0.0, _series(purchase.get("capMw"), "purchase.capMw")) if purchase.get("capMw") is not None else None
    # Optional hours in which nothing may be sold (SECI-FDRE-X: connectivity for the non-solar hours
    # only): 1 where a sale is allowed, 0 where it is not
    sale_mask = _series(payload.get("saleMask"), "saleMask") > 0.5 if sell and payload.get("saleMask") is not None else None
    solar_only = sell and payload.get("exportSources") == "solar"
    preop = 1 + float(costs.get("preopPct") or 0)
    ins = float(fin.get("insurancePct") or 0)
    evac = float(costs.get("evacuationCr") or 0)

    # ---- columns: S, W, P, [E], then per year: dir, ch, dis, soc, [ex]
    free_e = duration is None
    n_size = 4 if free_e else 3
    BM_COL = n_size  # biomass MW, after the battery columns (only when has_bio)
    if has_bio:
        n_size += 1
    for pl in plants:  # plant MW columns, after biomass
        pl["col"] = n_size
        n_size += 1
    if split:  # the wind site's battery MW (and MWh when the duration is free), after the plants
        PB_COL = n_size
        n_size += 1
        EB_COL = n_size if free_e else PB_COL
        if free_e:
            n_size += 1
    blocks = 5 if sell else 4
    BIO_BLOCK = blocks  # per-year biomass output block, after dir, ch, dis, soc, [ex]
    if has_bio:
        blocks += 1
    for pl in plants:  # per-year plant output blocks, after biomass
        pl["block"] = blocks
        pl["cols"] = []
        blocks += 1
    if split:
        # per-year blocks, after the plants: wind into the wind-site battery (lB), its discharge and
        # charge level
        SPLIT_BLOCK = blocks
        blocks += 3
    # time-block floors with a penalty: one shortfall column per hour (at the bus), after the rest
    block_rules = [r for r in rules if r["basis"] == "block"]
    penalty_mult = max([r["penalty"] for r in block_rules if r["penalty"] is not None], default=None)
    if penalty_mult is not None:
        SF_BLOCK = blocks
        blocks += 1
    if has_buy:
        BUY_BLOCK = blocks
        blocks += 1
    # monthly rules with a penalty: one column per month and modelled year (MWh at the bus beyond
    # the free tolerance), after every year's blocks
    month_pen_rules = [r for r in rules if r["basis"] == "monthly" and r["penalty"] is not None]
    per_year = blocks * HOURS
    MP_BASE = n_size + per_year * len(rep)
    n_col = MP_BASE + 12 * len(month_pen_rules) * len(rep)
    col_lo = np.zeros(n_col)
    col_hi = np.full(n_col, np.inf)
    col_lo[:3] = [s_lo, w_lo, p_lo]
    col_hi[:3] = [s_hi, w_hi, p_hi]
    if free_e:  # with a fixed duration the MWh bounds do not apply (as in the engine)
        col_lo[3], col_hi[3] = e_lo, e_hi
    if has_bio:
        col_lo[BM_COL], col_hi[BM_COL] = bm_lo, bm_hi
    for pl in plants:
        col_lo[pl["col"]], col_hi[pl["col"]] = pl["lo"], pl["hi"]
    if split:
        # each battery within the battery range; their total within it too (a row, below)
        col_lo[2], col_hi[2] = 0.0, p_hi
        col_lo[PB_COL], col_hi[PB_COL] = 0.0, p_hi
        if free_e:
            col_lo[3], col_hi[3] = 0.0, e_hi
            col_lo[EB_COL], col_hi[EB_COL] = 0.0, e_hi
    E_COL = 3 if free_e else 2
    e_scale = 1.0 if free_e else duration  # battery MWh = e_scale * column E_COL

    rows_i: list[np.ndarray] = []
    rows_j: list[np.ndarray] = []
    rows_v: list[np.ndarray] = []
    row_lo: list[np.ndarray] = []
    row_hi: list[np.ndarray] = []
    n_row = 0
    t = np.arange(HOURS)
    ones = np.ones(HOURS)
    deliver_cols: list[list[np.ndarray]] = []  # delivering columns per year (dir, dis[, wind-site dis])
    sf_cols: list[np.ndarray] = []  # time-block shortfall columns per year (bus MW), with a penalty
    dfr_rows: list[tuple[int, int, int, str]] = []  # (row, year, month or -1, rule id or "dfr")
    demand_by_year = []
    bio_cols: list[np.ndarray] = []  # biomass output columns per modelled year

    def add(r: np.ndarray, c: np.ndarray, val: np.ndarray) -> None:
        rows_i.append(r)
        rows_j.append(c)
        rows_v.append(val)

    def add_ramp(cols: np.ndarray, size_col: int, share: float) -> None:
        """|out_t - out_(t-1)| <= share x MW for every hour after the first (two rows each)."""
        nonlocal n_row
        k = HOURS - 1
        for sign in (1.0, -1.0):
            r = n_row + np.arange(k)
            add(r, cols[1:], np.full(k, sign)); add(r, cols[:-1], np.full(k, -sign))
            add(r, np.full(k, size_col), np.full(k, -share))
            row_lo.append(np.full(k, -np.inf)); row_hi.append(np.zeros(k))
            n_row += k

    def rule_groups(rule: dict) -> list[tuple[int, np.ndarray]]:
        """(month or -1, hour mask) for each floor row of a rule."""
        months = range(12) if rule["basis"] == "monthly" else [-1]
        if rule["hours"] == "any":
            cand = peak_mask if peak_mask is not None else np.ones(HOURS, bool)
            out = []
            for m in months:
                in_m = (MONTH_OF_HOUR == m) if m >= 0 else np.ones(HOURS, bool)
                for h in sorted(set(HOUR_OF_DAY[cand].tolist())):
                    out.append((m, in_m & (HOUR_OF_DAY == h) & cand))
            return out
        hours_mask = rule_hours(rule)
        return [(m, ((MONTH_OF_HOUR == m) if m >= 0 else np.ones(HOURS, bool)) & hours_mask) for m in months]

    def rule_hours(rule: dict) -> np.ndarray:
        """The hours a rule covers: all, the peak hours (peakMask), the rest, the Solar Hours outside
        the peak hours (solarMask; an hour the buyer picks as a Peak Hour is held as one), or the
        hours that are neither."""
        no_peak = peak_mask if peak_mask is not None else np.zeros(HOURS, bool)
        if rule["hours"] == "solar":
            return solar_mask & ~no_peak
        if rule["hours"] == "remaining":
            return ~solar_mask & ~no_peak
        if rule["hours"] == "peak":
            return peak_mask
        if rule["hours"] == "offpeak":
            return ~peak_mask
        return np.ones(HOURS, bool)

    battery_cols = []  # each modelled year's charge and discharge columns (the tie-breaker below)
    buy_cols: list[np.ndarray] = []  # purchase columns per modelled year
    mp_cols: list[list[tuple[int, int, dict]]] = []  # (column, month, rule) of the monthly penalties, per modelled year
    for yi, year in enumerate(rep):
        f = year_factors(year, fin, bess)
        base = n_size + yi * per_year
        c_dir, c_ch, c_dis, c_soc = (base + b * HOURS + t for b in range(4))
        c_ex = base + 4 * HOURS + t if sell else None
        c_bio = base + BIO_BLOCK * HOURS + t if has_bio else None
        if sale_cap is not None:
            col_hi[c_ex] = sale_cap / poi
        if sale_mask is not None:
            col_hi[c_ex[~sale_mask]] = 0.0
        c_buy = base + BUY_BLOCK * HOURS + t if has_buy else None
        if has_buy:
            buy_cols.append(c_buy)
            if buy_cap is not None:
                col_hi[c_buy] = buy_cap / poi
        if has_bio:
            bio_cols.append(c_bio)
        for pl in plants:
            pl["cols"].append(base + pl["block"] * HOURS + t)
        if split:
            c_lB, c_disB, c_socB = (base + (SPLIT_BLOCK + b) * HOURS + t for b in range(3))
        dem = demand * f["demandFactor"] / poi  # at the bus
        target = np.minimum(dem, plant / poi)
        for rule in block_rules:
            if rule["max"] is not None:  # the PPA takes at most this share in the rule's hours
                hrs = rule_hours(rule)
                target[hrs] = np.minimum(target[hrs], rule["max"] * dem[hrs])
        demand_by_year.append(dem)
        deliver_cols.append([c_dir, c_dis] + ([c_disB] if split else []))
        battery_cols.append([c_ch, c_dis] + ([c_lB, c_disB] if split else []))
        sgen = solar_cf * f["solarFactor"] * loss
        wgen = wind_cf * f["windFactor"] * loss
        bf = f["bessFactor"]

        # generation: dir + ch + ex - s*S - w*W [- biomass] <= 0 (split sites: both batteries'
        # charging is taken from generation)
        r = n_row + t
        add(r, c_dir, ones); add(r, c_ch, ones)
        if split:
            add(r, c_lB, ones)
        if sell:
            add(r, c_ex, ones)
        add(r, np.zeros(HOURS, int), -sgen); add(r, np.ones(HOURS, int), -wgen)
        if has_bio:
            add(r, c_bio, -ones)
        for pl in plants:
            add(r, pl["cols"][-1], -ones)
        if has_buy:
            add(r, c_buy, -ones)
        row_lo.append(np.full(HOURS, -np.inf)); row_hi.append(np.zeros(HOURS))
        n_row += HOURS
        if has_buy:
            # the year's purchases within maxShare of its required energy (GWh, for scaling)
            add(np.full(HOURS, n_row), c_buy, np.full(HOURS, 1e-3))
            row_lo.append(np.array([-np.inf])); row_hi.append(np.array([1e-3 * buy_share * float(target.sum())]))
            n_row += 1
            if sell and not non_green and not solar_only:
                # bought power is not sold: ex - s*S - w*W [- biomass] <= 0
                r = n_row + t
                add(r, c_ex, ones); add(r, np.zeros(HOURS, int), -sgen); add(r, np.ones(HOURS, int), -wgen)
                if has_bio:
                    add(r, c_bio, -ones)
                row_lo.append(np.full(HOURS, -np.inf)); row_hi.append(np.zeros(HOURS))
                n_row += HOURS
        for pl in plants:
            c_pl = pl["cols"][-1]
            # output within availability x MW, and at or above the minimum load
            r = n_row + t
            add(r, c_pl, ones); add(r, np.full(HOURS, pl["col"]), np.full(HOURS, -pl["avail"]))
            row_lo.append(np.full(HOURS, -np.inf)); row_hi.append(np.zeros(HOURS))
            n_row += HOURS
            if pl["min"] > 0:
                r = n_row + t
                add(r, c_pl, ones); add(r, np.full(HOURS, pl["col"]), np.full(HOURS, -pl["min"]))
                row_lo.append(np.zeros(HOURS)); row_hi.append(np.full(HOURS, np.inf))
                n_row += HOURS
            if pl["ramp"] is not None and pl["ramp"] < 1.0:
                add_ramp(c_pl, pl["col"], pl["ramp"])
            # energy within the CUF: per month (monthlyCuf) or per year (cuf), in GWh
            groups = [(MONTH_OF_HOUR == m, pl["monthlyCuf"][m]) for m in range(12)] if pl["monthlyCuf"] else (
                [(np.ones(HOURS, bool), pl["cuf"])] if pl["cuf"] is not None and pl["cuf"] < pl["avail"] else [])
            for mask, share in groups:
                idx = t[mask]
                add(np.full(idx.size, n_row), c_pl[idx], np.full(idx.size, 1e-3))
                add(np.array([n_row]), np.array([pl["col"]]), np.array([-1e-3 * share * idx.size]))
                row_lo.append(np.array([-np.inf])); row_hi.append(np.array([0.0]))
                n_row += 1
        if split:
            # each battery charges from its own site only: the solar-site battery from solar
            # (ch <= s*S), the wind-site battery from wind (lB <= w*W)
            for c, size_col, gen in ((c_ch, 0, sgen), (c_lB, 1, wgen)):
                r = n_row + t
                add(r, c, ones)
                add(r, np.full(HOURS, size_col), -gen)
                row_lo.append(np.full(HOURS, -np.inf)); row_hi.append(np.zeros(HOURS))
                n_row += HOURS
        if non_green and not split:
            # the battery charges from renewable output only (RE-RTC: "Charges through RE only"):
            # ch - s*S - w*W [- biomass] - green plants <= 0
            r = n_row + t
            add(r, c_ch, ones); add(r, np.zeros(HOURS, int), -sgen); add(r, np.ones(HOURS, int), -wgen)
            if has_bio:
                add(r, c_bio, -ones)
            for pl in plants:
                if pl["green"]:
                    add(r, pl["cols"][-1], -ones)
            row_lo.append(np.full(HOURS, -np.inf)); row_hi.append(np.zeros(HOURS))
            n_row += HOURS
        if sell and non_green and not solar_only:
            # only renewable output is sold: ex - s*S - w*W [- biomass] - green plants <= 0
            r = n_row + t
            add(r, c_ex, ones); add(r, np.zeros(HOURS, int), -sgen); add(r, np.ones(HOURS, int), -wgen)
            if has_bio:
                add(r, c_bio, -ones)
            for pl in plants:
                if pl["green"]:
                    add(r, pl["cols"][-1], -ones)
            row_lo.append(np.full(HOURS, -np.inf)); row_hi.append(np.zeros(HOURS))
            n_row += HOURS
        if solar_only:
            # sales come from solar output only: ex - s*S <= 0 (split sites: solar used for charging
            # is not sold, ex + ch - s*S <= 0)
            r = n_row + t
            add(r, c_ex, ones); add(r, np.zeros(HOURS, int), -sgen)
            if split:
                add(r, c_ch, ones)
            row_lo.append(np.full(HOURS, -np.inf)); row_hi.append(np.zeros(HOURS))
            n_row += HOURS
        if has_bio:
            # biomass output within availability x MW, and above the minimum stable load
            r = n_row + t
            add(r, c_bio, ones); add(r, np.full(HOURS, BM_COL), np.full(HOURS, -bio_avail))
            row_lo.append(np.full(HOURS, -np.inf)); row_hi.append(np.zeros(HOURS))
            n_row += HOURS
            if bio_min > 0:
                r = n_row + t
                add(r, c_bio, ones); add(r, np.full(HOURS, BM_COL), np.full(HOURS, -bio_min))
                row_lo.append(np.zeros(HOURS)); row_hi.append(np.full(HOURS, np.inf))
                n_row += HOURS
            if bio_ramp is not None and bio_ramp < 1.0:
                add_ramp(c_bio, BM_COL, bio_ramp)
            # yearly fuel limit: output <= PLF x 8760 x MW (in GWh for scaling)
            add(np.full(HOURS, n_row), c_bio, np.full(HOURS, 1e-3))
            add(np.array([n_row]), np.array([BM_COL]), np.array([-1e-3 * bio_plf * HOURS]))
            row_lo.append(np.array([-np.inf])); row_hi.append(np.array([0.0]))
            n_row += 1
        # delivery: dir + dis <= min(demand, plant); with sales the export shares the connection
        r = n_row + t
        add(r, c_dir, ones); add(r, c_dis, ones)
        if split:
            add(r, c_disB, ones)
        row_lo.append(np.full(HOURS, -np.inf)); row_hi.append(target)
        n_row += HOURS
        if sell:
            r = n_row + t
            add(r, c_dir, ones); add(r, c_dis, ones); add(r, c_ex, ones)
            if split:
                add(r, c_disB, ones)
            row_lo.append(np.full(HOURS, -np.inf)); row_hi.append(np.full(HOURS, (plant + extra) / poi))
            n_row += HOURS
        # battery power: ch - P <= 0, dis - P <= 0 (split sites: the solar-site battery)
        for c in (c_ch, c_dis):
            r = n_row + t
            add(r, c, ones); add(r, np.full(HOURS, 2), -ones)
            row_lo.append(np.full(HOURS, -np.inf)); row_hi.append(np.zeros(HOURS))
            n_row += HOURS
        # state of charge above the floor, u = soc - minSoc*E*bf >= 0 (a bound, not a row):
        # u_t - u_{t-1} - eta*ch + dis/eta = 0, with u_{-1} = (initSoc - minSoc) * E * bf
        r = n_row + t
        add(r, c_soc, ones); add(r[1:], c_soc[:-1], -ones[1:])
        add(r, c_ch, np.full(HOURS, -eta)); add(r, c_dis, np.full(HOURS, 1 / eta))
        add(np.array([n_row]), np.array([E_COL]), np.array([-min(max(init_soc - min_soc, 0.0), max_soc - min_soc) * bf * e_scale]))
        row_lo.append(np.zeros(HOURS)); row_hi.append(np.zeros(HOURS))
        n_row += HOURS
        # u <= (maxSoc - minSoc) * E * bf
        r = n_row + t
        add(r, c_soc, ones); add(r, np.full(HOURS, E_COL), np.full(HOURS, -(max_soc - min_soc) * bf * e_scale))
        row_lo.append(np.full(HOURS, -np.inf)); row_hi.append(np.zeros(HOURS))
        n_row += HOURS
        if split:
            # the wind-site battery: its charge (lB) and discharge within its MW, and its charge
            # level as for the solar-site battery
            for c in (c_lB, c_disB):
                r = n_row + t
                add(r, c, ones)
                add(r, np.full(HOURS, PB_COL), -ones)
                row_lo.append(np.full(HOURS, -np.inf)); row_hi.append(np.zeros(HOURS))
                n_row += HOURS
            r = n_row + t
            add(r, c_socB, ones); add(r[1:], c_socB[:-1], -ones[1:])
            add(r, c_lB, np.full(HOURS, -eta)); add(r, c_disB, np.full(HOURS, 1 / eta))
            add(np.array([n_row]), np.array([EB_COL]), np.array([-min(max(init_soc - min_soc, 0.0), max_soc - min_soc) * bf * e_scale]))
            row_lo.append(np.zeros(HOURS)); row_hi.append(np.zeros(HOURS))
            n_row += HOURS
            r = n_row + t
            add(r, c_socB, ones); add(r, np.full(HOURS, EB_COL), np.full(HOURS, -(max_soc - min_soc) * bf * e_scale))
            row_lo.append(np.full(HOURS, -np.inf)); row_hi.append(np.zeros(HOURS))
            n_row += HOURS
        if non_green:
            # green share: non-RE output <= (1 - greenShareMin) x delivered over the year (GWh)
            for pl in non_green:
                add(np.full(HOURS, n_row), pl["cols"][-1], np.full(HOURS, 1e-3))
            for c in deliver_cols[-1]:
                add(np.full(HOURS, n_row), c, np.full(HOURS, -1e-3 * (1 - green_min)))
            row_lo.append(np.array([-np.inf])); row_hi.append(np.array([0.0]))
            n_row += 1
        # DFR: delivered >= target share of demand (per year, or per month); with supply rules,
        # one such floor per rule over its hours
        floors = rules or [{"id": "dfr", "target": dfr_target, "hours": "all", "basis": "monthly" if monthly else "annual"}]
        if penalty_mult is not None:
            sf_cols.append(base + SF_BLOCK * HOURS + t)
        for rule in block_rules:
            # every hour of the rule on its own: delivered (+ shortfall, when it carries a penalty)
            # >= target x demand
            idx = t[rule_hours(rule)]
            r = n_row + np.arange(idx.size)
            for c in deliver_cols[-1]:
                add(r, c[idx], np.ones(idx.size))
            if rule["penalty"] is not None:
                add(r, sf_cols[-1][idx], np.ones(idx.size))
            row_lo.append(rule["target"] * dem[idx]); row_hi.append(np.full(idx.size, np.inf))
            n_row += idx.size
        year_mp = []
        for rule in floors:
            if rule.get("basis") == "block":
                continue
            soft = rule.get("penalty") is not None and rule.get("basis") == "monthly"
            for m, mask in rule_groups(rule):
                idx = t[mask]
                if idx.size == 0:
                    continue
                for c in deliver_cols[-1]:  # GWh, for scaling
                    add(np.full(idx.size, n_row), c[idx], np.full(idx.size, 1e-3))
                if soft:
                    # the energy short beyond the free tolerance (a column, penalised in the objective)
                    c_mp = MP_BASE + (yi * len(month_pen_rules) + month_pen_rules.index(rule)) * 12 + m
                    add(np.array([n_row]), np.array([c_mp]), np.array([1e-3]))
                    year_mp.append((c_mp, m, rule))
                row_lo.append(np.array([1e-3 * rule["target"] * (1 - rule.get("tol", 0.0)) * dem[idx].sum()])); row_hi.append(np.array([np.inf]))
                dfr_rows.append((n_row, year, m, rule["id"]))
                n_row += 1
        mp_cols.append(year_mp)

    if free_e:  # duration window: minDur*P <= E <= maxDur*P (each battery)
        min_d = float(bess.get("minDurationH") or 0)
        max_d = float(bess.get("maxDurationH") or 24)
        for e_col, p_col in [(3, 2)] + ([(EB_COL, PB_COL)] if split else []):
            add(np.array([n_row, n_row]), np.array([e_col, p_col]), np.array([1.0, -min_d]))
            row_lo.append(np.array([0.0])); row_hi.append(np.array([np.inf]))
            n_row += 1
            add(np.array([n_row, n_row]), np.array([e_col, p_col]), np.array([1.0, -max_d]))
            row_lo.append(np.array([-np.inf])); row_hi.append(np.array([0.0]))
            n_row += 1
    if split:
        # the two batteries together within the battery range (MW, and MWh when it is free)
        totals = [(2, PB_COL, p_lo, p_hi)] + ([(3, EB_COL, e_lo, e_hi)] if free_e else [])
        for a_col, b_col, lo_, hi_ in totals:
            add(np.array([n_row, n_row]), np.array([a_col, b_col]), np.array([1.0, 1.0]))
            row_lo.append(np.array([lo_])); row_hi.append(np.array([hi_]))
            n_row += 1

    A = sp.csc_matrix((np.concatenate(rows_v), (np.concatenate(rows_i), np.concatenate(rows_j))), shape=(n_row, n_col))
    A.sum_duplicates()
    rlo = np.concatenate(row_lo)
    rhi = np.concatenate(row_hi)

    ex_cols = [n_size + yi * per_year + 4 * HOURS + t for yi in range(len(rep))] if sell else []

    # the hours whose sales earn at most a share of the tariff (a rule's excessTariffShare)
    share_val = np.full(HOURS, np.inf)
    for rule in block_rules:
        if rule["share"] is not None:
            share_val[rule_hours(rule)] = rule["share"]
    # saleTariffShare (DMRC ORE/01: the buyer's first right to the energy above its offtake, at 60%
    # of the tariff): in every hour a sale earns at most that share of the tariff, as in a rule's hours
    if sale_share is not None:
        share_val = np.minimum(share_val, sale_share)
    priced_share = bool(sell) and bool(np.isfinite(share_val).any())
    sale_prices = (price_series if price_series is not None else np.full(HOURS, surplus_price)) if sell else None

    last_weights: dict = {}  # the last objective's weights and λ: the split of sales below uses them

    def sale_cap_of(yi: int, lam_now: float, energy_w: np.ndarray, market_w: np.ndarray | None) -> np.ndarray:
        """The most a MWh sold in each hour of modelled year yi is worth, in sale-price terms."""
        if market_w is None or market_w[yi] <= 0:
            return np.zeros(HOURS)
        unit = lam_now * energy_w[yi] / market_w[yi]  # the tariff, as a sale price
        return np.where(np.isfinite(share_val), share_val, 0.995 if ppa_first and not uncapped else np.inf) * unit

    def objective(tw: dict, lam_now: float = 0.0) -> tuple[np.ndarray, np.ndarray, float, np.ndarray]:
        """cost(x) (Rs cr, PV at the equity IRR) and energy(x) (Rs cr per Rs/kWh of tariff)."""
        rev_w = tw["rev"][1:]
        opex_w = tw["opex"][1:]
        energy_w = RS_CR_PER_MWH_AT_1RS * (weights.T @ (rev_w * tariff_esc))
        surplus_w = RS_CR_PER_MWH_AT_1RS * surplus_price * (weights.T @ rev_w)
        market_w = RS_CR_PER_MWH_AT_1RS * (weights.T @ (rev_w * surplus_esc)) if (price_series is not None or ppa_first or priced_share) else None
        last_weights.update(energy_w=energy_w, market_w=market_w, lam=lam_now)
        pv_om = float(opex_w @ om_esc)
        pv_flat = float(opex_w.sum())

        def size_cost(capex_cr_per_unit: float, om_lakh_per_unit: float) -> float:
            return tw["capex"] * capex_cr_per_unit * preop + pv_om * om_lakh_per_unit / 100 + pv_flat * capex_cr_per_unit * ins

        cost_e = size_cost(float(costs["bessCrPerMwh"]), float(fin.get("bessOmLakhPerMwh") or 0)) + float(tw["aug"][1:] @ aug_mwh[1:])
        cost_vec = np.zeros(n_col)
        cost_vec[0] = size_cost(float(costs["solarCrPerMw"]), float(fin.get("solarOmLakhPerMw") or 0))
        cost_vec[1] = size_cost(float(costs["windCrPerMw"]), float(fin.get("windOmLakhPerMw") or 0))
        cost_vec[2] = size_cost(float(costs.get("bessPcsCrPerMw") or 0), 0.0)
        if free_e:
            cost_vec[3] = cost_e
        else:
            cost_vec[2] += cost_e * duration
        if split:
            # the wind-site battery costs what the solar-site one does per MW and MWh
            cost_vec[PB_COL] = cost_vec[2]
            if free_e:
                cost_vec[EB_COL] = cost_vec[3]
        if has_bio:
            cost_vec[BM_COL] = size_cost(float(costs.get("biomassCrPerMw") or 0), float(fin.get("biomassOmLakhPerMw") or 0))
            # fuel per MWh generated in each modelled year, carried to the years it stands for
            fuel_w = RS_CR_PER_MWH_AT_1RS * fuel * (weights.T @ (opex_w * fuel_esc))
            for yi, c_bio in enumerate(bio_cols):
                cost_vec[c_bio] = fuel_w[yi]
        for pl in plants:
            pl_esc = (1 + pl["escalation"]) ** (years_arr - 1)
            cost_vec[pl["col"]] = (tw["capex"] * pl["capex"] * preop + float(opex_w @ pl_esc) * pl["fixed"] / 100
                                   + pv_flat * pl["capex"] * ins)
            var_w = RS_CR_PER_MWH_AT_1RS * pl["variable"] * (weights.T @ (opex_w * pl_esc))
            for yi, c_pl in enumerate(pl["cols"]):
                cost_vec[c_pl] = var_w[yi]
        if has_buy:
            # what a bought MWh costs in each modelled year, carried to the years it stands for
            buy_w = RS_CR_PER_MWH_AT_1RS * (weights.T @ (opex_w * buy_esc))
            for yi, c_buy in enumerate(buy_cols):
                cost_vec[c_buy] = buy_w[yi] * buy_price
        energy_vec = np.zeros(n_col)
        for yi, year_mp in enumerate(mp_cols):
            for c_mp, _m, rule in year_mp:
                # a MWh short beyond the monthly tolerance (at the meter) costs penaltyMultiple x the year's tariff
                energy_vec[c_mp] = -rule["penalty"] * energy_w[yi] * poi
        for yi, cols in enumerate(deliver_cols):
            for c in cols:
                energy_vec[c] = energy_w[yi] * poi  # billed at the meter
            if penalty_mult is not None:
                # a time-block shortfall (at the meter) costs penaltyMultiple x the year's tariff
                energy_vec[sf_cols[yi]] = -penalty_mult * energy_w[yi] * poi
            if ppa_first or priced_share:
                # a sale is worth at most what the same MWh earns on the PPA (0.5% less, so the
                # PPA wins a tie): supplying the PPA always comes first. In a rule's hours with an
                # excessTariffShare (Amendment-03's Solar Hours), at most that share of the tariff:
                # the buyer has the first right to it at that price, so it takes it whenever the
                # market pays more, and the plant earns the lower of the two
                cost_vec[ex_cols[yi]] = -market_w[yi] * np.minimum(sale_prices, sale_cap_of(yi, lam_now, energy_w, market_w)) * poi
            elif sell and price_series is not None:
                cost_vec[ex_cols[yi]] = -market_w[yi] * price_series * poi
            elif sell:
                cost_vec[ex_cols[yi]] = -surplus_w[yi] * poi
        # a negligible cost per MWh the battery charges or discharges (as in dispatch15): of two
        # dispatches worth the same, the one that uses the wind or sun before the battery, instead
        # of curtailing them while the battery discharges
        for yi, cols in enumerate(battery_cols):
            for c in cols:
                cost_vec[c] += THROUGHPUT_COST * energy_w[yi]
        const = tw["capex"] * evac * preop + pv_flat * evac * ins + pv_om * float(fin.get("otherFixedCr") or 0)
        return cost_vec, energy_vec, const, energy_w

    def sizes_of(x: np.ndarray) -> dict:
        out = {"solarMw": float(x[0]), "windMw": float(x[1]), "bessMw": float(x[2]), "bessMwh": float(x[E_COL] * e_scale)}
        if split:
            # bessMw / bessMwh: both batteries together; and each site's
            out["bessSolarSiteMw"], out["bessSolarSiteMwh"] = out["bessMw"], out["bessMwh"]
            out["bessWindSiteMw"], out["bessWindSiteMwh"] = float(x[PB_COL]), float(x[EB_COL] * e_scale)
            out["bessMw"] += out["bessWindSiteMw"]
            out["bessMwh"] += out["bessWindSiteMwh"]
        if has_bio:
            out["biomassMw"] = float(x[BM_COL])
        for pl in plants:
            out[f"{pl['id']}Mw"] = float(x[pl["col"]])
        return out

    def yearly(x: np.ndarray) -> tuple[np.ndarray, np.ndarray]:
        """Delivered and exported MWh at the meter in every PPA year (interpolated between modelled years)."""
        dl = np.array([sum(x[c].sum() for c in cols) for cols in deliver_cols]) * poi
        ex = (np.array([x[c].sum() for c in ex_cols]) if sell else np.zeros(len(rep))) * poi
        return weights @ dl, weights @ ex

    def yearly_export_revenue(x: np.ndarray) -> np.ndarray | None:
        """Surplus sale revenue (Rs cr) in every PPA year at the hourly market price, or None."""
        if sell and priced_share and last_weights.get("market_w") is not None:
            # where the buyer has the first right at a share of the tariff, a sale earns the lower of
            # that and the market's price (as the objective values it): the market's alone would
            # overstate the income the tax timing is read from
            lw = last_weights
            capped = np.array([RS_CR_PER_MWH_AT_1RS * float(x[c] @ np.minimum(sale_prices, sale_cap_of(yi, lw["lam"], lw["energy_w"], lw["market_w"]))) * poi
                               for yi, c in enumerate(ex_cols)])
            return (weights @ capped) * (surplus_esc if price_series is not None else 1.0)
        if not sell or price_series is None:
            return None
        rep_rev = np.array([RS_CR_PER_MWH_AT_1RS * float(x[c] @ price_series) * poi for c in ex_cols])
        return (weights @ rep_rev) * surplus_esc

    def yearly_biomass(x: np.ndarray) -> np.ndarray | None:
        """Biomass MWh generated in every PPA year (interpolated), or None without biomass."""
        if not has_bio:
            return None
        return weights @ np.array([x[c].sum() for c in bio_cols])

    def yearly_plants(x: np.ndarray) -> dict:
        """MWh from each dispatchable plant in every PPA year (interpolated)."""
        return {pl["id"]: weights @ np.array([x[c].sum() for c in pl["cols"]]) for pl in plants}

    def describe(z: dict) -> str:
        text = f"solar {z['solarMw']:.1f} MW, wind {z['windMw']:.1f} MW, "
        if has_bio:
            text += f"biomass {z['biomassMw']:.1f} MW, "
        for pl in plants:
            text += f"{pl['id']} {z[pl['id'] + 'Mw']:.1f} MW, "
        if split:
            return text + (f"BESS {z['bessSolarSiteMw']:.1f} MW / {z['bessSolarSiteMwh']:.1f} MWh at the solar site and "
                           f"{z['bessWindSiteMw']:.1f} MW / {z['bessWindSiteMwh']:.1f} MWh at the wind site")
        return text + f"BESS {z['bessMw']:.1f} MW / {z['bessMwh']:.1f} MWh"

    build_s = time.perf_counter() - started
    note("highs", f"HiGHS {highspy.Highs().version()} · years modelled: {', '.join(map(str, rep))}"
         f"{' (all years)' if mode == 'all' else ' (year 1, the years that bind the DFR, and augmentation years; the energy of other years is interpolated)'}")
    note("highs", f"LP: {n_col:,} variables, {n_row:,} constraints, {A.nnz:,} non-zeros · built in {build_s:.2f} s")
    note("highs", "Objective: the 25-year tariff at the target equity IRR. It is a ratio (cost ÷ energy), "
                  "solved exactly by Dinkelbach iterations: each is one HiGHS LP, min cost − λ·energy, then λ ← cost ÷ energy")

    # energy bounds over all feasible designs, for the optimality certificate
    def energy_floor(dem: np.ndarray) -> float:
        """Least delivered MWh any feasible design has in a year: the largest the floors imply."""
        if not rules:
            return dfr_target * dem.sum()
        best = 0.0
        for rule in rules:
            covered = np.zeros(HOURS, bool)
            for _, mask in rule_groups(rule):
                covered |= mask
            best = max(best, rule["target"] * (1 - rule.get("tol", 0.0)) * dem[covered].sum())
        return best

    # at the meter, like energy_vec
    floor_mwh = np.array([energy_floor(d) for d in demand_by_year]) * poi
    cap_mwh = np.array([np.minimum(d, plant / poi).sum() for d in demand_by_year]) * poi

    h = highspy.Highs()
    h.setOptionValue("output_flag", True)
    h.setOptionValue("log_to_console", False)
    h.setOptionValue("time_limit", float(payload.get("timeLimitS") or 600))
    # first solve: interior point + crossover (fast on this structure, and leaves a basis);
    # later iterations only change the objective, so primal simplex restarts from that basis
    user_opts = payload.get("highsOptions") or {}
    h.setOptionValue("solver", "ipm")
    h.setOptionValue("run_crossover", "on")
    for key, val in user_opts.items():
        h.setOptionValue(key, val)
    h.cbLogging.subscribe(lambda e: note("highs-log", e.message.rstrip()) if e.message.strip() else None)
    if should_stop is not None:
        def interrupt(e) -> None:
            if should_stop():
                e.interrupt = True
        h.cbIpmInterrupt.subscribe(interrupt)
        h.cbSimplexInterrupt.subscribe(interrupt)

    def describe_timing(z: np.ndarray) -> str:
        paid = [y for y in range(1, n + 1) if z[y] == y]
        return f"tax paid from year {paid[0]}" if paid and paid == list(range(paid[0], n + 1)) else (
            f"tax paid in years {', '.join(map(str, paid))}" if paid else "no tax paid in the PPA term")

    # a starting design (the last sizing, a typical one, or a screening design): its tariff and the
    # years it pays tax start the first solve near the answer. Starting from "tax paid from year 1"
    # instead moves the design a long way in the first solves (about half the time, measured)
    seed = payload.get("seed") or {}
    seed_ok = (isinstance(seed.get("sizes"), dict) and all(isinstance(seed["sizes"].get(k), (int, float)) for k in VAR_KEYS)
               and len(seed.get("deliveredMwh") or []) == n and len(seed.get("exportMwh") or [0.0] * n) == n)
    lam = float(payload.get("tariffGuess") or seed.get("tariff") or 5.0)
    if seed_ok:
        ss = seed["sizes"]
        taxable = reference_taxable(fin, costs, bess, ss, np.asarray(seed["deliveredMwh"], float),
                                    np.asarray(seed.get("exportMwh") or np.zeros(n), float), lam)
        taxed_in = tax_timing(fin, taxable)
        note("highs", f"Start: λ ₹{lam:.4f}/kWh and tax timing from {str(seed.get('from') or 'the screening design')[:80]} "
                      f"(solar {ss['solarMw']:.0f} MW, wind {ss['windMw']:.0f} MW, BESS {ss['bessMw']:.0f} MW; {describe_timing(taxed_in)})")
    else:
        taxed_in = tax_timing(fin, None)
        note("highs", f"Start: λ ₹{lam:.4f}/kWh, tax paid in the year it arises (refined after the first solve)")

    cost_vec, energy_vec, cost_const, energy_w = objective(tariff_weights(fin, taxed_in), lam)
    lp = highspy.HighsLp()
    lp.num_col_ = n_col
    lp.num_row_ = n_row
    lp.col_cost_ = cost_vec - lam * energy_vec
    lp.col_lower_ = col_lo
    lp.col_upper_ = col_hi
    lp.row_lower_ = rlo
    lp.row_upper_ = rhi
    lp.a_matrix_.format_ = highspy.MatrixFormat.kColwise
    lp.a_matrix_.start_ = A.indptr
    lp.a_matrix_.index_ = A.indices
    lp.a_matrix_.value_ = A.data
    h.passModel(lp)

    gap_tol = float(payload.get("gapTol") or 0.002)
    iterations = []
    x = None
    status_text = ""
    lower = -math.inf
    all_cols = np.arange(n_col, dtype=np.int32)
    stopped = None  # (iteration, status) when HiGHS stops an iteration after an earlier one solved
    restart_ipm = False  # set by the days' search: each round starts with interior point

    def dinkelbach(max_it: int, new_objective: bool = False, extra=None) -> None:
        """Dinkelbach iterations from the current λ, each one HiGHS solve; new_objective: the
        objective changed since the last solve (a new phase), so it is set before the first.
        extra(λ, energy_w): further column costs to set before each solve (the days' slack)."""
        nonlocal lam, taxed_in, x, lower, status_text, stopped, cost_vec, energy_vec, cost_const, energy_w
        for k in range(1, max_it + 1):
            it = len(iterations) + 1
            if k > 1 or new_objective:
                cost_vec, energy_vec, cost_const, energy_w = objective(tariff_weights(fin, taxed_in), lam)
                h.changeColsCost(n_col, all_cols, cost_vec - lam * energy_vec)
                if "solver" not in user_opts:
                    # a new phase whose rows or bounds changed a lot: interior point again (from
                    # scratch it is quicker than simplex from a basis far from the new optimum);
                    # a changed objective alone: primal simplex from the last basis
                    fresh = k == 1 and new_objective and restart_ipm
                    h.setOptionValue("solver", "ipm" if fresh else "simplex")
                    if not fresh:
                        h.setOptionValue("simplex_strategy", 4)
            if extra is not None:
                extra(lam, energy_w)
            note("highs", f"Dinkelbach iteration {it}: solving at λ ₹{lam:.4f}/kWh ({describe_timing(taxed_in)})")
            if on_progress:
                on_progress({"iteration": it, "lambda": lam})
            t_it = time.perf_counter()
            h.run()
            if should_stop is not None and should_stop():
                note("highs", f"Stopped in iteration {it}: the run was cancelled")
                raise SolveStopped("The run was cancelled")
            status = h.getModelStatus()
            status_text = h.modelStatusToString(status)
            info = h.getInfo()
            if status != highspy.HighsModelStatus.kOptimal:
                note("highs", f"Iteration {it}: HiGHS stopped with status '{status_text}'")
                if x is not None:
                    stopped = (it, status_text)
                    note("highs", f"The design is iteration {it - 1}'s, solved to optimality at λ ₹{iterations[-1]['lambda']:.4f}/kWh; "
                                  f"its tariff is within ₹{max(0.0, iterations[-1]['tariff'] - lower):.4f}/kWh of the proven lower bound")
                if status == highspy.HighsModelStatus.kInfeasible:
                    note("highs", "No design within the size ranges meets the DFR in every modelled year: widen the ranges or lower the DFR")
                break
            x = np.asarray(h.getSolution().col_value)[:n_col]
            cost = float(cost_vec @ x) + cost_const
            energy = float(energy_vec @ x)
            ratio = cost / energy if energy > 0 else math.inf
            f_val = cost - lam * energy
            # certificate: every feasible design has cost - λ·energy >= f_val, and energy between the
            # DFR floor and full delivery, so no design can have a tariff below `lower`
            e_bound = float(energy_w @ (floor_mwh if f_val <= 0 else cap_mwh))
            lower = lam + f_val / e_bound if e_bound > 0 else -math.inf
            z_old = taxed_in
            dl, ex = yearly(x)
            taxed_in = tax_timing(fin, reference_taxable(fin, costs, bess, sizes_of(x), dl, ex, ratio, yearly_biomass(x),
                                                         yearly_export_revenue(x), plants, yearly_plants(x)))
            timing_same = bool(np.array_equal(z_old, taxed_in))
            z = sizes_of(x)
            iterations.append({
                "iteration": it, "lambda": lam, "tariff": ratio, "lowerBound": lower,
                "simplexIterations": int(info.simplex_iteration_count), "ipmIterations": int(info.ipm_iteration_count),
                "seconds": round(time.perf_counter() - t_it, 2), "sizes": z,
            })
            note("highs", f"Iteration {it} done in {time.perf_counter() - t_it:.1f} s ({info.simplex_iteration_count:,} simplex"
                          f"{f' + {info.ipm_iteration_count} IPM' if info.ipm_iteration_count else ''} iterations): "
                          f"{describe(z)} "
                          f"→ tariff ₹{ratio:.4f}/kWh; proven lower bound ₹{lower:.4f}/kWh (gap ₹{ratio - lower:.4f})"
                          f"{'' if timing_same else '; tax timing updated'}")
            if on_progress:
                on_progress({"iteration": it, "lambda": lam, "tariff": ratio, "lowerBound": lower, "sizes": z})
            lam = ratio
            if ratio - lower <= gap_tol and timing_same:
                break

    max_it = int(payload.get("maxIterations") or 8)
    sale_days = None
    kept_duals = None
    if not met_days_rule:
        dinkelbach(max_it)
    else:
        # ---- the days (saleOnMetDays). A row per day and modelled year: the day's delivery plus a
        # slack u covers the day's need. A day is "met" (slack 0, may sell) or "released" (no row,
        # sells nothing). The search:
        #   1. every day met if it can be, the slack priced per MWh short (a stand-in for the sale a
        #      short day gives up): the days still short are released;
        #   2. solved with those days fixed: a valid design;
        #   3. days the design meets anyway are let sell; days whose requirement costs more than
        #      their sales earn are released, a batch at a time, kept only when the tariff falls.
        day_of = np.arange(HOURS) // 24
        n_rep = len(rep)
        n_days = 365 * n_rep
        need = np.concatenate([np.bincount(day_of, weights=demand_by_year[yi], minlength=365) for yi in range(n_rep)])
        u0 = n_col
        u_cols = np.arange(u0, u0 + n_days, dtype=np.int32)
        h.addCols(n_days, np.zeros(n_days), np.zeros(n_days), need.copy(), 0,
                  np.zeros(n_days, dtype=np.int32), np.zeros(0, dtype=np.int32), np.zeros(0))
        r_start, r_idx = [], []
        pos = 0
        for yi in range(n_rep):
            for d in range(365):
                hrs = np.arange(d * 24, d * 24 + 24)
                cols = np.concatenate([c[hrs] for c in deliver_cols[yi]] + [np.array([u0 + yi * 365 + d])])
                r_start.append(pos)
                r_idx.append(cols)
                pos += cols.size
        idx = np.concatenate(r_idx).astype(np.int32)
        day_row0 = n_row
        need_lo = need * (1 - 1e-6)
        h.addRows(n_days, need_lo, np.full(n_days, highspy.kHighsInf), int(idx.size), np.array(r_start, dtype=np.int32), idx, np.ones(idx.size))
        day_rows = np.arange(day_row0, day_row0 + n_days, dtype=np.int32)
        year_of_day = np.repeat(np.arange(n_rep), 365)
        ex_all = [np.asarray(ex_cols[yi], dtype=np.int32) for yi in range(n_rep)]
        ex_hi = [col_hi[c].copy() for c in ex_all]

        def apply(met: np.ndarray) -> None:
            """met days: the row holds with no slack, sales allowed; the others: no row, no sale."""
            h.changeColsBounds(n_days, u_cols, np.zeros(n_days), np.zeros(n_days))
            h.changeRowsBounds(n_days, day_rows, np.where(met, need_lo, -highspy.kHighsInf), np.full(n_days, highspy.kHighsInf))
            for yi in range(n_rep):
                on = met[yi * 365:(yi + 1) * 365][day_of]
                h.changeColsBounds(int(ex_all[yi].size), ex_all[yi], np.zeros(ex_all[yi].size), np.where(on, ex_hi[yi], 0.0))

        def met_now(xx: np.ndarray) -> np.ndarray:
            got = np.concatenate([np.bincount(day_of, weights=np.minimum(sum(xx[c] for c in deliver_cols[yi]), demand_by_year[yi]), minlength=365)
                                  for yi in range(n_rep)])
            return got >= need_lo - 1e-6

        def said(met: np.ndarray) -> str:
            return "; ".join(f"year {y}: {int(met[yi * 365:(yi + 1) * 365].sum())} days met in full and selling, "
                             f"{365 - int(met[yi * 365:(yi + 1) * 365].sum())} short and not selling" for yi, y in enumerate(rep))

        def snapshot() -> tuple:
            dual = np.asarray(h.getSolution().row_dual).copy()
            return (x.copy(), lam, lower, taxed_in, status_text, dual[day_rows], dual)

        # 1. every day met if it can be: the slack costs slack_mult x the tariff per MWh short
        # (10 x: from different prices of 6 and more the search ends within 0.1% of the same tariff;
        # from a low price it starts with too few days met and stays there)
        slack_mult = float(payload.get("shortDayPrice") or 10.0)

        def slack_cost(lam_now: float, e_w: np.ndarray) -> None:
            h.changeColsCost(n_days, u_cols, slack_mult * lam_now * e_w[year_of_day] * poi)

        note("highs", "Sales only on days the supply is met in full (RfS 8.1.f), at the market price. "
                      f"Step 1: every day met if it can be (a MWh short priced at {slack_mult:g} × the tariff)")
        dinkelbach(min(max_it, 3), extra=slack_cost)
        if x is None or stopped is not None:
            raise LpInputError(f"HiGHS found no design: {status_text}. No design within the size ranges meets the supply "
                               "rules in every modelled year; widen the size ranges or check the rules")
        met = met_now(x)
        dual1 = np.asarray(h.getSolution().row_dual)[day_rows].copy()
        h.changeColsCost(n_days, u_cols, np.zeros(n_days))
        restart_ipm = bool(payload.get("dayIpm", True))

        # 2 and 3. From the days step 1 meets: let sell the days met anyway, release the days whose
        # requirement costs more at the margin (the day row's dual, per MWh, on a share of the day's
        # need) than their sales earn, at most a fifth of a year's days at a time. The first round
        # gives the first valid design; a later round is kept only when the tariff falls.
        share = float(payload.get("releaseShare") or 0.15)
        rounds = int(payload.get("dayRounds") or 4)
        base_x, base_met, base_dual = x.copy(), met.copy(), dual1
        best = None
        for rnd in range(1, rounds + 1):
            mw = last_weights.get("market_w")
            earn = np.concatenate([np.bincount(day_of, weights=base_x[ex_all[yi]] * sale_prices * poi * (mw[yi] if mw is not None else 0.0), minlength=365)
                                   for yi in range(n_rep)])
            more = met_now(base_x) & ~base_met
            score = np.where(base_met, np.abs(base_dual) * need * share - earn, -np.inf)
            released = np.zeros(n_days, dtype=bool)
            for yi in range(n_rep):
                sc = score[yi * 365:(yi + 1) * 365]
                take = [int(i) for i in np.argsort(-sc)[:73] if sc[i] > 0]
                released[yi * 365 + np.array(take, dtype=int)] = True
            trial = (base_met | more) & ~released
            changed = int(more.sum() + released.sum())
            if best is not None and changed < max(4, round(n_days * float(payload.get("dayMinShare") or 0.03))):
                break  # too few days would change to be worth another solve (under 0.1% of the tariff, measured)
            apply(trial)
            note("highs", f"Days, round {rnd}: {int(more.sum())} more days met anyway may sell, {int(released.sum())} dear days released: {said(trial)}")
            dinkelbach(max_it, new_objective=True)
            if x is None or stopped is not None:
                stopped = None
                break
            if best is None or lam < best[2] - 1e-4:
                best = (snapshot(), trial.copy(), lam)
                base_x, base_met, base_dual = x.copy(), trial.copy(), best[0][5]
            else:
                note("highs", f"Round {rnd} did not lower the tariff (₹{lam:.4f} against ₹{best[2]:.4f}): kept the earlier days")
                break
        if best is None:
            raise LpInputError(f"HiGHS found no design with sales only on days the supply is met: {status_text}")
        # the kept design (the last trial may not be it) and its duals, read for the report below
        (x, lam, lower, taxed_in, status_text, _, kept_duals), met, _ = best
        stopped = None
        sale_days = [met[yi * 365:(yi + 1) * 365] for yi in range(n_rep)]
        note("highs", f"Days: {said(met)}; tariff ₹{lam:.4f}/kWh")

    # reporting: DFR per modelled year, curtailment and the DFR shadow price
    def rule_outcome(rule: dict, delivered: np.ndarray, dem: np.ndarray) -> dict:
        if rule["basis"] == "block":
            # each hour on its own: the share of the rule's hours at or above the floor, the
            # lowest hour, and the energy short of the floor (MU at the meter)
            hrs = rule_hours(rule)
            ratio = delivered[hrs] / np.maximum(1e-9, dem[hrs])
            short = np.maximum(0.0, rule["target"] * dem[hrs] - delivered[hrs])
            met_share = float((ratio >= rule["target"] - 1e-6).mean()) if ratio.size else 1.0
            return {"id": rule["id"], "label": rule["label"], "target": rule["target"], "basis": "block",
                    "achieved": float(ratio.min()) if ratio.size else 1.0, "hoursMet": met_share,
                    "shortfallMu": float(short.sum() * poi / 1000), "met": met_share >= 1 - 1e-9,
                    "penaltyMultiple": rule["penalty"], **({"max": rule["max"]} if rule["max"] is not None else {})}
        shares = [float(delivered[mask].sum() / max(1e-9, dem[mask].sum())) for _, mask in rule_groups(rule) if mask.any()]
        achieved = min(shares) if shares else 1.0
        out = {"id": rule["id"], "label": rule["label"], "target": rule["target"], "achieved": achieved,
               "met": achieved >= rule["target"] - 1e-6}
        if rule.get("tol") or rule.get("penalty") is not None:
            # SECI-FDRE-X: the share short that is free, whether the worst month stays within it, and the penalty beyond
            out.update({"tolerance": rule.get("tol", 0.0), "withinTolerance": achieved >= rule["target"] * (1 - rule.get("tol", 0.0)) - 1e-6,
                        "penaltyMultiple": rule.get("penalty")})
        return out

    def block_shortfall(delivered: np.ndarray, dem: np.ndarray) -> float:
        """MWh at the meter short of the time-block floors (each hour: the largest of its rules)."""
        floor = np.zeros(HOURS)
        for rule in block_rules:
            hrs = rule_hours(rule)
            floor[hrs] = np.maximum(floor[hrs], rule["target"] * dem[hrs])
        return float(np.maximum(0.0, floor - delivered).sum() * poi)

    if x is None:
        raise LpInputError(f"HiGHS found no design: {status_text}. No design within the size ranges meets the supply "
                           "rules in every modelled year; widen the size ranges or check the rules")
    duals = kept_duals if kept_duals is not None else (np.asarray(h.getSolution().row_dual) if h.getSolution().dual_valid else None)
    year_rows = []
    for yi, year in enumerate(rep):
        delivered = sum(x[c] for c in deliver_cols[yi])
        dem = demand_by_year[yi]
        monthly_dfr = [float(delivered[MONTH_OF_HOUR == m].sum() / max(1e-9, dem[MONTH_OF_HOUR == m].sum())) for m in range(12)]
        base = n_size + yi * per_year
        row = {
            "year": year,
            "dfr": float(delivered.sum() / dem.sum()),
            "minMonthlyDfr": min(monthly_dfr),
            "deliveredMu": float(delivered.sum() * poi / 1000),
            "exportMu": float(x[base + 4 * HOURS + t].sum() * poi / 1000) if sell else 0.0,
            # the days met in full, which alone may sell (saleOnMetDays)
            **({"saleDays": int(sale_days[yi].sum()), "shortDays": int(365 - sale_days[yi].sum())} if sale_days is not None else {}),
        }
        if has_bio:
            row["biomassMu"] = float(x[bio_cols[yi]].sum() / 1000)
        for pl in plants:
            row[f"{pl['id']}Mu"] = float(x[pl["cols"][yi]].sum() / 1000)
        if non_green:
            non_re = sum(float(x[pl["cols"][yi]].sum()) for pl in non_green)
            row["greenShare"] = 1 - non_re / max(1e-9, float(delivered.sum()))
        if sell and (ppa_first or price_series is not None):
            # sold while the PPA still had room: should be nil with ppaFirst
            room = np.maximum(0.0, np.minimum(dem, plant / poi) - delivered)
            row["divertedMu"] = float(np.minimum(x[ex_cols[yi]], room).sum() * poi / 1000)
        if rules:
            row["rules"] = [rule_outcome(rule, delivered, dem) for rule in rules]
        if block_rules:
            row["blockShortfallMu"] = block_shortfall(delivered, dem) / 1000
        if has_buy:
            row["purchaseMu"] = float(x[buy_cols[yi]].sum() * poi / 1000)
        if mp_cols[yi]:
            row["monthlyPenaltyMu"] = float(sum(x[c] for c, _m, _r in mp_cols[yi]) * poi / 1000)
        year_rows.append(row)
    dfr_price = None
    if duals is not None:
        # tariff change for +1 percentage point of DFR in every binding row
        bump = 0.0
        for row, year, m, _rule in dfr_rows:
            dem = demand_by_year[rep.index(year)]
            share = dem.sum() if m < 0 else dem[MONTH_OF_HOUR == m].sum()
            bump += abs(duals[row]) * 1e-3 * 0.01 * share  # row is in GWh
        energy = float(energy_vec @ x)
        dfr_price = bump / energy if energy > 0 else None
        binding = [f"year {y}{'' if m < 0 else ' ' + str(m + 1)}{'' if rid == 'dfr' else ' (' + rid + ')'}"
                   for row, y, m, rid in dfr_rows if abs(duals[row]) > 1e-9]
        if binding:
            note("highs", f"DFR binds in {', '.join(binding)}; +1 percentage point of DFR would add ≈ ₹{dfr_price:.4f}/kWh to the tariff")

    sizes = sizes_of(x)
    seconds = time.perf_counter() - started
    note("highs", f"{'Stopped' if stopped else 'Optimal'} after {len(iterations)} Dinkelbach iteration{'s' if len(iterations) != 1 else ''} in {seconds:.1f} s: "
                  f"{describe(sizes)} "
                  f"· 25-year tariff ₹{lam:.4f}/kWh (no design can be below ₹{lower:.4f}/kWh)")
    if stopped:
        status_text = (f"{stopped[1]} in iteration {stopped[0]}; design of iteration {stopped[0] - 1} "
                       f"(within ₹{max(0.0, lam - lower):.3f}/kWh of the best possible)")
    result = {
        "ok": True,
        "status": status_text,
        "stoppedEarly": bool(stopped),
        "sizes": sizes,
        "tariff": lam,
        "lowerBound": lower,
        "iterations": iterations,
        "years": rep,
        "perYear": year_rows,
        "dfrPricePerPoint": dfr_price,
        "model": {"columns": n_col, "rows": n_row, "nonzeros": int(A.nnz), "mode": mode},
        "ppaFirst": ppa_first,
        # saleDayMask: each modelled year's 365 days, "1" where the day is met in full and sells (the
        # 15-minute dispatch starts from them)
        **({"saleOnMetDays": True, "saleDays": [int(a.sum()) for a in sale_days],
            "saleDayMask": ["".join("1" if v else "0" for v in a) for a in sale_days]} if sale_days is not None else {}),
        "exportSources": "solar" if solar_only else "all",
        "plants": [{"id": pl["id"], "green": pl["green"]} for pl in plants],
        "greenShareMin": green_min if non_green else None,
        "evacuationEfficiency": poi,
        **({"purchase": {"maxShare": buy_share}} if has_buy else {}),
        "sites": {"split": split},
        "seconds": round(seconds, 2),
        "log": lines,
    }
    if payload.get("returnLifetime"):
        # every PPA year (interpolated between modelled years), for the browser's financial model
        dl, ex = yearly(x)
        bio_y = yearly_biomass(x)
        rev_y = yearly_export_revenue(x)
        plant_y = yearly_plants(x)
        short_y = (weights @ np.array([block_shortfall(sum(x[c] for c in deliver_cols[yi]), demand_by_year[yi]) for yi in range(len(rep))])
                   if block_rules else None)
        if rev_y is None:
            rev_y = ex * surplus_price * RS_CR_PER_MWH_AT_1RS
        buy_mwh_y = buy_cost_y = None
        if has_buy:
            buy_mwh_y = weights @ np.array([float(x[c].sum()) * poi for c in buy_cols])
            buy_cost_y = (weights @ np.array([RS_CR_PER_MWH_AT_1RS * float(x[c] @ buy_price) for c in buy_cols])) * buy_esc
        mp_y = weights @ np.array([sum(float(x[c]) for c, _m, _r in ym) * poi for ym in mp_cols]) if month_pen_rules else None
        if mp_y is not None:
            # the energy short beyond the monthly tolerance is penalised as a time-block shortfall is
            short_y = mp_y if short_y is None else short_y + mp_y
        buyer_y = None
        if priced_share:
            # sales in the hours where the buyer's share of the tariff is below the market price
            # went to the buyer at that share (it has the first right); the rest to the market
            lw = last_weights
            mk_mwh, mk_rev, buy_mwh = [], [], []
            for yi, c in enumerate(ex_cols):
                e = np.asarray(x[c], float) * poi
                buyer = np.isfinite(share_val) & (sale_prices > sale_cap_of(yi, lw["lam"], lw["energy_w"], lw["market_w"]))
                mk_mwh.append(float(e[~buyer].sum()))
                mk_rev.append(RS_CR_PER_MWH_AT_1RS * float(sale_prices[~buyer] @ e[~buyer]))
                buy_mwh.append(float(e[buyer].sum()))
            ex = weights @ np.array(mk_mwh)
            rev_y = (weights @ np.array(mk_rev)) * (surplus_esc if price_series is not None else 1.0)
            buyer_y = weights @ np.array(buy_mwh)
            result["buyerExcessShare"] = float(np.nanmin(np.where(np.isfinite(share_val), share_val, np.nan)))
        result["lifetime"] = [
            {
                "year": y,
                "demandMwh": float(demand.sum() * year_factors(y, fin, bess)["demandFactor"]),
                "deliveredMwh": float(dl[y - 1]),
                "exportMwh": float(ex[y - 1]),
                "exportRevenueCr": float(rev_y[y - 1]),
                "biomassMwh": float(bio_y[y - 1]) if bio_y is not None else 0.0,
                **{f"{pid}Mwh": float(v[y - 1]) for pid, v in plant_y.items()},
                **({"blockShortfallMwh": float(short_y[y - 1])} if short_y is not None else {}),
                **({"monthlyPenaltyMwh": float(mp_y[y - 1])} if mp_y is not None else {}),
                **({"purchaseMwh": float(buy_mwh_y[y - 1]), "purchaseCostCr": float(buy_cost_y[y - 1])} if has_buy else {}),
                **({"buyerExcessMwh": float(buyer_y[y - 1])} if buyer_y is not None else {}),
            }
            for y in range(1, n + 1)
        ]
    if payload.get("returnHourly"):
        # hour-by-hour dispatch of the first modelled year (year 1)
        f = year_factors(rep[0], fin, bess)
        base = n_size
        c_dir, c_ch, c_dis, c_soc = (base + b * HOURS + t for b in range(4))
        e_mwh = float(x[E_COL] * e_scale)
        sgen = solar_cf * f["solarFactor"] * loss * sizes["solarMw"]
        wgen = wind_cf * f["windFactor"] * loss * sizes["windMw"]
        bgen = x[bio_cols[0]] if has_bio else np.zeros(HOURS)
        pgen = {pl["id"]: x[pl["cols"][0]] for pl in plants}
        exp = x[base + 4 * HOURS + t] if sell else np.zeros(HOURS)
        h_ch, h_dis, h_dir = x[c_ch], x[c_dis], x[c_dir]
        if split:
            # both batteries together: charge, discharge and charge level are summed
            c_lB, c_disB, c_socB = (base + (SPLIT_BLOCK + b) * HOURS + t for b in range(3))
            site = {
                "chargeSolarSite": x[c_ch], "chargeWindSite": x[c_lB],
                "dischargeSolarSite": x[c_dis], "dischargeWindSite": x[c_disB],
            }
            h_ch = x[c_ch] + x[c_lB]
            h_dis = x[c_dis] + x[c_disB]
            e_mwh = sizes["bessMwh"]
            soc_u = x[c_soc] + x[c_socB]
        elif rules:
            # Tender to Bid: an hour that both charges and discharges (an LP tie: the energy would
            # be curtailed anyway) is shown as its net, with the same state of charge and delivery
            h_ch, h_dis, h_dir = net_battery(h_ch, h_dis, h_dir, eta)
        bought = x[buy_cols[0]] if has_buy else np.zeros(HOURS)
        curtail = np.maximum(0.0, sgen + wgen + bgen + bought + sum(pgen.values(), np.zeros(HOURS)) - h_dir - h_ch - exp)
        if not split:
            soc_u = x[c_soc]
        soc = (soc_u + min_soc * e_mwh * f["bessFactor"]) / e_mwh if e_mwh > 1e-9 else np.zeros(HOURS)
        r2 = lambda a: np.round(np.asarray(a, float), 2).tolist()
        result["hourly"] = {
            "year": rep[0],
            "demand": r2(demand_by_year[0]),
            "solar": r2(sgen), "wind": r2(wgen), "biomass": r2(bgen),
            "direct": r2(h_dir), "charge": r2(h_ch), "discharge": r2(h_dis),
            "export": r2(exp), "curtail": r2(curtail), "soc": np.round(soc, 4).tolist(),
            **({"purchase": r2(x[buy_cols[0]])} if has_buy else {}),
            **{pid: r2(v) for pid, v in pgen.items()},
        }
        if split:
            result["hourly"].update({k: r2(v) for k, v in site.items()})
        if price_series is not None:
            result["hourly"]["price"] = np.round(price_series, 3).tolist()
        if priced_share:
            # the most a MWh sold earns in each hour of year 1 (Rs/kWh): a share of the tariff where the
            # buyer has the first right (Amendment-03's Solar Hours), else no cap (null)
            cap = np.where(np.isfinite(share_val), share_val * result["tariff"], np.nan)
            result["hourly"]["saleCap"] = [None if np.isnan(v) else round(float(v), 4) for v in cap]
    if payload.get("returnDispatch"):
        # every modelled year hour by hour, for the workbook's dispatch sheets (web/lib/dispatchSheets.js):
        # the inputs and the optimiser's three choices; the rest is formulas there. Solar, wind and a
        # battery on one site, delivering a flat contract, with no other loss before the bus.
        flat = bool(np.allclose(demand, plant)) and all(abs(year_factors(y, fin, bess)["demandFactor"] - 1) < 1e-12 for y in rep)
        if has_bio or plants or split or not flat or abs(loss - 1) > 1e-12:
            note("highs", "The workbook's hour-by-hour sheets are for solar, wind and a battery on one site with a flat contract: not written")
        else:
            peak_rule = next((r for r in block_rules if r["hours"] == "peak"), None)
            off_rule = next((r for r in block_rules if r["hours"] == "offpeak"), None)
            # Amendment-03: Solar Hours (with the most the buyer takes) and Remaining Hours instead of off-peak
            sol_rule = next((r for r in block_rules if r["hours"] == "solar"), None)
            rem_rule = next((r for r in block_rules if r["hours"] == "remaining"), None)
            amd3 = bool(peak_rule and sol_rule and rem_rule) and not off_rule
            off_rule = off_rule or (rem_rule if amd3 else None)
            blocks = bool(peak_rule and off_rule)
            r6 = lambda a: np.round(np.asarray(a, float), 6).tolist()  # noqa: E731
            result["dispatch"] = {
                "solar": bool(sizes_of(x)["solarMw"] > 1e-9), "wind": bool(sizes_of(x)["windMw"] > 1e-9), "sell": bool(sell), "blocks": blocks,
                "contract": float(plant), "poi": float(poi), "eta": float(eta),
                "minSoc": min_soc, "maxSoc": max_soc, "initSoc": init_soc,
                "peakFloor": float(peak_rule["target"]) if blocks else 0.0, "offFloor": float(off_rule["target"]) if blocks else 0.0,
                "solarCf": r6(solar_cf), "windCf": r6(wind_cf),
                "peak": peak_mask.astype(int).tolist() if blocks else None,
                **({"solarHours": rule_hours(sol_rule).astype(int).tolist(), "solarFloor": float(sol_rule["target"]),
                    "solarMax": float(sol_rule["max"]) if sol_rule["max"] is not None else 1.0} if amd3 else {}),
                "weights": np.round(weights, 9).tolist(),
                "byYear": [
                    {"year": int(y), "bf": float(year_factors(y, fin, bess)["bessFactor"]),
                     "charge": r6(x[battery_cols[yi][0]]), "discharge": r6(x[battery_cols[yi][1]]),
                     "sold": r6(x[ex_cols[yi]]) if sell else None}
                    for yi, y in enumerate(rep)
                ],
            }
    return result
