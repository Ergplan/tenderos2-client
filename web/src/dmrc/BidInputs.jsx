import React, { useState } from "react";
import { Field, Section, Stat, nf, pf } from "../rtc/ui";
import { blendedSolarCuf } from "../bid/model";
import { Choice } from "../seci/BidStep";
import Cite from "./Cite.jsx";
import { EXCESS, LOA_BY, OFFTAKES, PBG_MONTHS, SHORTFALL_MODES, SPLIT_SHARE, TENDER, VALID_TO, bgCommissionOf, demandOf, keyDates, locationsOf, moneyAtStake, penaltyMultipleOf, settingsOf, withSettings } from "./bidTerms.js";
import { LOAD_CASES, LOAD_PAGE, MONTHS, NIGHT_HOURS, NIGHT_PLANS, SOLAR_HOURS, dayShape, loadRange } from "./load.js";
import { PACK } from "./pack.js";

const fmtDate = (iso) => (iso ? iso.split("-").reverse().join(".") : "–");
const cr = (rs) => (rs == null ? "–" : `₹${nf(rs / 1e7, 2)} cr`);
const hh = (h) => `${String(h).padStart(2, "0")}:00`;
const yesNo = { yes: { label: "Yes", detail: "" }, no: { label: "No", detail: "" } };

function YesNo({ value, onChange, yes, no, testid }) {
  return <Choice options={{ yes: { ...yesNo.yes, detail: yes }, no: { ...yesNo.no, detail: no } }} value={value ? "yes" : "no"} onChange={(v) => onChange(v === "yes")} testid={testid} />;
}

