"""Integration checks against the deployed Studionet contract.

Read-only checks attach to the live address and prove the deployed bytecode and
its views work in the real GenVM:

    $env:REMBUG_ADDRESS="0x..."; gltest tests/integration/test_studionet.py -v -s --network studionet

Writes from gltest/genlayer-py cannot attach the fee distribution Studionet
requires (transactions are rejected with zero fees). The write path is therefore
verified end to end with the same client the frontend uses:

    cd frontend; node scripts/e2e-happy-path.mjs

By default, that script creates or resumes an English-titled test deal, then
funds, ships, confirms, and verifies every finalized receipt and payout. Set
`REMBUG_DEAL` to resume a specific existing deal instead. The test below is kept
as the Python equivalent for environments where gltest write fees are supported.
"""

import os

import pytest

from gltest.accounts import get_default_account
from gltest.assertions import tx_execution_succeeded
from gltest.clients import get_gl_client
from gltest.contracts.contract import Contract

GEN = 10**18

DEFAULT_ADDRESS = "0x59F76546569a9E8F8e9390222837c329c3210716"


@pytest.fixture(scope="module")
def rembug():
    """Attach to the already-deployed contract using its on-chain schema."""
    address = os.getenv("REMBUG_ADDRESS", DEFAULT_ADDRESS)
    client = get_gl_client()
    schema = client.get_contract_schema(address=address)
    account = get_default_account()
    return Contract.new(address=address, schema=schema, account=account)


def test_stats(rembug):
    stats = rembug.get_stats(args=[]).call()
    assert stats["fee_bps"] == 100
    assert stats["owner"].startswith("0x")
    assert int(stats["deals"]) >= 1


def test_recent_deals_expose_accounting(rembug):
    recent = rembug.get_recent(args=[10]).call()
    assert isinstance(recent, list) and recent
    for deal in recent:
        assert deal["id"].startswith("D")
        assert deal["status"] in {
            "draft",
            "funded",
            "shipped",
            "completed",
            "claimed",
            "resolved",
            "appealed",
            "settled",
        }
        assert int(deal["price"]) > 0
        if deal["status"] in {"completed", "settled"}:
            detail = rembug.get_deal(args=[deal["id"]]).call()
            paid = int(detail["payout_seller"]) + int(detail["payout_buyer"])
            assert paid + int(detail["fee_paid"]) == int(detail["price"])


@pytest.mark.skip(
    reason="gltest writes cannot attach Studionet fees; covered by app/scripts/e2e-happy-path.mjs"
)
def test_happy_path_settles_onchain(rembug):
    price = 1 * GEN

    client_reference = "studionet-integration-happy-path"
    created = rembug.create_deal(
        args=[
            "White sneakers",
            "White sneakers, size 42, new, both insoles, ships from Leeds.",
            "https://example.com/listing/sneakers-42",
            str(price),
            3,
            client_reference,
        ]
    ).transact()
    assert tx_execution_succeeded(created)

    deal_id = rembug.get_deal_id_by_reference(
        args=[str(get_default_account().address), client_reference]
    ).call()
    assert rembug.get_deal(args=[deal_id]).call()["status"] == "draft"

    funded = rembug.fund_deal(args=[deal_id]).transact(value=price)
    assert tx_execution_succeeded(funded)
    assert rembug.get_deal(args=[deal_id]).call()["status"] == "funded"

    shipped = rembug.mark_shipped(args=[deal_id, "DHL 1234567890"]).transact()
    assert tx_execution_succeeded(shipped)

    confirmed = rembug.confirm_receipt(args=[deal_id]).transact()
    assert tx_execution_succeeded(confirmed)

    # confirm_receipt pays the seller and moves straight to `completed`.
    deal = rembug.get_deal(args=[deal_id]).call()
    assert deal["status"] == "completed"
    assert int(deal["fee_paid"]) == price // 100
    assert int(deal["payout_seller"]) == price - price // 100

    seller = deal["seller"]
    profile = rembug.get_profile(args=[seller]).call()
    assert profile["completed"] >= 1
    assert profile["score"] > 500

    credit = int(rembug.get_credit(args=[seller]).call())
    assert credit >= price - price // 100

    withdrawn = rembug.withdraw(args=[]).transact()
    assert tx_execution_succeeded(withdrawn)
    assert int(rembug.get_credit(args=[seller]).call()) == 0
