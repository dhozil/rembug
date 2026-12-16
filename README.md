# Rembug

<p align="center">
  <img src="frontend/public/favicon.svg" alt="Rembug logo" width="76" />
</p>

<p align="center">
  <strong>Fairer community trades, backed by escrow and evidence.</strong><br />
  A GenLayer prototype for resolving disputes between independent buyers and sellers.
</p>

<p align="center">
  <a href="https://explorer-studio.genlayer.com/address/0x59F76546569a9E8F8e9390222837c329c3210716">Studionet contract</a>
  · Chain ID 61999 · Prototype
</p>

Rembug gives informal trades — from social shops to community markets — a shared place to record the deal, hold funds in escrow, review evidence, and settle the result. If a buyer and seller disagree, a GenLayer assessor can return a structured verdict that the contract applies to the escrow.

> **Prototype notice:** Rembug is not a legal institution or an insurer. It runs on Studionet, where GEN is not a valuable asset. A verdict follows the process agreed to by the parties.

## At a glance

| | |
| --- | --- |
| **Designed for** | Community buyers, independent sellers, and marketplace admins |
| **Network** | GenLayer Studionet · Chain ID 61999 |
| **Frontend** | Vue 3 · Vite · Vue Router · genlayer-js |
| **Default contract** | [0x59F76546569a9E8F8e9390222837c329c3210716](https://explorer-studio.genlayer.com/address/0x59F76546569a9E8F8e9390222837c329c3210716) |
| **Photo contract** | [0x1cdE453e240f2b2855935968B55D8D7ad785FdC7](https://explorer-studio.genlayer.com/address/0x1cdE453e240f2b2855935968B55D8D7ad785FdC7) · [View photos on D1](https://rembug-trade.vercel.app/?book=photos#/deals/D1) |
| **Hosting** | Static frontend · Vercel-ready |

**Claim-window policy:** The default and photo deal books use 14 days from the recorded shipment. The separate 300-second deployments are exclusively for testing; they are not selectable in the public app. The frontend follows the selected contract's duration, including the verified fixed duration of the legacy deployment. The steward's five-minute example tests frontend/contract consistency; it does not require shortening the public app's claim window. A release transaction is required after expiry while the deal remains shipped and undisputed.

## How it works

~~~mermaid
flowchart TD
    A[Agree on the trade] --> B[Buyer funds escrow]
    B --> C[Seller ships]
    C --> D{Buyer confirms receipt?}
    D -->|Yes| E[Seller receives payout credit]
    D -->|No: claim opened| F[Both parties submit evidence]
    F --> G[GenLayer assessor returns a verdict]
    G --> H[Appeal window]
    H --> I[Contract records the final split]
    E --> J[Each party withdraws their credit]
    I --> J
~~~

1. **Agree on the terms.** The seller records a title, description, listing URL, price, and shipping deadline.
2. **Fund the deal.** The buyer deposits the exact price into the contract.
3. **Complete the trade.** The seller marks the item shipped. The buyer confirms receipt to release the seller's payout credit. If the buyer stays silent, the seller can trigger the guarded release after the 14-day claim window.
4. **Open a claim if needed.** The buyer explains the issue and both parties can submit public evidence links. After the seller's reply window, anyone can trigger an assessment.
5. **Appeal and settle.** Either party can appeal within the appeal window. The contract records credits for the buyer, seller, and treasury; each party withdraws their own credit.

### Contract rules

- The shipping deadline is calculated from the time escrow is funded. A buyer can claim non-delivery after that deadline, or claim a shipped item's issue within 14 days of the shipment record.
- If a buyer stays silent after shipment, the seller can release the undisputed payout after the 14-day claim window. The contract checks the deal is still shipped and rejects early or disputed releases.
- The seller has one hour to respond before anyone can trigger the verdict.
- The verdict identifies the liable party (`seller`, `buyer`, or `shared`) and sets a refund between 0% and 100% in 5% increments.
- An appeal requires a 5% bond and must be opened within three days. If the verdict changes, the bond is returned; otherwise, it goes to the other party.
- Each deal accepts up to six evidence entries, with at most three per party.
- The default fee is 1% of the seller's payout, capped at 5%. Refunds are not charged a fee.
- Payouts use pull-based credits, so a failed wallet transfer does not block settlement.

The seller creates each docket. The buyer is set only when that wallet funds it. Deal creation uses a unique seller-scoped client reference to recover that transaction's own docket ID; the app never assumes the newest global deal belongs to its transaction.

Reputation is attached to wallet addresses and calculated as `500 + 8 × completed + 5 × claims won − 25 × claims lost − 10 × appeals lost`, clamped to 0–1000.

### Photo evidence

Choose **Open photo deals** before creating a trade. Both books use a 14-day claim window. Each has its own deal IDs, balances and history. Unversioned links open the original contract by default. Share the complete link including `?book=photos`.

1. Once a claim opens, select a JPEG, PNG or WebP under **Evidence**. Check the compressed JPEG preview before signing. Photos are public and permanent.
2. The wallet sends up to 24 KiB of JPEG bytes to `submit_photo`. The contract also accepts PNG bytes. Links and uploads share three entries per party.
3. The assessor gets one image per party, buyer first. The first uploaded photo takes priority. Otherwise the contract tries direct public PNG or JPEG links under 2 MB in order. All notes stay in the prompt. The verdict records attachment labels or a text-only review in `assessment_images`.

See [GenLayer image processing](https://docs.genlayer.com/developers/intelligent-contracts/features/image-processing) and [on-chain verification](information_needed.md#direct-photo-proof).

### Why GenLayer

Deciding whether goods match a written description calls for language understanding and evidence review. Rembug uses GenLayer's non-deterministic execution to produce a structured decision. Validators compare decision fields, and the contract applies the accepted verdict to the escrow.

## Getting started

### Requirements

- Node.js 20.19+ or 22.12+
- Python 3.12 for contract tests
- GenLayer CLI and `genvm-lint` for contract development
- A Studionet test wallet only for deployment or live demo transactions

### Run the frontend

~~~sh
cd frontend
npm ci
npm run dev
~~~

Create a production build with `npm run build`; use `npm run preview` to serve it locally. The app uses the default Studionet contract address above. To override it, create `frontend/.env.local`:

~~~dotenv
VITE_REMBUG_ADDRESS=0xYourContractAddress
~~~

The contract address is public configuration, not a secret. Do not put wallet keys in Vite variables.

### Run contract checks

Create a local `.env` from the safe template and set your own development key. `.env` is excluded from Git.

~~~powershell
Copy-Item .env.example .env
python -m pip install -r requirements.txt
genvm-lint check contracts/rembug.py
python -m pytest tests/test_rembug.py -q
~~~

To deploy the contract to Studionet after configuring the GenLayer CLI and wallet:

~~~powershell
cmd /c deploy.cmd
~~~

The deployment command contains the current Studionet fee configuration. Review it before using a different network.

### Five-minute claim-window test

The constructor accepts a claim window from 300 seconds to 14 days. `deploy.cmd` uses `100 1209600` (1% fee, 14 days). For a separate test deployment, run:

~~~powershell
cmd /c deploy-5m-test.cmd
~~~

This uses `100 300` (1% fee, five minutes). The deployed test contract is [0x9f02d34f45F658834C716bDC1e0B114583B55be0](https://explorer-studio.genlayer.com/address/0x9f02d34f45F658834C716bDC1e0B114583B55be0). The frontend continues to use the 14-day deployment above.

The five minutes start when the seller marks a funded deal shipped. After `shipped_at + 300`, anyone can send `release_after_claim_window(deal_id)` for a still-undisputed shipment. Release at or before that deadline is rejected; a buyer claim is accepted through the deadline. Release records the seller's payout credit and fee; withdrawal is a separate transaction. Network finalization adds time to the five-minute window.

### Run the demo wallet flow

These scripts send transactions to Studionet. Use test wallets only. Set `REMBUG_WALLET_DIR` to a local folder containing a `.env` with `GENLAYER_DEV_KEY`; the full-flow test also needs `recipient.json` with a `privateKey`.

~~~powershell
cd frontend
$env:REMBUG_WALLET_DIR='C:/path/to/test-wallet'
node scripts/seed-demo.mjs
node scripts/e2e-happy-path.mjs
~~~

The end-to-end test creates or resumes **“Handwoven Indigo Tote Bag — Finalization Test”** and waits for finalized receipts. Never commit wallet files or use a funded production wallet with these scripts.

For steward-focused live verification, use `node scripts/e2e-steward-proof.mjs` from `frontend`. It uses the separate five-minute deployment, two test wallets from the GenLayer CLI keychain, public synthetic image fixtures, and a resumable checkpoint outside the repository. Run `node scripts/e2e-steward-proof.mjs --photos` for the separate 14-day photo contract. Each mode uses its own checkpoint. At `WAIT_REQUIRED`, rerun the same command after the UTC deadline to call `resolve`. A fresh run creates and funds a new Studionet deal.

## Tests

Run the direct-mode contract tests:

~~~sh
python -m pytest tests/test_rembug.py -q
~~~

The integration tests read the deployed Studionet contract and require network access:

~~~sh
python -m pytest tests/integration/test_studionet.py -q
~~~

Build the deployable frontend:

~~~sh
cd frontend
npm ci
npm run build
~~~

Direct-mode tests mock nondeterministic assessment and web reads, so they do not prove real validator consensus. Integration and wallet-flow tests cover separate parts of the deployed path.

Steward requirements, corresponding source locations, test evidence, and the on-chain verification record are in [information_needed.md](information_needed.md).

## Deploy the frontend to Vercel

1. Import the GitHub repository `dhozil/rembug` in Vercel.
2. Set **Root Directory** to `frontend`.
3. Select the **Vite** framework preset.
4. Set **Install Command** to `npm ci`, **Build Command** to `npm run build`, and **Output Directory** to `dist`.
5. Deploy. Hash-based routes and the relative asset base mean no rewrite rule is needed.

No environment variable is needed for the default contract. To use another deployment, set `VITE_REMBUG_ADDRESS` in Vercel's project settings. Do not add private keys or deployment credentials to Vercel; wallet signatures are requested in the visitor's browser.

## Recorded Studionet demo

The frontend reads the selected contract's `get_stats().claim_window_seconds` for release eligibility, the countdown, and displayed claim duration. A five-minute deployment exposes the seller release action strictly after five minutes; the production deployments retain their configured 14-day windows. Run `npm run test:claim-window` in `frontend` for eight frontend regression tests, including the steward's five-minute case, deadline boundaries, disputed deals, and configuration read failures. See the [December 16 correction and verification](information_needed.md#december-16-2026--frontend-claim-window-rejection-corrected).

If the explorer is unavailable, use the Studionet client in `frontend` to read a deal directly. For example, after installing dependencies, run this from `frontend` to check the photo verdict without connecting a wallet.

~~~sh
node --input-type=module -e "import {createClient} from 'genlayer-js'; import {studionet} from 'genlayer-js/chains'; console.log(await createClient({chain:studionet}).readContract({address:'0x1cdE453e240f2b2855935968B55D8D7ad785FdC7',functionName:'get_deal',args:['D1']}))"
~~~

On the 14-day photo contract, [D1](https://rembug-trade.vercel.app/?book=photos#/deals/D1) recorded `assessment_images` as `Image 1 = buyer evidence 1, Image 2 = seller evidence 2`. The [resolution transaction](https://explorer-studio.genlayer.com/tx/0x602ec1dce8165f53ab1f1f8b02d72ba2697ecbd8ff54f7002203bf86bfd5300d) finalized with three AGREE and two IDLE votes in the last round. The seller was liable for `not_as_described` and the verdict awarded the buyer a 100% refund. The contract recorded the verdict on December 14, 2026 at 06:00:39 UTC and set the appeal deadline to December 17, 2026 at 06:00:39 UTC. The escrow remained unsettled at verification.

The steward-corrected main contract is deployed at [0x59F76546569a9E8F8e9390222837c329c3210716](https://explorer-studio.genlayer.com/address/0x59F76546569a9E8F8e9390222837c329c3210716). Deal **D1**, “Handwoven Indigo Tote Bag — Finalization Test,” finalized on Studionet for 0.01 GEN: seller credit 0.0099 GEN, fee 0.0001 GEN. Deal **D2**, “Silent Buyer Guard — Finalization Test,” also finalized; its early-release simulation was rejected while the 14-day claim window was open.

On the five-minute contract, [D2 resolution](https://explorer-studio.genlayer.com/tx/0x88b9273cced53970ff717ba0b3afaaa8840053ab463c1266d6aff54a1f76d591) finalized with shared liability and a 50% refund verdict. Settlement requires a separate transaction.

On December 14, 2026, the separate [five-minute deployment](https://explorer-studio.genlayer.com/address/0x9f02d34f45F658834C716bDC1e0B114583B55be0) completed **“Silent Buyer Escrow Release - Five Minute On-chain Test”** with no buyer confirmation. An actual early release transaction failed as expected; the [release after expiry](https://explorer-studio.genlayer.com/tx/0xfdfc666a4c2c52ed7d09228a9d11d5f78c71ea055e2dad5473eddf069ef05c65) finalized successfully, recording 0.00099 GEN seller credit and 0.00001 GEN fee from 0.001 GEN escrow. Deployment, exact timings, source hash, transaction links, and remaining verification limits are recorded in [information_needed.md](information_needed.md).

## Project structure

~~~text
contracts/rembug.py                  Escrow and dispute-resolution contract
tests/test_rembug.py                 Direct-mode business-logic tests
tests/integration/test_studionet.py  Deployed-contract smoke tests
frontend/src/views/                  Landing, deals, reputation, and guide pages
frontend/src/services/genlayer.js    Contract reads, writes, and receipt handling
frontend/src/styles/                 Shared design tokens and page styles
frontend/scripts/                    Studionet demo and end-to-end wallet flows
frontend/scripts/e2e-steward-proof.mjs Live guard, evidence, and adjudication proof flow
deploy.cmd                           Studionet deployment command
deploy-5m-test.cmd                   Separate five-minute test deployment
gltest.config.yaml                   Local contract-test configuration
information_needed.md                Steward request, implementation, and proof log
~~~

## Limits and safety

- **Studionet prototype:** this is not real-money escrow, and GEN here is not a valuable asset.
- **Model-assisted decisions:** an assessor can be wrong; the appeal process does not make it a human court.
- **Public evidence:** the assessor must be able to read evidence URLs without signing in.
- **Wallet-based identity:** there is no KYC; reputation belongs to an address, not a verified person.
- **No production guarantee:** use test wallets and review the contract before relying on it.

## License

MIT. See [LICENSE](LICENSE).
