// DMRC ORE/01, Annexure F (RfS p. 224): "Hourly Indicative Monthly Schedule Load requirement of DMRC
// for Weekdays and Weekend", and the year of demand the sizing works to, built from it.
//
// The annexure is a picture in the PDF (no text layer), so the table below was transcribed from the
// page and checked cell by cell against it: 18 rows (the hours 06:00-07:00 to 23:00-24:00) by 12 months
// (April to March), each month with a Weekdays column (Monday to Saturday) and a Weekend column
// (Sunday), each cell a range of MW [lower, upper]. From 00:00 to 06:00 the annexure prints "As per
// availability of balance BESS Power": no load is stated there.
// One cell is printed with the larger figure first: 21:00-22:00, December, Weekend, "124-117". It is
// kept as printed (PRINT_ERRORS) and read as 117 to 124; it is a point to raise with DMRC.
//
// Plain JavaScript, used in the browser and in Node (tools/check_dmrc_bid.mjs).

export const LOAD_PAGE = 224;
export const FIRST_HOUR = 6; // the first row is 06:00-07:00
export const MONTHS = ["Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec", "Jan", "Feb", "Mar"]; // the annexure's order
// LOAD_MW[row][2 * month + (0 weekday | 1 weekend)] = [lower MW, upper MW]
export const LOAD_MW = [
  /* 06:00 */ [[48, 69], [42, 52], [55, 73], [40, 55], [57, 78], [45, 62], [77, 94], [60, 75], [75, 97], [61, 78], [72, 93], [64, 72], [69, 83], [60, 73], [51, 69], [49, 62], [77, 87], [63, 69], [79, 91], [68, 75], [76, 87], [67, 71], [68, 81], [55, 65]],
  /* 07:00 */ [[44, 59], [37, 43], [60, 83], [44, 50], [74, 95], [49, 64], [84, 100], [61, 67], [82, 100], [60, 69], [71, 94], [59, 65], [47, 70], [38, 50], [35, 53], [30, 40], [48, 65], [39, 47], [58, 80], [48, 61], [53, 69], [44, 50], [47, 60], [38, 44]],
  /* 08:00 */ [[56, 82], [39, 47], [77, 100], [56, 61], [86, 100], [62, 81], [86, 100], [73, 85], [86, 100], [75, 83], [88, 100], [69, 82], [52, 92], [43, 57], [47, 66], [30, 40], [50, 62], [30, 38], [47, 61], [32, 38], [48, 63], [33, 40], [50, 77], [39, 47]],
  /* 09:00 */ [[61, 100], [42, 53], [86, 100], [61, 66], [86, 100], [73, 91], [86, 100], [82, 93], [86, 100], [86, 95], [86, 100], [80, 94], [58, 100], [44, 64], [51, 77], [30, 40], [53, 71], [29, 37], [47, 68], [33, 36], [51, 74], [33, 41], [58, 88], [44, 50]],
  /* 10:00 */ [[66, 100], [46, 60], [86, 100], [68, 75], [86, 100], [77, 99], [86, 100], [86, 100], [86, 100], [86, 100], [86, 100], [86, 100], [62, 100], [47, 69], [54, 74], [33, 42], [54, 68], [31, 39], [47, 64], [30, 34], [52, 69], [33, 41], [55, 84], [46, 52]],
  /* 11:00 */ [[61, 95], [51, 68], [86, 100], [74, 83], [86, 100], [85, 100], [86, 100], [86, 100], [86, 100], [86, 100], [86, 100], [86, 100], [65, 100], [52, 72], [47, 67], [36, 43], [45, 60], [32, 39], [40, 55], [29, 34], [48, 60], [34, 41], [48, 76], [45, 53]],
  /* 12:00 */ [[60, 87], [56, 72], [83, 100], [74, 85], [86, 100], [86, 100], [86, 100], [86, 100], [86, 100], [86, 100], [86, 100], [86, 100], [66, 91], [54, 73], [47, 61], [37, 43], [42, 54], [34, 41], [37, 48], [29, 35], [41, 53], [34, 41], [43, 67], [43, 53]],
  /* 13:00 */ [[60, 86], [57, 73], [81, 100], [74, 86], [86, 100], [86, 100], [86, 100], [86, 100], [86, 100], [86, 100], [86, 100], [86, 100], [66, 89], [54, 74], [48, 60], [38, 44], [41, 54], [36, 42], [36, 47], [29, 35], [40, 50], [36, 42], [42, 64], [46, 53]],
  /* 14:00 */ [[61, 91], [59, 75], [83, 100], [78, 87], [86, 100], [86, 100], [86, 100], [86, 100], [86, 100], [86, 100], [86, 100], [86, 100], [67, 92], [57, 77], [50, 62], [40, 46], [43, 56], [37, 43], [37, 47], [30, 36], [42, 51], [36, 44], [46, 66], [47, 56]],
  /* 15:00 */ [[67, 96], [62, 78], [86, 100], [80, 89], [86, 100], [86, 100], [86, 100], [86, 100], [86, 100], [86, 100], [86, 100], [86, 100], [69, 96], [61, 82], [53, 66], [45, 50], [45, 58], [40, 45], [39, 50], [33, 39], [46, 56], [39, 46], [49, 71], [48, 58]],
  /* 16:00 */ [[72, 100], [61, 80], [86, 100], [81, 91], [86, 100], [86, 100], [86, 100], [86, 100], [86, 100], [86, 100], [86, 100], [86, 100], [86, 100], [86, 100], [75, 93], [51, 66], [63, 93], [51, 71], [48, 63], [36, 41], [55, 68], [41, 51], [68, 92], [59, 66]],
  /* 17:00 */ [[111, 150], [95, 118], [124, 150], [121, 133], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [106, 121], [124, 150], [114, 131], [117, 144], [98, 110], [109, 139], [96, 110], [119, 141], [90, 104]],
  /* 18:00 */ [[124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 142], [124, 150], [124, 132], [124, 150], [124, 139], [124, 150], [124, 150]],
  /* 19:00 */ [[124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 149], [124, 150], [124, 138], [124, 150], [123, 130], [124, 150], [124, 138], [124, 150], [124, 150]],
  /* 20:00 */ [[124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 142], [124, 150], [124, 131], [124, 150], [117, 124], [124, 150], [123, 132], [124, 150], [124, 148]],
  /* 21:00 */ [[124, 150], [124, 143], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 150], [124, 149], [124, 146], [114, 125], [114, 136], [124, 117], [112, 131], [105, 110], [117, 139], [108, 117], [124, 150], [117, 131]],
  /* 22:00 */ [[105, 126], [110, 121], [122, 142], [116, 130], [124, 150], [122, 140], [124, 150], [124, 145], [124, 150], [124, 141], [124, 148], [124, 139], [112, 134], [113, 126], [103, 117], [98, 106], [96, 108], [91, 99], [93, 105], [89, 94], [96, 110], [93, 100], [102, 120], [99, 112]],
  /* 23:00 */ [[80, 94], [87, 99], [93, 106], [93, 107], [95, 111], [98, 110], [104, 114], [105, 114], [101, 114], [103, 113], [100, 111], [104, 112], [89, 100], [90, 101], [79, 88], [77, 85], [75, 82], [74, 80], [73, 80], [72, 77], [75, 83], [74, 80], [80, 90], [80, 89]],
];

