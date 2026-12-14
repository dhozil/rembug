# Steward request and verification record

## Request

The steward asked Rembug to prevent a silent buyer from leaving shipped escrow locked forever; remove or correct buyer-created deals; identify the exact deal created by a transaction instead of reading the newest global deal; base the shipping deadline on funding and give the adjudicator the deadline, shipment time, and assessment time; and reserve assessment image capacity for both parties. The steward also requested links to the corrected contract and application source.

Original request:

> Please add and connect a guarded release of shipped, undisputed escrow after the claim window so a silent buyer cannot lock the funds, and either correct buyer-created deals to identify the actual seller or remove that unsupported flow. Recover the newly created deal's own ID instead of using global get_recent(1), and make the shipping deadline match the funding-relative promise while passing the deadline, shipment time and assessment time into adjudication. Also prevent one party's images from consuming the entire assessment budget and excluding the other's eligible evidence; link the corrected contract and application source covering these cases.

## Implemented fixes

1. **Guarded release for shipped, undisputed escrow.** `release_after_claim_window(deal_id)` is permissionless, but only accepts a deal still in `shipped` state with a recorded shipment and a claim window that has elapsed. It uses the same seller payout, fee accounting, reputation, and settlement path as buyer confirmation. A claim changes status and makes this release unavailable. The deal page shows the seller a release action only after the window closes; the contract repeats every guard on-chain. The current source accepts a constructor claim window from 300 to 1,209,600 seconds. The main application remains on its 14-day deployment; a separate 300-second deployment exercises the real expiry path without advancing time. Release requires a transaction and records withdrawable credits.

2. **Seller-only deal creation.** The buyer-side create form and its unsupported copy were removed. The contract records the transaction sender as seller and leaves buyer unset until another wallet funds the deal. Only that seller can mark it shipped, and the seller cannot fund their own deal.

3. **Exact deal ID recovery.** Each create request supplies a unique client reference. The contract stores a seller-scoped reference-to-deal-ID mapping and exposes `get_deal_id_by_reference`. The app waits for the finalized create transaction, then reads that mapping. A failed read can be retried with the same reference without creating a second deal. The happy-path script uses the same lookup.

4. **Funding-relative shipping promise and assessment times.** The contract stores `ship_within_days`; funding records `funded_at` and sets `ship_by = funded_at + ship_within_days × 86,400`. Initial and appeal adjudication receive `ship_by`, `shipped_at`, and one captured `assessment_at`; the prompt includes all three. The verdict timestamp and appeal deadline use that same assessment time.

5. **Balanced image evidence.** The assessor's two-image budget selects at most one eligible image from the buyer and one from the seller, while retaining both parties' written evidence in the prompt. An image from one side cannot take both image slots.

## Source links

The corrected contract, application, tests, and this verification record are published together in the repository at these source locations. The separate five-minute deployment's source was also compared directly with the local contract, as recorded below.

