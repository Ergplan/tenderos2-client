import React from "react";
import { CheckCircle2, CircleMinus, Info, XCircle } from "lucide-react";
import { Section, nf, pf } from "../rtc/ui";
import { SourceChip } from "./RequirementsStep";
import { hourRanges } from "../seci/peakPrices";
import { FINANCE_FIELDS, SIZE_KEY, SOURCES, SOURCE_FIELDS, anyHours, plantMw, solarMinMw } from "./model";

const STATUS = {
  met: { label: "Met", icon: CheckCircle2, cls: "ok" },
  failed: { label: "Not met", icon: XCircle, cls: "bad" },
  na: { label: "Not required", icon: CircleMinus, cls: "muted" },
  info: { label: "Noted", icon: Info, cls: "muted" },
};

function StatusCell({ status }) {
  const s = STATUS[status] || STATUS.info;
  const Icon = s.icon;
  return <span className={`bid-check ${s.cls}`}><Icon size={14} /> {s.label}</span>;
}

const fmtDate = (v) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || ""));
  return m ? `${m[3]}.${m[2]}.${m[1]}` : v;
};

/**
 * Every tender requirement against what the sized plant (and, on Financials, the bid) delivers.
 * Supply floors and the green share use the worst of the modelled PPA years.
 */
