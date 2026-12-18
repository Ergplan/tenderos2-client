// SECI Peak Solar (RfS No. SECI/C&P/IPP/13/0015/26-27 dated 07.12.2026): the numbers the bid model
// applies. The figures are those of ./terms.js (each tied there to the clause that states it and
// quoted with its page); this file adds the few that are the model's own reading of the tender.
//
// What the tender asks: for every MW contracted, 4 MWh a day in four hours the Buying Entity chooses
// from the non-solar hours (1 MWh per MW in an hour), for 25 years from the battery's Scheduled
// Commencement of Supply Date (SCSD, 12 months from the PPA's Effective Date), at one fixed tariff,
// from solar PV with a battery; the solar is commissioned by 18 months. Up to 5% of a year's energy
// may come from the green market. A month's shortfall beyond 10% is penalised at 1.5 x the tariff.

import { TENDER as DOC } from "./terms.js";

export const TENDER = {
  ...DOC,
  id: "seci-peak-solar",
  // the model's reading: the battery must carry the whole 4 MWh per MW (the RfS sets no minimum size)
  essHoursMin: DOC.mwhPerMwDay,
  loaToEdDays: DOC.intimationToEdDays,
  cacLakhPerMw: DOC.successChargeLakhPerMw,
  thirdPartyPenaltyMultiple: DOC.thirdPartySalePenaltyMultiple,
};
