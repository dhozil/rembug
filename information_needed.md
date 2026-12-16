# Steward request and verification record

## Request

The steward asked Rembug to prevent a silent buyer from leaving shipped escrow locked forever; remove or correct buyer-created deals; identify the exact deal created by a transaction instead of reading the newest global deal; base the shipping deadline on funding and give the adjudicator the deadline, shipment time, and assessment time; and reserve assessment image capacity for both parties. The steward also requested links to the corrected contract and application source.

Original request:

> Please add and connect a guarded release of shipped, undisputed escrow after the claim window so a silent buyer cannot lock the funds, and either correct buyer-created deals to identify the actual seller or remove that unsupported flow. Recover the newly created deal's own ID instead of using global get_recent(1), and make the shipping deadline match the funding-relative promise while passing the deadline, shipment time and assessment time into adjudication. Also prevent one party's images from consuming the entire assessment budget and excluding the other's eligible evidence; link the corrected contract and application source covering these cases.

## December 16, 2026 — frontend claim-window rejection corrected

The steward found a real frontend defect: the seller release button used a fixed 14-day deadline even when the selected contract's claim window was 300 seconds. Earlier chain proofs established contract execution, but did not prove the frontend exposed that action at the same deadline.

The deal page now reads `get_stats().claim_window_seconds` from the selected contract and computes `shipped_at + claim_window_seconds`. Release is shown only to the seller of a shipped, undisputed deal when the mounted page's clock is strictly past that deadline. Equality remains in the buyer's claim window, matching the contract. Missing configuration or an RPC error displays an explicit retry action; no general 14-day fallback is used. The original immutable deployment 0x59F76546569a9E8F8e9390222837c329c3210716 has no duration field in get_stats; its deployed source was read on December 16 and verified to use CLAIM_WINDOW_SECONDS = 14 * 24 * 3600 in both claim and release guards. Only that known address uses a version-specific 14-day value when the field is absent; an explicitly configured duration always takes priority. The sidebar, rules, hero and deal copy use the same configured duration. Contract addresses and deployed code were not changed.

Run `npm run test:claim-window` in `frontend`. Eight regression tests render the actual deal template with mocked contract reads and cover release after 300 seconds but before day 14; before/equal deadline; 14-day configuration; disputed/completed states; buyer/observer roles; missing/failed configuration and recovery; and invalid configuration or missing shipment. These are frontend tests, not additional on-chain proofs.

An additional mounted-browser check used mocked RPC responses with writes disabled. At shipment age 295 seconds the five-minute seller button was absent; after the real page timer crossed expiry it appeared without refresh. A 14-day configuration remained locked at 301 seconds, a claimed deal had no release action, and missing configuration displayed “Unavailable” and “Retry claim window”. All eight regression tests and the production build passed.

Source: [claim-window calculation](frontend/src/services/claim-window.js), [contract configuration](frontend/src/services/contract-settings.js), [deal page](frontend/src/views/app/DealDetailView.vue), [regression suite](frontend/scripts/claim-window.test.mjs).

## Which contract to inspect

All four deployments are on GenLayer Studionet (chain ID `61999`). Deal numbers are local to each contract. Choose the address before looking up a deal.