/** One day of the load the plant is sized for, beside Annexure F's range, for a month and a day type. */
function LoadDay({ settings }) {
  const [month, setMonth] = useState(3); // the calendar month, 0 = January; April first, as the annexure
  const [sunday, setSunday] = useState(false);
  const shape = dayShape({ loadCase: settings.loadCase, nightPlan: settings.nightPlan, solarMwh: OFFTAKES[settings.offtake].solarMu * 1000 }, month, sunday);
  const hours = Array.from({ length: 24 - SOLAR_HOURS.start }, (_, i) => SOLAR_HOURS.start + i);
  const solarMwh = hours.filter((h) => h < SOLAR_HOURS.end).reduce((s, h) => s + shape[h], 0);
  const nightMwh = hours.filter((h) => h >= NIGHT_HOURS.start).reduce((s, h) => s + shape[h], 0);
  return (
    <div data-testid="dmrc-load-day">
      <div className="bid-filter" role="tablist" aria-label="Month">
        {MONTHS.map((name, i) => {
          const m = (i + 3) % 12;
          return <button key={name} type="button" className={month === m ? "active" : ""} onClick={() => setMonth(m)} data-testid={`dmrc-load-month-${name}`}>{name}</button>;
        })}
        <span style={{ width: 12 }} />
        {[[false, "Weekdays (Mon–Sat)"], [true, "Weekend (Sunday)"]].map(([v, label]) => (
          <button key={label} type="button" className={sunday === v ? "active" : ""} onClick={() => setSunday(v)} data-testid={`dmrc-load-${v ? "sunday" : "weekday"}`}>{label}</button>
        ))}
      </div>
      <table className="win-table dmrc-load" data-testid="dmrc-load-table">
        <thead><tr><th>Hour</th><th>Annexure F, MW</th><th>Sized for, MW</th><th style={{ width: "50%" }}>{`Solar hours ${nf(solarMwh, 0)} MWh · battery ${nf(nightMwh, 0)} MWh that day`}</th></tr></thead>
        <tbody>
          {hours.map((h) => {
            const range = loadRange(month, sunday, h);
            const night = h >= NIGHT_HOURS.start;
            return (
              <tr key={h}>
                <td>{hh(h)}–{hh(h + 1)}</td>
                <td>{range[0]}–{range[1]}</td>
                <td>{shape[h] > 0 ? nf(shape[h], 1) : "–"}</td>
                <td><span className="dmrc-bar" style={{ width: `${(shape[h] / TENDER.maxMw) * 100}%`, background: night ? "var(--chapter, #a98bff)" : "#f5b83d" }} title={night ? "From the battery" : "From the solar"} /></td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/**
 * Step 3 of the DMRC Bid tab: what the tender buys and the choices that shape the sizing and the
 * model: which figure of Annexure F's ranges the solar-hour load follows, the solar-hour energy the
 * revenue is planned on, how the battery's 685 MWh a day is placed, the shortfall plan, the sale of
 * what DMRC does not take, the dates from the Letter of Award, and the money at stake. Every choice
 * changes the terms the HiGHS sizing and the financial model work to (bidTerms.js).
 */
export default function BidInputs({ state, setState, terms }) {
  const fx = settingsOf(state.dmrc);
  const setFx = (patch) => setState((s) => withSettings(s, patch));
  const load = demandOf(fx);
  const dates = keyDates(fx.loaDate);
  const tariff = state.quoteTariff ?? state.lp?.tariff ?? null;
  const money = moneyAtStake(tariff);
  const bg = bgCommissionOf(fx, tariff);
  const sized = state.lp?.sizes || null;
  const places = locationsOf(fx, sized);
  const cuf1 = state.src?.solar?.cuf;
  const loadHref = `${PACK.folder}RfS.pdf#page=${LOAD_PAGE}`;
  return (
    <>
      <Section index="3" title="What you bid" note="One fixed tariff in ₹/kWh for 25 years; the lowest tariff of the e-reverse auction wins the whole contract">
        <div className="rtc-grid rtc-grid-4" data-testid="dmrc-what">
          <Stat label="Energy to DMRC" value={`${TENDER.aeoMu} MU a year`} detail={<>250 MU in the solar hours, 250 MU through the battery <Cite id="aeo" compact /></>} />
          <Stat label="You guarantee" value={`${TENDER.aggMu} MU a year`} detail={<>225 MU solar hours + 250 MU non-solar; short of it, 1.5 × tariff <Cite id="agg" compact /></>} />
          <Stat label="DMRC guarantees" value={`${TENDER.ageoMu} MU a year`} detail={<>200 MU solar hours + 250 MU non-solar <Cite id="ageo" compact /></>} />
          <Stat label="Connectivity" value={`${TENDER.maxMw} MW`} detail={<>at 220 kV or above, ISTS <Cite id="connectivity150" compact /></>} />
        </div>
        <p className="rtc-note">
          The tender buys energy, not a contracted MW: the plant is sized for DMRC's load hour by hour at the delivery point, within the 150 MW of connectivity. The whole contract goes to one bidder; there is no part capacity to choose.
          {" "}<Cite id="quantum" compact /> <Cite id="atDelivery" compact /> <Cite id="winner" compact /> <Cite id="fixed25" compact />
        </p>
      </Section>

      <Section index="3.1" title="DMRC's load in the solar hours" note={`Annexure F gives each hour's load as a range; the model takes the solar hours as ${hh(SOLAR_HOURS.start)} to ${hh(SOLAR_HOURS.end)}`}>
        <div className="rtc-field" data-testid="dmrc-loadcase-field">
          <div className="rtc-field-top"><span>Which figure of each range the load follows</span></div>
          <Choice options={LOAD_CASES} value={fx.loadCase} onChange={(v) => setFx({ loadCase: v })} testid="dmrc-loadcase" />
        </div>
        <div className="rtc-field" data-testid="dmrc-offtake-field">
          <div className="rtc-field-top"><span>Energy DMRC takes in the solar hours</span></div>
          <Choice options={OFFTAKES} value={fx.offtake} onChange={(v) => setFx({ offtake: v })} testid="dmrc-offtake" />
        </div>
        <p className="rtc-note" data-testid="dmrc-load-note">
          As printed, the chosen figures come to {nf(load.printedSolarMwh / 1000, 0)} MU a year from {hh(SOLAR_HOURS.start)} to {hh(SOLAR_HOURS.end)}; every hour is scaled by {nf(load.scale, 3)} so that the year is the {nf(load.solarMwh / 1000, 0)} MU the revenue is planned on (at most {nf(load.peakSolarMw, 1)} MW in an hour).
          The developer's guarantee in the solar hours is held as 90% of it each year (225 of 250 MU), a floor the sizing may not go under.
          {" "}<a className="seci-link" href={loadHref} target="_blank" rel="noreferrer">Annexure F, p. {LOAD_PAGE}</a> <Cite id="solarLoad" compact /> <Cite id="loadLower" compact /> <Cite id="offtakeLimit" compact />
        </p>
      </Section>

      <Section index="3.2" title="The battery's hours" note="685 MWh a day after 17:00, in one discharge; DMRC names the hours day by day">
        <Choice options={NIGHT_PLANS} value={fx.nightPlan} onChange={(v) => setFx({ nightPlan: v })} testid="dmrc-nightplan" />
        <p className="rtc-note">
          {nf(load.nightMwh / 1000, 1)} MU a year. The battery charges from the project's solar only, and the RfS asks for it to be full by 17:00; the sizing charges it whenever the solar allows and checks the energy, not the hour.
          {" "}<Cite id="bessDaily" compact /> <Cite id="bessProportion" compact /> <Cite id="charged17" compact /> <Cite id="chargeSolarHours" compact /> <Cite id="dailyHours" compact /> <Cite id="bessLosses" compact />
        </p>
        <LoadDay settings={fx} />
      </Section>

      <Section index="3.3" title="Shortfall in the non-solar hours" note="The developer guarantees the whole 250 MU; what falls short costs 1.5 × the tariff">
        <Choice options={SHORTFALL_MODES} value={fx.shortfall} onChange={(v) => setFx({ shortfall: v })} testid="dmrc-shortfall" />
        <div className="rtc-field" data-testid="dmrc-gst">
          <div className="rtc-field-top"><span>GST on the penalty</span></div>
          <YesNo value={fx.gstOnPenalty} onChange={(v) => setFx({ gstOnPenalty: v })} testid="dmrc-gst-choice"
            yes="The penalty costs 1.5 × the tariff + 18% GST: 1.77 × the tariff on each unit short, as the RfS words it"
            no="The penalty is counted at 1.5 × the tariff, without GST" />
        </div>
        <p className="rtc-note" data-testid="dmrc-penalty-note">
          Each unit short in the non-solar hours costs {nf(penaltyMultipleOf(fx), 2)} × the tariff{fx.shortfall === "hard" ? " (the plant is sized to have none)" : ""} and earns nothing.
          The penalty is counted for the year, apart for the solar and the non-solar hours; outages do not reduce the guarantee, grid unavailability does.
          {" "}<Cite id="shortfall" compact /> <Cite id="shortfallRate" compact /> <Cite id="separate" compact /> <Cite id="outages" compact /> <Cite id="grid" compact />
        </p>
      </Section>

      <Section index="3.4" title="Energy DMRC does not take" note="What the load and the battery leave over, within the 150 MW of connectivity; DMRC has the first right to it at 60% of the tariff">
        <div className="rtc-field" data-testid="dmrc-excess-field">
          <div className="rtc-field-top"><span>What happens to the surplus</span></div>
          <Choice options={EXCESS} value={fx.excess} onChange={(v) => setFx({ excess: v })} testid="dmrc-excess" />
        </div>
        {(fx.excess === "market" || fx.excess === "firstRight") && (
          <div className="rtc-field" data-testid="dmrc-sell-market">
            <div className="rtc-field-top"><span>Exchange</span></div>
            <Choice value={state.market.source} testid="dmrc-sell-market-choice"
              onChange={(v) => setState((s) => ({ ...s, market: { ...s.market, source: v }, lp: null }))}
              options={{
                GDAM: { label: "IEX GDAM (green day-ahead)", detail: "Renewable power at the green price; the usual market for an RE plant" },
                DAM: { label: "IEX DAM (day-ahead)", detail: "The conventional day-ahead market" },
                RTM: { label: "IEX RTM (real-time)", detail: "Half-hourly sessions close to delivery" },
              }} />
          </div>
        )}
        <p className="rtc-note" data-testid="dmrc-excess-note">
          {fx.excess === "market" && "The model sells every hour's surplus at the exchange's price, as if DMRC never used its right. "}
          {fx.excess === "firstRight" && "A buyer with a first right uses it when it is the cheaper for it: in each hour the surplus earns the lower of 60% of the tariff and the exchange's price. The cautious of the two selling cases. "}
          {fx.excess === "dmrc" && "Every unit of the surplus is paid by DMRC at 60% of the tariff, whatever the exchange pays: the best case when 60% of the tariff is above the exchange's midday price, and DMRC is not obliged to take it. "}
          {fx.excess === "none" && "Nothing is earned on the surplus: the cautious case. "}
          The RfS gives DMRC the first right to the energy above 500 MU a year and does not say what the developer may do with what DMRC leaves; the transmission charges on a sale to others are the seller's. Ask DMRC.
          {" "}<Cite id="excess" compact /> <Cite id="allRe" compact /> <Cite id="istsAfterCod" compact />
        </p>
      </Section>

      <Section index="3.4.1" title="Locations" note="Anywhere in India, on one location or two; with two, each holds 40% to 60% of the solar and battery capacity">
        <div className="rtc-field" data-testid="dmrc-split">
          <div className="rtc-field-top"><span>The project is on</span></div>
          <Choice value={fx.split ? "two" : "one"} onChange={(v) => setFx({ split: v === "two" })} testid="dmrc-split-choice"
            options={{
              one: { label: "One location", detail: "The solar and the battery together at one ISTS substation" },
              two: { label: "Two locations", detail: "Two units, each with its own solar, battery and delivery point at 220 kV or above; one developer owns both" },
            }} />
        </div>
        {fx.split && (
          <>
            <div className="rtc-grid rtc-grid-3">
              <div data-testid="dmrc-split-share"><Field label="Capacity at the first location" unit="%" pct value={fx.splitShare} onChange={(v) => setFx({ splitShare: v })} step={1} min={SPLIT_SHARE.min * 100} max={SPLIT_SHARE.max * 100}
                hint={`${Math.round(SPLIT_SHARE.min * 100)}% to ${Math.round(SPLIT_SHARE.max * 100)}%; the second location holds the rest`} /></div>
              <div data-testid="dmrc-split-cuf"><Field label="Solar CUF at the second location" unit="%" pct value={fx.cuf2} onChange={(v) => setFx({ cuf2: v })} step={0.1} min={10} max={40} digits={2} allowEmpty
                hint={fx.cuf2 ? `The first location's is ${cuf1 ? pf(cuf1, 1) : "on the Design step"}; the plant's is ${cuf1 ? pf(blendedSolarCuf(state), 2) : "–"}` : `Empty: the first location's${cuf1 ? `, ${pf(cuf1, 1)}` : " (Design step)"}`} /></div>
              <div data-testid="dmrc-split-evac"><Field label="Second location's connection" unit="₹ cr" value={fx.evacuation2Cr} onChange={(v) => setFx({ evacuation2Cr: v })} step={1} min={0} max={2000}
                hint="Its line and bays to the ISTS substation, in the project cost; the first location's is the evacuation cost on the Design step" /></div>
            </div>
            <table className="win-table" data-testid="dmrc-split-table">
              <thead><tr><th>Location</th><th>Share</th><th>Solar, MWac</th><th>Battery, MW / MWh</th><th>Load to connect for, MW</th></tr></thead>
              <tbody>
                {places.map((l, i) => (
                  <tr key={i}>
                    <td>{i === 0 ? "First" : "Second"}</td>
                    <td>{pf(l.share, 0)}</td>
                    <td>{sized ? nf(l.solarMw, 0) : "after sizing"}</td>
                    <td>{sized ? `${nf(l.bessMw, 0)} / ${nf(l.bessMwh, 0)}` : "after sizing"}</td>
                    <td>{nf(l.loadMw, 0)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </>
        )}
        <p className="rtc-note">
          {fx.split
            ? "The solar profile is the two locations' by their shares: the second with its own CUF and its own weather (a typical year with other cloudy days), which evens out the supply a little. The battery is split in the same shares, and the dispatch runs the two as one plant: it does not stop one location's solar from standing in for the other's battery, so check the smaller location on its own if the two differ much. "
            : "One location: the plant on the Design step, with its losses to the delivery point. "}
          <Cite id="locations" compact /> <Cite id="locationShare" compact /> <Cite id="voltage" compact /> <Cite id="colocated" compact /> <Cite id="locationChange" compact />
        </p>
      </Section>

      <Section index="3.5" title="Dates" note="Every date counts from the Letter of Award; supply starts 15 months after it">
        <div className="rtc-grid rtc-grid-4">
          <label className="rtc-field">
            <div className="rtc-field-top"><span>Letter of Award (assumed)</span></div>
            <input type="date" value={fx.loaDate || ""} onChange={(e) => setFx({ loaDate: e.target.value || null })} data-testid="dmrc-loa-date" />
            <small>Within the bid's validity, to {fmtDate(VALID_TO)}; by {fmtDate(LOA_BY)} for the SCSD to fall on or before {fmtDate(TENDER.istsDate)} <Cite id="validity" compact /></small>
          </label>
          <Stat label="PBG of ₹59.73 cr by" value={fmtDate(dates?.pbg)} detail={<>30 days; the LoA may be rescinded after 60 <Cite id="pbgTime" compact /></>} />
          <Stat label="PPA signed by" value={fmtDate(dates?.ppa)} detail={<>60 days from the LoA <Cite id="ppaSigning" compact /></>} />
          <Stat label="Location may change until" value={fmtDate(dates?.locationChange)} detail={<>3 months, with DMRC's consent <Cite id="locationChange" compact /></>} />
          <Stat label="CTU connectivity by" value={fmtDate(dates?.connectivity)} detail={<>6 months from the PPA <Cite id="connectivityMilestone" compact /></>} />
          <Stat label="Approvals by" value={fmtDate(dates?.approvals)} detail={<>9 months from the PPA <Cite id="approvals" compact /></>} />
          <Stat label="Supply starts (SCSD)" value={fmtDate(dates?.scsd)} tone={dates?.afterIstsDate ? "bad" : undefined} detail={<>15 months from the LoA; the 25 years run from it <Cite id="scsd" compact /></>} />
          <Stat label="Latest start" value={fmtDate(dates?.latestStart)} detail={<>9 months more, with the delay penalty <Cite id="maxDelay" compact /></>} />
        </div>
        {dates?.afterIstsDate && (
          <p className="alert warn" data-testid="dmrc-ists-warning">
            With this Letter of Award the SCSD falls after {fmtDate(TENDER.istsDate)}. A start after that date costs the higher delay penalty and, if DMRC loses the ISTS waiver, ₹{TENDER.tariffCutRsPerKwh.toFixed(2)}/kWh off the tariff for the whole term: the RfS does not say what applies when the SCSD itself is later. Raise it with DMRC.
          </p>
        )}
        <p className="rtc-note">
          The sizing and the 25-year dispatch run from the SCSD. Each milestone missed costs ₹3 lakh a day, waived if supply starts on time; a late start costs a day's guaranteed offtake at the tariff × 1.25 for each day.
          {" "}<Cite id="milestonePenalty" compact /> <Cite id="delayPenalty" compact /> <Cite id="delayBeyond" compact /> <Cite id="tariffCut" compact /> <Cite id="substationDate" compact /> <Cite id="term" compact />
        </p>
      </Section>

      <Section index="3.6" title="Money at stake" note={tariff ? `Fixed by the RfS, but for the Contract Bank Guarantee and the delay penalty, here at ₹${nf(tariff, 2)}/kWh` : "Fixed by the RfS; the Contract Bank Guarantee and the delay penalty follow the tariff: size the plant to see them"}>
        <div className="rtc-grid rtc-grid-4" data-testid="dmrc-money">
          <Stat label="EMD, with the bid" value={cr(money.emdRs)} detail={<Cite id="emd" compact />} />
          <Stat label="PBG, before the PPA" value={cr(money.pbgRs)} detail={<Cite id="pbg" compact />} />
          <Stat label="Contract Bank Guarantee" value={cr(money.cbgRs)} detail={<>450 MU × the tariff, for the 25 years <Cite id="cbgAmount" compact /></>} />
          <Stat label="Each day supply starts late" value={cr(money.delayPerDayRs)} detail={<>with GST; × 1.50 more beyond 30.06.2028 <Cite id="delayPenalty" compact /></>} />
          <Stat label="Net worth to show" value={cr(money.netWorthRs)} detail={<Cite id="netWorth" compact />} />
          <Stat label="Liquidity: one of" value="₹137.33 cr turnover" detail={<>or ₹27.47 cr PBDIT, or a ₹34.33 cr line of credit <Cite id="turnover" compact /></>} />
          <Stat label="Experience" value="20 MWp solar or 20 MWh BESS" detail={<>one project in the last 7 years <Cite id="technicalBess" compact /></>} />
          <Stat label="Tender fee with GST" value={`₹${nf(money.tenderFeeRs, 0)}`} detail={<Cite id="tenderFee" compact />} />
        </div>
      </Section>

      <Section index="3.7" title="Bank guarantees' commission" note="The EMD, the PBG and the Contract Bank Guarantee, when they are bank guarantees the project pays for">
        <div className="rtc-grid rtc-grid-2">
          <div className="rtc-field" data-testid="dmrc-bg">
            <div className="rtc-field-top"><span>Carry the commission in the project</span></div>
            <YesNo value={fx.bgCommission} onChange={(v) => setFx({ bgCommission: v })} testid="dmrc-bg-choice"
              yes="The EMD's and the PBG's commission go in the project cost, the Contract Bank Guarantee's in each year's operating cost"
              no="Not in the model: the guarantees are carried by the sponsor, or given as deposits" />
          </div>
          {fx.bgCommission && (
            <div data-testid="dmrc-bg-rate"><Field label="Commission" unit="% a year" value={fx.bgRatePct} onChange={(v) => setFx({ bgRatePct: v })} step={0.05} min={0} max={10}
              hint="On the guaranteed amount; banks quote about 0.5% to 1.5% a year, more without full margin" /></div>
          )}
        </div>
        {fx.bgCommission && (
          <div className="rtc-grid rtc-grid-4" data-testid="dmrc-bg-result">
            <Stat label="EMD, 165 days" value={`₹${nf(bg.emdCr, 2)} cr`} detail="the bid's 120 days of validity + 45" />
            <Stat label={`PBG, ${nf(PBG_MONTHS, 1)} months`} value={`₹${nf(bg.pbgCr, 2)} cr`} detail="from a month after the LoA to 45 days after the SCSD" />
            <Stat label="In the project cost" value={`₹${nf(bg.capexCr, 2)} cr`} detail="the two together" />
            <Stat label="Contract Bank Guarantee, a year" value={`₹${nf(bg.cbgPerYearCr, 2)} cr`} detail={`on ₹${nf(bg.cbgCr, 0)} cr: 450 MU at ₹${nf(bg.tariff, 2)}/kWh (${state.quoteTariff ? "your quote" : state.lp ? "the sized tariff" : "a first guess, until the plant is sized"}), for the 25 years`} />
          </div>
        )}
        <p className="rtc-note"><Cite id="emdValidity" compact /> <Cite id="pbg" compact /> <Cite id="cbg" compact /> <Cite id="cbgAmount" compact /> <Cite id="cbgValidity" compact /></p>
      </Section>
    </>
  );
}
