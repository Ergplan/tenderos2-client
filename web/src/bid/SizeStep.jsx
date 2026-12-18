import React, { useMemo, useState } from "react";
import { CheckCircle2, Loader2, Square, TriangleAlert, XCircle, Zap } from "lucide-react";
import * as E from "../rtc/engine";
import { LiveChart } from "../rtc/charts";
import { DATA_COLORS } from "../chartTheme";
import { Section, Stat, nf, pf } from "../rtc/ui";
import { SIZE_KEY, SOURCES, anyMask, energyMix, hasD15, marketLabel, peakMask, plantMw, sizesAtMax, usesD15 } from "./model";
import { SOURCE_COLORS } from "./SourcesStep";
import Checklist, { BidderInputs } from "./Checklist";
import Dispatch15 from "./Dispatch15";
import { hourSankeyHtml } from "./hourSankey";
import { getTheme } from "../theme";

function ComplianceTable({ lp }) {
  const years = lp.perYear || [];
  const rules = years[0]?.rules || [];
  if (!rules.length) return null;
  return (
    <div className="bid-compliance" data-testid="bid-compliance">
      <div className="bid-compliance-row head"><span>Supply floor</span><span>Floor (of contracted MW)</span>{years.map((y) => <span key={y.year}>Year {y.year}</span>)}</div>
      {rules.map((r, i) => (
        <div key={r.id} className="bid-compliance-row">
          <span>{r.label || r.id}</span>
          <span>{pf(r.target, 1)}{r.max != null ? ` to ${pf(r.max, 1)}` : ""}{r.tolerance ? ` (${pf(r.tolerance, 0)} free)` : ""}</span>
          {years.map((y) => {
            const o = y.rules[i];
            // a time-block floor: met in every block (with the lowest block's supply), or the share
            // of blocks at the floor and the energy short, which the penalty pays for
            if (o.basis === "block") {
              return <span key={y.year} className={o.met ? "ok" : o.penaltyMultiple != null ? "warn" : "bad"} title={`${nf(o.shortfallMu, 2)} MU short; lowest block ${pf(o.achieved, 1)} of contracted capacity`}>
                {o.met ? <CheckCircle2 size={12} /> : <XCircle size={12} />} {o.met
                  ? `Met in every block (lowest ${pf(o.achieved, 1)})`
                  : `Met in ${pf(o.hoursMet, 1)} of blocks; ${nf(o.shortfallMu, 1)} MU short${o.penaltyMultiple != null ? ", penalty paid" : ""}`}</span>;
            }
            // a monthly reconciliation with a free share (SECI-FDRE-X): within it no penalty; beyond it the penalty is paid
            if (o.tolerance != null || o.penaltyMultiple != null) {
              const cls = o.met ? "ok" : o.withinTolerance || o.penaltyMultiple != null ? "warn" : "bad";
              return <span key={y.year} className={cls} title="The worst month's share of its peak energy">{o.met ? <CheckCircle2 size={12} /> : <TriangleAlert size={12} />} {pf(o.achieved, 1)}{o.met ? "" : o.withinTolerance ? ", within the free share" : o.penaltyMultiple != null ? ", penalty paid beyond the free share" : ""}</span>;
            }
            return <span key={y.year} className={o.met ? "ok" : "bad"}>{o.met ? <CheckCircle2 size={12} /> : <XCircle size={12} />} {pf(o.achieved, 1)}</span>;
          })}
        </div>
      ))}
    </div>
  );
}

const DISPATCHABLE = ["biomass", "thermal", "hydro"];

/**
 * A week of the year-1 hourly dispatch. The stacked areas are the supply to the PPA, split by
 * source (direct delivery shared by each source's output that hour, plus battery discharge) with
 * market sales on top; the dashed lines are what biomass, thermal and hydro actually generated
 * (their output also charges the battery). The tooltip gives the hour's full balance.
 */
