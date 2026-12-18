import React, { useMemo, useState } from "react";
import { ArrowRight, Download, Loader2, TriangleAlert } from "lucide-react";
import * as E from "../rtc/engine";
import FinanceView from "../rtc/FinanceView";
import { LiveChart } from "../rtc/charts";
import { DATA_COLORS } from "../chartTheme";
import { Section, Stat, nf, pf } from "../rtc/ui";
import { SOURCES, capexBySource, hasD15, modelInputs, opsFromLp, plantMw, dsmFor, usesD15 } from "./model";
import { SourceChip } from "./RequirementsStep";
import Checklist from "./Checklist";
import QuoteCheck from "./QuoteCheck";
import { downloadModel, modelExport } from "./exportModel";
import { TraceButton, TraceProvider } from "../model/ModelExplorer";

/** Cost lines of the sources switched on, added after "Other fixed" in the cash-flow table. */
function costLines(state) {
  const out = [];
  if (state.sources.biomass) out.push(["Biomass fuel", "fuel", 1, -1], ["Biomass generation (MU)", "biomassMu", 1]);
  if (state.sources.hydro) out.push(["Hydro fixed + energy cost", "hydroCost", 1, -1], ["Hydro energy (MU)", "hydroMu", 1]);
  if (state.sources.thermal) out.push(["Thermal (non-RE) cost incl. RECs", "thermalCost", 1, -1], ["Thermal energy (MU)", "thermalMu", 1]);
  return out;
}

/** Revenue by stream and year: PPA supply, IEX surplus sale, shortfall penalty. */
function RevenueStack({ finance, saleLabel }) {
  const option = useMemo(() => {
    const rows = finance.rows;
    const r1 = (v) => Number(v.toFixed(1));
    return {
      animation: false,
      grid: { left: 64, right: 16, top: 36, bottom: 40 },
      legend: { top: 0, right: 0 },
      tooltip: { trigger: "axis", valueFormatter: (v) => `₹${nf(v, 1)} cr` },
      xAxis: { type: "category", data: rows.map((r) => `Y${r.year}`) },
      yAxis: { type: "value", name: "₹ cr" },
      series: [
        { name: "PPA supply", type: "bar", stack: "rev", data: rows.map((r) => r1(r.energyRevenue)), itemStyle: { color: "#d4ff3f" } },
        { name: saleLabel, type: "bar", stack: "rev", data: rows.map((r) => r1(r.surplusRevenue)), itemStyle: { color: DATA_COLORS.surplus } },
        ...(rows.some((r) => (r.buyerRevenue || 0) > 0) ? [{ name: "Excess sold to the buyer", type: "bar", stack: "rev", data: rows.map((r) => r1(r.buyerRevenue || 0)), itemStyle: { color: "#4fd1c5" } }] : []),
        { name: "Shortfall penalty", type: "bar", stack: "rev", data: rows.map((r) => r1(-r.penalty)), itemStyle: { color: "#ff6b5f" } },
        { name: "Operating cost", type: "line", data: rows.map((r) => r1(r.opex)), symbol: "none", lineStyle: { color: "#f4f4f1", type: "dashed", width: 1 }, itemStyle: { color: "#f4f4f1" } },
      ],
    };
  }, [finance, saleLabel]);
  return <LiveChart option={option} height={300} />;
}

/** Step 4: the 25-year financial model of the sized plant, priced as the bid. */
/**
 * quoteTariff / onQuoteTariff: the tariff the bidder will quote (the SECI tab keeps it in its bid
 * forms); by default state.quoteTariff.
 */
