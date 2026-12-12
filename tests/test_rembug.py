"""Direct-mode tests for the Rembug contract.

These run in-memory (milliseconds) and cover business logic, access control,
escrow accounting, appeal handling, and validator disagreement. They do not
exercise real consensus or real web/LLM calls — see tests/integration for that.
"""

import json

import pytest

PRICE = 1_000_000

DESCRIPTION = (
    "White sneakers, size 42, new condition, original box included, "
    "no defects, ships from Leeds."
)


@pytest.fixture
def rembug(direct_deploy):
    return direct_deploy("contracts/rembug.py", 100)


def _create(direct_vm, contract, seller, price=PRICE):
    direct_vm.sender = seller
    deal_id = contract.create_deal(
        "White sneakers 42",
        DESCRIPTION,
        "https://listing.example/sneakers-42",
        price,
        3,
    )
    return deal_id


def _fund(direct_vm, contract, deal_id, buyer, price=PRICE):
    direct_vm.sender = buyer
    direct_vm.value = price
    contract.fund_deal(deal_id)
    direct_vm.value = 0


def _ship(direct_vm, contract, deal_id, seller):
    direct_vm.sender = seller
    contract.mark_shipped(deal_id, "DHL 123456")


def _verdict(liable="seller", refund=10000, codes=None):
    return json.dumps(
        {
            "liable": liable,
            "refund_bps": refund,
            "reason_codes": codes or ["not_as_described"],
        }
    )


def test_create_and_fund(direct_vm, rembug, direct_alice, direct_bob):
    deal_id = _create(direct_vm, rembug, direct_alice)
    assert deal_id == "D1"

    deal = rembug.get_deal(deal_id)
    assert deal["status"] == "draft"
    assert deal["price"] == str(PRICE)

    _fund(direct_vm, rembug, deal_id, direct_bob)

    deal = rembug.get_deal(deal_id)
    assert deal["status"] == "funded"
    assert deal["buyer"] == str(direct_bob)
    assert rembug.get_stats()["escrowed"] == str(PRICE)


def test_seller_cannot_fund_own_deal(direct_vm, rembug, direct_alice):
    deal_id = _create(direct_vm, rembug, direct_alice)
    direct_vm.sender = direct_alice
    direct_vm.value = PRICE
    with direct_vm.expect_revert("seller cannot fund"):
        rembug.fund_deal(deal_id)


def test_wrong_value_reverts(direct_vm, rembug, direct_alice, direct_bob):
    deal_id = _create(direct_vm, rembug, direct_alice)
    direct_vm.sender = direct_bob
    direct_vm.value = PRICE - 1
    with direct_vm.expect_revert("does not match price"):
        rembug.fund_deal(deal_id)


def test_happy_path_pays_seller_and_fee(direct_vm, rembug, direct_alice, direct_bob, direct_owner):
    deal_id = _create(direct_vm, rembug, direct_alice)
    _fund(direct_vm, rembug, deal_id, direct_bob)
    _ship(direct_vm, rembug, deal_id, direct_alice)

    direct_vm.sender = direct_bob
    rembug.confirm_receipt(deal_id)

    fee = PRICE * 100 // 10000
    assert int(rembug.get_credit(str(direct_alice))) == PRICE - fee
    assert int(rembug.get_credit(str(direct_owner))) == fee
    assert rembug.get_deal(deal_id)["status"] == "completed"

    seller_profile = rembug.get_profile(str(direct_alice))
    assert seller_profile["completed"] == 1
    assert seller_profile["score"] > 500


def test_claim_resolution_full_refund(direct_vm, rembug, direct_alice, direct_bob):
    deal_id = _create(direct_vm, rembug, direct_alice)
    _fund(direct_vm, rembug, deal_id, direct_bob)
    _ship(direct_vm, rembug, deal_id, direct_alice)

    direct_vm.sender = direct_bob
    rembug.open_claim(
        deal_id,
        "The shoes arrived in size 40 with a yellow stain on the front.",
        "https://evidence.example/photo-1.jpg",
    )

    direct_vm.warp("2030-01-02T10:00:00+00:00")
    direct_vm.mock_web(r"listing\.example", {"status": 200, "body": "White sneakers 42, new"})
    direct_vm.mock_web(r"evidence\.example", {"status": 200, "body": "image"})
    direct_vm.mock_llm(r"(?s).*", _verdict("seller", 10000))

    rembug.resolve(deal_id)
    deal = rembug.get_deal(deal_id)
    assert deal["status"] == "resolved"
    assert deal["liable"] == "seller"
    assert deal["refund_bps"] == 10000

    direct_vm.warp("2030-02-01T10:00:00+00:00")
    rembug.settle(deal_id)

    assert int(rembug.get_credit(str(direct_bob))) == PRICE
    assert int(rembug.get_credit(str(direct_alice))) == 0
    assert rembug.get_deal(deal_id)["status"] == "settled"

    assert rembug.get_profile(str(direct_alice))["claims_lost"] == 1
    assert rembug.get_profile(str(direct_bob))["claims_won"] == 1