| Deployment and explorer | Claim window | Tests and evidence |
| --- | --- | --- |
| [Original app · 0x59F76546569a9E8F8e9390222837c329c3210716](https://explorer-studio.genlayer.com/address/0x59F76546569a9E8F8e9390222837c329c3210716) | 14 days | [D1 buyer confirmation and payout](#finalized-happy-path--d1), D2 simulated early rejection followed by confirmation |
| [Earlier test · 0x9f02d34f45F658834C716bDC1e0B114583B55be0](https://explorer-studio.genlayer.com/address/0x9f02d34f45F658834C716bDC1e0B114583B55be0) | 5 minutes | D1 silent buyer, [D2 disputed escrow and URL evidence](#live-dispute-proof--d2), D3–D4 reference isolation |
| [Photo app · 0x1cdE453e240f2b2855935968B55D8D7ad785FdC7](https://explorer-studio.genlayer.com/address/0x1cdE453e240f2b2855935968B55D8D7ad785FdC7) | 14 days | [D1 direct photo adjudication](#direct-photo-proof), one PNG from each party |
| [Isolated photo test · 0x72668A384CB9441231E1C36473a4D06c9B1F17c0](https://explorer-studio.genlayer.com/address/0x72668A384CB9441231E1C36473a4D06c9B1F17c0) | 5 minutes | [D1 three buyer photos before the seller, D2 silent buyer, D3 independent seller](#isolated-photo-contract-tests) |

The [app address selection](frontend/src/services/genlayer.js) is unchanged. Neither five-minute deployment was added to the app.

**Confirmed policy — December 16, 2026:** Keep both public app deal books at 14 days from shipment. Keep the existing 300-second deployments isolated for expiry and regression testing. The steward's rejection concerns the frontend using a different deadline from the selected contract; it is not a request to replace the public app's 14-day window with five minutes. The release action must follow the selected deployment's actual duration. No redeployment or new transactions are needed for this policy.

## Implemented fixes

1. **Guarded release for shipped, undisputed escrow.** `release_after_claim_window(deal_id)` is permissionless, but only accepts a deal still in `shipped` state with a recorded shipment and a claim window that has elapsed. It uses the same seller payout, fee accounting, reputation, and settlement path as buyer confirmation. A claim changes status and makes this release unavailable. The deal page shows the seller a release action only after the window closes; the contract repeats every guard on-chain. The current source accepts a constructor claim window from 300 to 1,209,600 seconds. The main application remains on its 14-day deployment; a separate 300-second deployment exercises the real expiry path without advancing time. Release requires a transaction and records withdrawable credits.

2. **Seller-only deal creation.** The buyer-side create form and its unsupported copy were removed. The contract records the transaction sender as seller and leaves buyer unset until another wallet funds the deal. Only that seller can mark it shipped, and the seller cannot fund their own deal.

3. **Exact deal ID recovery.** Each create request supplies a unique client reference. The contract stores a seller-scoped reference-to-deal-ID mapping and exposes `get_deal_id_by_reference`. The app waits for the finalized create transaction, then reads that mapping. A failed read can be retried with the same reference without creating a second deal. The happy-path script uses the same lookup.

4. **Funding-relative shipping promise and assessment times.** The contract stores `ship_within_days`; funding records `funded_at` and sets `ship_by = funded_at + ship_within_days × 86,400`. Initial and appeal adjudication receive `ship_by`, `shipped_at`, and one captured `assessment_at`; the prompt includes all three. The verdict timestamp and appeal deadline use that same assessment time.

5. **Balanced image evidence.** The assessor's two-image budget selects at most one eligible image from the buyer and one from the seller, while retaining both parties' written evidence in the prompt. An image from one side cannot take both image slots.

## Source links

The corrected contract, application, tests, and this verification record are published together in the repository at these source locations. The separate five-minute deployment's source was also compared directly with the local contract, as recorded below.

- [Photo conversion](frontend/src/services/photo.js) and [resumable verification](frontend/scripts/e2e-steward-proof.mjs)
- [Earlier five-minute contract source](https://github.com/dhozil/rembug/blob/237b0351f2b914399b22149e612640db7a9d23c3/contracts/rembug.py)
- [Source shared by the 14-day and five-minute photo deployments](https://github.com/dhozil/rembug/blob/8736cb5a7c50aa665bfb4601c6cb2e28e19f5145/contracts/rembug.py)
- [Corrected GenLayer contract](https://github.com/dhozil/rembug/blob/main/contracts/rembug.py)
- [Seller-only create form and reference-based ID recovery](https://github.com/dhozil/rembug/blob/main/frontend/src/views/app/NewDealView.vue)
- [Seller's guarded release action](https://github.com/dhozil/rembug/blob/main/frontend/src/views/app/DealDetailView.vue)
- [Contract regression tests](https://github.com/dhozil/rembug/blob/main/tests/test_rembug.py)
- [Studionet wallet-flow test](https://github.com/dhozil/rembug/blob/main/frontend/scripts/e2e-happy-path.mjs)

## On-chain deployment and evidence

The corrected contract is deployed on **GenLayer Studionet**, chain ID `61999`.

- Contract: [0x59F76546569a9E8F8e9390222837c329c3210716](https://explorer-studio.genlayer.com/address/0x59F76546569a9E8F8e9390222837c329c3210716)
- Deployment transaction: [0x0446f9ab5207afeee1ce7181167e418a5a8911dc2211ad08c9a288f4de440a7b](https://explorer-studio.genlayer.com/tx/0x0446f9ab5207afeee1ce7181167e418a5a8911dc2211ad08c9a288f4de440a7b)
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
| Test contract | [0x9f02d34f45F658834C716bDC1e0B114583B55be0](https://explorer-studio.genlayer.com/address/0x9f02d34f45F658834C716bDC1e0B114583B55be0) |
| Deployment | [0xdaed1858dea89a344ac884f45f66a896bf102d3003f24ae9a6f3887f1d6c988b](https://explorer-studio.genlayer.com/tx/0xdaed1858dea89a344ac884f45f66a896bf102d3003f24ae9a6f3887f1d6c988b) |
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
| Create | [0x8001cf64e5db151a5935f5cc8c812e9ddb7a6214bd5880bebfee3f28021df14b](https://explorer-studio.genlayer.com/tx/0x8001cf64e5db151a5935f5cc8c812e9ddb7a6214bd5880bebfee3f28021df14b) | Success |
| Fund | [0x24d9ff6f0937abe4cfe21b472a048fb49c597814f8faecd1ca779084a54f6a04](https://explorer-studio.genlayer.com/tx/0x24d9ff6f0937abe4cfe21b472a048fb49c597814f8faecd1ca779084a54f6a04) | Success |
| Mark shipped | [0x947cbdf97f6ddcfa83265bf95e55f058a51c087c158e1aa61a46b3bb694509e4](https://explorer-studio.genlayer.com/tx/0x947cbdf97f6ddcfa83265bf95e55f058a51c087c158e1aa61a46b3bb694509e4) | Success |
| Release before deadline | [0x8ba6cfaa33a852445139b56848e2d8343e4db8b981e881a73c0a4c3038ce8345](https://explorer-studio.genlayer.com/tx/0x8ba6cfaa33a852445139b56848e2d8343e4db8b981e881a73c0a4c3038ce8345) | Failed as expected: `[EXPECTED] buyer claim window is still open` |
| Release after deadline | [0xfdfc666a4c2c52ed7d09228a9d11d5f78c71ea055e2dad5473eddf069ef05c65](https://explorer-studio.genlayer.com/tx/0xfdfc666a4c2c52ed7d09228a9d11d5f78c71ea055e2dad5473eddf069ef05c65) | Success; deal completed without buyer confirmation |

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

| Steward case | Evidence now available | Scope and limits |
| --- | --- | --- |
| Silent buyer cannot lock shipped, undisputed escrow | [Isolated D2](#check-the-deals) rejected early and repeated release and credited the exact payout after expiry. D1 stayed locked in dispute after expiry. | Both expiry tests used 300 real seconds. The 14-day wait was not exercised. |
| Correct seller / unsupported buyer-created flow removed | The app only offers seller creation. Isolated D1 rejected seller self-funding and buyer shipping. Funding assigned the actual buyer. | The wallet tests exercised the contract directly. The form is linked above. |
| Recover the newly created deal's own ID | [Isolated D1 and D3](#check-the-deals) return different IDs for the same reference under different sellers. The original seller's duplicate failed. | Interleaved creates tested without a load test. |
| Funding-relative deadline and all assessment times | Both funded orders show the exact two-day offset. The source passes `ship_by`, `shipped_at` and `assessment_at` into adjudication. | Public reads expose the stored timestamps. This RPC does not expose the raw prompt. |
| Both parties retain image capacity | [Photo D1](#direct-photo-proof) attached entries 1 and 2. [Isolated D1](#d1-image-selection) attached entries 1 and 4 after three buyer uploads. | The labels identify attachments. They do not show how the model weighed each image. |

Final frontend review additionally corrected the mounted page's clock so release eligibility updates as the deadline passes. Create recovery captures the creating seller and submitted transaction hash, waits for that same transaction after a polling error, and retries its reference lookup. Finalized receipts are checked with SDK `isSuccessful`; failed or missing execution results are rejected. Recovery is held in component memory and does not persist across a page reload.

### Live dispute proof — D2

The same five-minute test deployment now contains a second, resolved deal for the remaining guard and evidence cases. It uses synthetic public image fixtures and is explicitly not a real purchase. Preparation was finalized on December 14, 2026 before the response deadline.

| Field | Value |
| --- | --- |
| Contract | [0x9f02d34f45F658834C716bDC1e0B114583B55be0](https://explorer-studio.genlayer.com/address/0x9f02d34f45F658834C716bDC1e0B114583B55be0) |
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
| Create D2 | [0x7115b752cfd81b66e2775af4d80d70f34d422ea3103203fb75fc0917725f20cb](https://explorer-studio.genlayer.com/tx/0x7115b752cfd81b66e2775af4d80d70f34d422ea3103203fb75fc0917725f20cb) | Success |
| Seller funds own deal | [0xbdd08b8dc8136a952259ef29ec6a746e56fb5c4d000a1d13b3fbf0b454a1a4e0](https://explorer-studio.genlayer.com/tx/0xbdd08b8dc8136a952259ef29ec6a746e56fb5c4d000a1d13b3fbf0b454a1a4e0) | Rejected: `seller cannot fund own deal` |
| Fund D2 | [0xb51d56fc27a17a86eeeea91ba54bd35877e2bdb759c5a4f184602114c633bc70](https://explorer-studio.genlayer.com/tx/0xb51d56fc27a17a86eeeea91ba54bd35877e2bdb759c5a4f184602114c633bc70) | Success |
| Buyer marks shipped | [0x1393e2663ea0ecc005191047dd8b6eb4ca5ea2dafc8c1300cb3ffb48a105cc2b](https://explorer-studio.genlayer.com/tx/0x1393e2663ea0ecc005191047dd8b6eb4ca5ea2dafc8c1300cb3ffb48a105cc2b) | Rejected: `only seller can mark shipped` |
| Mark shipped | [0x373989eb1ded2c0754561192a91e46cdf1d9054454ace761f521cec9366df7c3](https://explorer-studio.genlayer.com/tx/0x373989eb1ded2c0754561192a91e46cdf1d9054454ace761f521cec9366df7c3) | Success |
| Open claim with buyer image | [0xffd648d8a03d9d3a63678acfce7de1d0f84f944033796febf074dc91cbe544c1](https://explorer-studio.genlayer.com/tx/0xffd648d8a03d9d3a63678acfce7de1d0f84f944033796febf074dc91cbe544c1) | Success |
| Buyer image 2 | [0x2a1c685b95d01377759761bd3ffb95f1aca5caf002b9842269adee494b3511c6](https://explorer-studio.genlayer.com/tx/0x2a1c685b95d01377759761bd3ffb95f1aca5caf002b9842269adee494b3511c6) | Success |
| Buyer image 3 | [0x95d9f873540bbd80df5b8997d3c6b9995806a6839ef9df6f091d13b107d0953e](https://explorer-studio.genlayer.com/tx/0x95d9f873540bbd80df5b8997d3c6b9995806a6839ef9df6f091d13b107d0953e) | Success |
| Buyer image 4 | [0xcffd9adce36477b8844aa79186788a61aa825740293dd7c519b12e94fd7afe4d](https://explorer-studio.genlayer.com/tx/0xcffd9adce36477b8844aa79186788a61aa825740293dd7c519b12e94fd7afe4d) | Rejected: `this party has submitted enough evidence` |
| Seller image | [0x27c6eb53c1f754f1e60208fc166a556b3b6870e06c35c0d06aeb79cbfb63b363](https://explorer-studio.genlayer.com/tx/0x27c6eb53c1f754f1e60208fc166a556b3b6870e06c35c0d06aeb79cbfb63b363) | Success |
| Release while disputed | [0xbe2a49c02b932e662117e3a1a33c66b051a66bf959f468612b9a6265f75cfe19](https://explorer-studio.genlayer.com/tx/0xbe2a49c02b932e662117e3a1a33c66b051a66bf959f468612b9a6265f75cfe19) | Rejected: `release requires shipped, undisputed escrow` |
| Resolve before seller response deadline | [0x3f5a3487b6e7cf083387ce8c40b9d037c7594b0c88f33d559416eba8a6aa87c0](https://explorer-studio.genlayer.com/tx/0x3f5a3487b6e7cf083387ce8c40b9d037c7594b0c88f33d559416eba8a6aa87c0) | Rejected: `seller response window still open` |

An intervening seller create became `D3`; a different wallet reused the same client reference and became `D4`. The seller-scoped lookup still returned `D2`, the other wallet's lookup returned `D4`, and `get_recent(1)` returned `D4`. Reusing the original seller/reference was rejected by [0x0571a5c1c4afa75b7f1c08eaccbe4d4eeb104bb96fb6208d08dc47783421583d](https://explorer-studio.genlayer.com/tx/0x0571a5c1c4afa75b7f1c08eaccbe4d4eeb104bb96fb6208d08dc47783421583d) with `client reference already used`.

[Resolve D2](https://explorer-studio.genlayer.com/tx/0x88b9273cced53970ff717ba0b3afaaa8840053ab463c1266d6aff54a1f76d591) finalized successfully. The last round recorded three AGREE, one DISAGREE and one IDLE. The contract recorded shipment at `1797220215` and assessed the dispute at `1797223894` (04:51:34 UTC), 32 seconds after the response deadline. The result was `resolved` with shared liability, a 5,000 bps refund and reasons `insufficient_evidence,not_as_described`. The appeal deadline was set to `1797483094` (December 17, 2026 at 04:51:34 UTC). Settlement requires a separate call.

The older contract did not record which remote downloads reached the model. The hosted RPC does not expose `gen_dbg_traceTransaction`.

### Direct photo proof

[Photo contract 0x1cdE453e240f2b2855935968B55D8D7ad785FdC7](https://explorer-studio.genlayer.com/address/0x1cdE453e240f2b2855935968B55D8D7ad785FdC7) uses `100 1209600` (1% fee and 14 days). Its deployed code matches `contracts/rembug.py`, SHA-256 `424d11948dd4a4b5c71a89737c9fa2cf72a297d20a38c6890c0ef23978d3a83c`. [Open the photo docket](https://rembug-trade.vercel.app/?book=photos#/deals/D1) to inspect the synthetic trade **Direct Photo Evidence - Printed Card Dispute**.

| Method | Finalized transaction | Execution |
| --- | --- | --- |
| Deploy | [0x3704c09d543eb1821587cf0de823450049c0ea0d7cfa0730dfbe99d97b710e93](https://explorer-studio.genlayer.com/tx/0x3704c09d543eb1821587cf0de823450049c0ea0d7cfa0730dfbe99d97b710e93) | Success |
| create | [0x4fc3e3e5bb5082785f600e93a177de7ec6dec9cdba107803c63cc24e4910ec70](https://explorer-studio.genlayer.com/tx/0x4fc3e3e5bb5082785f600e93a177de7ec6dec9cdba107803c63cc24e4910ec70) | Success |
| self_funding_rejected | [0xbdad513e15d56167b51a4fc2f4edce7e6069bb5c54c6c549592e51d12c2d618e](https://explorer-studio.genlayer.com/tx/0xbdad513e15d56167b51a4fc2f4edce7e6069bb5c54c6c549592e51d12c2d618e) | [EXPECTED] seller cannot fund own deal |
| fund | [0x3fac58ae5ed5ed9768435d1a7b47c8c7858fb2ee53c4ce56da6af19fadfaeeaf](https://explorer-studio.genlayer.com/tx/0x3fac58ae5ed5ed9768435d1a7b47c8c7858fb2ee53c4ce56da6af19fadfaeeaf) | Success |
| buyer_shipping_rejected | [0xc3a5d71503f69f5ca78c3c5948476ebca743dd2997088000b53cb978bf113a88](https://explorer-studio.genlayer.com/tx/0xc3a5d71503f69f5ca78c3c5948476ebca743dd2997088000b53cb978bf113a88) | [EXPECTED] only seller can mark shipped |
| ship | [0x6b0f148d71132f7019d056885067c4b34ea8ebc8ac8c135ddd976722289479f7](https://explorer-studio.genlayer.com/tx/0x6b0f148d71132f7019d056885067c4b34ea8ebc8ac8c135ddd976722289479f7) | Success |
| claim | [0x397e0e4709f5a0d42343410ee1d09f95fc58bd27d1a34480e4038a35fad3238a](https://explorer-studio.genlayer.com/tx/0x397e0e4709f5a0d42343410ee1d09f95fc58bd27d1a34480e4038a35fad3238a) | Success |
| buyer_photo | [0x2c6bec5688faedd0ffb79eb6bb6b3ac9871911838eef14e9203f9377290144f3](https://explorer-studio.genlayer.com/tx/0x2c6bec5688faedd0ffb79eb6bb6b3ac9871911838eef14e9203f9377290144f3) | Success |
| seller_photo | [0x1a73ff36145179ef3674dc2777e2447a3261a272fad1e695ae3df117a6d8607f](https://explorer-studio.genlayer.com/tx/0x1a73ff36145179ef3674dc2777e2447a3261a272fad1e695ae3df117a6d8607f) | Success |
| resolve | [0x602ec1dce8165f53ab1f1f8b02d72ba2697ecbd8ff54f7002203bf86bfd5300d](https://explorer-studio.genlayer.com/tx/0x602ec1dce8165f53ab1f1f8b02d72ba2697ecbd8ff54f7002203bf86bfd5300d) | Success |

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

## Isolated photo contract tests

On December 14, 2026, [0x72668A384CB9441231E1C36473a4D06c9B1F17c0](https://explorer-studio.genlayer.com/address/0x72668A384CB9441231E1C36473a4D06c9B1F17c0) ran the same code as the 14-day photo deployment. The [deployment transaction](https://explorer-studio.genlayer.com/tx/0xf9cf124fc60e989276f4b4fecc3567a7cdd3b9ae6e155d691c3cbce05eec207d) finalized successfully. The source returned by `getContractCode` matched the local file (SHA-256 `424d11948dd4a4b5c71a89737c9fa2cf72a297d20a38c6890c0ef23978d3a83c`). Initial `get_stats` showed zero deals, a 100 bps fee and a 300-second claim window. The seller still had 3,600 seconds to respond to a claim.

### Check the deals

- Wallet A (`0x646454E139609564ae2bbDA7762bB4ADaA01B467`) created D1 and D2. Wallet B (`0x3958A649b41cd7C8561F4233cC0F5b0469Bc98E0`) funded both orders for 0.001 GEN each. Wallet B is also the treasury and the seller of D3.
- **D1 · Remaining Steward Guards - Separate Contract Test.** The draft had no buyer and `ship_by=0`. Funding set `ship_by=1797404003`, exactly two days after `funded_at=1797231203`. Shipment was recorded at `1797231286`. The buyer claimed at `1797231325`, 39 seconds after shipment. At 07:07:01 UTC, after the 06:59:46 UTC claim deadline, a release attempt failed and the deal remained `claimed`.
- **D2 · Silent Buyer - Five Minute Photo Contract Test.** Funding set `ship_by=1797404474` from `funded_at=1797231674`. Shipment at `1797231717` started the five minutes ending at `1797232017` (07:06:57 UTC). The 07:02:42 UTC release attempt failed. The seller's 07:07:40 UTC transaction succeeded without buyer confirmation. A repeat failed. Read `get_deal("D2")` to verify `completed`, `claimed_at=0` and zero buyer payout. After the repeat, `get_credit` showed A at 990,000,000,000,000 wei and B at 10,000,000,000,000 wei, both up from zero. Together these credits equal the full price. No withdrawal was sent. Transaction times use receipt creation times in UTC.
- **D3 · Independent Seller Reference Test.** Call `get_deal_id_by_reference` with `steward-image-proof-25c53915-98fb-4b74-97dc-c3bd7c9369de`. A returns D1 and B returns D3. A's D2 reference is `silent-steward-image-proof-25c53915-98fb-4b74-97dc-c3bd7c9369de`. At verification, `get_recent(1)` returned D3. The app recovers each ID from the seller and reference.

### D1 image selection

`get_evidence("D1")` returned three buyer submissions followed by one seller submission. The buyer deliberately repeated the same 8,911-byte Vue PNG to exhaust the buyer quota. The contract rejected a fourth upload from the buyer and accepted the seller's 8,991-byte Python PNG as entry 4. All four SHA-256 digests matched the [fixture table](#live-dispute-proof--d2). The seller response deadline was `1797234925` (07:55:25 UTC).

After the response window, `resolve("D1")` finalized with an accepted outcome and `isSuccessful(receipt) = true`. The last round recorded three AGREE and two IDLE votes. Read `get_deal("D1")` at the isolated address to verify these values.

| Field | Value at verification |
| --- | --- |
| `assessment_images` | `Image 1 = buyer evidence 1, Image 2 = seller evidence 4` |
| `status`, `liable`, `reason_codes` | `resolved`, `seller`, `not_as_described` |
| `refund_bps` | `10000` (100% refund awarded) |
| `resolved_at` | `1797234979` (December 14, 2026 at 07:56:19 UTC, 54 seconds after the response deadline) |
| `appeal_deadline` | `1797494179` (December 17, 2026 at 07:56:19 UTC) |

The seller retained the second assessment slot after the buyer used all three upload slots. Both payout fields remained zero. No appeal or settlement was submitted for D1.

### Finalized transactions on the isolated contract

The [test script](frontend/scripts/e2e-steward-proof.mjs) uses `--remaining` for this deployment. Each rejection below was a submitted transaction. The script checked both `isSuccessful(receipt)` and the expected error for each negative case.

| Operation | Studionet receipt | Execution |
| --- | --- | --- |
| D1 · Create as seller | [0x7af329f15b…583c80](https://explorer-studio.genlayer.com/tx/0x7af329f15bd347b9de3f68f5c47b2028c95e1d823baaeea54efdc9225f583c80) | Success |
| D1 · Seller funds own listing | [0x50cb733228…b541f3](https://explorer-studio.genlayer.com/tx/0x50cb73322807cd4bd8d55b067c1a96c942331cab059dca21747dc1bd2cb541f3) | Rejected · seller cannot fund own deal |
| D1 · Fund as buyer | [0xf35021b223…d26569](https://explorer-studio.genlayer.com/tx/0xf35021b223076f767a9dc26b0a44e42230b022010b1def1ca8cba97a4fd26569) | Success |
| D1 · Buyer marks shipped | [0x4bb985b2aa…db6e8a](https://explorer-studio.genlayer.com/tx/0x4bb985b2aa502322552f601a0b63302c87a6c297ff42ba47c8f60e2deadb6e8a) | Rejected · only seller can mark shipped |
| D1 · Seller marks shipped | [0x885f63655d…fc2747](https://explorer-studio.genlayer.com/tx/0x885f63655dd777de224cf27a230b262062f8f338454b6897a98e34f090fc2747) | Success |
| D1 · Buyer opens claim | [0x2123bbd301…7b6ce7](https://explorer-studio.genlayer.com/tx/0x2123bbd301fee215bdbb08d35bcdb649cb0524c820971953b664ec10417b6ce7) | Success |
| D1 · Resolve during response period | [0x0e13d36286…8e25a8](https://explorer-studio.genlayer.com/tx/0x0e13d3628658b976c2bfd18872665df516e48c5d04d6cbe5e7dea6665c8e25a8) | Rejected · seller response window still open |
| D1 · Buyer PNG 1 | [0xf2c4c2838a…8833ae](https://explorer-studio.genlayer.com/tx/0xf2c4c2838a9b736d01bd9d255c0eb81a302505432a7fe6022974384b8d8833ae) | Success |
| D1 · Buyer PNG 2 | [0x5a024af01b…e0c21f](https://explorer-studio.genlayer.com/tx/0x5a024af01b6d4f09199f3e69d993980574441ef70d5f39f379ee889044e0c21f) | Success |
| D1 · Buyer PNG 3 | [0x2a8e956b77…31d2ed](https://explorer-studio.genlayer.com/tx/0x2a8e956b771ce9f5b14be76a4c20ebee1f0345fcc1a98de5b4bdc960fd31d2ed) | Success |
| D1 · Fourth buyer PNG | [0x1745685ee8…c78cd5](https://explorer-studio.genlayer.com/tx/0x1745685ee817eb083d160c9e609c854df8dda207f50b8ba2c3e1d5162cc78cd5) | Rejected · this party has submitted enough evidence |
| D1 · Seller PNG at index 4 | [0xa26691eed1…1c4d06](https://explorer-studio.genlayer.com/tx/0xa26691eed1c8aa29ebd55b32ef1ab8bcd3b9e52d94378fc03a32c5d26c1c4d06) | Success |
| D2 · Create as seller | [0x5d4b40d0be…fe2782](https://explorer-studio.genlayer.com/tx/0x5d4b40d0be649a3445d203a47309c84d4945faffe929fce8c5eddfa548fe2782) | Success |
| D2 · Fund as buyer | [0xbe1a65a7ac…ed5fb0](https://explorer-studio.genlayer.com/tx/0xbe1a65a7acaf3bbdfffd0ea435e10ce50cf0a18b223b409a5ea5ffbfaced5fb0) | Success |
| D2 · Seller marks shipped | [0xb593ed5274…f7bae6](https://explorer-studio.genlayer.com/tx/0xb593ed52747894aa136cc1cc2fd2ecb3bd617dff21432971c8ed4fde2df7bae6) | Success |
| D2 · Release before expiry | [0x7c03b8024b…796a60](https://explorer-studio.genlayer.com/tx/0x7c03b8024ba5fe0f24b0b385758ef3dbd4d2ba75ce911c53d2e39e0436796a60) | Rejected · buyer claim window is still open |
| D1 · Reuse same seller and reference | [0x091bb115bb…d627dc](https://explorer-studio.genlayer.com/tx/0x091bb115bb63e4537e4c91af3256298467e2506d28360f83fd0d4470c5d627dc) | Rejected · client reference already used |
| D3 · Different seller, same reference | [0x6614dc9d13…93fed5](https://explorer-studio.genlayer.com/tx/0x6614dc9d13534668813f44b5469bd64274853ff2455c51b5e65354089f93fed5) | Success |
| D1 · Release after expiry during dispute | [0x5a05803d7b…177b34](https://explorer-studio.genlayer.com/tx/0x5a05803d7bd9303dee9244bafcc587ebc3815c4880a747a2a866a0a605177b34) | Rejected · release requires shipped, undisputed escrow |
| D2 · Release after expiry | [0xa5dd676a67…f74e81](https://explorer-studio.genlayer.com/tx/0xa5dd676a67664564b538a913dd528578a4659f2e0d60017a01b9410b1ff74e81) | Success |
| D2 · Repeat release | [0x0bd3e1f7cb…ffabf3](https://explorer-studio.genlayer.com/tx/0x0bd3e1f7cb7bf67acea4fbbacb3f0af895fb33d1187ab530d97949aaecffabf3) | Rejected · release requires shipped, undisputed escrow |
| D1 · Resolve after response deadline | [0x32f12cd28b…a4fd7d](https://explorer-studio.genlayer.com/tx/0x32f12cd28b32ac09d0d0b9a839998d91edc9cc7e25ac743c2ddd7f9904a4fd7d) | Success · buyer 1 and seller 4 attached |
