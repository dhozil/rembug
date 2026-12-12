<script setup>
import { computed } from "vue";

const props = defineProps({ status: { type: String, default: "draft" } });

const STAGES = ["Draft", "Funded", "Shipped", "Received"];

// A dispute leaves the clean line after shipping. Reporting it as "Received"
// with moss nodes told a counterparty the deal went fine at the exact moment
// it did not, so the last stage is replaced by the branch that really happened.
const DISPUTE = {
  claimed: { label: "Disputed", note: "Evidence is open" },
  resolved: { label: "Verdict", note: "Appealable for 3 days" },
  appealed: { label: "Appeal", note: "File is re-read" },
  settled: { label: "Settled", note: "Funds split" },
};

const dispute = computed(() => DISPUTE[props.status] || null);
const order = ["draft", "funded", "shipped", "completed"];
const activeIndex = computed(() => {
  if (dispute.value) return 2;
  return Math.max(0, order.indexOf(props.status));
});
</script>

<template>
  <div class="track" :class="{ 'is-disputed': dispute }" role="list" aria-label="Deal stages">
    <div
      v-for="(label, index) in STAGES"
      :key="label"
      class="track-step"
      :class="{ done: index < activeIndex, current: index === activeIndex }"
      role="listitem"
    >
      {{ dispute && index === 3 ? dispute.label : label }}
      <span v-if="dispute && index === 3" class="track-note">{{ dispute.note }}</span>
    </div>
  </div>
</template>
