import React from "react";
import { Field, Section, Stat, nf } from "../rtc/ui";
import { Choice } from "../seci/BidStep";
import { hourRanges } from "../seci/peakPrices";
import Cite from "./Cite.jsx";
import { DEFAULT_SETTINGS, NON_SOLAR, PEAK_PLANS, SHORTFALL_MODES, SOLAR_PLANS, TENDER, interimCostCr, keyDates, moneyAtStake, vgfOf } from "./bidTerms.js";

const fmtDate = (iso) => (iso ? iso.split("-").reverse().join(".") : "–");
const cr = (rs) => `₹${nf(rs / 1e7, 2)} cr`;
const yesNo = { yes: { label: "Yes", detail: "" }, no: { label: "No", detail: "" } };

/** A yes / no choice with a line of explanation under each answer. */
function YesNo({ value, onChange, yes, no, testid }) {
  return <Choice options={{ yes: { ...yesNo.yes, detail: yes }, no: { ...yesNo.no, detail: no } }} value={value ? "yes" : "no"} onChange={(v) => onChange(v === "yes")} testid={testid} />;
}

/**
 * Step 3 of the Peak Solar Bid tab: what the bidder offers and the tender's choices that shape the
 * sizing and the model: the contracted capacity, the buyer's 4 hours, the shortfall plan, bought
 * power, the connectivity, the Payment Security Mechanism, the dates from the PPA with the solar
 * plan, the Viability Gap Funding claimed for the battery, and the money at stake on the sized plant.
 * Every choice changes the terms the HiGHS sizing and the financial model work to (bidTerms.js).
 */
