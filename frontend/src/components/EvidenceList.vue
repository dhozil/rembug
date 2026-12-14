<script setup>
import { computed } from "vue";
import { photoPreview } from "../services/photo";

const props = defineProps({
  items: { type: Array, default: () => [] },
  columns: { type: Number, default: 1 },
  /** Wallet address of the reader, so their own filings are marked. */
  me: { type: String, default: "" },
});

const mine = computed(() => String(props.me || "").toLowerCase());

function isImage(url = "") {
  return /\.(png|jpe?g|webp|gif)(\?|$)/i.test(url);
}

// The contract stores the filing party as `role`; older dockets may carry `by`.
function party(item) {
  const role = item.role || item.by;
  if (role === "seller") return "Seller";
  if (role === "buyer") return "Buyer";
  return "Party";
}

function stamp(item) {
  const at = Number(item.at) || 0;
  if (!at) return "";
  return new Date(at * 1000).toLocaleString("en-US", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });
}
</script>

<template>
  <div v-if="items.length" class="evidence" :class="{ 'evidence-2': columns === 2 }">
    <article v-for="(item, index) in items" :key="index" class="evidence-item">
      <div class="meta">
        <strong>E-{{ String(index + 1).padStart(2, "0") }}</strong>
        <span>{{ party(item) }}</span>
        <span v-if="stamp(item)">{{ stamp(item) }}</span>
        <span v-if="mine && String(item.by || '').toLowerCase() === mine" class="mine">yours</span>
      </div>
      <p style="margin: 6px 0 4px">{{ item.note || "(no note)" }}</p>

      <div v-if="item.image?.length" class="framed">
        <img :src="photoPreview(item.image, item.format)" :alt="party(item) + ' evidence ' + (index + 1)" loading="lazy" />
        <span class="small">On-chain photo · {{ (item.image.length / 1024).toFixed(1) }} KiB</span>
      </div>
      <template v-else-if="isImage(item.url)">
        <a :href="item.url" target="_blank" rel="noreferrer" class="evidence-link">
          {{ item.url }}
        </a>
        <a :href="item.url" target="_blank" rel="noreferrer" class="framed">
          <img :src="item.url" :alt="`Evidence filed by the ${party(item).toLowerCase()}`" loading="lazy" />
        </a>
      </template>
      <a v-else :href="item.url" target="_blank" rel="noreferrer" class="evidence-link">
        {{ item.url }}
      </a>
    </article>
  </div>
  <p v-else class="small">
    Nothing filed yet. Both parties can add public evidence during a dispute.
  </p>
</template>