export function buildChecklist(state, terms, lp, bidTariff = null) {
  const prov = terms.provenance;
  const sizes = lp?.sizes || {};
  const years = lp?.perYear || [];
  const total = plantMw(state, terms);
  const rows = [];
  const add = (row) => rows.push(row);
  const sized = Boolean(lp);
  const pending = "Size the plant to check";

  if (terms.baseMw) {
    const bid = state.bid.baseMw;
    const within = (!terms.maxBidMw || bid <= terms.maxBidMw) && (!terms.minBidMw || bid >= terms.minBidMw);
    const ok = terms.partAllowed === false ? bid === terms.baseMw : bid <= terms.baseMw && within;
    const limits = terms.maxBidMw || terms.minBidMw ? `; one bidder ${nf(terms.minBidMw || 0, 0)}–${terms.maxBidMw ? nf(terms.maxBidMw, 0) : "?"} MW` : "";
    add({ id: "capacity", condition: "Bid capacity", source: prov.maxBid || prov.capacity, tender: `${nf(terms.baseMw, 0)} MW${terms.partAllowed === false ? ", no part capacity" : limits}`,
      result: `${nf(state.bid.baseMw, 0)} MW bid`, status: ok ? "met" : "failed" });
  }
  if (terms.greenshoeMw) {
    add({ id: "greenshoe", condition: "Greenshoe", source: prov.greenshoe, tender: `${nf(terms.greenshoeMw, 0)} MW at the procurer's option${terms.greenshoeSameTariff ? ", same tariff" : ""}`,
      result: state.bid.greenshoe ? `Plant and tariff cover ${nf(total, 0)} MW` : "Not sized for: the tariff covers the bid capacity only", status: state.bid.greenshoe ? "met" : "info" });
  }
  for (const rule of terms.rules) {
    const outcomes = years.map((y) => (y.rules || []).find((o) => o.id === rule.id)).filter(Boolean);
    if (rule.basis === "block") {
      // a floor in every time-block (SECI RTC-TM): the share of blocks met and the energy short
      const worstShare = outcomes.length ? Math.min(...outcomes.map((o) => o.hoursMet ?? (o.met ? 1 : 0))) : null;
      const shortMu = outcomes.length ? Math.max(...outcomes.map((o) => o.shortfallMu || 0)) : null;
      const pen = rule.penaltyMultiple != null ? `; shortfall costs ${nf(rule.penaltyMultiple, 1)} × tariff` : "; no shortfall allowed";
      add({ id: `rule.${rule.id}`, condition: rule.label, source: prov[`rule.${rule.id}`], tender: `At least ${pf(rule.target, 0)}${rule.max != null ? ` and at most ${pf(rule.max, 0)}` : ""} of contracted capacity in every ${{ peak: "peak", offpeak: "off-peak", solar: "Solar Hours", remaining: "Remaining Hours" }[rule.hours] || ""} time-block${pen}${rule.excessTariffShare != null ? `; above ${pf(rule.max, 0)} the buyer may take the power at ${pf(rule.excessTariffShare, 0)} of the tariff` : ""}`,
        result: worstShare === null ? pending : outcomes.every((o) => o.met)
          ? `Met in every block of every modelled year: the lowest block gets ${pf(Math.min(...outcomes.map((o) => o.achieved ?? 1)), 1)} of contracted capacity; no penalty`
          : `Met in ${pf(worstShare, 1)} of the blocks; ${nf(shortMu, 2)} MU short in the worst modelled year${rule.penaltyMultiple != null ? `, paid at ${nf(rule.penaltyMultiple, 1)} × tariff` : ""}`,
        status: worstShare === null ? "info" : outcomes.every((o) => o.met) ? "met" : rule.penaltyMultiple != null ? "info" : "failed" });
      continue;
    }
    const worst = outcomes.length ? Math.min(...outcomes.map((o) => o.achieved)) : null;
    const where = `${rule.basis === "monthly" ? "every month" : "each year"}${rule.hours === "all" ? "" : rule.hours === "any" ? `, in each of the ${anyHours(terms.peak).length} hours the procurer may pick` : ", peak hours"}`;
    if (rule.tolerance != null) {
      // a monthly reconciliation with a free share (SECI-FDRE-X): short up to it costs only the lost
      // revenue; beyond it the penalty is paid on the energy short
      const free = outcomes.every((o) => o.met || o.withinTolerance);
      add({ id: `rule.${rule.id}`, condition: rule.label, source: prov[`rule.${rule.id}`],
        tender: `The whole peak energy, ${where}; up to ${pf(rule.tolerance, 0)} short is free, the energy short beyond it costs ${nf(rule.penaltyMultiple, 1)} × tariff`,
        result: worst === null ? pending : `${pf(worst, 1)} of the month's peak energy in the worst month (years ${years.map((y) => y.year).join(", ")})${outcomes.every((o) => o.met) ? "" : free ? ": within the free share, no penalty" : ": the penalty is paid on the energy short beyond the free share"}`,
        status: worst === null ? "info" : free ? "met" : "info" });
      continue;
    }
    // a tender's own wording of the rule (DMRC ORE/01: energy to a load, not a CUF); a monthly floor
    // with a penalty may fall short at its price
    add({ id: `rule.${rule.id}`, condition: rule.label, source: prov[`rule.${rule.id}`], tender: rule.tenderText || (terms.supplyMask ? `The whole peak energy, ${where}` : `At least ${pf(rule.target, 0)} CUF, ${where}`),
      result: worst === null ? pending : `${pf(worst, 1)} in the worst ${rule.basis === "monthly" ? "month" : "modelled year"} (years ${years.map((y) => y.year).join(", ")})${rule.penaltyMultiple != null && !outcomes.every((o) => o.met) ? `: the energy short is paid for at ${Number(Number(rule.penaltyMultiple).toFixed(2))} × tariff` : ""}`,
      status: worst === null ? "info" : outcomes.every((o) => o.met) ? "met" : rule.penaltyMultiple != null ? "info" : "failed" });
  }
  if (prov["peak.hours"]) {
    const picked = terms.peak?.picked;
    const picks = terms.peak?.hours && terms.supplyMask ? terms.peak.hours : 6; // SECI RTC: 6 hours; SECI-FDRE-X: the buyer's 4
    const windowText = terms.peak?.windows?.[0] ? `${terms.peak.windows[0].start}–${terms.peak.windows[0].end}` : "18:00–10:00";
    add({ id: "peak.hours", condition: "Peak hours", source: prov["peak.hours"], tender: `${prov["peak.hours"].display} a day${prov["peak.setBy"] ? `; ${prov["peak.setBy"].display.toLowerCase()}` : ""}`,
      result: picked
        ? `Each day, the ${picks} hours of the ${windowText} window with the highest ${picked.marketLabel} prices are held to the peak floor (most often ${hourRanges(picked.mostOften)}; ₹${picked.pickedRsPerKwh.toFixed(2)}/kWh on average, against ₹${picked.windowRsPerKwh.toFixed(2)} for the whole window)`
        : terms.peak?.pricesPending ? (terms.supplyMask ? "The IEX prices are not loaded yet: the evening hours are used" : `The IEX prices are not loaded yet: every hour of the ${windowText} window is held to the peak floor`)
        : terms.peakAny
        ? (terms.peak?.windows?.length ? `Every hour inside the windows (${anyHours(terms.peak).length} h a day) is checked against the peak floor` : `Every hour of the day is checked against the peak floor`)
        : `Checked in the chosen window`, status: "met" });
  }
  // sources: every source used must be allowed; mandated ones present
  for (const src of SOURCES) {
    const used = state.sources[src.id] && (sizes[SIZE_KEY[src.id]] || 0) > 0.5;
    const allowed = terms.permitted[src.id];
    if (allowed === false && state.sources[src.id]) {
      add({ id: `src.${src.id}`, condition: src.title, source: src.id === "thermal" ? prov.nonRe : prov.sources, tender: "Not allowed", result: used ? "Used" : "Switched on", status: "failed" });
    }
  }
  if (terms.solarMultiple) {
    const min = solarMinMw(state, terms);
    add({ id: "solar.min", condition: "Mandatory solar capacity", source: prov["solar.min"], tender: `${terms.solarMultiple} × contracted capacity = ${nf(min, 0)} MW`,
      result: sized ? `${nf(sizes.solarMw || 0, 0)} MWac of solar${state.src?.solar?.dcAc ? ` (${nf((sizes.solarMw || 0) * state.src.solar.dcAc, 0)} MWp)` : ""}` : pending, status: !sized ? "info" : (sizes.solarMw || 0) >= min - 0.5 ? "met" : "failed" });
  }
  if (terms.mandatory.bess) {
    add({ id: "storage", condition: "Energy storage", source: prov.storage, tender: "Mandatory",
      result: sized ? `${nf(sizes.bessMw || 0, 0)} MW / ${nf(sizes.bessMwh || 0, 0)} MWh` : pending, status: !sized ? "info" : (sizes.bessMw || 0) > 0.5 ? "met" : "failed" });
  }
  if (terms.greenMin) {
    const shares = years.map((y) => y.greenShare).filter((v) => v !== undefined);
    const worst = shares.length ? Math.min(...shares) : 1;
    const nonRe = state.sources.thermal;
    add({ id: "green", condition: "Traceable green share", source: prov.green, tender: `At least ${pf(terms.greenMin, 0)} of supply, each accounting year`,
      result: !sized ? pending : nonRe ? `${pf(worst, 1)} green in the worst modelled year` : "100% green: no non-RE source",
      status: !sized ? "info" : worst >= terms.greenMin - 1e-6 ? "met" : "failed" });
  }
  if (terms.permitted.thermal) {
    const mu = years[0]?.thermalMu;
    add({ id: "nonRe", condition: "Non-RE supply with RECs", source: prov.nonRe, tender: "Allowed for the balance; RECs for every non-RE unit",
      result: !state.sources.thermal ? "No non-RE source in the bid" : !sized ? pending : `${nf(mu || 0, 0)} MU in year 1, RECs costed on every kWh`,
      status: !state.sources.thermal ? "na" : sized ? "met" : "info" });
  }
  if (lp && years.some((y) => y.divertedMu !== undefined)) {
    const diverted = Math.max(...years.map((y) => y.divertedMu || 0));
    add({ id: "ppaFirst", condition: "PPA supplied before any sale", source: prov.ppaFirst || null,
      tender: prov.ppaFirst ? prov.ppaFirst.display : "Not stated; the PPA is supplied first in every hour",
      result: diverted < 0.01 ? "Nothing sold while the PPA had room, in every modelled year" : `${nf(diverted, 1)} MU sold while the PPA had room`,
      status: diverted < 0.01 ? "met" : "failed" });
    add({ id: "market", condition: "What may be sold in the market", source: prov["market.sale"], tender: prov["market.sale"]?.display || "Not stated",
      result: `${lp.exportSources === "solar" ? "Solar surplus only" : "Renewable surplus only"}, ${terms.saleTariffShare != null && lp.buyerExcessShare && lp.flatPrice == null && !lp.market ? `to the buyer at ${pf(lp.buyerExcessShare, 0)} of the tariff`
        : `at ${lp.market ? `IEX ${lp.market} hourly prices` : `₹${nf(lp.flatPrice, 2)}/kWh`}${terms.saleTariffShare != null && lp.buyerExcessShare ? `, or to the buyer at ${pf(lp.buyerExcessShare, 0)} of the tariff where that is lower` : ""}`}`,
      status: terms.sale === "mandated_solar" ? (lp.exportSources === "solar" ? "met" : "failed") : terms.sale === "not_allowed" ? "failed" : "met" });
  } else if (terms.sale) {
    add({ id: "market", condition: "What may be sold in the market", source: prov["market.sale"], tender: prov["market.sale"]?.display, result: state.market.sell ? pending : "Nothing sold", status: state.market.sell && !sized ? "info" : "met" });
  }
  if (terms.site) add({ id: "site", condition: "Project location", source: prov.site, tender: prov.site?.display, result: "Your sites; their profiles set the solar and wind output", status: "info" });
  if (terms.years) add({ id: "term", condition: "PPA term", source: prov.years, tender: `${terms.years} years`, result: `Modelled and financed over ${terms.years} years`, status: "met" });
  const tariff = bidTariff ?? lp?.tariff ?? null;
  add({ id: "ceiling", condition: "Ceiling tariff", source: prov.ceiling, tender: terms.ceiling ? `At most ₹${nf(terms.ceiling, 2)}/kWh` : "Not stated",
    result: tariff === null ? pending : `Bid tariff ₹${nf(tariff, 3)}/kWh${bidTariff === null ? " (HiGHS)" : ""}`,
    status: !terms.ceiling ? "na" : tariff === null ? "info" : tariff <= terms.ceiling + 1e-9 ? "met" : "failed" });
  if (terms.emdPerMw) add({ id: "emd", condition: "Bid security (EMD)", source: prov.emd, tender: prov.emd.display, result: `₹${nf((terms.emdPerMw * (state.bid.baseMw || 0)) / 1e7, 2)} cr for the ${nf(state.bid.baseMw || 0, 0)} MW bid`, status: "info" });
  if (terms.pbgPerMw) add({ id: "pbg", condition: "Performance guarantee (PBG)", source: prov.pbg, tender: prov.pbg.display, result: `₹${nf((terms.pbgPerMw * (total || 0)) / 1e7, 2)} cr for ${nf(total || 0, 0)} MW`, status: "info" });
  if (terms.supplyStart) add({ id: "start", condition: "Supply start", source: prov.start, tender: `${fmtDate(terms.supplyStart)}${terms.greenshoeStart ? `; greenshoe ${fmtDate(terms.greenshoeStart)}` : ""}`, result: "Build schedule is not modelled", status: "info" });
  return rows;
}

