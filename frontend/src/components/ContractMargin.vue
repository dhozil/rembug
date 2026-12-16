<script setup>
import { useClaimWindow } from "../services/contract-settings";
const { claimWindowLabel } = useClaimWindow();
import { computed } from "vue";
import { RouterLink } from "vue-router";
import { ArrowRight } from "lucide-vue-next";
import { CONTRACT_ADDRESS, EXPLORER, wallet } from "../services/genlayer";
import { fmtGen, shortAddr, statusOf } from "../services/format";

const props = defineProps({
  landing: { type: Boolean, default: false },
  latest: { type: Object, default: null },
  currentId: { type: String, default: "" },
});

const unavailable = computed(() => Boolean(props.latest?.unavailable));
// On a docket page the reader is already inside the deal, so the margin
// carries only what the docket body does not repeat.
const onDocket = computed(() => Boolean(props.currentId));
</script>

<template>
  <aside class="lead-margin" aria-label="Contract reference">
    <template v-if="!onDocket">
      <span class="eyebrow">{{ unavailable ? "Unavailable" : latest?.id ? "Latest docket" : "On this contract" }}</span>
      <RouterLink v-if="latest?.id && !unavailable" :to="`/deals/${latest.id}`" class="lead-deal">
        <span class="lead-deal-id mono">{{ latest.id }}</span>
        <span class="lead-deal-title">{{ latest.title }}</span>
        <span class="small">{{ statusOf(latest).label }} · {{ fmtGen(latest.price) }}</span>
      </RouterLink>
      <p v-else-if="unavailable" class="small">
        Studionet did not answer. The claim window below is read from this contract when available.
      </p>
      <p v-else class="small">No dockets recorded yet. The first one is yours to write.</p>
    </template>
    <template v-else>
      <span class="eyebrow">Fixed in code</span>
      <p class="small">These limits apply to every docket on the contract, including this one.</p>
    </template>

    <div class="ledger lead-ledger">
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
        <span class="label">Appeal</span>
        <span class="leader"></span>
        <span class="value">3 days · 5% bond</span>
      </div>
      <div class="ledger-row">
        <span class="label">Evidence cap</span>
        <span class="leader"></span>
        <span class="value">6 links</span>
      </div>
      <div class="ledger-row">
        <span class="label">Platform fee</span>
        <span class="leader"></span>
        <span class="value">1%, seller's side</span>
      </div>
    </div>

    <a
      class="lead-contract mono"
      :href="`${EXPLORER}/address/${CONTRACT_ADDRESS}`"
      target="_blank"
      rel="noreferrer"
    >
      {{ shortAddr(CONTRACT_ADDRESS) }}
      <ArrowRight :size="12" aria-hidden="true" />
    </a>

    <p class="lead-foot">
      <span v-if="wallet.address">
        Reading as <span class="mono">{{ shortAddr(wallet.address) }}</span>.
      </span>
      <span v-else>Every docket reads without a wallet.</span>
    </p>
  </aside>
</template>