def test_buyer_loses_claim(direct_vm, rembug, direct_alice, direct_bob):
    deal_id = _create(direct_vm, rembug, direct_alice)
    _fund(direct_vm, rembug, deal_id, direct_bob)
    _ship(direct_vm, rembug, deal_id, direct_alice)

    direct_vm.sender = direct_bob
    rembug.open_claim(deal_id, "I do not like the colour, I want a full refund.", "")

    direct_vm.warp("2030-01-02T10:00:00+00:00")
    direct_vm.mock_web(r"listing\.example", {"status": 200, "body": "White sneakers 42"})
    direct_vm.mock_llm(r"(?s).*", _verdict("buyer", 0, ["buyer_remorse"]))

    rembug.resolve(deal_id)
    direct_vm.warp("2030-02-01T10:00:00+00:00")
    rembug.settle(deal_id)

    fee = PRICE * 100 // 10000
    assert int(rembug.get_credit(str(direct_alice))) == PRICE - fee
    assert int(rembug.get_credit(str(direct_bob))) == 0


def test_shared_remedy_splits_price(direct_vm, rembug, direct_alice, direct_bob):
    deal_id = _create(direct_vm, rembug, direct_alice)
    _fund(direct_vm, rembug, deal_id, direct_bob)
    _ship(direct_vm, rembug, deal_id, direct_alice)

    direct_vm.sender = direct_bob
    rembug.open_claim(deal_id, "The box is dented and one sole is coming loose, but the shoes are still wearable.", "")

    direct_vm.warp("2030-01-02T10:00:00+00:00")
    direct_vm.mock_web(r"listing\.example", {"status": 200, "body": "White sneakers 42"})
    direct_vm.mock_llm(r"(?s).*", _verdict("shared", 5000, ["damaged"]))

    rembug.resolve(deal_id)
    direct_vm.warp("2030-02-01T10:00:00+00:00")
    rembug.settle(deal_id)

    refund = PRICE // 2
    fee = (PRICE - refund) * 100 // 10000
    assert int(rembug.get_credit(str(direct_bob))) == refund
    assert int(rembug.get_credit(str(direct_alice))) == PRICE - refund - fee


def test_appeal_overturns_and_returns_bond(direct_vm, rembug, direct_alice, direct_bob):
    deal_id = _create(direct_vm, rembug, direct_alice)
    _fund(direct_vm, rembug, deal_id, direct_bob)
    _ship(direct_vm, rembug, deal_id, direct_alice)

    direct_vm.sender = direct_bob
    rembug.open_claim(deal_id, "The item was never delivered.", "")

    direct_vm.warp("2030-01-02T10:00:00+00:00")
    direct_vm.mock_web(r"listing\.example", {"status": 200, "body": "White sneakers 42"})
    direct_vm.mock_llm(r"(?s).*", _verdict("buyer", 0, ["insufficient_evidence"]))
    rembug.resolve(deal_id)

    bond = PRICE * 500 // 10000
    direct_vm.sender = direct_bob
    direct_vm.value = bond
    rembug.appeal(deal_id)
    direct_vm.value = 0
    assert rembug.get_deal(deal_id)["status"] == "appealed"

    direct_vm.clear_mocks()
    direct_vm.mock_web(r"listing\.example", {"status": 200, "body": "White sneakers 42"})
    direct_vm.mock_llm(r"(?s).*", _verdict("seller", 10000, ["not_delivered"]))
    rembug.resolve_appeal(deal_id)

    assert rembug.get_deal(deal_id)["liable"] == "seller"
    assert int(rembug.get_credit(str(direct_bob))) == bond  # bond returned on overturn

    direct_vm.warp("2030-01-03T10:00:00+00:00")
    rembug.settle(deal_id)
    assert int(rembug.get_credit(str(direct_bob))) == bond + PRICE


