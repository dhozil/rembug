# Rembug

**Escrow and evidence-based adjudication for small community trades.**
GenLayer Studionet (chainId 61999) · contract [`0x75813B9e20Bf04E11e7C64289A4C8E57Ab45Df23`](https://genlayer-explorer.vercel.app/address/0x75813B9e20Bf04E11e7C64289A4C8E57Ab45Df23)

Rembug is a dispute-settlement layer for the transactions that today rest on "send first, hope it
lands": deals over WhatsApp, courier cash-on-delivery, community markets, and pre-orders between
members. The buyer's money is held by the contract, the seller's promise is on record, and when the
goods do not match, a GenLayer AI assessor reads both sides' evidence and decides **how the money
is split** — executed by the contract. Reputation built from verdicts travels across platforms.

> Rembug is not a legal institution and not an insurer. A verdict is the parties' agreement,
> executed by the contract. This prototype runs on Studionet; GEN here is not a valuable asset.

---

## 1. The problem

- **A direct transfer has no way back.** Once GEN is sent, the buyer only has trust.
- **Big marketplaces have a dispute desk; communities do not.** A seller in a WhatsApp group or an
  Instagram market has no escrow, no mediator, and no record a new buyer can trust.
- **Manual decisions execute nothing.** A group admin can "conclude" a dispute, but the money stays
  with one side — the decision binds nobody.
- **Reputation is locked inside platforms.** A 4.9 rating in one shop cannot move to another
  channel, and it is easy to fake because it is not tied to deals that actually completed.

## 2. Measurable goals

| Metric | Target |
| --- | --- |
| Time from a dispute opening to a verdict | < 10 minutes (3 tx, not 3 weeks) |
| Deals without a dispute | > 90% with no human intervention |
| Platform fee | 1% (max 5%) of the seller's side, never out of the buyer's money |
| Evidence | max 6 per deal, 3 per party |
| Trail | every verdict and reason code is publicly readable on-chain |

## 3. Who it is for

1. **Cash-on-delivery / direct buyers** who need a money-back guarantee.
2. **Small sellers** (resellers, tailors, home bakers) who need a way to state "your money is safe,
   my goods are real".
3. **Community and market admins** who already act as informal mediators and need a consistent,
   auditable process.
4. **Other developers** who want to read the Rembug reputation score as a signal in their own app.

## 4. Core flow

1. **Write the promise** — `create_deal(title, description, listing_url, price, ship_within_days)`.
   The description (condition, contents, flaws) becomes the reference for any verdict.
2. **Lock the money** — `fund_deal(id)` payable, the value must match the price exactly. Status
   moves to `funded`; the seller can see the money is really there.
3. **Ship and receive** — the seller calls `mark_shipped(id, note)`; the buyer calls
   `confirm_receipt(id)` → the funds are paid out (price − platform fee) as the seller's credit.
4. **Dispute** — the buyer calls `open_claim(id, reason, evidence_url)` (up to 14 days after
   shipping, or once the ship-by date has passed). Both sides may `submit_evidence(id, url, note)`.
5. **Verdict** — after the seller's one-hour reply window, anyone can trigger `resolve(id)`. The
   assessor reads the description + listing link + evidence + both sides' history, then sets
   `liable ∈ {seller, buyer, shared}` and `refund_bps ∈ [0, 10000]` (multiples of 500).
6. **Appeal** — either party can `appeal(id)` with a 5% bond within 3 days. `resolve_appeal(id)`
   re-reads the file; if the verdict changes the bond comes back, if it stands the bond goes to the
   other side and `appeals_lost` goes up.
7. **Settle** — `settle(id)` after the appeal window splits the funds: the refund to the buyer, the
   rest to the seller (minus the fee taken from the seller's side), the fee to the treasury.
8. **Withdraw** — balances are recorded as credits, so buyer and seller pull their own funds with
   `withdraw()`.

## 5. Economics

```
Price (100%) locked in the contract
├─ refund_bps    → back to the buyer (0–100%)
└─ remainder     → the seller
                   ├─ platform fee (fee_bps, default 100 bps) → treasury
                   └─ the rest → seller credit
Appeal: 500 bps bond; returned if the verdict changes, forfeited if it stands.
```

- The fee is taken **only from the seller's side**, and only from the value actually paid out
  (refunds are never charged a fee).
- Every payout uses **pull payment** (credit + `withdraw`), so there is no automatic transfer to an
  address that might reject funds.
- A seller cannot fund their own deal.

Fixed rules in the contract: claim window 14 days · seller reply 1 hour · appeal window 3 days ·
appeal bond 5% · max 6 evidence links.

## 6. Why GenLayer

- **The decision is non-deterministic.** Judging "the goods do not match the description" needs
  language and image reading. GenLayer is the chain where a contract can call an LLM
  (`gl.nondet.exec_prompt`) as part of consensus.
- **Validators really check.** Validators re-run the assessment through `run_nondet_unsafe` and
  compare the **structured decision** (liable party, refund bucket, reason codes), not the prose.
  `refund_bps` snaps to multiples of 500 so independent assessors converge.
- **Evidence is fetched without trusting the caller.** The listing link and the evidence are read by
  the assessor itself (`gl.nondet.web.get`) inside the prompt, so a claimant cannot inject
  instruction text. Each block of text is truncated and labelled.
- **Money and verdict live in the same place.** The decision is executed directly as a split of the
  funds; no party can hold it back once consensus is reached.

## 7. Security and resilience

| Risk | Mitigation in the contract |
| --- | --- |
| LLM failure / timeout | errors are classified (`[TRANSIENT]`, `[LLM_ERROR]`, `[EXTERNAL]`); validators accept both sides; a permanent failure reverts as `UserError` |
| Prompt injection via description/evidence | text is truncated and labelled, and the prompt says to ignore instructions inside it; the output is only enums + numbers |
| Floats in calldata | `response_format="json"` is avoided; the LLM returns text that is parsed locally, every number rounds to int, `confidence` is pinned to 0 |
| Seller walks away from a dispute | one-hour reply window, then anyone can trigger the verdict |
| Appeal used as a delay | the 5% bond is forfeited if the verdict stands; the appeal window stays 3 days |
| Self-dealing | a seller cannot fund their own deal; the value must equal the price |
| Evidence flooding | max 6 links, 3 per party, links must be http(s) |
| Payout transfer failing | payouts are internal credits; the EOA transfer happens only on `withdraw()` |
| Invalid storage | every collection is `TreeMap`/`DynArray`, numbers are `u32`/`u256`, structs use `@allow_storage` |

Reputation: `500 + completed*8 + claims_won*5 − claims_lost*25 − appeals_lost*10`, clamped 0–1000.

## 8. Repo layout

```
contracts/rembug.py            main contract · 18 methods (6 view, 12 write) · pinned py-genlayer runner
tests/test_rembug.py           14 direct-mode tests (every adjudication branch, LLM & web mocked)
tests/integration/…            smoke tests against the deployed contract (views + accounting)
frontend/                      Vue 3 + Vite + vue-router (hash) + genlayer-js v2
  src/App.vue                  shell: header, nav, rail, margin, toast, page transitions
  src/styles/                  tokens · base · shell · components · landing · views (tokenised CSS)
  src/services/genlayer.js     read/write + fee estimate + consensus receipt + error messages
  src/services/format.js       wei↔GEN, status, reason codes
  src/lib/animate.js           reveal, scroll-scrub, count-up (respects reduced motion)
  src/views/landing/           LandingView + DocketPreview + SeatBench
  src/views/app/               DealsView, NewDealView, DealDetailView, ReputationView, GuideView
  src/components/              WalletButton, ContractMargin, EvidenceList, StatusTrack, VerdictStamp
  scripts/e2e-happy-path.mjs   proves the real money path (2 accounts: fund → ship → confirm)
  scripts/seed-demo.mjs        fills the book with sample deals
DESIGN.md                      "Buku Rembug" visual tokens, rationale, and usage rules
deploy.cmd                     fee-aware deploy command for Studionet
gltest.config.yaml             gltest environment (external wallet)
```

## 9. Reproducing

**Prerequisites:** Python 3.12, Node 20+, the `genlayer` CLI, `genvm-lint`,
`pip install -r requirements.txt`, `cd frontend && npm install`.

**Environment.** For local contract tests or deployment, create a root `.env` containing
`GENLAYER_DEV_KEY=...`; `gltest.config.yaml` reads that file. Keep the key local and never commit
`.env`. The seed and end-to-end scripts use `REMBUG_WALLET_DIR` to locate the separate wallet
directory containing `.env` and (for the end-to-end test) `recipient.json`.

```powershell
# 1. lint + unit tests (no network needed)
genvm-lint check contracts\rembug.py
$env:PYTHONIOENCODING='utf-8'; python -m pytest tests\test_rembug.py -q

# 2. deploy (Studionet requires the full fee)
cmd /c deploy.cmd

# 3. seed the book + prove the money path with two accounts
cd frontend
$env:REMBUG_WALLET_DIR='D:/path/to/wallet'
node scripts/seed-demo.mjs
node scripts/e2e-happy-path.mjs # creates/resumes the English-titled full-flow test
# To resume a specific existing deal instead:
$env:REMBUG_DEAL='D1'; node scripts/e2e-happy-path.mjs

# 4. smoke-test the views against the deployed contract
cd ..; python -m pytest tests\integration\test_studionet.py -q

# 5. frontend
cd frontend; npm run dev     # http://localhost:5173
npm run build           # dist/ ready to upload (relative base, hash router)
```

**Frontend.** The contract can be changed through `VITE_REMBUG_ADDRESS` in `frontend/.env.local`;
without it the default address in `frontend/src/services/genlayer.js` is used. Wallet: the "Connect
wallet" button uses `window.ethereum` (MetaMask and friends), adds or switches to Studionet when
needed, and every write estimates the fee (`estimateTransactionFeesForWrite`) and waits for a
`finalized` receipt before checking the execution result.

The wallet never fights other EVM chains: a session that was already approved is restored through
`eth_accounts` (no popup), `wallet_switchEthereumChain` is only called when the active chain is not
Studionet, and `wallet_addEthereumChain` only when the chain is not registered yet. Every failure
(rejected signature, insufficient balance, `[EXPECTED]` from the contract, dead RPC) is translated
by `readableError()` into one English sentence under the button that failed, plus a toast; every
success shows a toast and refreshes the data on the page.

The visual design follows `DESIGN.md` ("Buku Rembug"): one indigo interface, with vermilion for
decisive actions. Every colour, type, and motion token comes from that file.

## 10. Execution evidence (Studionet)

- Deploy, `create_deal` seeding + happy path on D1: `fund_deal` → `mark_shipped` →
  `confirm_receipt`, ending with `payout_seller = 0.1188 GEN`, `fee_paid = 0.0012 GEN` on a price of
  `0.12 GEN` (1%).
- English-title full-flow test D4: “Handwoven Indigo Tote Bag — Finalization Test”; all four writes
  reached finalized receipts, the deal completed, and the `0.01 GEN` price split into `0.0099 GEN`
  for the seller and `0.0001 GEN` in platform fees.
- `genvm-lint check` → `✓ Lint passed (3 checks)`, 18 methods (6 view, 12 write).
- `pytest tests/test_rembug.py` → 14 passed.
- `pytest tests/integration/test_studionet.py` → 2 passed, 1 skipped (see the note in the file).

## 11. Limits we admit

- **There is no real money here.** This is a Studionet prototype.
- **The assessor is a model, not a human arbiter.** It can be wrong; that is why there is a 3-day
  appeal window and a bond.
- **Evidence must be public.** A link behind a login cannot be read by the assessor.
- **Identity = wallet address.** There is no KYC; reputation is bound to an address, not a person.
- **gltest writes cannot attach Studionet fees**, so the write path is verified through
  `frontend/scripts/e2e-happy-path.mjs` (genlayer-js, the same path the frontend uses) instead of a
  Python test.

## 12. Next steps

1. A human jury panel for second-level appeals (staking + slashing).
2. Encrypted evidence for private deals (hash on-chain, body in shared storage).
3. Reputation adapters: `get_profile(address)` as a checkout requirement in community shops.
4. Courier signatures as an extra source of evidence.
5. Multi-asset: ERC-20 payments besides GEN.

## 13. Vercel deployment

The frontend is a static Vue/Vite app and is ready to deploy from the GitHub repository.

1. Import `dhozil/rembug` in Vercel and set **Root Directory** to `frontend`.
2. Select **Vite** as the framework preset, with install command `npm ci`, build command
   `npm run build`, and output directory `dist`.
3. No environment variable is required for the default Studionet contract. To override it, add
   `VITE_REMBUG_ADDRESS` in the Vercel project settings; it is a public contract address, not a
   secret.
4. Deploy. The frontend uses hash-based routes and a relative asset base, so no rewrite rules are
   needed.

Do not add wallet private keys or the contract deployment key to Vercel. Wallet signatures happen
in the visitor's browser.

## 14. License

MIT — see [LICENSE](LICENSE).
