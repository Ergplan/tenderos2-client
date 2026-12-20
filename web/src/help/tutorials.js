// The recorded walk-throughs of the Video tutorial tab (docs/HELP.md): each with the tabs it was
// made on. Every user sees every recording; one made on a tab outside the user's licence says so
// (outsideLicence). Pure: the Node check shares it. The files are in web/public/tutorials.
export const TUTORIALS = [
  {
    id: "tender-to-bid",
    tabs: ["dmrc"],
    title: "From tender to bid: working a bid step by step",
    length: "about 3 minutes, with a spoken commentary and captions",
    src: "/tutorials/tender-to-bid-tutorial.mp4",
    covers: [
      "The sidebar's tabs and the numbered steps of a bid",
      "Tender and documents, and the bid conditions with their pages",
      "Bid inputs: the step at a glance, and making a choice",
      "Design and Finance inputs: your own figures, or benchmarks",
      "Size: the optimiser and its result",
      "Financial model, the Excel workbook, the bid forms, and saving the bid",
    ],
  },
  {
    id: "fdrex-arena",
    tabs: ["fdrex"],
    title: "FDRE-X bid and the Arena",
    length: "about 4 minutes, with a spoken commentary and captions",
    src: "/tutorials/fdrex-arena-tutorial.mp4",
    covers: [
      "The FDRE-X Bid tab's ten steps: the tender, the conditions, Bid inputs, Design and Finance inputs",
      "Size: the optimiser sizing solar, wind and battery, and its result",
      "The Arena: the four questions, the sites, the scenarios and the tariff bands",
      "The race: riders, callouts and the commentary",
      "The results: each band and site, a plan in words, opening it in the bid, the Excel download",
      "Bid forms",
    ],
  },
  {
    id: "help-bot",
    tabs: [],
    title: "The help button: ask, do it for me, comment",
    length: "about 3 minutes, with a spoken commentary and captions",
    src: "/tutorials/help-bot-tutorial.mp4",
    covers: [
      "The button at the bottom right of every page, and the panel's three sides",
      "Asking: a ready answer, “did this answer your question?”, choosing what you mean, an answer by Claude, a question sent on to the TenderOS team",
      "Do it for me: the assistant fills the empty inputs with benchmarks and sizes the plant, step by step",
      "Your key assumptions in one place",
      "Commenting by drawing a circle on the page, by clicking a section, or by just writing",
    ],
  },
];

/** Whether a recording was made on tabs the user cannot open (allowed: a Set of tab ids, or null for every tab). */
export const outsideLicence = (t, allowed) => Boolean(allowed) && t.tabs.length > 0 && !t.tabs.some((id) => allowed.has(id));