export default function Checklist({ state, terms, lp, bidTariff = null, index = "4.2" }) {
  const rows = buildChecklist(state, terms, lp, bidTariff);
  const met = rows.filter((r) => r.status === "met").length;
  const failed = rows.filter((r) => r.status === "failed").length;
  return (
    <Section index={index} title="Tender conditions" note={`${met} met · ${failed} not met · ${rows.length - met - failed} noted or not required`}>
      <div className="bid-checklist" role="table" data-testid="bid-checklist">
        <div className="bid-checklist-row head" role="row"><span>Condition</span><span>Tender says</span><span>Plant and bid</span><span>Status</span></div>
        {rows.map((r) => (
          <div key={r.id} className={`bid-checklist-row ${r.status}`} role="row" data-testid={`check-${r.id}`}>
            <span><strong>{r.condition}</strong></span>
            <span>{r.tender} {r.source && <SourceChip source={r.source} compact />}</span>
            <span>{r.result}</span>
            <span><StatusCell status={r.status} /></span>
          </div>
        ))}
      </div>
    </Section>
  );
}

const show = (f, v, bench) => {
  const text = showValue(f, v);
  return bench ? `${text} (benchmark)` : text;
};
const showValue = (f, v) => {
  if (v === null || v === undefined) return "–";
  if (f.options) return f.options.find(([k]) => k === v)?.[1] || v;
  return f.pct ? pf(v, 2) : `${nf(v, 2)}${f.unit ? ` ${f.unit}` : ""}`;
};