function DispatchWeek({ hourly, peak, market, peakAny, sizes, rules = [], solarMask = null }) {
  // a tender with time-block floors (SECI RTC-TM): the hover is a see-through Sankey of the hour
  const sankey = rules.some((r) => r.basis === "block");
  const [week, setWeek] = useState(0);
  const option = useMemo(() => {
    if (!hourly) return null;
    const start = week * 168;
    const end = Math.min(E.HOURS, start + 168);
    const idx = Array.from({ length: end - start }, (_, i) => start + i);
    const gens = ["solar", "wind", "hydro", "biomass", "thermal"].filter((k) => hourly[k]);
    const title = (k) => SOURCES.find((x) => x.id === k)?.title || k;
    const split = (key) => idx.map((t) => {
      const g = gens.reduce((a, k) => a + hourly[k][t], 0);
      return g > 0 ? Number(((hourly.direct[t] * hourly[key][t]) / g).toFixed(2)) : 0;
    });
    const labels = idx.map((t) => `${E.MONTHS[E.MONTH_OF_HOUR[t]]} ${String(E.HOUR_OF_DAY[t]).padStart(2, "0")}h`);
    // the peak hours of the year, hour by hour (a plan may pick different hours each day)
    const pm = peakAny ? (peak.windows?.length ? anyMask(peak) : new Uint8Array(E.HOURS)) : peakMask(peak);
    const isPeak = (t) => pm[t] === 1;
    const areas = [];
    idx.forEach((t, i) => {
      if (isPeak(t) && (i === 0 || !isPeak(idx[i - 1]))) {
        let j = i;
        while (j + 1 < idx.length && isPeak(idx[j + 1])) j += 1;
        areas.push([{ xAxis: labels[i] }, { xAxis: labels[j] }]);
      }
    });
    const stack = (name, data, color) => ({ name, type: "line", stack: "supply", areaStyle: { color, opacity: 0.75 }, lineStyle: { width: 0 }, symbol: "none", itemStyle: { color }, data });
    const dispatchable = gens.filter((k) => DISPATCHABLE.includes(k));
    const row = (label, value, note = "") => `<div style="display:flex;gap:14px;justify-content:space-between"><span>${label}</span><b>${nf(value, 0)} MW${note ? ` <span style="font-weight:400;opacity:.7">${note}</span>` : ""}</b></div>`;
    const head = (text) => `<div style="margin-top:6px;opacity:.6;font-size:11px;text-transform:uppercase;letter-spacing:.08em">${text}</div>`;
    const tooltip = (params) => {
      const t = idx[params[0]?.dataIndex ?? 0];
      if (t === undefined) return "";
      if (sankey) {
        return hourSankeyHtml(hourly, t, {
          gens, titles: { ...Object.fromEntries(gens.map((k) => [k, title(k)])), bess: "Battery" },
          colors: { ...SOURCE_COLORS, ppa: "#d4ff3f", surplus: DATA_COLORS.surplus },
          rules, peakHour: isPeak, solarHour: (h) => Boolean(solarMask?.[h]), label: labels[t - start], mode: getTheme(),
        });
      }
      const parts = [`<b>${labels[t - start]}</b>`, head("Output")];
      for (const k of gens) {
        const mw = sizes?.[SIZE_KEY[k]] || 0;
        parts.push(row(title(k), hourly[k][t], DISPATCHABLE.includes(k) && mw > 0 ? `${pf(hourly[k][t] / mw, 0)} of ${nf(mw, 0)} MW` : ""));
      }
      parts.push(head("Uses"));
      parts.push(row("To the PPA directly", hourly.direct[t]));
      parts.push(row("Battery charging", hourly.charge[t]));
      if (hourly.export[t] > 0.5) parts.push(row(market ? `Sold on IEX ${market}` : "Sold", hourly.export[t]));
      parts.push(row("Curtailed", hourly.curtail[t]));
      parts.push(head("Supply to the PPA"));
      parts.push(row("Battery discharging", hourly.discharge[t], hourly.soc ? `state of charge ${pf(hourly.soc[t], 0)}` : ""));
      parts.push(row("Delivered", hourly.direct[t] + hourly.discharge[t], `contracted ${nf(hourly.demand[t], 0)} MW`));
      if (hourly.evacLoss) parts.push(row("Transformer and line losses", hourly.evacLoss[t], "33 kV bus to the meter"));
      return parts.join("");
    };
    return {
      animation: false,
      grid: { left: 56, right: 16, top: 34, bottom: 46 },
      legend: { top: 0, right: 0 },
      tooltip: sankey
        ? { trigger: "axis", formatter: tooltip, backgroundColor: "rgba(14,14,14,0.42)", borderColor: "rgba(255,255,255,0.14)", padding: [8, 10],
          textStyle: { color: "#f4f4f1" }, extraCssText: "backdrop-filter: blur(5px); -webkit-backdrop-filter: blur(5px); box-shadow: none;", confine: true }
        : { trigger: "axis", formatter: tooltip },
      xAxis: { type: "category", data: labels, axisLabel: { interval: 23 } },
      yAxis: [{ type: "value", name: "MW" }, { type: "value", name: "₹/kWh", min: 0, splitLine: { show: false }, show: Boolean(hourly.price) }],
      series: [
        { ...stack(`${title("solar")} to PPA`, split("solar"), DATA_COLORS.solar), markArea: { silent: true, itemStyle: { color: "rgba(212,255,63,0.06)" }, data: areas } },
        ...gens.filter((k) => k !== "solar").map((k) => stack(`${title(k)} to PPA`, split(k), SOURCE_COLORS[k])),
        stack("Battery to PPA", idx.map((t) => hourly.discharge[t]), DATA_COLORS.bess),
        stack(market ? `Sold on IEX ${market}` : "Sold as surplus", idx.map((t) => hourly.export[t]), DATA_COLORS.surplus),
        ...dispatchable.map((k) => ({ name: `${title(k)} output`, type: "line", symbol: "none", data: idx.map((t) => hourly[k][t]), lineStyle: { color: SOURCE_COLORS[k], type: "dashed", width: 1.6 }, itemStyle: { color: SOURCE_COLORS[k] } })),
        ...(hourly.price ? [{ name: `IEX ${market} price`, type: "line", yAxisIndex: 1, symbol: "none", data: idx.map((t) => hourly.price[t]), lineStyle: { color: "#f2b84b", width: 1.2 }, itemStyle: { color: "#f2b84b" } }] : []),
        { name: "Charging", type: "bar", data: idx.map((t) => -hourly.charge[t]), itemStyle: { color: "rgba(169,139,255,0.45)" }, barWidth: "90%" },
        { name: "Contracted supply", type: "line", step: "middle", data: idx.map((t) => hourly.demand[t]), lineStyle: { color: "#f4f4f1", type: "dashed", width: 1 }, itemStyle: { color: "#f4f4f1" }, symbol: "none" },
      ],
    };
  }, [hourly, week, peak, market, peakAny, sizes, rules, solarMask, sankey]);
  if (!hourly) return <p className="rtc-note">Run the sizing again to see the hour-by-hour dispatch (it is not kept when the page reloads).</p>;
  return (
    <div className="rtc-card">
      <div className="rtc-card-head">
        <span>Year-1 dispatch · week {week + 1}{peakAny ? "" : " · peak window shaded"} · areas: supply to the PPA by source · dashed: plant output{sankey ? " · hover an hour: how it meets its block's floor" : ""}</span>
        <input type="range" min="0" max="51" value={week} onChange={(e) => setWeek(Number(e.target.value))} aria-label="Week of the year" />
      </div>
      <LiveChart option={option} height={300} />
    </div>
  );
}

