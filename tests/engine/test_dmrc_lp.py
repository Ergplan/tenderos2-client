"""A tender that buys energy against the buyer's own load (DMRC ORE/01): the demand is a year of MW
hour by hour, the battery's hours carry a monthly penalty, the solar hours an annual floor, and the
buyer has the first right to every sale at a share of the tariff (saleTariffShare)."""
from __future__ import annotations

import numpy as np
import pytest

from engine.sizing import dispatch15 as D
from engine.sizing import rtc_lp as M
from tests.engine.test_bid_lp import BESS0, FIN0, HOUR
from tests.engine.test_rtc_lp import COSTS, _case

pytestmark = pytest.mark.skipif(M.highspy is None, reason="highspy not installed")

# the load: 60 MW from 06:00 to 17:00, the battery's 100 MW from 18:00 to 22:00, nothing else
DEMAND = np.where((HOUR >= 6) & (HOUR < 17), 60.0, np.where((HOUR >= 18) & (HOUR < 22), 100.0, 0.0))
NIGHT = (HOUR >= 17).astype(float).tolist()
RULES = [
    {"id": "night", "label": "Non-solar hours", "basis": "monthly", "hours": "peak", "target": 1, "penaltyMultiple": 1.5},
    {"id": "solar", "label": "Solar hours", "basis": "annual", "hours": "offpeak", "target": 0.9},
]


def _payload(**extra):
    solar, _, _ = _case()
    fin = {**FIN0, "sellSurplus": True, "surplusPrice": 4.0}
    payload = {
        "ctx": {"demand": DEMAND.tolist(), "solarCf": solar.tolist(), "windCf": [0.0] * M.HOURS, "plantMw": 100, "sellSurplus": True},
        "bess": BESS0, "costs": COSTS, "fin": fin, "dfrTarget": 0.0, "dfrBasis": "annual",
        "vars": {"windMw": {"locked": True, "value": 0}},
        "compliance": RULES, "peakMask": NIGHT, "ppaFirst": True, "tariffGuess": 6.0, "returnHourly": True, "returnLifetime": True,
    }
    payload.update(extra)
    return payload


@pytest.fixture(scope="module")
def market():
    return M.solve(_payload())


def test_the_plant_is_sized_for_the_load_hour_by_hour(market):
    res = market
    assert res["ok"], res.get("status")
    h = res["hourly"]
    delivered = np.asarray(h["direct"]) + np.asarray(h["discharge"])
    assert np.all(delivered <= DEMAND + 0.02), "never more than the load in an hour"
    assert delivered[HOUR < 6].max() == pytest.approx(0, abs=1e-6), "nothing where the load is nil"
    rules = {r["id"]: r for r in res["perYear"][0]["rules"]}
    assert set(rules) == {"night", "solar"}
    assert rules["solar"]["achieved"] >= 0.9 - 1e-6, "the solar hours' annual floor"
    assert res["sizes"]["windMw"] == 0 and res["sizes"]["bessMwh"] > 300, "a battery for the evening's 400 MWh"
    assert "buyerExcessShare" not in res, "without the buyer's right every sale is the market's"


def test_the_buyers_first_right_caps_every_sale_at_its_share_of_the_tariff(market):
    # the market pays 4.00, more than 60% of the tariff here: the buyer takes every sale at 60%
    res = M.solve(_payload(saleTariffShare=0.6))
    assert res["ok"] and res["buyerExcessShare"] == 0.6
    assert 0.6 * res["tariff"] < 4.0
    life = res["lifetime"][0]
    assert life["buyerExcessMwh"] > 1000 and life["exportMwh"] == pytest.approx(0, abs=1.0)
    assert res["hourly"]["saleCap"][12] == pytest.approx(0.6 * res["tariff"], rel=1e-3)
    assert res["hourly"]["saleCap"][2] == pytest.approx(0.6 * res["tariff"], rel=1e-3), "in every hour, not only some"
    assert res["tariff"] > market["tariff"], "a sale worth less: a higher tariff than at the market's 4.00"
    # the 15-minute dispatch gives the buyer the same sales
    y1 = D.run(_payload(saleTariffShare=0.6), res["sizes"], res["tariff"], years=[1])["years"][0]
    assert y1["toBuyerMu"] > 1 and y1["toBuyerMu"] == pytest.approx(y1["soldMu"], rel=1e-6)
    assert y1["soldRevenueCr"] == pytest.approx(0, abs=1e-6), "nothing sold in the market"
    # the market's price does not matter once it is above the buyer's share: not to the sales, and
    # not to the tax timing the tariff is worked out with (a bid that plans on the buyer taking every
    # sale prices no market at all, and sends a stand-in price far above any tariff)
    far = M.solve(_payload(saleTariffShare=0.6, fin={**FIN0, "sellSurplus": True, "surplusPrice": 1000.0}))
    assert far["tariff"] == pytest.approx(res["tariff"], rel=1e-4)
    assert far["lifetime"][0]["exportMwh"] == pytest.approx(0, abs=1.0)
    # a market below the buyer's share keeps the sale: the plant earns the lower of the two
    cheap = M.solve(_payload(saleTariffShare=0.6, fin={**FIN0, "sellSurplus": True, "surplusPrice": 1.0}))
    assert cheap["lifetime"][0]["buyerExcessMwh"] == pytest.approx(0, abs=1.0) and cheap["lifetime"][0]["exportMwh"] > 1000


def test_the_share_is_checked():
    with pytest.raises(M.LpInputError, match="saleTariffShare"):
        M.solve(_payload(saleTariffShare=1.2))
