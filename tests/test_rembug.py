"""Direct-mode tests for the Rembug contract.

These run in-memory (milliseconds) and cover business logic, access control,
escrow accounting, appeal handling, and validator disagreement. They do not
exercise real consensus or real web/LLM calls — see tests/integration for that.
"""

import base64
import json
from datetime import datetime, timedelta, timezone

import pytest

PRICE = 1_000_000


# Two different one-pixel PNGs make the attachment order observable.
PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=")
OTHER_PNG = base64.b64decode("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNgYAAAAAMAASsJTYQAAAAASUVORK5CYII=")

DESCRIPTION = (
    "White sneakers, size 42, new condition, original box included, "
    "no defects, ships from Leeds."
)


@pytest.fixture
def rembug(direct_deploy):
    return direct_deploy("contracts/rembug.py", 100, 14 * 24 * 3600)


@pytest.fixture
def rembug_5m(direct_deploy):
    return direct_deploy("contracts/rembug.py", 100, 5 * 60)


def _create(direct_vm, contract, seller, price=PRICE):
    direct_vm.sender = seller
    deal_id = contract.create_deal(
        "White sneakers 42",
        DESCRIPTION,
        "https://listing.example/sneakers-42",
        price,
        3,
        "test-reference",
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
    assert rembug.get_deal_id_by_reference(str(direct_alice), "test-reference") == deal_id

    deal = rembug.get_deal(deal_id)
    assert deal["status"] == "draft"
    assert deal["price"] == str(PRICE)
    assert deal["seller"] == str(direct_alice)
    assert deal["buyer"] == ""
    assert deal["ship_by"] == 0

    _fund(direct_vm, rembug, deal_id, direct_bob)

    deal = rembug.get_deal(deal_id)
    assert deal["status"] == "funded"
    assert deal["buyer"] == str(direct_bob)
    assert rembug.get_stats()["escrowed"] == str(PRICE)


def test_shipping_deadline_starts_when_escrow_is_funded(direct_vm, rembug, direct_alice, direct_bob):
    direct_vm.warp("2030-01-01T10:00:00+00:00")
    deal_id = _create(direct_vm, rembug, direct_alice)
    created = rembug.get_deal(deal_id)

    direct_vm.warp("2030-01-11T10:00:00+00:00")
    _fund(direct_vm, rembug, deal_id, direct_bob)
    funded = rembug.get_deal(deal_id)

    assert funded["funded_at"] > created["created_at"]
    assert funded["ship_by"] == funded["funded_at"] + 3 * 86400
    assert funded["ship_by"] > created["created_at"] + 3 * 86400

    direct_vm.sender = direct_bob
    direct_vm.warp("2030-01-14T10:00:00+00:00")
    with direct_vm.expect_revert("still inside shipping window"):
        rembug.open_claim(deal_id, "The seller has not shipped the promised item yet.", "")
    direct_vm.warp("2030-01-14T10:00:01+00:00")
    rembug.open_claim(deal_id, "The seller has not shipped the promised item yet.", "")
    assert rembug.get_deal(deal_id)["status"] == "claimed"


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


def test_anyone_can_release_silent_buyer_escrow_after_claim_window(
    direct_vm, rembug, direct_alice, direct_bob, direct_owner
):
    direct_vm.warp("2030-01-01T10:00:00+00:00")
    deal_id = _create(direct_vm, rembug, direct_alice)
    _fund(direct_vm, rembug, deal_id, direct_bob)
    _ship(direct_vm, rembug, deal_id, direct_alice)
    shipped = rembug.get_deal(deal_id)
    window = int(rembug.get_stats()["claim_window_seconds"])
    deadline = datetime.fromtimestamp(shipped["shipped_at"], tz=timezone.utc) + timedelta(seconds=window)

    direct_vm.sender = direct_bob
    direct_vm.warp(deadline.isoformat())
    with direct_vm.expect_revert("claim window is still open"):
        rembug.release_after_claim_window(deal_id)

    direct_vm.sender = direct_owner
    direct_vm.warp((deadline + timedelta(seconds=1)).isoformat())
    rembug.release_after_claim_window(deal_id)

    completed = rembug.get_deal(deal_id)
    fee = PRICE // 100
    assert completed["status"] == "completed"
    assert int(completed["payout_seller"]) == PRICE - fee
    assert int(completed["fee_paid"]) == fee
    assert int(rembug.get_credit(str(direct_alice))) == PRICE - fee
    assert int(rembug.get_credit(str(direct_owner))) == fee
    assert rembug.get_profile(str(direct_alice))["completed"] == 1


def test_five_minute_window_rejects_at_deadline_and_releases_after(
    direct_vm, rembug_5m, direct_alice, direct_bob, direct_owner
):
    assert int(rembug_5m.get_stats()["claim_window_seconds"]) == 5 * 60
    direct_vm.warp("2030-01-01T10:00:00+00:00")
    deal_id = _create(direct_vm, rembug_5m, direct_alice)
    _fund(direct_vm, rembug_5m, deal_id, direct_bob)
    _ship(direct_vm, rembug_5m, deal_id, direct_alice)
    shipped_at = rembug_5m.get_deal(deal_id)["shipped_at"]
    deadline = datetime.fromtimestamp(shipped_at, tz=timezone.utc) + timedelta(minutes=5)

    direct_vm.sender = direct_owner
    direct_vm.warp(deadline.isoformat())
    with direct_vm.expect_revert("claim window is still open"):
        rembug_5m.release_after_claim_window(deal_id)

    direct_vm.warp((deadline + timedelta(seconds=1)).isoformat())
    rembug_5m.release_after_claim_window(deal_id)

    completed = rembug_5m.get_deal(deal_id)
    fee = PRICE // 100
    assert completed["status"] == "completed"
    assert int(completed["payout_seller"]) == PRICE - fee
    assert int(completed["fee_paid"]) == fee
    assert int(rembug_5m.get_credit(str(direct_alice))) == PRICE - fee


def test_buyer_can_open_claim_at_five_minute_deadline(
    direct_vm, rembug_5m, direct_alice, direct_bob
):
    direct_vm.warp("2030-01-01T10:00:00+00:00")
    deal_id = _create(direct_vm, rembug_5m, direct_alice)
    _fund(direct_vm, rembug_5m, deal_id, direct_bob)
    _ship(direct_vm, rembug_5m, deal_id, direct_alice)
    shipped_at = rembug_5m.get_deal(deal_id)["shipped_at"]
    deadline = datetime.fromtimestamp(shipped_at, tz=timezone.utc) + timedelta(minutes=5)

    direct_vm.sender = direct_bob
    direct_vm.warp(deadline.isoformat())
    rembug_5m.open_claim(
        deal_id,
        "The item is materially different from the description.",
        "https://evidence.example/item.jpg",
    )

    assert rembug_5m.get_deal(deal_id)["status"] == "claimed"


def test_disputed_escrow_cannot_use_silent_buyer_release(direct_vm, rembug, direct_alice, direct_bob):
    deal_id = _create(direct_vm, rembug, direct_alice)
    _fund(direct_vm, rembug, deal_id, direct_bob)
    _ship(direct_vm, rembug, deal_id, direct_alice)
    direct_vm.sender = direct_bob
    rembug.open_claim(deal_id, "The item is materially different from the description.", "")
    direct_vm.warp("2030-02-01T10:00:00+00:00")

    with direct_vm.expect_revert("shipped, undisputed"):
        rembug.release_after_claim_window(deal_id)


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


@pytest.fixture
def claimed(direct_vm, rembug, direct_alice, direct_bob):
    deal_id = _create(direct_vm, rembug, direct_alice)
    _fund(direct_vm, rembug, deal_id, direct_bob)
    _ship(direct_vm, rembug, deal_id, direct_alice)
    direct_vm.sender = direct_bob
    rembug.open_claim(deal_id, "The parcel arrived damaged.", "")
    return deal_id


def _assess(direct_vm, rembug, deal_id):
    requests = []

    def capture(request):
        requests.append(request)
        return {"ok": _verdict()}

    direct_vm._live_llm_handler = capture
    direct_vm.warp("2030-01-02T10:00:00+00:00")
    direct_vm.mock_web(r"listing\.example", {"status": 200, "body": "White sneakers 42"})
    rembug.resolve(deal_id)
    assert direct_vm.run_validator()
    assert len(requests) == 2
    assert requests[0] == requests[1]
    return requests[0]


def test_uploaded_photos_share_budget_with_links(direct_vm, rembug, claimed, direct_alice):
    rembug.submit_evidence(claimed, "https://evidence.example/buyer.jpg", "First note")
    direct_vm.mock_web("buyer.jpg", {"body": OTHER_PNG})
    rembug.submit_photo(claimed, PNG, "Actual product")
    rembug.submit_photo(claimed, OTHER_PNG, "Packaging")
    with direct_vm.expect_revert("enough evidence"):
        rembug.submit_photo(claimed, PNG, "Fourth")
    direct_vm.sender = direct_alice
    rembug.submit_photo(claimed, OTHER_PNG, "Before dispatch")
    assert rembug.get_evidence(claimed)[1]["image"] == PNG
    request = _assess(direct_vm, rembug, claimed)
    assert request["images"] == [PNG, OTHER_PNG]
    labels = "Image 1 = buyer evidence 2, Image 2 = seller evidence 4"
    assert labels in request["prompt"]
    assert "First note" in request["prompt"] and "Packaging" in request["prompt"]
    deal = rembug.get_deal(claimed)
    assert deal["assessment_images"] == labels
    for field in ("ship_by", "shipped_at", "resolved_at"):
        assert str(deal[field]) in request["prompt"]


def test_link_selection_checks_response_and_role(direct_vm, rembug, claimed, direct_alice):
    rembug.submit_evidence(claimed, "https://example.org/photo.jpg", "Photo page")
    direct_vm.mock_web("photo.jpg", {"body": "<html>Sign in</html>"})
    direct_vm.sender = direct_alice
    rembug.submit_evidence(claimed, "https://example.org/missing", "Unavailable")
    direct_vm.mock_web("missing", {"status": 404, "body": PNG})
    rembug.submit_evidence(claimed, "https://example.org/download?id=1", "Dispatch")
    direct_vm.mock_web("download", {"body": OTHER_PNG})
    request = _assess(direct_vm, rembug, claimed)
    assert request["images"] == [OTHER_PNG]
    assert "Image 1 = seller evidence 3" in request["prompt"]


def test_review_records_text_fallback_and_rejects_different_inputs(direct_vm, rembug, claimed):
    rembug.submit_photo(claimed, PNG, "Parcel photo")
    direct_vm.warp("2030-01-02T10:00:00+00:00")
    direct_vm.mock_web(r"listing[.]example", {"body": "White sneakers 42"})
    requests = []

    def text_only(request):
        requests.append(request)
        if request["images"]:
            return {"error": "vision unavailable"}
        return {"ok": _verdict()}

    direct_vm._live_llm_handler = text_only
    rembug.resolve(claimed)
    assert [r["images"] for r in requests] == [[PNG], []]
    assert "No images attached" in requests[1]["prompt"]
    assert rembug.get_deal(claimed)["assessment_images"] == "text only (vision unavailable)"
    # A matching remedy reached with different attachments must still disagree.
    direct_vm._live_llm_handler = lambda request: {"ok": _verdict()}
    assert direct_vm.run_validator() is False


def test_invalid_photo_rejected(direct_vm, rembug, claimed, direct_owner):
    for data in (b"not an image", PNG[:-1], PNG[:32] + bytes(24576) + PNG[32:]):
        with direct_vm.expect_revert("PNG or JPEG"):
            rembug.submit_photo(claimed, data, "invalid")
    assert not rembug.get_evidence(claimed)
    direct_vm.sender = direct_owner
    with direct_vm.expect_revert("not a party"):
        rembug.submit_photo(claimed, PNG, "unauthorized")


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