/** Largest hour-to-hour change and the average daily swing (max − min) of a plant's output, as shares of its capacity. */
function rampStats(series, mw) {
  let maxStep = 0;
  for (let t = 1; t < series.length; t += 1) maxStep = Math.max(maxStep, Math.abs(series[t] - series[t - 1]) / mw);
  let swing = 0;
  const days = Math.floor(series.length / 24);
  for (let d = 0; d < days; d += 1) {
    const day = series.slice(d * 24, d * 24 + 24);
    swing += (Math.max(...day) - Math.min(...day)) / mw;
  }
  return { maxStep, swing: days ? swing / days : 0 };
}

/** Step 4: the least-tariff plant from the bidder's sources that meets every tender requirement. */
/** Separate sites: each site's battery, as HiGHS split it. */
function SplitSites({ lp }) {
  const z = lp.sizes;
  const share = z.bessMw > 1e-6 ? z.bessWindSiteMw / z.bessMw : 0;
  const hours = (mwh, mw) => (mw > 0.5 ? ` · ${nf(mwh / mw, 1)} h` : "");
  return (
    <div className="rtc-grid rtc-grid-3 bid-split" data-testid="bid-split-sites">
      <Stat label="Battery at the solar site" value={`${nf(z.bessSolarSiteMw, 0)} MW / ${nf(z.bessSolarSiteMwh, 0)} MWh`} detail={`charges from solar only${hours(z.bessSolarSiteMwh, z.bessSolarSiteMw)}`} />
      <Stat label="Battery at the wind site" value={`${nf(z.bessWindSiteMw, 0)} MW / ${nf(z.bessWindSiteMwh, 0)} MWh`} detail={`charges from wind only${hours(z.bessWindSiteMwh, z.bessWindSiteMw)}`} />
      <Stat label="Split between the sites" value={`${nf(share * 100, 0)}% at the wind site`} detail="of the battery MW, decided by HiGHS" />
    </div>
  );
}