export default function BidInputs({ state, setState, terms }) {
  const fx = { ...DEFAULT_SETTINGS, ...(state.fdrex || {}) };
  const setFx = (patch) => setState((s) => ({ ...s, fdrex: { ...DEFAULT_SETTINGS, ...(s.fdrex || {}), ...patch }, lp: null }));
  const mw = state.bid.baseMw;
  const bad = !(Number.isInteger(mw) && mw >= TENDER.bidMinMw && mw <= TENDER.bidMaxMw);
  const dates = keyDates(fx.ppaDate);
  const sized = state.lp?.sizes;
  const money = sized ? moneyAtStake(sized) : null;
  const picked = terms.peak?.picked;
  const hh = (h) => `${String(h).padStart(2, "0")}:00`;
  const vgf = vgfOf(fx, sized);
  const interim = sized ? interimCostCr(fx, mw, Number(state.src?.bess?.rte) || 0.87) : 0;
  const v = TENDER.vgf;
  return (
    <>
      <Section index="3" title="What you bid" note="One tariff for the contracted capacity, fixed for 25 years; bidders within L1 + 2% win">
        <div className="rtc-grid rtc-grid-3">
          <div data-voice="bidMw">
            <label className="rtc-field">
              <div className="rtc-field-top"><span>Contracted capacity</span><em>MW</em></div>
              <input type="number" min={TENDER.bidMinMw} max={TENDER.bidMaxMw} step={10} value={mw ?? ""} data-testid="peak-bid-mw"
                onChange={(e) => { const v = e.target.value === "" ? null : Number(e.target.value); setState((s) => ({ ...s, bid: { ...s.bid, baseMw: v, greenshoe: false }, lp: null })); }} />
              <small className={bad ? "seci-flag" : ""}>{bad ? `${TENDER.bidMinMw} to ${TENDER.bidMaxMw} MW, in whole MW` : `Of ${nf(TENDER.totalMw, 0)} MW tendered`} <Cite id="capacityBid" compact /></small>
            </label>
          </div>
          <Stat label="Supply to assure" value={mw ? `${nf(mw * TENDER.mwhPerMwDay, 0)} MWh a day` : "–"}
            detail={mw ? `${nf(mw, 0)} MW in each of the ${TENDER.peakHours} hours the buyer names, 1 MWh per MW an hour` : ""} />
          <Stat label="Shortfall" value={`${nf(TENDER.penaltyMultiple, 1)} × tariff`} detail={`on the month's energy short beyond ${Math.round(TENDER.shortfallTolerance * 100)}%; the energy short earns nothing`} />
        </div>
        <p className="rtc-note">The demand the optimizer sizes for is the contracted MW in the buyer's four hours each day and nothing in the others. <Cite id="mandate" compact /> <Cite id="hourCap" compact /> <Cite id="fourHours" compact /></p>
      </Section>

      <Section index="3.1" title="The buyer's four hours" note="The Buying Entity names 4 hours of the non-solar hours each morning, by 06:00">
        <Choice options={PEAK_PLANS} value={fx.peakPlan} onChange={(v) => setFx({ peakPlan: v })} testid="peak-peak" />
        <p className="rtc-note" data-testid="peak-peak-note">
          {picked
            ? `From the IEX Day-Ahead prices: most often ${hourRanges(picked.mostOften)}; the hours picked average ₹${nf(picked.pickedRsPerKwh, 2)}/kWh against ₹${nf(picked.windowRsPerKwh, 2)}/kWh for the whole window. `
            : terms.peak?.pricesPending ? "The IEX prices are loading; until then the evening hours 18:00–22:00 are used. " : ""}
          The non-solar hours are taken as {hh(NON_SOLAR.start)} to {hh(NON_SOLAR.end)} until GRID-INDIA's for the project's State are known. <Cite id="peakWindow" compact /> <Cite id="noSchedule" compact /> <Cite id="continuous" compact />
        </p>
      </Section>

      <Section index="3.2" title="Shortfall" note="Reconciled month by month">
        <Choice options={SHORTFALL_MODES} value={fx.shortfall} onChange={(v) => setFx({ shortfall: v })} testid="peak-shortfall" />
        <p className="rtc-note"><Cite id="shortfall" compact /> <Cite id="shortfallBeyond" compact /> <Cite id="monthlyReconciliation" compact /></p>
      </Section>

      <Section index="3.3" title="Charging power and connectivity" note="All of the energy must be renewable">
        <div className="rtc-grid rtc-grid-2">
          <div className="rtc-field" data-testid="peak-buy">
            <div className="rtc-field-top"><span>Buy green-market or bilateral power</span></div>
            <YesNo value={fx.buy} onChange={(v) => setFx({ buy: v })} testid="peak-buy-choice"
              yes={`Up to ${Math.round(TENDER.marketShare * 100)}% of each year's energy, supplied directly or through the storage, at the hourly IEX GDAM price plus the charges below`}
              no="Own solar only" />
            <small><Cite id="marketShare" compact /></small>
          </div>
          {fx.buy && (
            <Field label="Charges on bought power" unit="₹/kWh" value={fx.buyCharges} onChange={(v) => setFx({ buyCharges: v })} step={0.01} min={0} max={3}
              hint="Exchange fee, transmission charges and losses to the meter, on top of the GDAM price" />
          )}
          <div className="rtc-field" data-testid="peak-day">
            <div className="rtc-field-top"><span>Connectivity in the solar hours too</span></div>
            <YesNo value={fx.dayInjection} onChange={(v) => setFx({ dayInjection: v })} testid="peak-day-choice"
              yes="You hold connectivity for the solar hours as well: the day's surplus may be sold"
              no="The tender's connectivity, for the non-solar hours: nothing is sold from 06:00 to 18:00, so solar beyond what the storage takes is curtailed" />
            <small><Cite id="connectivityApplied" compact /> <Cite id="connectivityQuantum" compact /></small>
          </div>
        </div>
      </Section>

      <Section index="3.3.1" title="Selling the surplus" note="Outside the buyer's hours, the PPA first; PPA 9.3 offers excess energy to SECI first">
        <div className="rtc-grid rtc-grid-2">
          <div className="rtc-field" data-testid="peak-sell" data-voice="market.sell">
            <div className="rtc-field-top"><span>Sell the surplus on the exchange</span></div>
            <YesNo value={Boolean(state.market?.sell)} testid="peak-sell-choice"
              onChange={(v) => setState((s) => ({ ...s, market: { ...s.market, sell: v, source: v && (!s.market?.source || s.market.source === "flat") ? "GDAM" : s.market?.source }, filled: { ...s.filled, "market.sell": false }, lp: null }))}
              yes={`On days the supply is met in full, the energy the buyer's hours and the storage do not take is sold ${fx.dayInjection ? "at any hour" : "from 18:00 to 06:00 (no connectivity in the solar hours)"}, at the market's price, within the connectivity; it assumes SECI does not take it under PPA 9.3`}
              no="Nothing is sold: the surplus is curtailed (or offered to SECI under PPA 9.3, which pays the tariff only if the Buying Entity consents; not counted here)" />
          </div>
          {state.market?.sell && (
            <div className="rtc-field" data-testid="peak-sell-market" data-voice="market.source">
              <div className="rtc-field-top"><span>Market</span></div>
              <Choice value={state.market.source} testid="peak-sell-market-choice"
                onChange={(v) => setState((s) => ({ ...s, market: { ...s.market, source: v }, lp: null }))}
                options={{
                  GDAM: { label: "IEX GDAM (green day-ahead)", detail: "Renewable power at the green price; the usual market for an RE plant" },
                  DAM: { label: "IEX DAM (day-ahead)", detail: "The conventional day-ahead market" },
                  RTM: { label: "IEX RTM (real-time)", detail: "Half-hourly sessions close to delivery" },
                }} />
            </div>
          )}
        </div>
        <p className="rtc-note">
          The RfS lets the plant sell outside the buyer's hours, on an exchange or to third parties, within its connectivity and without a NOC <Cite id="essOtherUse" compact />;
          selling while the day's supply is unmet is a breach, at 1.5 × the day's highest exchange rate <Cite id="thirdParty" compact /> <Cite id="thirdPartyPenalty" compact />.
          The PPA bars selling excess energy to anyone but SECI unless SECI refuses it <Cite id="excessFirstRefusal" compact />, and SECI buys it at the tariff only if the Buying Entity consents <Cite id="excess" compact />:
          the two differ, so ask SECI in the pre-bid queries. The sizing and the 15-minute dispatch sell only on the days the supply is met in full, at the chosen market's prices; on a day that falls short (within the free 10% of the month) nothing is sold.
        </p>
      </Section>

      <Section index="3.4" title="Payment Security Mechanism" note="Chosen once, in the Covering Letter, for the whole term">
        <YesNo value={fx.psm} onChange={(v) => setFx({ psm: v })} testid="peak-psm"
          yes={`₹${TENDER.psmChargeRsPerKwh.toFixed(2)}/kWh off every bill for the 25 years, for SECI's payment security`} no="No discount; the project is not covered" />
        <p className="rtc-note"><Cite id="psmOptIn" compact /></p>
      </Section>

      <Section index="3.5" title="Dates and the solar plan" note="Everything follows the Effective Date of the PPA; the battery supplies from month 12, the solar is due by month 18">
        <div className="rtc-grid rtc-grid-4">
          <label className="rtc-field">
            <div className="rtc-field-top"><span>Effective Date of the PPA</span></div>
            <input type="date" value={fx.ppaDate || ""} onChange={(e) => setFx({ ppaDate: e.target.value || null })} data-testid="peak-ppa-date" />
            <small>15 days after SECI's invitation to sign <Cite id="effectiveDate" compact /></small>
          </label>
          <Stat label="Financial Closure" value={fmtDate(dates?.financialClosure)} detail={`${TENDER.finCloseMonthsBeforeScd} months before the SCSD`} />
          <Stat label="Battery supplies (SCSD)" value={fmtDate(dates?.scsd)} detail={`${TENDER.essScdMonths} months from the Effective Date, for the full capacity`} />
          <Stat label="Solar commissioned by" value={fmtDate(dates?.solar)} detail={`${TENDER.reCodMonths} months from the Effective Date`} />
        </div>
        <div className="rtc-field" data-testid="peak-solar-plan" data-voice="solarPlan">
          <div className="rtc-field-top"><span>When your solar comes</span></div>
          <Choice options={SOLAR_PLANS} value={fx.solarPlan} onChange={(v2) => setFx({ solarPlan: v2 })} testid="peak-solar-plan-choice" />
        </div>
        {fx.solarPlan === "month18" && (
          <div className="rtc-grid rtc-grid-2">
            <div data-testid="peak-interim-price"><Field label="Price of the interim charging power" unit="₹/kWh" value={fx.interimPrice} onChange={(v2) => setFx({ interimPrice: v2 })} step={0.05} min={0} max={15}
              hint="Delivered to the battery, at least 51% of it renewable; the battery discharges it in the buyer's four hours for six months" /></div>
            <Stat label="Interim charging, in the project cost" value={sized ? `₹${nf(interim, 1)} cr` : "Size the plant"} detail={`${nf(mw || 0, 0)} MW × 4 h a day for ${TENDER.reCodMonths - TENDER.essScdMonths} months, at the battery's round-trip efficiency`} />
          </div>
        )}
        <p className="rtc-note">
          The sizing and the 25-year dispatch run on the full plant from the SCSD{fx.solarPlan === "month18" ? "; the six months on bought charging power are priced as a cost in the project, not dispatched" : ""}.
          A late solar costs the PBG pro rata and then the Contracted Capacity. <Cite id="scsd" compact /> <Cite id="solarDeadline" compact /> <Cite id="interimCharging" compact /> <Cite id="interimNonRe" compact /> <Cite id="solarLatePbg" compact /> <Cite id="solarLateCut" compact /> <Cite id="term" compact />
        </p>
      </Section>

      <Section index="3.6" title="Viability Gap Funding for the battery" note="A capital grant per MWh of battery, by Annexure L's points; it does not change the ranking">
        <div className="rtc-grid rtc-grid-2">
          <div className="rtc-field" data-testid="peak-vgf" data-voice="vgfClaim">
            <div className="rtc-field-top"><span>Claim VGF</span></div>
            <YesNo value={fx.vgfClaim} onChange={(v2) => setFx({ vgfClaim: v2 })} testid="peak-vgf-choice"
              yes="Claim it in Annexure M (Formats 1–3): the grant comes off the battery's cost in the financial model"
              no="Bid without VGF (Annexure M Format 3 says so): the battery is financed in full" />
            <small><Cite id="vgf" compact /> <Cite id="vgfNotRanked" compact /></small>
          </div>
          {fx.vgfClaim && (
            <div data-testid="peak-vgf-points"><Field label="Points claimed (Annexure L)" unit="points" value={fx.vgfPoints} onChange={(v2) => setFx({ vgfPoints: v2 })} step={1} min={0} max={100}
              hint={`At least ${v.minPoints} of ${v.maxPoints} by ${fmtDate(v.cutoff)}; of ${v.latePoints} by ${fmtDate(v.lateCutoff)} (PCS, transformers and civil works drop out)`} /></div>
          )}
        </div>
        {fx.vgfClaim && (
          <div className="rtc-grid rtc-grid-2">
            <label className="rtc-field">
              <div className="rtc-field-top"><span>Battery commissioned on</span></div>
              <input type="date" value={fx.vgfCommissioning || ""} onChange={(e) => setFx({ vgfCommissioning: e.target.value || null })} data-testid="peak-vgf-date" />
              <small>{fx.vgfCommissioning ? "As entered" : dates?.scsd ? `Empty: the SCSD, ${fmtDate(dates.scsd)}` : "Empty: the SCSD, once the Effective Date is in"}</small>
            </label>
            <div data-testid="peak-vgf-delay"><Field label="Months late past the cut-off" unit="months" value={fx.vgfDelayMonths} onChange={(v2) => setFx({ vgfDelayMonths: v2 })} step={1} min={0} max={12}
              hint={`₹${v.delayCutLakhPerMwh} lakh/MWh less a month, at most ₹${v.delayCutMaxLakhPerMwh} lakh/MWh; nothing beyond ${v.delayMaxMonths} months`} /></div>
          </div>
        )}
        <div className="rtc-grid rtc-grid-3" data-testid="peak-vgf-result">
          <Stat label="VGF rate" value={vgf.rateLakhPerMwh ? `₹${nf(vgf.rateLakhPerMwh, 2)} lakh/MWh` : "None"} detail={vgf.reason} />
          <Stat label="VGF on the sized battery" value={vgf.totalCr ? `₹${nf(vgf.totalCr, 1)} cr` : "–"} detail={sized ? `${nf(sized.bessMwh || 0, 0)} MWh` : "Size the plant to see it"} />
          <Stat label="Paid" value={v.shares.map((x) => `${Math.round(x * 100)}%`).join(" · ")} detail="on commissioning, then one to four years after it" />
        </div>
        <p className="rtc-note">
          Annexure L prints ₹{v.rateLakhPerMwh} lakh/MWh by {fmtDate(v.cutoff)} and ₹{v.lateRateLakhPerMwh} lakh/MWh by {fmtDate(v.lateCutoff)}, the later rate the higher: the model uses them as printed; ask SECI in the pre-bid queries.
          The points are checked at commissioning, and what was paid is recovered on misrepresentation. <Cite id="vgfMinPoints" compact /> <Cite id="vgfRate" compact /> <Cite id="vgfRateLate" compact /> <Cite id="vgfDelay" compact /> <Cite id="vgfSchedule" compact /> <Cite id="vgfVerified" compact />
        </p>
      </Section>

      <Section index="3.7" title="Money at stake" note={money ? "On the sized plant: the solar in MW, the battery in MWh" : "Size the plant to see these: they follow the installed capacity"}>
        <div className="rtc-grid rtc-grid-4" data-testid="peak-money">
          <Stat label="EMD" value={money ? cr(money.emdRs) : "–"} detail={<Cite id="emd" compact />} />
          <Stat label="PBG" value={money ? cr(money.pbgRs) : "–"} detail={<Cite id="pbg" compact />} />
          <Stat label="Net worth to show" value={money ? cr(money.netWorthRs) : "–"} detail={<Cite id="netWorth" compact />} />
          <Stat label="Success Charges with GST" value={money ? cr(money.successRs) : "–"} detail={<>in the project cost <Cite id="successCharges" compact /></>} />
        </div>
      </Section>
    </>
  );
}
