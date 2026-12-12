<script setup>
import { computed, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";
import { ArrowRight, CircleAlert, Loader2, RotateCw } from "lucide-vue-next";
import { read, wallet } from "../../services/genlayer";
import { fmtGen, shortAddr, statusOf } from "../../services/format";

const filter = ref("all");
const deals = ref([]);
const loading = ref(false);
const error = ref("");

const filters = [
  { id: "all", label: "All" },
  { id: "live", label: "In progress" },
  { id: "disputed", label: "Disputed" },
  { id: "closed", label: "Closed" },
  { id: "mine", label: "Mine" },
];

const me = computed(() => (wallet.address || "").toLowerCase());

function side(deal) {
  if (!me.value) return "";
  if (deal.seller?.toLowerCase() === me.value) return "seller";
  if (deal.buyer?.toLowerCase() === me.value) return "buyer";
  return "";
}

function needsMe(deal) {
  const role = side(deal);
  if (!role) return false;
  if (role === "buyer" && (deal.status === "draft" || deal.status === "shipped")) return true;
  if (role === "seller" && deal.status === "funded") return true;
  if (deal.status === "claimed" || deal.status === "appealed") return true;
  return false;
}

const shown = computed(() => {
  const rows = deals.value;
  if (filter.value === "live") return rows.filter((d) => ["draft", "funded", "shipped"].includes(d.status));
  if (filter.value === "disputed") return rows.filter((d) => ["claimed", "resolved", "appealed"].includes(d.status));
  if (filter.value === "closed") return rows.filter((d) => ["completed", "settled"].includes(d.status));
  if (filter.value === "mine") return rows.filter((d) => side(d));
  return rows;
});

const mineCount = computed(() => deals.value.filter((d) => side(d)).length);
const awaiting = computed(() => deals.value.filter(needsMe).length);

async function load() {
  loading.value = true;
  error.value = "";
  try {
    const rows = await read("get_recent", [50]);
    deals.value = Array.isArray(rows) ? rows : [];
  } catch (err) {
    error.value = err?.message || "Could not read the deal book.";
  } finally {
    loading.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div class="board">
    <header class="board-head">
      <h1 class="page-title">The deal book.</h1>
      <p class="page-lede">
        Every docket the contract has recorded, with the money it holds right now. Open one to see
        whose turn it is, what evidence exists, and what the verdict said.
      </p>

      <div v-if="wallet.address" class="book-role">
        <span class="mono">Reading as {{ shortAddr(wallet.address) }}</span>
        <span v-if="awaiting" class="book-role-count">
          {{ awaiting }} {{ awaiting === 1 ? "docket needs" : "dockets need" }} you
        </span>
        <span v-else-if="mineCount" class="book-role-count is-quiet">Nothing waiting on you</span>
      </div>

      <div class="board-toolbar">
        <div class="seg" role="tablist" aria-label="Filter dockets">
          <button
            v-for="item in filters"
            :key="item.id"
            role="tab"
            class="seg-item"
            :aria-selected="filter === item.id"
            :class="{ 'is-active': filter === item.id }"
            @click="filter = item.id"
          >
            {{ item.label }}
            <span v-if="item.id === 'mine' && mineCount" class="seg-count">{{ mineCount }}</span>
          </button>
        </div>
        <button class="btn btn-small btn-quiet" :disabled="loading" @click="load">
          <Loader2 v-if="loading" :size="14" class="spin" aria-hidden="true" />
          <RotateCw v-else :size="14" aria-hidden="true" />
          Reload
        </button>
      </div>
    </header>

    <div v-if="error" class="error-note" role="alert">
      <CircleAlert :size="14" aria-hidden="true" /> {{ error }}
    </div>

    <div v-if="loading && !deals.length" class="loading">
      <Loader2 :size="14" class="spin" aria-hidden="true" /> Reading the book…
    </div>

    <div v-else-if="shown.length" class="ledger board-ledger">
      <RouterLink
        v-for="deal in shown"
        :key="deal.id"
        :to="`/kesepakatan/${deal.id}`"
        class="deal-row"
        :class="{ 'needs-me': needsMe(deal) }"
      >
        <span class="id">{{ deal.id }}</span>
        <span class="row-main">
          <span class="title">{{ deal.title }}</span>
          <span class="sub">{{ statusOf(deal).hint }}</span>
        </span>
        <span class="row-tags">
          <span v-if="side(deal)" class="mine">{{ side(deal) }}</span>
          <span v-if="needsMe(deal)" class="row-flag">your turn</span>
        </span>
        <span class="status-badge" :class="statusOf(deal).tone">{{ statusOf(deal).label }}</span>
        <span class="amount">{{ fmtGen(deal.price) }}</span>
        <ArrowRight :size="16" class="row-arrow" aria-hidden="true" />
      </RouterLink>
    </div>

    <div v-else class="empty">
      <div class="display">{{ filter === "mine" ? "No dockets with your address." : "Nothing matches." }}</div>
      <p v-if="filter === 'mine'">
        You are on a docket once your wallet writes it or locks it. Open the link you were sent,
        or write a new one.
      </p>
      <p v-else>Change the filter, or write a new deal to fill the book.</p>
      <RouterLink to="/baru" class="btn btn-small btn-primary">Write a deal</RouterLink>
    </div>

    <div class="board-legend">
      <span class="eyebrow">How to read a status</span>
      <div class="ledger">
        <div class="ledger-row">
          <span class="label">Draft</span><span class="leader"></span>
          <span class="value">no money locked yet</span>
        </div>
        <div class="ledger-row">
          <span class="label">Funded</span><span class="leader"></span>
          <span class="value">money held, seller ships</span>
        </div>
        <div class="ledger-row">
          <span class="label">Shipped</span><span class="leader"></span>
          <span class="value">buyer confirms or claims</span>
        </div>
        <div class="ledger-row">
          <span class="label">Disputed</span><span class="leader"></span>
          <span class="value">evidence is open</span>
        </div>
        <div class="ledger-row">
          <span class="label">Verdict</span><span class="leader"></span>
          <span class="value">appealable for 3 days</span>
        </div>
        <div class="ledger-row">
          <span class="label">Settled</span><span class="leader"></span>
          <span class="value">funds split by the verdict</span>
        </div>
      </div>
    </div>
  </div>
</template>