export default function SizeStep({ state, terms, run, startSizing, stopSizing, startDispatch15, hourly, goto, prices, missing, dispatch15 = true, workbook = null, keepDispatch15 = null }) {
  const lp = state.lp;
  const mix = useMemo(() => energyMix(hourly), [hourly]);
  const running = Boolean(run?.active);
  const atMax = lp ? sizesAtMax(lp, state, terms) : [];
  const total = plantMw(state, terms);
  const on = SOURCES.filter((src) => state.sources[src.id]);
  return (
    <>
      <section className="optimize-bar">
        <div>
          <span className="rtc-index">4</span>
          <h2>Least-tariff plant</h2>
          <p>
            HiGHS sizes {on.map((s) => s.title.toLowerCase()).join(", ") || "nothing"} for {nf(total || 0, 0)} MW {terms.supplyLabel ? `of ${terms.supplyLabel}` : "round the clock"}, hour by hour over the PPA years,
            {terms.rules.length
              ? <> so that {terms.rules.map((r) => r.sizingText || (r.tolerance != null ? `${r.label.toLowerCase()} holds` : `${r.label.toLowerCase()} ≥ ${pf(r.target, 0)}`)).join(", ")}{terms.greenMin && state.sources.thermal ? ` and green share ≥ ${pf(terms.greenMin, 0)}` : ""} every year,</>
              : " once the tender's supply floor is known (this tender states none the sizing can use),"}
            {" "}at the lowest {terms.years || state.fin.years}-year tariff for a {pf(state.fin.targetEquityIrr || 0, 1)} equity IRR.
            {state.market.sell ? (terms.saleText ? ` ${terms.saleText(marketLabel(state, prices))}` : ` ${terms.sale === "mandated_solar" ? "Solar surplus" : "Surplus"} is sold at ${marketLabel(state, prices)} after the PPA.`) : " Nothing is sold outside the PPA."}
          </p>
          {missing.length > 0 && <ul className="bid-warnings">{missing.slice(0, 6).map((m) => <li key={m}><TriangleAlert size={12} /> {m}</li>)}</ul>}
        </div>
        <div className="optimize-bar-actions">
          {running
            ? <button type="button" className="secondary" onClick={stopSizing}><Square size={14} /> Stop</button>
            : <button type="button" className="primary optimize-go" onClick={startSizing} disabled={missing.length > 0} data-testid="bid-size-again"><Zap size={16} /> {lp ? "Size again" : "Size the plant"}</button>}
        </div>
      </section>

      {(running || run?.log?.length > 0) && (
        <div className="bid-console" data-testid="bid-console">
          <div className="bid-console-head">
            {running ? <><Loader2 className="spin" size={13} /> Solving{run.iteration ? ` · iteration ${run.iteration}` : ""}{run.tariff ? ` · ₹${nf(run.tariff, 4)}/kWh` : ""}</> : run.error ? <><TriangleAlert size={13} /> {run.error}</> : <><CheckCircle2 size={13} /> Solved</>}
            <span className="rtc-note">{nf(((run.finished || Date.now()) - run.started) / 1000, 0)} s</span>
          </div>
          <pre>{run.log.slice(-14).map((l) => `${String(Math.round(l.t / 1000)).padStart(4)} s  ${l.msg}`).join("\n")}</pre>
        </div>
      )}

      {lp && (
        <>
          {atMax.length > 0 && (
            <div className="alert" data-testid="bid-at-max">
              <TriangleAlert size={14} /> {atMax.map((k) => SOURCES.find((x) => x.id === k).title).join(", ")} ended at the largest capacity you allowed: the optimizer would build more. Raise the limit on Supply sources if more is available.
            </div>
          )}
          <Section index="4.1" title="Plant" note={`HiGHS · ${lp.status} · ${nf(lp.seconds, 0)} s · years modelled ${lp.years.join(", ")}`}
            actions={<button type="button" className="primary" onClick={() => goto("finance")}>Financials <Zap size={14} /></button>}>
            <div className="rtc-grid rtc-grid-4 bid-sizes" data-testid="bid-sizes">
              {on.filter((s) => s.id !== "bess").map((s) => {
                const mw = Math.max(0, lp.sizes[SIZE_KEY[s.id]] || 0);
                const mu = lp.perYear?.[0]?.[`${s.id}Mu`];
                const ramp = hourly?.[s.id] && mw > 0.5 && ["biomass", "thermal"].includes(s.id) ? rampStats(hourly[s.id], mw) : null;
                const dcAc = s.id === "solar" ? state.src.solar.dcAc : null;
                return <Stat key={s.id} label={s.title} value={`${nf(mw, 0)} ${s.id === "solar" ? "MWac" : "MW"}`} detail={[dcAc ? `${nf(mw * dcAc, 0)} MWp (DC:AC ${nf(dcAc, 2)})` : null, `${nf(mw / (total || 1), 2)} × contracted`, mu !== undefined ? `${nf(mu, 0)} MU in year 1` : null,
                  ramp ? `largest hourly change ${nf(ramp.maxStep * 100, 0)}% · daily swing ${nf(ramp.swing * 100, 0)}%` : null].filter(Boolean).join(" · ")} />;
              })}
              {state.sources.bess && <Stat label="Battery" value={`${nf(lp.sizes.bessMw, 0)} MW / ${nf(lp.sizes.bessMwh, 0)} MWh`} detail={lp.sizes.bessMw > 0 ? `${nf(lp.sizes.bessMwh / lp.sizes.bessMw, 1)} h` : "none"} />}
              <Stat label="25-year tariff (HiGHS)" value={`₹${nf(lp.tariff, 3)}/kWh`} detail={`no design below ₹${nf(lp.lowerBound, 3)}`} />
            </div>
            {lp.sites?.split && <SplitSites lp={lp} />}
            <ComplianceTable lp={lp} />
          </Section>
          <Checklist state={state} terms={terms} lp={lp} index="4.2" />
          <BidderInputs state={state} prices={prices} index="4.3" />
          <Section index="4.4" title="Year-1 energy" note="Where the contracted supply came from">
            {hourly && (
              <div className="rtc-grid rtc-grid-4">
                <Stat label="Contracted (100%)" value={`${nf(mix.demand / 1000, 0)} MU`} />
                {on.filter((s) => s.id !== "bess").map((s) => <Stat key={s.id} label={s.title} value={`${nf(Math.max(0, mix[s.id]) / 1000, 0)} MU`} detail={pf(Math.max(0, mix[s.id]) / mix.demand, 1)} />)}
                {state.sources.bess && <Stat label="Battery" value={`${nf(mix.battery / 1000, 0)} MU`} detail={pf(mix.battery / mix.demand, 1)} />}
                <Stat label="Not supplied" value={`${nf(mix.unmet / 1000, 0)} MU`} detail={pf(mix.unmet / mix.demand, 1)} />
                {lp.buyerExcessShare && terms.saleTariffShare != null ? (
                  // the buyer's first right to every sale at a share of the tariff (DMRC ORE/01)
                  <Stat label="Sold beyond the PPA" value={`${nf(mix.export / 1000, 0)} MU`}
                    detail={`${nf((lp.lifetime?.[0]?.buyerExcessMwh || 0) / 1000, 0)} MU to the buyer at ${pf(lp.buyerExcessShare, 0)} of the tariff · ${nf((lp.lifetime?.[0]?.exportMwh || 0) / 1000, 0)} MU ${lp.market ? `on IEX ${lp.market}` : "in the market"}`} />
                ) : <Stat label={lp.market ? `Sold on IEX ${lp.market}` : "Sold in the market"} value={`${nf(mix.export / 1000, 0)} MU`}
                  detail={mix.export > 0 ? `₹${nf(lp.market ? mix.exportRevenueCr : (mix.export * (lp.flatPrice || 0)) / 1e4, 0)} cr · ₹${nf(lp.market ? (mix.exportRevenueCr * 1e4) / mix.export : lp.flatPrice, 2)}/kWh realised` : "nothing sold"} />}
                <Stat label="Curtailed" value={`${nf(mix.curtail / 1000, 0)} MU`} />
                {lp.perYear?.[0]?.saleDays !== undefined && (
                  <Stat label="Days met in full, selling" value={`${lp.perYear[0].saleDays} of 365`}
                    detail={`${lp.perYear[0].shortDays} days fall short (within the free share) and sell nothing: a sale on a short day is a breach`} />
                )}
              </div>
            )}
            <DispatchWeek hourly={hourly} peak={terms.peak} market={lp.market} peakAny={terms.peakAny} sizes={lp.sizes} rules={terms.rules || []} solarMask={terms.solar?.mask || null} />
          </Section>
        </>
      )}
      {lp && !lp.sites?.split && dispatch15 && <Dispatch15 lp={lp} start={startDispatch15} workbook={workbook} onDone={keepDispatch15} />}
      {lp && keepDispatch15 && hasD15(lp) && (
        <p className="rtc-note bid-hint" data-testid="bid-d15-kept">
          The financial model {usesD15(lp) ? "takes" : "can take"} every year's supply, sale, bought power and shortfall from this 15-minute dispatch (Financial model step).
        </p>
      )}
      {lp?.sites?.split && <p className="rtc-note bid-hint" data-testid="bid-d15-split">The 15-minute dispatch models one battery site; it is not available yet for separate solar and wind sites. The hourly sizing above models both sites.</p>}
      {!lp && !running && <p className="rtc-note bid-hint">Size the plant to see the least-tariff design, the tender conditions it meets and the dispatch.</p>}
    </>
  );
}