/** Every input the bidder gave (the tender sets none of these), listed openly. */
export function BidderInputs({ state, prices, index = "4.3" }) {
  const rows = [];
  for (const src of SOURCES) {
    if (!state.sources[src.id]) continue;
    const s = state.src[src.id];
    const cap = s.capacity.mode === "fixed" ? `${nf(s.capacity.mw, 0)} MW fixed` : `optimised, up to ${nf(s.capacity.mw, 0)} MW`;
    const profile = src.id === "solar" || src.id === "wind" ? ` · profile ${(state[`${src.id}Upload`]?.name) || "typical shape"} scaled to the CUF` : "";
    const capText = s.capacity.mw > 0 ? cap : "optimised, automatic limit";
    rows.push({ input: src.title, value: `${capText} · ${SOURCE_FIELDS[src.id].map((f) => `${f.label.toLowerCase()} ${show(f, s[f.key], state.filled?.[`${src.id}.${f.key}`])}`).join(" · ")}${profile}` });
  }
  rows.push({ input: "Financing", value: FINANCE_FIELDS.map((f) => `${f.label.toLowerCase()} ${show(f, state[f.section][f.key], state.filled?.[`${f.section}.${f.key}`])}`).join(" · ") });
  if (state.market.sell) {
    const m = prices?.markets?.[state.market.source];
    rows.push({ input: "Market prices", value: state.market.source === "flat" ? `flat ₹${nf(state.market.flatPrice, 2)}/kWh` : `IEX ${state.market.source}${m ? `, ${m.from} to ${m.to}` : ""}, escalation ${pf(state.market.escalation || 0, 1)}/yr` });
  }
  return (
    <Section index={index} title="Your inputs" note="The bidder's own numbers; the tender sets none of these">
      <div className="bid-checklist" role="table" data-testid="bid-inputs">
        <div className="bid-checklist-row head bid-inputs-row" role="row"><span>Input</span><span>Value used</span><span /></div>
        {rows.map((r) => (
          <div key={r.input} className="bid-checklist-row bid-inputs-row" role="row">
            <span><strong>{r.input}</strong></span><span>{r.value}</span><span />
          </div>
        ))}
      </div>
    </Section>
  );
}