/** Cells the annexure prints with the larger figure first, as printed: [hour, month, day type, text]. */
export const PRINT_ERRORS = [{ hour: 21, month: "Dec", day: "Weekend", printed: "124-117" }];

export const AEO_SOLAR_MWH = 250000; // RfS 6.1: 250 MUs during Solar Hours
export const BESS_MWH_PER_DAY = 685; // RfS 6.2: 150 MW x 4 hours + 85 MW x 1 hour
export const MAX_MW = 150; // RfS 6.2: 150 MW (max.); the connectivity is taken for a load of 150 MW

// The model's reading of the hours (the RfS defines neither "Solar Hours" nor "Non-Solar Hours"): the
// annexure's load is 100 MW or less up to 17:00 and jumps to as much as 150 MW from 17:00, the hour
// by which the battery is to be fully charged (RfS 6.2), so the solar hours are 06:00 to 17:00 and the
// battery's hours 17:00 to 24:00.
export const SOLAR_HOURS = { start: 6, end: 17 };
export const NIGHT_HOURS = { start: 17, end: 24 };

/** Which figure of each range of the annexure the solar-hour load follows. */
export const LOAD_CASES = {
  low: { label: "Lower values of the ranges", detail: "The least DMRC indicates in each hour: 259 MU a year from 06:00 to 17:00 as printed, the closest of the three to the 250 MU it takes" },
  mid: { label: "Middle of the ranges", detail: "Halfway between the two figures of each hour: 294 MU a year as printed, scaled to 250 MU" },
  high: { label: "Upper values of the ranges", detail: "The most DMRC indicates in each hour, up to 100 MW: 328 MU a year as printed, scaled to 250 MU" },
};

