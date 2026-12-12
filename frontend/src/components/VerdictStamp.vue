<script setup>
import { computed } from "vue";
import { reasonLabel } from "../services/format";

const props = defineProps({ deal: { type: Object, required: true } });

const remedy = computed(() => {
  const bps = Number(props.deal.refund_bps || 0);
  if (bps === 0) return "No refund";
  if (bps >= 10000) return "Full refund";
  if (bps === 5000) return "Split in half";
  return `Refund ${(bps / 100).toLocaleString("en-US")}%`;
});

const codes = computed(() =>
  String(props.deal.reason_codes || "")
    .split(",")
    .filter(Boolean)
    .map(reasonLabel)
);

const liable = computed(
  () =>
    ({
      seller: "Seller",
      buyer: "Buyer",
      shared: "Both sides",
    })[props.deal.liable] || "Not decided yet"
);
</script>

<template>
  <div class="stamp-wrap">
    <div class="stamp">
      <div class="stamp-head">Verdict · {{ deal.id }}</div>
      <div class="stamp-title">{{ remedy }}</div>
      <div class="small">At fault: {{ liable }}</div>
      <div class="stamp-refund">
        {{ (Number(deal.refund_bps || 0) / 100).toLocaleString("en-US") }}% of the price
      </div>
      <div v-if="codes.length" class="stamp-codes">{{ codes.join(" · ") }}</div>
      <div v-if="Number(deal.appeals) > 0" class="stamp-codes">
        Appeals: {{ deal.appeals }}× · bond {{ deal.appeal_bond }} wei
      </div>
    </div>
  </div>
</template>
