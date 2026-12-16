<script setup>
import { useClaimWindow } from "../services/contract-settings";
const { claimWindowLabel } = useClaimWindow();
import { CONTRACT_ADDRESS, EXPLORER, photoBook } from "../services/genlayer";
</script>

<template>
  <div class="board">
      <span class="eyebrow">Read before you trade</span>
      <h1 class="page-title">The rules, in the open.</h1>
      <p class="page-lede">
        Rembug is not a legal institution and not an insurer. The contract holds the money, records
        the evidence, and executes verdicts made by an independent assessor. Every time limit below
        is fixed in code.
      </p>

      <section class="section">
        <h2 class="section-title">How the money moves</h2>
        <div class="ledger">
          <div class="ledger-row">
            <span class="label">Held from the buyer</span>
            <span class="leader"></span>
            <span class="value">100% of price</span>
          </div>
          <div class="ledger-row">
            <span class="label">Normal deal</span>
            <span class="leader"></span>
            <span class="value">seller 99% · platform 1%</span>
          </div>
          <div class="ledger-row">
            <span class="label">Dispute</span>
            <span class="leader"></span>
            <span class="value">split per the verdict</span>
          </div>
          <div class="ledger-row">
            <span class="label">Platform fee</span>
            <span class="leader"></span>
            <span class="value">max 5% (seller's side)</span>
          </div>
        </div>
        <p class="note mt-24">
          Money never lands in an operator account. Seller and buyer balances are recorded in the
          contract and each party withdraws them with the “Withdraw to wallet” button.
        </p>
      </section>

      <section class="section">
        <h2 class="section-title">Time limits</h2>
        <div class="ledger">
          <div class="ledger-row">
            <span class="label">Claim window</span>
            <span class="leader"></span>
            <span class="value">{{ claimWindowLabel }}</span>
          </div>
          <div class="ledger-row">
            <span class="label">Seller reply</span>
            <span class="leader"></span>
            <span class="value">1 hour</span>
          </div>
          <div class="ledger-row">
            <span class="label">Appeal window</span>
            <span class="leader"></span>
            <span class="value">3 days</span>
          </div>
          <div class="ledger-row">
            <span class="label">Appeal bond</span>
            <span class="leader"></span>
            <span class="value">5% of price</span>
          </div>
          <div class="ledger-row">
            <span class="label">Evidence cap</span>
            <span class="leader"></span>
            <span class="value">6 entries</span>
          </div>
        </div>
      </section>

      <section class="section">
        <h2 class="section-title">Photo evidence</h2>
        <p v-if="photoBook">After a claim opens, choose a JPEG, PNG or WebP in Evidence. Your browser prepares a JPEG up to 24 KiB. Check the preview before signing. The photo will be public and permanent.</p>
        <p v-else>Use direct PNG or JPEG links on this contract. For new trades with file uploads, <a href="?book=photos#/deals">open photo deals</a> before creating the deal. The two books keep separate records.</p>
        <p>Each party has three entries and one image slot. Include the key facts in your notes. <span v-if="photoBook">The first uploaded photo takes priority over links. If vision is unavailable, the assessment may use written evidence only.</span></p>
      </section>

      <section class="section">
        <h2 class="section-title">How a verdict is made</h2>
        <p>
          The assessor reads the seller's description, the listing link, the claim reason, and the
          evidence both sides submit. It takes no side and gives no legal advice. There are three
          possible outcomes:
        </p>
        <div class="ledger">
          <div class="ledger-row">
            <span class="label">Seller at fault</span>
            <span class="leader"></span>
            <span class="value">refund 50–100%</span>
          </div>
          <div class="ledger-row">
            <span class="label">Both sides</span>
            <span class="leader"></span>
            <span class="value">refund ± 50%</span>
          </div>
          <div class="ledger-row">
            <span class="label">Buyer</span>
            <span class="leader"></span>
            <span class="value">refund 0%</span>
          </div>
        </div>
        <p class="note mt-24">
          Independent validators re-run the same assessment. They must agree on who is at fault and
          on the percentage band; the explanatory prose need not match. If they disagree, the
          transaction is retried with another assessor.
        </p>
      </section>

      <section class="section">
        <h2 class="section-title">Out of scope</h2>
        <p>
          Illegal goods, cross-border transactions, and disputes a court has already decided. Rembug
          does not check identity either: a wallet address is your identity. Do not trade with an
          address you do not know without extra proof.
        </p>
      </section>

      <section class="section">
        <h2 class="section-title">Contract</h2>
        <p class="mono" style="overflow-wrap: anywhere">{{ CONTRACT_ADDRESS }}</p>
        <a :href="`${EXPLORER}/address/${CONTRACT_ADDRESS}`" target="_blank" rel="noreferrer">
          Open in the explorer
        </a>
      </section>
  </div>
</template>