/** How the battery's 685 MWh a day is planned for (RfS 6.2: DMRC names the hours day by day). */
export const NIGHT_PLANS = {
  evening: { label: "150 MW × 4 h, then 85 MW × 1 h", detail: "150 MW from 18:00 to 22:00 and 85 MW from 22:00 to 23:00: the cycle the RfS states, in the hours of the highest load", mw: { 18: 150, 19: 150, 20: 150, 21: 150, 22: 85 } },
  early: { label: "85 MW × 1 h, then 150 MW × 4 h", detail: "85 MW from 17:00 to 18:00 and 150 MW from 18:00 to 22:00: the same cycle started as soon as the battery is full", mw: { 17: 85, 18: 150, 19: 150, 20: 150, 21: 150 } },
  long: { label: "130 MW × 4 h + 82.5 MW × 2 h", detail: "82.5 MW from 17:00 to 18:00, 130 MW from 18:00 to 22:00 and 82.5 MW from 22:00 to 23:00: the RfS's other example", mw: { 17: 82.5, 18: 130, 19: 130, 20: 130, 21: 130, 22: 82.5 } },
  spread: { label: "Spread over 17:00–24:00 by the load", detail: "The 685 MWh shared over the seven hours in proportion to the annexure's load, at most 150 MW: a longer, shallower discharge", mw: null },
};