def test_appeal_upheld_pays_bond_to_counterparty(direct_vm, rembug, direct_alice, direct_bob):
    deal_id = _create(direct_vm, rembug, direct_alice)
    _fund(direct_vm, rembug, deal_id, direct_bob)
    _ship(direct_vm, rembug, deal_id, direct_alice)

    direct_vm.sender = direct_bob
    rembug.open_claim(deal_id, "The colour does not match the listing photo.", "")

    direct_vm.warp("2030-01-02T10:00:00+00:00")
    direct_vm.mock_web(r"listing\.example", {"status": 200, "body": "White sneakers 42"})
    direct_vm.mock_llm(r"(?s).*", _verdict("seller", 10000))
    rembug.resolve(deal_id)

    bond = PRICE * 500 // 10000
    direct_vm.sender = direct_alice  # seller appeals
    direct_vm.value = bond
    rembug.appeal(deal_id)
    direct_vm.value = 0

    direct_vm.clear_mocks()
    direct_vm.mock_web(r"listing\.example", {"status": 200, "body": "White sneakers 42"})
    direct_vm.mock_llm(r"(?s).*", _verdict("seller", 10000))
    rembug.resolve_appeal(deal_id)

    # Upholding the verdict sends the appellant's bond to the counterparty.
    assert int(rembug.get_credit(str(direct_bob))) == bond
    assert rembug.get_profile(str(direct_alice))["appeals_lost"] == 1


def test_claim_window_closed(direct_vm, rembug, direct_alice, direct_bob):
    deal_id = _create(direct_vm, rembug, direct_alice)
    _fund(direct_vm, rembug, deal_id, direct_bob)
    _ship(direct_vm, rembug, deal_id, direct_alice)

    direct_vm.warp("2030-01-01T10:00:00+00:00")
    direct_vm.sender = direct_bob
    with direct_vm.expect_revert("claim window closed"):
        rembug.open_claim(deal_id, "The item does not match the description.", "")


def test_non_delivery_claim_allowed_after_ship_by(direct_vm, rembug, direct_alice, direct_bob):
    deal_id = _create(direct_vm, rembug, direct_alice)
    _fund(direct_vm, rembug, deal_id, direct_bob)

    direct_vm.sender = direct_bob
    with direct_vm.expect_revert("still inside shipping window"):
        rembug.open_claim(deal_id, "The item has not shipped yet.", "")

    direct_vm.warp("2030-01-01T10:00:00+00:00")
    rembug.open_claim(deal_id, "The item has not shipped yet.", "")
    assert rembug.get_deal(deal_id)["status"] == "claimed"


def test_evidence_limits(direct_vm, rembug, direct_alice, direct_bob):
    deal_id = _create(direct_vm, rembug, direct_alice)
    _fund(direct_vm, rembug, deal_id, direct_bob)
    _ship(direct_vm, rembug, deal_id, direct_alice)

    direct_vm.sender = direct_bob
    rembug.open_claim(deal_id, "There is a deep scratch on the sole.", "")
    for i in range(3):
        rembug.submit_evidence(deal_id, f"https://evidence.example/{i}.jpg", f"photo {i}")

    with direct_vm.expect_revert("enough evidence"):
        rembug.submit_evidence(deal_id, "https://evidence.example/x.jpg", "photo x")

    direct_vm.sender = direct_alice
    rembug.submit_evidence(deal_id, "https://evidence.example/s.jpg", "seller proof")


def test_validator_disagreement_is_detected(direct_vm, rembug, direct_alice, direct_bob):
    deal_id = _create(direct_vm, rembug, direct_alice)
    _fund(direct_vm, rembug, deal_id, direct_bob)
    _ship(direct_vm, rembug, deal_id, direct_alice)
    direct_vm.sender = direct_bob
    rembug.open_claim(deal_id, "The shoes are smaller than promised.", "")

    direct_vm.warp("2030-01-02T10:00:00+00:00")
    direct_vm.mock_web(r"listing\.example", {"status": 200, "body": "White sneakers 42"})
    direct_vm.mock_llm(r"(?s).*", _verdict("seller", 10000))
    rembug.resolve(deal_id)

    # Leader produced a 100% refund; the validator is swapped to a split remedy.
    direct_vm.clear_mocks()
    direct_vm.mock_web(r"listing\.example", {"status": 200, "body": "White sneakers 42"})
    direct_vm.mock_llm(r"(?s).*", _verdict("shared", 5000))
    assert direct_vm.run_validator() is False


def test_fee_cap_and_owner_only(direct_vm, rembug, direct_bob, direct_owner):
    direct_vm.sender = direct_bob
    with direct_vm.expect_revert("only owner"):
        rembug.set_fee(200)

    direct_vm.sender = direct_owner
    with direct_vm.expect_revert("above 5% cap"):
        rembug.set_fee(600)