export default function FinanceStep({ state, patch, set, lockProps, goto, terms, prices, quoteTariff, onQuoteTariff, traceRequest = null, dispatch15Finance = false }) {
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState("");
  const { lp } = state;
  const prov = terms.provenance;
  const sizes = lp?.sizes;
  const { costs, fin, bess } = useMemo(() => modelInputs(state, terms), [state, terms]);
  const annualTarget = terms.rules.find((r) => r.id === "annual")?.target ?? 0;
  const ops = useMemo(() => (lp ? opsFromLp(lp, fin, bess, dsmFor(state)) : null), [lp, fin, bess, state.dsm, state.sources]);
  const finance = useMemo(
    () => (lp ? E.runFinancialModel(null, sizes, { costs, fin, bess, dfrTarget: annualTarget, tariffLocked: state.tariffLocked, ops, solveBy: "npv" }) : null),
    [lp, sizes, costs, fin, bess, annualTarget, state.tariffLocked, ops],
  );
  // the 15-minute dispatch in the model (dispatch15Finance: SECI Peak Solar): the tariff on the other
  // basis, to show what the 15-minute blocks change
  const d15Run = hasD15(lp);
  const on15 = usesD15(lp);
  const otherTariff = useMemo(() => {
    if (!lp || !d15Run || state.tariffLocked) return null;
    const other = { ...lp, d15: { ...lp.d15, use: !on15 } };
    try {
      return E.runFinancialModel(null, sizes, { costs, fin, bess, dfrTarget: annualTarget, tariffLocked: false, ops: opsFromLp(other, fin, bess, dsmFor(state)), solveBy: "npv" }).tariff;
    } catch { return null; }
  }, [lp, d15Run, on15, sizes, costs, fin, bess, annualTarget, state.tariffLocked, state.dsm, state.sources]);
  if (!lp || !finance) {
    return (
      <Section index="5" title="Financials">
        <p className="rtc-note">Size the plant first: the financial model prices the least-tariff design.</p>
        <button type="button" className="primary" onClick={() => goto("size")}>Go to sizing <ArrowRight size={14} /></button>
      </Section>
    );
  }
  const capex = capexBySource(sizes, costs);
  const ceiling = terms.ceiling;
  const headroom = ceiling ? ceiling - finance.tariff : null;
  const crore = (inr) => inr / 1e7;
  const base = state.bid.baseMw || 0;
  const total = plantMw(state, terms) || 0;
  const emd = terms.emdPerMw ? crore(terms.emdPerMw * base) : null;
  const pbg = terms.pbgPerMw ? crore(terms.pbgPerMw * total) : null;
  const termChanged = (lp.lifetime?.length || 0) !== (fin.years || 25);
  const y1 = finance.rows[0];
  const saleLabel = lp.market ? `IEX ${lp.market} sale` : "Surplus sale";

  const getLive = () => modelExport({ state, terms, finance, costs, fin, prices, bess, ops, dfrTarget: annualTarget }).live;

  return (
    <TraceProvider getLive={getLive} request={traceRequest}>
      <Section index="5" title="Bid tariff" note={`Tariff that gives a ${pf(fin.targetEquityIrr, 1)} equity IRR on the least-tariff plant`}
        actions={(
          <>
          <TraceButton />
          <button type="button" className="primary" disabled={saving} data-testid="bid-download"
            onClick={async () => {
              setSaving(true); setSaveError("");
              try { await downloadModel(modelExport({ state, terms, finance, costs, fin, prices, bess, ops, dfrTarget: annualTarget })); } catch (err) { setSaveError(err.message); } finally { setSaving(false); }
            }}>
            {saving ? <Loader2 className="spin" size={14} /> : <Download size={14} />} Download financial model (Excel)
          </button>
          </>
        )}>
        {saveError && <div className="alert"><TriangleAlert size={14} /> {saveError}</div>}
        {termChanged && <div className="alert"><TriangleAlert size={14} /> The PPA term changed after sizing: size the plant again so every year is modelled.</div>}
        {(d15Run || dispatch15Finance) && (
          <div className="bid-mode bid-basis" data-testid="bid-finance-basis" data-basis={on15 ? "d15" : "hourly"}>
            <div>
              <strong>Energy in the model: {on15 ? "the 15-minute dispatch" : "the hourly sizing"}</strong>
              {d15Run ? (
                <>
                  <div className="bid-choice" role="group" aria-label="Energy in the model">
                    <button type="button" className={on15 ? "active" : ""} data-testid="bid-basis-d15" onClick={() => set("lp", { ...lp, d15: { ...lp.d15, use: true } })}>15-minute dispatch</button>
                    <button type="button" className={on15 ? "" : "active"} data-testid="bid-basis-hourly" onClick={() => set("lp", { ...lp, d15: { ...lp.d15, use: false } })}>Hourly sizing</button>
                  </div>
                  <span>
                    {on15
                      ? `Every year's supply, market sale, bought power and penalised shortfall are from the 15-minute dispatch of the sized plant (96 blocks a day, ${lp.d15.years.length} years, sales and purchases at the exchange's 15-minute prices).`
                      : "Every year's energy is from the hourly sizing; the 15-minute dispatch has been run and can be used instead."}
                    {otherTariff !== null && ` On ${on15 ? "the hourly sizing" : "the 15-minute dispatch"} the tariff would be ₹${nf(otherTariff, 3)}/kWh (${otherTariff >= finance.tariff ? "+" : "−"}₹${nf(Math.abs(otherTariff - finance.tariff), 3)}).`}
                  </span>
                </>
              ) : (
                <span>
                  The sizing works hour by hour. Run the 15-minute dispatch on the Size step and the model takes every year's supply, sale, bought power and shortfall from it.{" "}
                  <button type="button" className="link" onClick={() => goto("size")} data-testid="bid-basis-run">Go to Size</button>
                </span>
              )}
            </div>
          </div>
        )}
        <div className="rtc-grid rtc-grid-4" data-testid="bid-finance">
          <Stat label={finance.tariffLocked ? "Tariff (fixed)" : "Bid tariff"} value={`₹${nf(finance.tariff, 3)}/kWh`} detail={`HiGHS screening ₹${nf(lp.tariff, 3)}${on15 ? " · on the 15-minute dispatch" : ""}`} trace={{ key: "tariff" }} />
          <div className="bid-input-with-src">
            <Stat label="Ceiling tariff" value={ceiling ? `₹${nf(ceiling, 2)}/kWh` : "Not stated"} detail={headroom === null ? "" : headroom >= 0 ? `₹${nf(headroom, 3)} below the ceiling` : `₹${nf(-headroom, 3)} above the ceiling`} tone={headroom !== null && headroom < 0 ? "bad" : undefined} />
            <SourceChip source={prov.ceiling} />
          </div>
          <Stat label="Equity IRR" value={pf(finance.equityIrr, 2)} detail={finance.tariffLocked ? `target ${pf(fin.targetEquityIrr, 2)}` : "the target, by construction"} trace={{ key: "equityIrr" }} />
          <Stat label="Project IRR" value={pf(finance.projectIrr, 2)} detail="post-tax, unlevered" trace={{ key: "projectIrr" }} />
          <Stat label="Minimum DSCR" value={nf(finance.minDscr, 2)} detail={`average ${nf(finance.avgDscr, 2)}`} tone={finance.minDscr !== null && finance.minDscr < (state.fin?.lenderMinDscr ?? 1.1) ? "bad" : undefined} trace={{ key: "minDscr" }} />
          <Stat label="Project cost" trace={{ key: "capexTotal" }} value={`₹${nf(finance.capex.total, 0)} cr`} detail={`₹${nf(finance.capex.total / (total || 1), 2)} cr per contracted MW · LCOE ₹${nf(finance.lcoe, 3)}/kWh at ${pf(fin.discountRate, 1)}`} />
          <Stat label="Year-1 supply" trace={{ line: "delivered", year: 1 }} value={`${nf(y1.deliveredMu, 0)} MU`} detail={`${pf(y1.dfr, 1)} of contracted`} />
          <Stat label="Year-1 operating cost" trace={{ line: "opex", year: 1 }} value={`₹${nf(y1.opex, 0)} cr`} detail={[state.sources.biomass ? `biomass fuel ₹${nf(y1.fuel, 0)} cr` : null, state.sources.hydro ? `hydro ₹${nf(y1.hydroCost || 0, 0)} cr` : null, state.sources.thermal ? `thermal ₹${nf(y1.thermalCost || 0, 0)} cr` : null].filter(Boolean).join(" · ") || "O&M and insurance"} />
        </div>
      </Section>

      <Section index="5.0" title="Your quote" note="The tariff you will quote, against the tariff your target equity IRR needs">
        <QuoteCheck state={state} terms={terms} tariff={quoteTariff !== undefined ? quoteTariff : state.quoteTariff ?? null}
          onChange={onQuoteTariff || ((v) => set("quoteTariff", v))} />
      </Section>

      <Checklist state={state} terms={terms} lp={lp} bidTariff={finance.tariff} index="5.1" />

      <Section index="5.2" title="Money at stake" note="Capex by source and the guarantees the tender asks for">
        <div className="rtc-grid rtc-grid-4">
          {SOURCES.filter((s) => state.sources[s.id]).map((s) => (
            <Stat key={s.id} label={`${s.title} capex`} value={`₹${nf(capex[s.id] || 0, 0)} cr`} detail={s.id === "bess" ? `${nf(sizes.bessMwh || 0, 0)} MWh` : `${nf(sizes[`${s.id}Mw`] || 0, 0)} MW`} />
          ))}
          <div className="bid-input-with-src">
            <Stat label="Bid security (EMD)" value={emd === null ? "Not stated" : `₹${nf(emd, 2)} cr`} detail={emd === null ? "" : `for the ${nf(base, 0)} MW bid`} />
            <SourceChip source={prov.emd} />
          </div>
          <div className="bid-input-with-src">
            <Stat label="Performance guarantee (PBG)" value={pbg === null ? "Not stated" : `₹${nf(pbg, 2)} cr`} detail={pbg === null ? "" : `for ${nf(total, 0)} MW${state.bid.greenshoe ? " incl. greenshoe" : ""}`} />
            <SourceChip source={prov.pbg} />
          </div>
          <Stat label="Equity" trace={{ key: "equity" }} value={`₹${nf(finance.equity, 0)} cr`} detail={`debt ₹${nf(finance.debt, 0)} cr`} />
          {finance.vgf?.total > 0 && (
            <Stat label="Viability Gap Funding" value={`₹${nf(finance.vgf.total, 1)} cr`}
              detail={`${finance.vgf.at.slice(0, 5).map((v) => nf(v, 1)).join(" · ")} cr from commissioning; off the battery's cost and depreciation`} />
          )}
          <Stat label="Equity payback" trace={{ key: "payback" }} value={finance.payback ? `year ${finance.payback}` : "beyond term"} />
        </div>
      </Section>

      <Section index="5.3" title="Revenue stack" note={`PPA supply revenue and ${saleLabel.toLowerCase()} revenue, year by year`}>
        <div className="rtc-grid rtc-grid-4" data-testid="bid-revenue">
          <Stat label="PPA supply, year 1" trace={{ line: "ppaRev", year: 1 }} value={`₹${nf(y1.energyRevenue, 0)} cr`} detail={`${nf(y1.deliveredMu, 0)} MU at ₹${nf(y1.tariff, 3)}/kWh`} />
          {/* the energy sold in the market is what the buyer did not take at its share of the tariff (SECI Amendment-03, DMRC ORE/01) */}
          <Stat label={`${saleLabel}, year 1`} value={`₹${nf(y1.surplusRevenue, 0)} cr`} detail={y1.excessMu - (y1.buyerExcessMu || 0) > 0.0005 ? `${nf(y1.excessMu - (y1.buyerExcessMu || 0), 0)} MU at ₹${nf((y1.surplusRevenue * 1e4) / ((y1.excessMu - (y1.buyerExcessMu || 0)) * 1000), 2)}/kWh realised` : "nothing sold"} />
          {finance.rows.some((r) => (r.buyerExcessMu || 0) > 0) && (
            <Stat label={`${terms?.workbookLabels?.buyerRev || "Excess sold to the buyer"}, year 1`} value={`₹${nf(y1.buyerRevenue || 0, 0)} cr`}
              detail={`${nf(y1.buyerExcessMu || 0, 0)} MU at ₹${nf(y1.buyerExcessMu > 0 ? ((y1.buyerRevenue || 0) * 1e4) / (y1.buyerExcessMu * 1000) : 0, 2)}/kWh · ₹${nf(finance.rows.reduce((a, r) => a + (r.buyerRevenue || 0), 0), 0)} cr over ${fin.years} years`} />
          )}
          <Stat label={`${saleLabel}, ${fin.years} years`} value={`₹${nf(finance.rows.reduce((a, r) => a + r.surplusRevenue, 0), 0)} cr`} detail={`${pf(finance.rows.reduce((a, r) => a + r.surplusRevenue, 0) / Math.max(1e-9, finance.totals.revenue), 1)} of all revenue`} />
          <Stat trace={{ key: "revenueTotal" }} label={`Total revenue, ${fin.years} years`} value={`₹${nf(finance.totals.revenue, 0)} cr`} detail={`penalties ₹${nf(finance.totals.penalty, 0)} cr`} />
        </div>
        <RevenueStack finance={finance} saleLabel={saleLabel} />
      </Section>

      <div className="story-divider"><span>Financial model · {fin.years} years</span></div>
      <FinanceView state={{ ...state, fin }} patch={patch} set={set} lockProps={lockProps} finance={finance} sizes={sizes} extraLines={costLines(state)}
        codDefault={terms?.supplyStart || null} bessAug={state.src?.bess || null} patchBess={(values) => patch("src", { bess: { ...state.src.bess, ...values } })}
        modelArgs={{ ctx: null, sizes, args: { costs, fin, bess, dfrTarget: annualTarget, tariffLocked: false, ops, solveBy: "npv" } }} />
    </TraceProvider>
  );
}