const DAYS = [31, 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const MONTH_OF_DAY = DAYS.flatMap((n, m) => new Array(n).fill(m)); // 365 days, 0 = January
const round3 = (v) => Math.round(v * 1000) / 1000;

/** The annexure's range [lower, upper] in MW for a calendar month (0 = January), day type and hour; null where none is stated. */
export function loadRange(month, sunday, hour) {
  const row = LOAD_MW[hour - FIRST_HOUR];
  if (!row) return null;
  const [a, b] = row[2 * ((month + 9) % 12) + (sunday ? 1 : 0)];
  return [Math.min(a, b), Math.max(a, b)]; // the one cell printed the wrong way round is read low to high
}

const pick = (range, which) => (which === "high" ? range[1] : which === "mid" ? (range[0] + range[1]) / 2 : range[0]);

/** The battery's MW by hour of one evening under a plan (index 0 = 17:00), totalling 685 MWh. */
export function nightShape(plan, month, sunday) {
  const p = NIGHT_PLANS[plan] || NIGHT_PLANS.evening;
  const hours = Array.from({ length: NIGHT_HOURS.end - NIGHT_HOURS.start }, (_, i) => NIGHT_HOURS.start + i);
  if (p.mw) return hours.map((h) => p.mw[h] || 0);
  // in proportion to the load (lower values), none above 150 MW: the hours at the cap keep it, the rest share what is left
  const w = hours.map((h) => loadRange(month, sunday, h)[0]);
  const x = w.map(() => 0);
  const capped = new Set();
  for (let pass = 0; pass < hours.length; pass += 1) {
    const left = BESS_MWH_PER_DAY - capped.size * MAX_MW;
    const sum = w.reduce((s, v, i) => s + (capped.has(i) ? 0 : v), 0);
    let again = false;
    w.forEach((v, i) => {
      if (capped.has(i)) { x[i] = MAX_MW; return; }
      x[i] = (left * v) / sum;
      if (x[i] > MAX_MW + 1e-9) { capped.add(i); again = true; }
    });
    if (!again) break;
  }
  return x;
}

const CACHE = new Map();

/**
 * The year of demand at the delivery point, hour by hour (8,760 hours, a year starting on a Monday so
 * that every seventh day is a Sunday):
 *   - 06:00 to 17:00: DMRC's load of the annexure (the chosen figure of each range), scaled so that
 *     the year comes to the energy DMRC takes in the solar hours (solarMwh: 250 MU, the AEO, unless
 *     the bid plans on less);
 *   - 17:00 to 24:00: the battery's 685 MWh a day under the chosen plan (250 MU a year);
 *   - 00:00 to 06:00: nothing.
 * Returns { demand, solarMask, nightMask, solarMwh, nightMwh, printedSolarMwh, scale, peakSolarMw }.
 */
export function buildDemand({ loadCase = "low", nightPlan = "evening", solarMwh: wanted = AEO_SOLAR_MWH } = {}) {
  const which = loadCase in LOAD_CASES ? loadCase : "low";
  const plan = nightPlan in NIGHT_PLANS ? nightPlan : "evening";
  const yearSolar = wanted > 0 ? wanted : AEO_SOLAR_MWH;
  const key = `${which}|${plan}|${yearSolar}`;
  if (CACHE.has(key)) return CACHE.get(key);
  const demand = new Float64Array(8760);
  const solarMask = new Uint8Array(8760);
  const nightMask = new Uint8Array(8760);
  let printed = 0;
  for (let d = 0; d < 365; d += 1) {
    const month = MONTH_OF_DAY[d];
    const sunday = d % 7 === 6;
    for (let h = SOLAR_HOURS.start; h < SOLAR_HOURS.end; h += 1) {
      const v = pick(loadRange(month, sunday, h), which);
      demand[d * 24 + h] = v;
      solarMask[d * 24 + h] = 1;
      printed += v;
    }
    nightShape(plan, month, sunday).forEach((v, i) => {
      if (v > 0) { demand[d * 24 + NIGHT_HOURS.start + i] = round3(v); nightMask[d * 24 + NIGHT_HOURS.start + i] = 1; }
    });
  }
  const scale = yearSolar / printed;
  let solarMwh = 0;
  let nightMwh = 0;
  let peakSolarMw = 0;
  for (let t = 0; t < 8760; t += 1) {
    if (solarMask[t]) { demand[t] = round3(demand[t] * scale); solarMwh += demand[t]; peakSolarMw = Math.max(peakSolarMw, demand[t]); } else nightMwh += demand[t];
  }
  const out = { demand, solarMask, nightMask, solarMwh, nightMwh, printedSolarMwh: printed, scale, peakSolarMw };
  CACHE.set(key, out);
  return out;
}

/** One day of the demand for the charts: 24 values in MW for a calendar month (0 = January) and day type. */
export function dayShape({ loadCase = "low", nightPlan = "evening", solarMwh = AEO_SOLAR_MWH } = {}, month = 3, sunday = false) {
  const { scale } = buildDemand({ loadCase, nightPlan, solarMwh });
  const out = new Array(24).fill(0);
  for (let h = SOLAR_HOURS.start; h < SOLAR_HOURS.end; h += 1) out[h] = pick(loadRange(month, sunday, h), loadCase) * scale;
  nightShape(nightPlan, month, sunday).forEach((v, i) => { out[NIGHT_HOURS.start + i] = v; });
  return out;
}
