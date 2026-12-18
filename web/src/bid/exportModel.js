// Tender to Bid: the financial-model workbook request (POST /api/bid/model builds the .xlsx).
// Everything comes from what the tab computed: the tender's terms, the bidder's inputs (each
// marked as typed, benchmark or default), the sized plant and the financial model's years; and,
// for the Live model sheet, the model's inputs and the optimiser's energy by year.
import { BENCHMARK_NOTE, FINANCE_FIELDS, SOURCES, SOURCE_FIELDS, capacityPages, capacityWarnings, capexBySource, plantMw, solarMinMw, usesD15 } from "./model.js";
import { buildChecklist } from "./Checklist.jsx";
import { liveModelRequest } from "./liveModelRequest.js";

const STATUS = { met: "Met", failed: "Not met", na: "Not required", info: "Noted" };
const SIZE = { solar: "solarMw", wind: "windMw", hydro: "hydroMw", biomass: "biomassMw", thermal: "thermalMw", bess: "bessMw" };
const fmtDate = (v) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(v || ""));
  return m ? `${m[3]}.${m[2]}.${m[1]}` : v || "";
};

/** The workbook request for the bid that was sized and priced. */
export function modelExport({ state, terms, finance, costs, fin, prices, bess, ops, dfrTarget }) {
  const lp = state.lp;
  const values = state.tender?.result?.values || {};
  const total = plantMw(state, terms);
  const y1 = finance.rows[0];
  const on = SOURCES.filter((s) => state.sources[s.id]);
  const checks = buildChecklist(state, terms, lp, finance.tariff);
  const met = checks.filter((c) => c.status === "met").length;
  const failed = checks.filter((c) => c.status === "failed");
  const tenderNumber = values["core.identity.tender_number"] || "";
  const issuer = values["core.identity.issuing_agency"] || "";
  const sourceOf = (path) => (state.filled?.[path] ? "Industry benchmark" : "Your input");
  const mix = lp.perYear?.[0] || {};
  const capex = capexBySource(lp.sizes, costs);

  const outputs = [
    ["Bid tariff (₹/kWh)", finance.tariff, "tariff", `Tariff that gives the ${(fin.targetEquityIrr * 100).toFixed(2)}% target equity IRR`, "tariff"],
    ["Equity IRR", finance.equityIrr, "pct", "", "equityIrr"],
    ["Project IRR", finance.projectIrr, "pct", "", "projectIrr"],
    ["Equity NPV at the target IRR (₹ cr)", finance.equityNpv, "cr", "", "equityNpv"],
    ["Minimum DSCR", finance.minDscr, "x", "", "minDscr"],
    ["Average DSCR", finance.avgDscr, "x", "", "avgDscr"],
    ["Equity payback (year)", finance.payback ?? "beyond the term", "int", "", "payback"],
    ["Project cost (₹ cr)", finance.capex.total, "cr", `₹${(finance.capex.total / (total || 1)).toFixed(2)} cr per contracted MW`, "capexTotal"],
    ["Debt (₹ cr)", finance.debt, "cr", "", "debt"],
    ["Equity (₹ cr)", finance.equity, "cr", "", "equity"],
    ["Levelised cost of supply (₹/kWh)", finance.lcoe, "tariff", `at a ${(fin.discountRate * 100).toFixed(1)}% discount rate`, "lcoe"],
    ["Least-tariff sizing (HiGHS, ₹/kWh)", lp.tariff, "tariff", "Screening tariff of the sizing; the bid tariff is from the full financial model"],
    ["Year-1 supply (MU)", y1.deliveredMu, "mu", `${(y1.dfr * 100).toFixed(1)}% of contracted`],
    ["Year-1 market sale (MU)", y1.excessMu, "mu"],
    [`Revenue over ${finance.rows.length} years (₹ cr)`, finance.totals.revenue, "cr", "", "revenueTotal"],
    ["Tender conditions", `${met} met, ${failed.length} not met`, "text", failed.map((c) => c.condition).join("; ")],
  ];
  const plant = [
    ["Contracted capacity (MW)", total, "mw", state.bid.greenshoe ? `bid ${state.bid.baseMw} MW + greenshoe ${terms.greenshoeMw} MW` : "bid capacity"],
    ...on.filter((s) => s.id !== "bess").map((s) => [`${s.title} (MW)`, Math.max(0, lp.sizes[SIZE[s.id]] || 0), "mw",
      `${state.src[s.id].capacity.mode === "fixed" ? "fixed by you" : "sized by the optimizer"}${mix[`${s.id}Mu`] !== undefined ? ` · ${Math.round(mix[`${s.id}Mu`])} MU in year 1` : ""}`]),
    ...(state.sources.bess ? [["Battery power (MW)", lp.sizes.bessMw, "mw", lp.sites?.split ? "both sites together" : ""], ["Battery energy (MWh)", lp.sizes.bessMwh, "mw"]] : []),
    ...(lp.sites?.split ? [
      ["Battery at the solar site (MW / MWh)", `${Math.round(lp.sizes.bessSolarSiteMw)} MW / ${Math.round(lp.sizes.bessSolarSiteMwh)} MWh`, "text"],
      ["Battery at the wind site (MW / MWh)", `${Math.round(lp.sizes.bessWindSiteMw)} MW / ${Math.round(lp.sizes.bessWindSiteMwh)} MWh`, "text"],
      ["Separate sites", "each battery charges from its own site only", "text", "split decided by HiGHS"],
    ] : []),
    ...(mix.greenShare !== undefined ? [["Green share, year 1", mix.greenShare, "pct"]] : []),
  ];
  const keyInputs = [
    ["Bid capacity (MW)", state.bid.baseMw, "mw", capacityWarnings(state, terms).join("; ")],
    ...on.map((s) => {
      const src = state.src[s.id];
      const parts = SOURCE_FIELDS[s.id].filter((f) => ["cuf", "capex", "om", "fuel", "fixed", "energy", "rec", "duration", "rte"].includes(f.key))
        .map((f) => `${f.label} ${f.pct ? `${(src[f.key] * 100).toFixed(1)}%` : f.options ? (f.options.find(([k]) => k === src[f.key])?.[1] || src[f.key]) : src[f.key]}${f.pct || f.options ? "" : ` ${f.unit}`}`);
      return [s.title, parts.join(" · "), "text"];
    }),
    ["Financing", `equity IRR ${(fin.targetEquityIrr * 100).toFixed(1)}% · debt ${(fin.debtFraction * 100).toFixed(0)}% at ${(fin.interestRate * 100).toFixed(2)}% for ${fin.tenorYears} years · tax ${(fin.taxRate * 100).toFixed(2)}%`, "text"],
    ["Market sale", state.market.sell ? (state.market.source === "flat" ? `flat ₹${state.market.flatPrice}/kWh` : `IEX ${state.market.source}, hourly${prices?.markets?.[state.market.source] ? `, ${prices.markets[state.market.source].from} to ${prices.markets[state.market.source].to}` : ""}`) : "none", "text"],
  ];
  const tender = [
    ["Procurer", issuer, "text"],
    ["Tender", tenderNumber, "text", values["core.identity.title"] || ""],
    ["Capacity", `${terms.baseMw || "–"} MW${terms.greenshoeMw ? ` + ${terms.greenshoeMw} MW greenshoe` : ""}${terms.partAllowed === false ? ", no part capacity" : ""}`, "text"],
    ["Supply floors", terms.rules.map((r) => `${r.label} ${Math.round(r.target * 100)}%`).join(" · "), "text"],
    ["Least green share", terms.greenMin ? `${Math.round(terms.greenMin * 100)}% each year` : "Not stated", "text"],
    ["Mandatory solar", terms.solarMultiple ? `${terms.solarMultiple} × contracted = ${solarMinMw(state, terms)} MW` : "Not stated", "text"],
    ["PPA term", terms.years ? `${terms.years} years` : "Not stated", "text"],
    ["Supply start", `${fmtDate(terms.supplyStart)}${terms.greenshoeStart ? `; greenshoe ${fmtDate(terms.greenshoeStart)}` : ""}`, "text"],
    ["Ceiling tariff", terms.ceiling ? `₹${terms.ceiling}/kWh` : "Not stated", "text"],
  ];
  // the 15-minute dispatch behind the model's energy, when the bid keeps one and the model runs on it
  const on15 = usesD15(lp);
  const notes = [
    ...(on15 ? [`Energy from the 15-minute dispatch: every year's supply, market sale, bought power and penalised shortfall are the engine's 15-minute dispatch of the sized plant (96 blocks a day, ${lp.d15.years.length} years; sheet 15-minute dispatch), not the hourly sizing.`] : []),
    "Every tender condition comes from the tender reading, with its page and quote (sheet Tender conditions).",
    `Inputs marked "Industry benchmark" are ${BENCHMARK_NOTE.charAt(0).toLowerCase()}${BENCHMARK_NOTE.slice(1)}; the rest are the bidder's own (sheet Inputs).`,
    ...capacityWarnings(state, terms).map((w) => `${w}${capacityPages(terms).length ? ` (p. ${capacityPages(terms).join(", ")})` : ""}; this model is for ${state.bid.baseMw} MW.`),
  ];

  const inputs = [];
  inputs.push({ group: "Bid", input: "Bid capacity", value: state.bid.baseMw, unit: "MW", source: state.filled?.["bid.baseMw"] ? "Prefilled" : "Your input" });
  inputs.push({ group: "Bid", input: "Sized for the greenshoe", value: state.bid.greenshoe ? "Yes" : "No", unit: "", source: "Your input" });
  for (const s of on) {
    const src = state.src[s.id];
    inputs.push({ group: s.title, input: "Capacity", value: src.capacity.mode === "fixed" ? src.capacity.mw : (src.capacity.mw || "automatic limit"), unit: "MW", source: src.capacity.mode === "fixed" ? "Fixed by you" : "Upper limit for the optimizer" });
    for (const f of SOURCE_FIELDS[s.id]) {
      const v = src[f.key];
      inputs.push({ group: s.title, input: f.label, value: f.options ? (f.options.find(([k]) => k === v)?.[1] || v) : v, unit: f.pct ? "%" : f.unit || "", source: sourceOf(`${s.id}.${f.key}`) });
    }
  }
  for (const f of FINANCE_FIELDS) inputs.push({ group: "Financing", input: f.label, value: state[f.section][f.key], unit: f.pct ? "%" : f.unit || "", source: sourceOf(`${f.section}.${f.key}`) });
  const otherTerms = [["Repayment", fin.repayment], ["Tax depreciation", fin.taxDepreciation], ["WDV rate", fin.wdvRate, "%"], ["Book life", fin.bookLifeYears, "years"], ["Salvage value", fin.salvagePct, "%"], ["Receivable days", fin.receivableDays, "days"], ["Discount rate (LCOE, NPV)", fin.discountRate, "%"]];
  for (const [label, value, unit] of otherTerms) inputs.push({ group: "Financing", input: label, value, unit: unit || "", source: "Model default (editable on Financials)" });
  inputs.push({ group: "Market", input: "Sell in the market", value: state.market.sell ? `Yes, ${state.market.source === "flat" ? `flat ₹${state.market.flatPrice}/kWh` : `IEX ${state.market.source}`}` : "No", unit: "", source: state.filled?.["market.sell"] ? "Industry benchmark" : "Your input" });

  const capexRows = [
    ...on.map((s) => [`${s.title}`, capex[s.id] || 0, "cr", s.id === "hydro" || s.id === "thermal" ? "0 when the power is bought under contract" : ""]),
    ["Transmission / evacuation", (costs.evacuationCr || 0) * (1 + (costs.preopPct || 0)), "cr"],
    ["Total project cost (incl. pre-operative & IDC)", finance.capex.total, "cr", `pre-operative ${((costs.preopPct || 0) * 100).toFixed(1)}% of hard cost`],
    ["Debt", finance.debt, "cr", `${(fin.debtFraction * 100).toFixed(0)}%`],
    ["Equity", finance.equity, "cr"],
  ];

  const plantLines = [];
  if (state.sources.biomass) plantLines.push(["Biomass fuel", "fuel"]);
  if (state.sources.hydro) plantLines.push(["Hydro fixed + energy cost", "hydroCost"]);
  if (state.sources.thermal) plantLines.push(["Thermal (non-RE) cost incl. RECs", "thermalCost"]);
  const energyMu = [];
  if (state.sources.biomass) energyMu.push(["Biomass generation", "biomassMu", "mu", "MU"]);
  if (state.sources.hydro) energyMu.push(["Hydro energy", "hydroMu", "mu", "MU"]);
  if (state.sources.thermal) energyMu.push(["Thermal (non-RE) energy", "thermalMu", "mu", "MU"]);
  const buyerSold = finance.rows.some((r) => r.buyerExcessMu > 0);
  const energy = { title: "Energy and tariff", lines: [
    ["Contracted energy", "demandMu", "mu", "MU"], ["Delivered to the procurer", "deliveredMu", "mu", "MU"], ["Delivered ÷ contracted", "dfr", "pct", "", false],
    [buyerSold ? "Sold, in the market and to the buyer" : "Sold in the market", "excessMu", "mu", "MU"], ...(buyerSold ? [[terms?.workbookLabels?.buyerMu || "Of which the buyer takes at half the tariff (Solar Hours excess)", "buyerExcessMu", "mu", "MU"]] : []), ...energyMu, ["Tariff", "tariff", "tariff", "₹/kWh", false],
  ] };
  const revenue = { title: "Revenue", lines: [
    ["PPA supply revenue", "energyRevenue"], [lp.market ? `Market sale revenue (IEX ${lp.market})` : "Market sale revenue", "surplusRevenue"],
    ...(buyerSold ? [[terms?.workbookLabels?.buyerRev || "Solar Hours excess sold to the buyer", "buyerRevenue"]] : []), ["Shortfall penalty", "penalty"], ["Total revenue", "revenue"],
  ] };
  // SECI-FDRE-X: the power bought (green market, bilateral) and the PSM discount, when there are any
  const bought = finance.rows.some((r) => (r.charging || 0) > 0);
  const psm = finance.rows.some((r) => (r.pxFees || 0) > 0);
  const costsSection = { title: "Operating costs", lines: [
    ["O&M", "om"], ["Insurance", "insurance"], ["Other fixed cost", "other"], ...plantLines,
    ...(bought ? [[terms?.workbookLabels?.chargingCost || "Power bought", "charging"]] : []),
    ...(psm ? [[terms?.workbookLabels?.pxFeeCost || "Per-kWh charges", "pxFees"]] : []),
    ["Total operating cost", "opex"],
  ] };
  const streams = [energy, revenue, costsSection, { title: "Capital spend in operation", lines: [["Battery augmentation", "augCapex"]] }];
  const statements = [
    energy, revenue, costsSection,
    { title: "Profit and loss", lines: [["EBITDA", "ebitda"], ["Book depreciation", "bookDep"], ["Interest", "interest"], ["Profit before tax", "pbt"], ["Tax depreciation", "taxDep"], ["Tax", "tax"], ["Profit after tax", "pat"]] },
    { title: "Cash flow", lines: [["Receivables", "receivables", "cr", "₹ cr", false], ["Working capital change", "dWc"], ["Battery augmentation", "augCapex"], ["CFADS", "cfads"], ["Debt service", "debtService"], ["Free cash to equity", "fcfe"], ["Cumulative equity cash", "cumEquity", "cr", "₹ cr", false], ["Project cash flow", "projectCf"]] },
    { title: "Debt", lines: [["Opening debt", "openingDebt", "cr", "₹ cr", false], ["Interest", "interest"], ["Principal", "principal"], ["Closing debt", "closingDebt", "cr", "₹ cr", false], ["DSCR", "dscr", "x", "×", false]] },
  ];

  const conditions = checks.map((c) => ({ condition: c.condition, tender: c.tender, page: c.source?.page ?? null, quote: c.source?.quote || "", result: c.result, status: STATUS[c.status] || c.status }));
  const shortName = (issuer.match(/\(([^)]+)\)/)?.[1] || "Tender").replace(/\s+/g, "_");
  return {
    fileName: `${shortName}_bid_${state.bid.baseMw}MW_financial_model`,
    title: `${issuer.match(/\(([^)]+)\)/)?.[1] || issuer || "Tender"} ${values["core.identity.tender_type_as_stated"] || ""} · bid financial model`.replace(/\s+/g, " "),
    subtitle: [tenderNumber, terms?.supplyLabel ? `${total} MW, ${terms.supplyLabel}` : `${total} MW round the clock`, `${finance.rows.length} years`].filter(Boolean).join(" · "),
    tenderNumber,
    cover: { outputs, plant, inputs: keyInputs, tender, notes },
    conditions,
    inputs,
    plant,
    capex: capexRows,
    rows: finance.rows,
    streams,
    statements,
    flows: { equity: finance.equityFlows, project: finance.projectFlows },
    live: ops && bess ? liveModelRequest({ state, lp, finance, costs, fin, bess, ops, dfrTarget, sourceOf,
      labels: on15 ? { ...(terms?.workbookLabels || {}), energySection: "Energy (the 15-minute dispatch of every year, summed by year)" } : terms?.workbookLabels || null }) : null,
    // the 15-minute dispatch by year, beside the hourly sizing it replaces in the model (sheet 15-minute dispatch)
    ...(on15 ? { dispatch15: { years: lp.d15.years, hourly: (lp.lifetime || []).map((r) => ({ year: r.year, deliveredMu: (r.deliveredMwh || 0) / 1000, soldMu: (r.exportMwh || 0) / 1000, soldRevenueCr: r.exportRevenueCr ?? null, boughtCostCr: r.purchaseCostCr ?? null, penalisedMu: (r.blockShortfallMwh || 0) / 1000 })), tariff: lp.tariff, market: lp.market || null } } : {}),
  };
}

/** POST the request and save the workbook. */
export async function downloadModel(payload) {
  const res = await fetch("/api/bid/model", {
    method: "POST",
    headers: { "content-type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify(payload),
  });
  if (!res.ok) {
    let msg = `Download failed (${res.status})`;
    try { msg = (await res.json()).error || msg; } catch { /* not JSON */ }
    throw new Error(msg);
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `${payload.fileName}.xlsx`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}
