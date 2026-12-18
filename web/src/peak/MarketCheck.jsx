"use client";
// The bid against the market, on the Financial model step: what the earlier auctions of the same
// product discovered, this bid's tariff beside them, and a button that puts the market case's inputs
// in the bid. Data and sources: ./marketCase.js.
import React, { useMemo } from "react";
import { ExternalLink, Scale, Wand2 } from "lucide-react";
import { Section, nf } from "../rtc/ui";
import { LiveChart } from "../rtc/charts";
import { DATA_COLORS } from "../dataColors";
import { BENCHMARK_SOURCES, LATEST, MARKET_CASE, NOT_VERIFIED, RESULTS, againstMarket, applyMarketCase } from "./marketCase.js";

const rs = (v, d = 2) => `₹${nf(v, d)}`;
const fmtDate = (iso) => new Date(`${iso}T00:00:00`).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" });
const LABEL = { show: true, color: "#9a9a92", textBorderWidth: 0, fontSize: 11 };

function resultsChart(own) {
  const labels = RESULTS.map((r) => r.tender.replace("SECI-", ""));
  const data = RESULTS.map((r) => r.high);
  if (own) { labels.push("This bid"); data.push(+own.toFixed(2)); }
  return {
    animation: false,
    grid: { left: 48, right: 24, top: 24, bottom: 40 },
    tooltip: { trigger: "axis", axisPointer: { type: "shadow" }, valueFormatter: (v) => (v === null || v === undefined ? "–" : rs(v)) },
    xAxis: { type: "category", data: labels, axisLabel: { interval: 0 } },
    yAxis: { type: "value", name: "₹/kWh", min: 0 },
    series: [{ name: "Tariff", type: "bar", data: data.map((v, i) => ({ value: v, itemStyle: { color: own && i === data.length - 1 ? DATA_COLORS.surplus : DATA_COLORS.muted } })),
      label: { ...LABEL, position: "top", formatter: (p) => rs(p.value) } }],
  };
}

/** tariff: this bid's financial-model tariff (₹/kWh), or null before it is sized. */
export default function MarketCheck({ tariff = null, state, setState, goto, index = "7.5" }) {
  const option = useMemo(() => resultsChart(tariff), [tariff]);
  const where = againstMarket(tariff);
  const irr = state?.fin?.targetEquityIrr;
  const apply = () => {
    setState((s) => applyMarketCase(s));
    goto("size");
  };
  return (
    <Section index={index} title="Against the market" note="The earlier auctions of the same product: 4 MWh per contracted MW a day in four peak hours, 25 years"
      actions={<>
        <a className="secondary" href={LATEST.source} target="_blank" rel="noreferrer"><ExternalLink size={13} /> {LATEST.tender}'s result</a>
        <button type="button" className="primary" onClick={apply} data-testid="peak-market-apply"><Wand2 size={13} /> Use the market case in this bid</button>
      </>}>
      <div className="win-head" data-testid="peak-market-head">
        <div><span className="rtc-index"><Scale size={12} /> This bid</span><strong data-testid="peak-market-own">{tariff ? `${rs(tariff, 3)}/kWh` : "Size the plant to compare"}</strong>
          {where && <small data-testid="peak-market-gap">{where.words}{Number.isFinite(irr) ? ` · at your ${nf(irr * 100, 1)}% equity IRR` : ""}</small>}</div>
        <div><span className="rtc-index">{LATEST.tender} · {fmtDate(LATEST.auction)}</span><strong>{rs(LATEST.low)}–{rs(LATEST.high)}/kWh</strong><small>{LATEST.note}</small></div>
      </div>
      <LiveChart option={option} height={260} />
      <div className="mkt-scroll"><table className="win-table mkt-table" data-testid="peak-market-results">
        <thead><tr><th>Auction</th><th>Quantity</th><th>e-reverse auction</th><th>Tariff discovered</th><th>Note</th><th>Source</th></tr></thead>
        <tbody>
          {RESULTS.map((r) => (
            <tr key={r.id}>
              <td><b>{r.tender}</b></td><td>{r.quantity}</td><td>{fmtDate(r.auction)}</td>
              <td>{r.low === r.high ? rs(r.low) : `${rs(r.low)}–${rs(r.high)}`}/kWh</td><td>{r.note}</td>
              <td><a href={r.source} target="_blank" rel="noreferrer">result <ExternalLink size={10} /></a></td>
            </tr>
          ))}
        </tbody>
      </table></div>
      <p className="rtc-note">
        "Use the market case" puts in your bid the battery at ₹{nf(MARKET_CASE.src.bess.capex, 2)} cr/MWh, debt {nf(MARKET_CASE.fin.debtFraction * 100, 0)}% at {nf(MARKET_CASE.fin.interestRate * 100, 1)}% for {MARKET_CASE.fin.tenorYears} years
        and an equity IRR of {nf(MARKET_CASE.fin.targetEquityIrr * 100, 0)}%, and takes you to Size. The VGF you claim on Bid inputs comes off the battery's cost in the financial model.
      </p>
      <ul className="win-notes" data-testid="peak-market-notes">
        {BENCHMARK_SOURCES.map((b) => <li key={b.what}><b>{b.what}.</b> {b.basis} <a href={b.link} target="_blank" rel="noreferrer">source <ExternalLink size={10} /></a></li>)}
        {NOT_VERIFIED.map((n) => <li key={n}>{n}</li>)}
      </ul>
    </Section>
  );
}