- [Photo conversion](frontend/src/services/photo.js) and [resumable verification](frontend/scripts/e2e-steward-proof.mjs)
- [Five-minute contract source](https://github.com/dhozil/rembug/blob/237b0351f2b914399b22149e612640db7a9d23c3/contracts/rembug.py)
- [Corrected GenLayer contract](https://github.com/dhozil/rembug/blob/main/contracts/rembug.py)
- [Seller-only create form and reference-based ID recovery](https://github.com/dhozil/rembug/blob/main/frontend/src/views/app/NewDealView.vue)
- [Seller's guarded release action](https://github.com/dhozil/rembug/blob/main/frontend/src/views/app/DealDetailView.vue)
- [Contract regression tests](https://github.com/dhozil/rembug/blob/main/tests/test_rembug.py)
- [Studionet wallet-flow test](https://github.com/dhozil/rembug/blob/main/frontend/scripts/e2e-happy-path.mjs)

## On-chain deployment and evidence

The corrected contract is deployed on **GenLayer Studionet**, chain ID `61999`.

- Contract: [0x59F76546569a9E8F8e9390222837c329c3210716](https://genlayer-explorer.vercel.app/address/0x59F76546569a9E8F8e9390222837c329c3210716)
- Deployment transaction: [0x0446f9ab5207afeee1ce7181167e418a5a8911dc2211ad08c9a288f4de440a7b](https://genlayer-explorer.vercel.app/tx/0x0446f9ab5207afeee1ce7181167e418a5a8911dc2211ad08c9a288f4de440a7b)
- The finalized deployment receipt returned empty `stdout` and `stderr`. The live schema contains `release_after_claim_window`, `get_deal_id_by_reference`, and the six-argument `create_deal` with `client_reference`.
- A read of `get_stats` returned zero deals immediately after deployment; the contract was active and had no pre-existing escrow state.

### Finalized happy path — D1

The English-titled test deal **“Handwoven Indigo Tote Bag — Finalization Test”** completed on Studionet. Its create transaction reference resolves to `D1` through `get_deal_id_by_reference`; the detail read returns the same seller and buyer, funding timestamp, funding-relative shipping deadline, and completed payout.

| Operation | Finalized transaction |
| --- | --- |
| Create D1 | `0x2c55e156b41eb4ad7c2f1cac1f5f62435606815d809f5daee067c8c6be8c3383` |
| Fund escrow | `0x703f900506c7342b4a317aa94996e32d027167e3638437c19394832504aed13e` |
| Mark shipped | `0x9d5a55765a9254ddcb68734c5c9845e3f735630e4483be87adc733bd3927c845` |
| Confirm and release payout | `0x85ccb4f184e60cb2cb1e80c67b998bf7a7e82114d0c238fdfed1259b8ce50185` |

The create reference was `e2e-e21576ee-d1fc-41ae-9ec7-1a0cc9bb1ab7`; the on-chain lookup returned `D1`. The funded deadline is exactly two days after `funded_at` (`1797210299 → 1797383099`). Final state: `completed`, price `10000000000000000` wei, seller credit `9900000000000000` wei, fee `100000000000000` wei.

### Early-release guard — D2

The English-titled **“Silent Buyer Guard — Finalization Test”** reached `shipped`. Studionet's transaction-fee simulation called `release_after_claim_window(D2)` before the claim deadline and returned the contract error `[EXPECTED] buyer claim window is still open`; the simulator did not submit a release transaction. Buyer confirmation then completed the deal normally.

| Operation | Finalized transaction |
| --- | --- |
| Create D2 | `0x87a3081e1d7870e846ecc84c54edcf614766ceda5b6a1d3e3fd15e64432330a4` |
| Fund escrow | `0x2a63a912fa48cecfb58d0069618aa34cffb25e44d4a33589cc8bbf382cf918dc` |
| Mark shipped | `0x6ce794bfa9d4091514995c34bdc606a9b73d05a65dba276a5a6f936f38157375` |
| Confirm and release payout | `0xf007e509998e90e42438bebedfa4c2d7bde1387552663946fc84ee12284f33b8` |

### Five-minute silent-buyer release — separate deployment, D1

**Verified on December 14, 2026 at 03:11:10 UTC (10:11:10 WIB).** This is a real Studionet escrow with a real 300-second wait after shipment. The main application's address and 14-day window were unchanged. Deal IDs belong to each contract; this deployment's `D1` is distinct from the earlier main-deployment `D1`.

A separate source read of the main deployment confirmed its fixed `CLAIM_WINDOW_SECONDS = 14 * 24 * 3600`. That older deployment does not expose the new `claim_window_seconds` stats field; the 300-second deployment does.

Final review also read the main deployment's source and confirmed the guarded release, seller-scoped reference lookup, unset buyer at creation, funding-relative deadline, balanced image selector, and captured assessment/shipment times. Its fixed-window source differs from the current configurable-window source.

| Field | Value |
| --- | --- |
| Test contract | [0x9f02d34f45F658834C716bDC1e0B114583B55be0](https://genlayer-explorer.vercel.app/address/0x9f02d34f45F658834C716bDC1e0B114583B55be0) |
| Deployment | [0xdaed1858dea89a344ac884f45f66a896bf102d3003f24ae9a6f3887f1d6c988b](https://genlayer-explorer.vercel.app/tx/0xdaed1858dea89a344ac884f45f66a896bf102d3003f24ae9a6f3887f1d6c988b) |
| Constructor | `fee_bps=100`, `claim_window_seconds=300` |
| Deal ID | `D1`, recovered with `get_deal_id_by_reference(seller, reference)` |
| English title | Silent Buyer Escrow Release - Five Minute On-chain Test |
| Client reference | `silent-buyer-5m-7b93e060-8225-431d-878c-227ee6d7e199` |
| Seller | `0x646454E139609564ae2bbDA7762bB4ADaA01B467` |
| Buyer / treasury | `0x3958A649b41cd7C8561F4233cC0F5b0469Bc98E0` |
| Escrow price | `1000000000000000` wei / 0.001 GEN |

The seller and buyer are different wallets. The buyer funded escrow and then submitted no claim or receipt confirmation. The seller submitted both release attempts.

| Operation | Transaction | Finalized execution result |
| --- | --- | --- |
| Create | [0x8001cf64e5db151a5935f5cc8c812e9ddb7a6214bd5880bebfee3f28021df14b](https://genlayer-explorer.vercel.app/tx/0x8001cf64e5db151a5935f5cc8c812e9ddb7a6214bd5880bebfee3f28021df14b) | Success |
| Fund | [0x24d9ff6f0937abe4cfe21b472a048fb49c597814f8faecd1ca779084a54f6a04](https://genlayer-explorer.vercel.app/tx/0x24d9ff6f0937abe4cfe21b472a048fb49c597814f8faecd1ca779084a54f6a04) | Success |
| Mark shipped | [0x947cbdf97f6ddcfa83265bf95e55f058a51c087c158e1aa61a46b3bb694509e4](https://genlayer-explorer.vercel.app/tx/0x947cbdf97f6ddcfa83265bf95e55f058a51c087c158e1aa61a46b3bb694509e4) | Success |
| Release before deadline | [0x8ba6cfaa33a852445139b56848e2d8343e4db8b981e881a73c0a4c3038ce8345](https://genlayer-explorer.vercel.app/tx/0x8ba6cfaa33a852445139b56848e2d8343e4db8b981e881a73c0a4c3038ce8345) | Failed as expected: `[EXPECTED] buyer claim window is still open` |
| Release after deadline | [0xfdfc666a4c2c52ed7d09228a9d11d5f78c71ea055e2dad5473eddf069ef05c65](https://genlayer-explorer.vercel.app/tx/0xfdfc666a4c2c52ed7d09228a9d11d5f78c71ea055e2dad5473eddf069ef05c65) | Success; deal completed without buyer confirmation |

The early rejection above is an actual submitted, finalized transaction, beyond the earlier D2 simulation. Its failed execution left the deal `shipped`. Both successful and failed executions can have a finalized lifecycle; the execution result was checked separately.

| Timing evidence | Unix seconds | UTC on December 14, 2026 |
| --- | --- | --- |
| `funded_at` | `1797217405` | 03:03:25 |
| `shipped_at` | `1797217454` | 03:04:14 |
| Claim deadline: `shipped_at + 300` | `1797217754` | 03:09:14 |
| Successful release transaction `created_at` | `1797217760` (whole seconds) | 03:09:20.645599 |

The shipping promise was two days: `ship_by=1797390205`, exactly `funded_at + 2 × 86400`, or December 16, 2026 at 03:03:25 UTC. The release transaction was created after the real claim deadline and subsequently finalized with successful execution. `get_deal` does not expose the internal `settled_at` field; the table reports the receipt's `created_at`, not a fabricated settlement timestamp.

Final reads confirmed:

- `get_deal('D1')`: `status='completed'`, `claimed_at=0`, `payout_buyer='0'`.
- Seller payout and `get_credit(seller)`: `990000000000000` wei / **0.00099 GEN**, up from zero.
- Fee and `get_credit(treasury)`: `10000000000000` wei / **0.00001 GEN**, up from zero.
- Seller payout + fee = the exact escrow price; `get_stats().settled='1000000000000000'`.
- `get_stats().claim_window_seconds=300`; the seller-scoped reference still returns `D1`.

These are withdrawable contract credits. This test did not withdraw them to wallet balances.

#### Deployed-source verification

At `2026-12-14T03:11:09.841Z`, `getContractCode(testAddress)` returned source identical byte-for-byte to local `contracts/rembug.py`. Both UTF-8 SHA-256 hashes were:

~~~text
ab8e12ead85b7bc4904f330176a045b5880fa1dd0a872d4d4ac5dccba7ef04ae
~~~

This match applies to the separate five-minute deployment. It does not assert that the older main deployment or unpublished GitHub source has the same bytes. No clock override or time-bypass method was used.

#### Recheck the result

Select Studionet (chain ID `61999`) and the test contract above. Read `get_stats`, `get_deal('D1')`, `get_deal_id_by_reference(seller, reference)`, and `get_credit` for each party listed above. Compare with the expected values and inspect the linked release receipts for their execution results. Creating a new test uses `deploy-5m-test.cmd`; the main deployment script continues to use 1,209,600 seconds. A new run requires distinct seller and buyer wallets, real escrow funding, a shipment record, and waiting past that shipment's own deadline.

## Validation and remaining on-chain proof

- `genvm-lint check contracts/rembug.py` passed: three lint checks and SDK validation passed, with 21 contract methods (7 view, 14 write) on the photo revision. The Windows console rerun used `PYTHONIOENCODING=utf-8`.
- The full direct-mode suite passed: **23 passed, 1 warning**. This includes the five-minute deadline boundary, buyer claim at the deadline, disputed-release rejection, funding-relative shipping, settlement accounting, and balanced image selection.
- The suite ran in an isolated Python 3.12 environment with repository-pinned `genlayer-test 0.27.3` and `genlayer-py 0.9.0`. Its old SDK download URL returned 404, so an in-process resolver reused the existing `genvm-universal-v0.2.16.tar.xz` cache matching the contract header. Repository requirements and global packages were unchanged. The single warning was pytest's assertion-rewrite warning from pre-importing the runner. The earlier global-runner incompatibility therefore no longer prevents local validation.
- The main-deployment wallet flow passed twice. The separate five-minute run additionally proves an actual early-release rejection and a successful expired-window release with exact payout credits.
- `npm run build`, `node --check` for both wallet-flow scripts, and `git diff --check` passed. Vite reports its existing large-chunk advisory for the Three.js and GenLayer bundles.

| Steward case | Evidence now available | Remaining proof |
| --- | --- | --- |
| Silent buyer cannot lock shipped, undisputed escrow | Actual early rejection and successful release after 300 real seconds; exact credits; deployed-source match | The main application's full 14-day wait has not been exercised |
| Correct seller / unsupported buyer-created flow removed | Seller-only app flow and sender-as-seller source; distinct live seller and funder | D2 rejected seller self-funding and buyer shipping. Other roles were not exhaustively tested |
| Recover the newly created deal's own ID | Seller-scoped reference lookup verified in the main and five-minute deployments | D3 and D4 demonstrate interleaved creates and seller isolation. No load test |
| Funding-relative deadline and all assessment times | Exact live funding-relative arithmetic; source passes `ship_by`, `shipped_at`, `assessment_at` into initial and appeal adjudication | D2 was resolved after the deadline. Raw prompts are not exposed by this RPC |
| Both parties retain image capacity | [Photo D1](#direct-photo-proof) recorded one attachment per party. The local test also covers three buyer entries before the seller files. | The older five-minute D2 receipt omits attachment labels. |

Final frontend review additionally corrected the mounted page's clock so release eligibility updates as the deadline passes. Create recovery captures the creating seller and submitted transaction hash, waits for that same transaction after a polling error, and retries its reference lookup. Finalized receipts are checked with SDK `isSuccessful`; failed or missing execution results are rejected. Recovery is held in component memory and does not persist across a page reload.

### Live dispute proof — D2

The same five-minute test deployment now contains a second, resolved deal for the remaining guard and evidence cases. It uses synthetic public image fixtures and is explicitly not a real purchase. Preparation was finalized on December 14, 2026 before the response deadline.

| Field | Value |
| --- | --- |
| Contract | [0x9f02d34f45F658834C716bDC1e0B114583B55be0](https://genlayer-explorer.vercel.app/address/0x9f02d34f45F658834C716bDC1e0B114583B55be0) |
| Deal | `D2` — `Balanced Evidence and Dispute Guards - On-chain Verification` |
| Reference | `steward-image-proof-1e591733-a714-4cd3-8c81-3eee781d56b4` |
| Claim recorded | `1797220262` / `2026-12-14T03:51:02Z` |
| Resolve earliest | `2026-12-14T04:51:02Z` / `11:51:02 WIB` |
| Shipping deadline | `1797392932 = funded_at 1797220132 + 2 × 86400` |

The buyer submitted one opening image and two additional buyer images before the seller submitted one seller image. The ordered on-chain evidence is therefore `buyer, buyer, buyer, seller`; a fourth buyer image was rejected. The deployed selector chooses at most the first eligible buyer image and first eligible seller image, so the seller's image cannot be displaced by the buyer's three images.

Public fixture checks at `2026-12-14T03:52:22Z` returned HTTP 200:

| Fixture | Bytes | SHA-256 |
| --- | ---: | --- |
| [Vue PNG](https://raw.githubusercontent.com/github/explore/main/topics/vue/vue.png) | 8,911 | `d5f03fd053840db191023343de773e4dd8965840738a18f9a66443cad76f2b06` |
| [Python PNG](https://raw.githubusercontent.com/github/explore/main/topics/python/python.png) | 8,991 | `8f7f16bf66c09445686f1058637a336e6401e2ac3c58436b3bb3e3bb0ce499ba` |

| Preparation check | Finalized transaction | Result |
| --- | --- | --- |
| Create D2 | [0x7115b752cfd81b66e2775af4d80d70f34d422ea3103203fb75fc0917725f20cb](https://genlayer-explorer.vercel.app/tx/0x7115b752cfd81b66e2775af4d80d70f34d422ea3103203fb75fc0917725f20cb) | Success |
| Seller funds own deal | [0xbdd08b8dc8136a952259ef29ec6a746e56fb5c4d000a1d13b3fbf0b454a1a4e0](https://genlayer-explorer.vercel.app/tx/0xbdd08b8dc8136a952259ef29ec6a746e56fb5c4d000a1d13b3fbf0b454a1a4e0) | Rejected: `seller cannot fund own deal` |
| Fund D2 | [0xb51d56fc27a17a86eeeea91ba54bd35877e2bdb759c5a4f184602114c633bc70](https://genlayer-explorer.vercel.app/tx/0xb51d56fc27a17a86eeeea91ba54bd35877e2bdb759c5a4f184602114c633bc70) | Success |
| Buyer marks shipped | [0x1393e2663ea0ecc005191047dd8b6eb4ca5ea2dafc8c1300cb3ffb48a105cc2b](https://genlayer-explorer.vercel.app/tx/0x1393e2663ea0ecc005191047dd8b6eb4ca5ea2dafc8c1300cb3ffb48a105cc2b) | Rejected: `only seller can mark shipped` |
| Mark shipped | [0x373989eb1ded2c0754561192a91e46cdf1d9054454ace761f521cec9366df7c3](https://genlayer-explorer.vercel.app/tx/0x373989eb1ded2c0754561192a91e46cdf1d9054454ace761f521cec9366df7c3) | Success |
| Open claim with buyer image | [0xffd648d8a03d9d3a63678acfce7de1d0f84f944033796febf074dc91cbe544c1](https://genlayer-explorer.vercel.app/tx/0xffd648d8a03d9d3a63678acfce7de1d0f84f944033796febf074dc91cbe544c1) | Success |
| Buyer image 2 | [0x2a1c685b95d01377759761bd3ffb95f1aca5caf002b9842269adee494b3511c6](https://genlayer-explorer.vercel.app/tx/0x2a1c685b95d01377759761bd3ffb95f1aca5caf002b9842269adee494b3511c6) | Success |
| Buyer image 3 | [0x95d9f873540bbd80df5b8997d3c6b9995806a6839ef9df6f091d13b107d0953e](https://genlayer-explorer.vercel.app/tx/0x95d9f873540bbd80df5b8997d3c6b9995806a6839ef9df6f091d13b107d0953e) | Success |
| Buyer image 4 | [0xcffd9adce36477b8844aa79186788a61aa825740293dd7c519b12e94fd7afe4d](https://genlayer-explorer.vercel.app/tx/0xcffd9adce36477b8844aa79186788a61aa825740293dd7c519b12e94fd7afe4d) | Rejected: `this party has submitted enough evidence` |
| Seller image | [0x27c6eb53c1f754f1e60208fc166a556b3b6870e06c35c0d06aeb79cbfb63b363](https://genlayer-explorer.vercel.app/tx/0x27c6eb53c1f754f1e60208fc166a556b3b6870e06c35c0d06aeb79cbfb63b363) | Success |
| Release while disputed | [0xbe2a49c02b932e662117e3a1a33c66b051a66bf959f468612b9a6265f75cfe19](https://genlayer-explorer.vercel.app/tx/0xbe2a49c02b932e662117e3a1a33c66b051a66bf959f468612b9a6265f75cfe19) | Rejected: `release requires shipped, undisputed escrow` |
| Resolve before seller response deadline | [0x3f5a3487b6e7cf083387ce8c40b9d037c7594b0c88f33d559416eba8a6aa87c0](https://genlayer-explorer.vercel.app/tx/0x3f5a3487b6e7cf083387ce8c40b9d037c7594b0c88f33d559416eba8a6aa87c0) | Rejected: `seller response window still open` |

An intervening seller create became `D3`; a different wallet reused the same client reference and became `D4`. The seller-scoped lookup still returned `D2`, the other wallet's lookup returned `D4`, and `get_recent(1)` returned `D4`. Reusing the original seller/reference was rejected by [0x0571a5c1c4afa75b7f1c08eaccbe4d4eeb104bb96fb6208d08dc47783421583d](https://genlayer-explorer.vercel.app/tx/0x0571a5c1c4afa75b7f1c08eaccbe4d4eeb104bb96fb6208d08dc47783421583d) with `client reference already used`.

[Resolve D2](https://genlayer-explorer.vercel.app/tx/0x88b9273cced53970ff717ba0b3afaaa8840053ab463c1266d6aff54a1f76d591) finalized successfully. The last round recorded three AGREE, one DISAGREE and one IDLE. The contract recorded shipment at `1797220215` and assessed the dispute at `1797223894` (04:51:34 UTC), 32 seconds after the response deadline. The result was `resolved` with shared liability, a 5,000 bps refund and reasons `insufficient_evidence,not_as_described`. The appeal deadline was set to `1797483094` (December 17, 2026 at 04:51:34 UTC). Settlement requires a separate call.

The older contract did not record which remote downloads reached the model. The hosted RPC does not expose `gen_dbg_traceTransaction`.

### Direct photo proof

[Photo contract 0x1cdE453e240f2b2855935968B55D8D7ad785FdC7](https://genlayer-explorer.vercel.app/address/0x1cdE453e240f2b2855935968B55D8D7ad785FdC7) uses `100 1209600` (1% fee and 14 days). Its deployed code matches `contracts/rembug.py`, SHA-256 `424d11948dd4a4b5c71a89737c9fa2cf72a297d20a38c6890c0ef23978d3a83c`. [Open the photo docket](https://rembug-trade.vercel.app/?book=photos#/kesepakatan/D1) to inspect the synthetic trade **Direct Photo Evidence - Printed Card Dispute**.

| Method | Finalized transaction | Execution |
| --- | --- | --- |
| Deploy | [0x3704c09d543eb1821587cf0de823450049c0ea0d7cfa0730dfbe99d97b710e93](https://genlayer-explorer.vercel.app/tx/0x3704c09d543eb1821587cf0de823450049c0ea0d7cfa0730dfbe99d97b710e93) | Success |
| create | [0x4fc3e3e5bb5082785f600e93a177de7ec6dec9cdba107803c63cc24e4910ec70](https://genlayer-explorer.vercel.app/tx/0x4fc3e3e5bb5082785f600e93a177de7ec6dec9cdba107803c63cc24e4910ec70) | Success |
| self_funding_rejected | [0xbdad513e15d56167b51a4fc2f4edce7e6069bb5c54c6c549592e51d12c2d618e](https://genlayer-explorer.vercel.app/tx/0xbdad513e15d56167b51a4fc2f4edce7e6069bb5c54c6c549592e51d12c2d618e) | [EXPECTED] seller cannot fund own deal |
| fund | [0x3fac58ae5ed5ed9768435d1a7b47c8c7858fb2ee53c4ce56da6af19fadfaeeaf](https://genlayer-explorer.vercel.app/tx/0x3fac58ae5ed5ed9768435d1a7b47c8c7858fb2ee53c4ce56da6af19fadfaeeaf) | Success |
| buyer_shipping_rejected | [0xc3a5d71503f69f5ca78c3c5948476ebca743dd2997088000b53cb978bf113a88](https://genlayer-explorer.vercel.app/tx/0xc3a5d71503f69f5ca78c3c5948476ebca743dd2997088000b53cb978bf113a88) | [EXPECTED] only seller can mark shipped |
| ship | [0x6b0f148d71132f7019d056885067c4b34ea8ebc8ac8c135ddd976722289479f7](https://genlayer-explorer.vercel.app/tx/0x6b0f148d71132f7019d056885067c4b34ea8ebc8ac8c135ddd976722289479f7) | Success |
| claim | [0x397e0e4709f5a0d42343410ee1d09f95fc58bd27d1a34480e4038a35fad3238a](https://genlayer-explorer.vercel.app/tx/0x397e0e4709f5a0d42343410ee1d09f95fc58bd27d1a34480e4038a35fad3238a) | Success |
| buyer_photo | [0x2c6bec5688faedd0ffb79eb6bb6b3ac9871911838eef14e9203f9377290144f3](https://genlayer-explorer.vercel.app/tx/0x2c6bec5688faedd0ffb79eb6bb6b3ac9871911838eef14e9203f9377290144f3) | Success |
| seller_photo | [0x1a73ff36145179ef3674dc2777e2447a3261a272fad1e695ae3df117a6d8607f](https://genlayer-explorer.vercel.app/tx/0x1a73ff36145179ef3674dc2777e2447a3261a272fad1e695ae3df117a6d8607f) | Success |
| resolve | [0x602ec1dce8165f53ab1f1f8b02d72ba2697ecbd8ff54f7002203bf86bfd5300d](https://genlayer-explorer.vercel.app/tx/0x602ec1dce8165f53ab1f1f8b02d72ba2697ecbd8ff54f7002203bf86bfd5300d) | Success |

The two `submit_photo` calls sent the public PNG fixtures above as raw bytes. Read `get_evidence("D1")`, decode each `image` hex string into bytes, and compare SHA-256 with the fixture table. Both hashes matched exactly. The buyer submitted 8,911 bytes and the seller 8,991 bytes. The browser displayed both images. A separate browser conversion of the buyer PNG produced a 7,083-byte JPEG. The recorded transactions used the SDK directly.

The seller response window closed on December 14, 2026 at 05:57:47 UTC. The contract recorded the verdict 172 seconds later. The receipt was `finalized` and `accepted`, and the SDK returned `isSuccessful(receipt) = true`. The last round recorded three AGREE and two IDLE votes.

Read `get_deal("D1")` on the photo contract to verify the result recorded on December 14, 2026.

| Field | Value at verification |
| --- | --- |
| `assessment_images` | `Image 1 = buyer evidence 1, Image 2 = seller evidence 2` |
| `status` | `resolved` |
| `liable` and `reason_codes` | `seller` and `not_as_described` |
| `refund_bps` | `10000` (100% refund awarded to the buyer) |
| `resolved_at` | `1797228039` (December 14, 2026 at 06:00:39 UTC) |
| `appeal_deadline` | `1797487239` (December 17, 2026 at 06:00:39 UTC) |

The attachment labels confirm that the contract supplied both images and did not record a text fallback. They cannot show how the model interpreted each image. No appeal or settlement was submitted. Both payout fields remained zero.
