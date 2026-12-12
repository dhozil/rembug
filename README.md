# Rembug

<p align="center">
  <img src="frontend/public/favicon.svg" alt="Rembug logo" width="76" />
</p>

<p align="center">
  <strong>Fairer community trades, backed by escrow and evidence.</strong><br />
  A GenLayer prototype for resolving disputes between independent buyers and sellers.
</p>

<p align="center">
  <a href="https://genlayer-explorer.vercel.app/address/0x75813B9e20Bf04E11e7C64289A4C8E57Ab45Df23">Studionet contract</a>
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
| **Default contract** | [View on GenLayer Explorer](https://genlayer-explorer.vercel.app/address/0x75813B9e20Bf04E11e7C64289A4C8E57Ab45Df23) |
| **Hosting** | Static frontend · Vercel-ready |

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
3. **Complete the trade.** The seller marks the item shipped. The buyer confirms receipt to release the seller's payout credit.
4. **Open a claim if needed.** The buyer explains the issue and both parties can submit public evidence links. After the seller's reply window, anyone can trigger an assessment.
5. **Appeal and settle.** Either party can appeal within the appeal window. The contract records credits for the buyer, seller, and treasury; each party withdraws their own credit.

### Contract rules

- Claims are allowed up to 14 days after shipping, or after the ship-by date has passed.
- The seller has one hour to respond before anyone can trigger the verdict.
- The verdict identifies the liable party (`seller`, `buyer`, or `shared`) and sets a refund between 0% and 100% in 5% increments.
- An appeal requires a 5% bond and must be opened within three days. If the verdict changes, the bond is returned; otherwise, it goes to the other party.
- Each deal accepts up to six evidence links, with at most three per party.
- The default fee is 1% of the seller's payout, capped at 5%. Refunds are not charged a fee.
- Payouts use pull-based credits, so a failed wallet transfer does not block settlement.

Reputation is attached to wallet addresses and calculated as `500 + 8 × completed + 5 × claims won − 25 × claims lost − 10 × appeals lost`, clamped to 0–1000.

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

### Run the demo wallet flow

These scripts send transactions to Studionet. Use test wallets only. Set `REMBUG_WALLET_DIR` to a local folder containing a `.env` with `GENLAYER_DEV_KEY`; the full-flow test also needs `recipient.json` with a `privateKey`.

~~~powershell
cd frontend
$env:REMBUG_WALLET_DIR='C:/path/to/test-wallet'
node scripts/seed-demo.mjs
node scripts/e2e-happy-path.mjs
~~~

The end-to-end test creates or resumes **“Handwoven Indigo Tote Bag — Finalization Test”** and waits for finalized receipts. Never commit wallet files or use a funded production wallet with these scripts.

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

## Deploy the frontend to Vercel

1. Import the GitHub repository `dhozil/rembug` in Vercel.
2. Set **Root Directory** to `frontend`.
3. Select the **Vite** framework preset.
4. Set **Install Command** to `npm ci`, **Build Command** to `npm run build`, and **Output Directory** to `dist`.
5. Deploy. Hash-based routes and the relative asset base mean no rewrite rule is needed.

No environment variable is needed for the default contract. To use another deployment, set `VITE_REMBUG_ADDRESS` in Vercel's project settings. Do not add private keys or deployment credentials to Vercel; wallet signatures are requested in the visitor's browser.

## Recorded Studionet demo

The full-flow deal **D4**, “Handwoven Indigo Tote Bag — Finalization Test,” completed after all four writes reached finalized receipts. At a price of 0.01 GEN, the contract credited 0.0099 GEN to the seller and 0.0001 GEN as the platform fee. The separate D1 happy path completed at 0.12 GEN with a 0.1188 GEN seller payout and a 0.0012 GEN fee.

## Project structure

~~~text
contracts/rembug.py                  Escrow and dispute-resolution contract
tests/test_rembug.py                 Direct-mode business-logic tests
tests/integration/test_studionet.py  Deployed-contract smoke tests
frontend/src/views/                  Landing, deals, reputation, and guide pages
frontend/src/services/genlayer.js    Contract reads, writes, and receipt handling
frontend/src/styles/                 Shared design tokens and page styles
frontend/scripts/                    Studionet demo and end-to-end wallet flows
deploy.cmd                           Studionet deployment command
gltest.config.yaml                   Local contract-test configuration
~~~

## Limits and safety

- **Studionet prototype:** this is not real-money escrow, and GEN here is not a valuable asset.
- **Model-assisted decisions:** an assessor can be wrong; the appeal process does not make it a human court.
- **Public evidence:** the assessor must be able to read evidence URLs without signing in.
- **Wallet-based identity:** there is no KYC; reputation belongs to an address, not a verified person.
- **No production guarantee:** use test wallets and review the contract before relying on it.

## License

MIT. See [LICENSE](LICENSE).
