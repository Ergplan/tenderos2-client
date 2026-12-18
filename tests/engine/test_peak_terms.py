"""Every condition the Peak Solar tab uses (web/src/peak/terms.js) is quoted word for word on the page it
cites, and the tender numbers the model applies match the RfS.

The RfS and the standard PPA are in the repository (web/public/tenders/seci-peak-solar/). Pages in
terms.js are the numbers printed on the page; the RfS has a cover, so its PDF page is the printed page + 1.
"""
from __future__ import annotations

import re
from pathlib import Path

from tests.engine.test_fdrex_terms import _node, _norm, _pymupdf

ROOT = Path(__file__).resolve().parents[2]
PUBLIC = ROOT / "web" / "public" / "tenders" / "seci-peak-solar"


def _data() -> dict:
    return _node(
        "import { DOCUMENTS, TERMS, TENDER } from './web/src/peak/terms.js';"
        " console.log(JSON.stringify({ DOCUMENTS, TERMS, TENDER }));"
    )


def test_peak_terms_quote_the_documents_word_for_word():
    data = _data()
    pymupdf = _pymupdf()
    documents = {doc["id"]: doc for doc in data["DOCUMENTS"]}
    assert set(documents) == {"rfs", "ppa"}
    pages = {d["id"]: [p.get_text("text") for p in pymupdf.open(PUBLIC / d["file"])] for d in data["DOCUMENTS"]}
    for doc_id, doc in documents.items():
        assert len(pages[doc_id]) == doc["pages"] + doc.get("pdfOffset", 0), doc_id
    terms = data["TERMS"]
    assert len(terms) >= 400
    assert len({t["id"] for t in terms}) == len(terms), "unique term ids"
    for term in terms:
        doc = documents[term["doc"]]
        where = (term["id"], term["doc"], term["page"])
        assert 1 <= term["page"] <= doc["pages"], where
        text = _norm(pages[term["doc"]][term["page"] - 1 + doc.get("pdfOffset", 0)])
        assert _norm(term["quote"]) in text, where
        assert re.search(rf"(?<!\d){term['page']} of {doc['pages']}(?!\d)", text), where
        assert term.get("status") in (None, "conflict"), where  # no amendment yet: nothing is replaced
        if term.get("status") == "conflict":
            assert term.get("flag"), where


def test_peak_terms_carry_the_new_tender_and_drop_wind():
    data = _data()
    ids = {t["id"] for t in data["TERMS"]}
    for new in ("vgf", "vgfRate", "vgfSchedule", "vgfDelay", "solarDeadline", "interimCharging", "interimNonRe",
                "connectivityBy2028", "vgfUndertaking", "vgfCertificate", "vgfDeclaration"):
        assert new in ids, new
    for gone in ("rlmm", "discreteComponent", "gib", "fcChecklistWind"):
        assert gone not in ids, gone
    for term in data["TERMS"]:  # nothing ported from FDRE-X still names its sizes or its developer
        for stale in ("4800 MWh", "1200 MW", "RE Power Developer", "SECI-FDRE-X"):
            assert stale not in term["display"], (term["id"], stale)
    tender = data["TENDER"]
    assert tender["totalMw"] == 6000 and tender["bidMaxMw"] == 3000
    assert tender["essScdMonths"] == 12 and tender["reCodMonths"] == 18
    assert tender["emdLakh"] == {"solarMw": 9.68, "windMw": 0, "essMwh": 1.796}
    assert tender["pbgLakh"] == {"solarMw": 24.2, "windMw": 0, "essMwh": 4.49}
    assert tender["netWorthLakh"] == {"solarMw": 96.8, "windMw": 0, "essMwh": 17.96}
    assert sum(tender["vgf"]["shares"]) == 1


def test_peak_pack_quotes_its_pdf_pages():
    data = _node(
        "import { PACK } from './web/src/peak/pack.js';"
        " console.log(JSON.stringify(PACK));"
    )
    pymupdf = _pymupdf()
    docs = {d["id"]: d for d in data["documents"]}
    pages = {k: [p.get_text("text") for p in pymupdf.open(PUBLIC / d["file"])] for k, d in docs.items()}
    for k, d in docs.items():
        assert len(pages[k]) == d["pages"], k
    quotes = [s["source"] for s in data["schedule"]] + [q for b in data["bidProcess"] for q in b["sources"]]
    assert len(quotes) >= 20
    for q in quotes:  # pack pages are PDF pages
        assert _norm(q["quote"]) in _norm(pages[q["doc"]][q["page"] - 1]), (q["doc"], q["page"], q["quote"][:60])
    assert data["changes"] == []
