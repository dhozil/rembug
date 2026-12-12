<script setup>
import { computed, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";
import { read, wallet } from "../../services/genlayer";
import { fmtGen, shortAddr, statusOf } from "../../services/format";

const query = ref("");
const profile = ref(null);
const credit = ref("0");
const history = ref([]);
const loading = ref(false);
const failed = ref("");

const score = computed(() => Number(profile.value?.score || 0));
const scoreLabel = computed(() => {
  if (!profile.value) return "—";
  if (score.value >= 750) return "Very good";
  if (score.value >= 600) return "Good";
  if (score.value >= 500) return "Fair";
  return "Needs work";
});

async function lookup(address) {
  const target = (address || query.value || "").trim();
  if (!/^0x[0-9a-fA-F]{40}$/.test(target)) {
    failed.value = "A wallet address is 0x followed by 40 hex characters.";
    profile.value = null;
    return;
  }
  loading.value = true;
  failed.value = "";
  try {
    const [p, c, recent] = await Promise.all([
      read("get_profile", [target]),
      read("get_credit", [target]),
      read("get_recent", [50]),
    ]);
    profile.value = p;
    credit.value = c;
    const lower = target.toLowerCase();
    history.value = (Array.isArray(recent) ? recent : []).filter(
      (deal) => deal.seller?.toLowerCase() === lower
    );
  } catch (error) {
    failed.value = error?.message || String(error);
  } finally {
    loading.value = false;
  }
}

onMounted(() => {
  if (wallet.address) {
    query.value = wallet.address;
    lookup(wallet.address);
  }
});
</script>

<template>
  <div class="board">
      <span class="eyebrow">A record you can carry</span>
      <h1 class="page-title">Reputation, not stars.</h1>
      <p class="page-lede">
        The score comes from deals that actually completed, claims won, and appeals lost. It cannot
        be bought, it cannot be deleted, and any platform using this contract can read it.
      </p>

      <div class="actions reputation-lookup">
        <label class="field">
          <span>Wallet address</span>
          <input v-model="query" class="mono" placeholder="0x…" @keyup.enter="lookup()" />
        </label>
        <button class="btn btn-primary" :disabled="loading" @click="lookup()">
          {{ loading ? "Reading…" : "Look up reputation" }}
        </button>
      </div>

      <p v-if="failed" class="error-note">{{ failed }}</p>

      <template v-if="profile">
        <div class="rep-strip mt-40">
          <div>
            <div class="value">{{ score }}<span class="small"> / 1000</span></div>
            <div class="key">{{ scoreLabel }}</div>
          </div>
          <div>
            <div class="value">{{ profile.completed }}</div>
            <div class="key">Deals completed</div>
          </div>
          <div>
            <div class="value">{{ fmtGen(profile.volume) }}</div>
            <div class="key">Traded volume</div>
          </div>
        </div>

        <section class="section">
          <h2 class="section-title">Breakdown</h2>
          <div class="ledger">
            <div class="ledger-row">
              <span class="label">Claims opened</span>
              <span class="leader"></span>
              <span class="value">{{ profile.claims_opened }}</span>
            </div>
            <div class="ledger-row">
              <span class="label">Claims won</span>
              <span class="leader"></span>
              <span class="value">{{ profile.claims_won }}</span>
            </div>
            <div class="ledger-row">
              <span class="label">Claims lost</span>
              <span class="leader"></span>
              <span class="value">{{ profile.claims_lost }}</span>
            </div>
            <div class="ledger-row">
              <span class="label">Appeals lost</span>
              <span class="leader"></span>
              <span class="value">{{ profile.appeals_lost }}</span>
            </div>
            <div class="ledger-row">
              <span class="label">Unwithdrawn balance</span>
              <span class="leader"></span>
              <span class="value">{{ fmtGen(credit) }}</span>
            </div>
          </div>
        </section>

        <section class="section">
          <h2 class="section-title">Deals as a seller</h2>
          <div v-if="history.length" class="ledger">
            <RouterLink
              v-for="deal in history"
              :key="deal.id"
              :to="`/kesepakatan/${deal.id}`"
              class="deal-row history-row"
            >
              <span class="id">{{ deal.id }}</span>
              <span>
                <span class="title">{{ deal.title }}</span>
                <span class="sub" style="display: block">{{ statusOf(deal).label }}</span>
              </span>
              <span class="amount">{{ fmtGen(deal.price) }}</span>
            </RouterLink>
          </div>
          <p v-else class="small">No deals as a seller in the last 50 records.</p>
        </section>
      </template>

      <div v-else-if="!loading" class="empty">
        <div class="display">Nothing read yet.</div>
        <p>Enter a wallet address, or connect a wallet to see your own score.</p>
      </div>

      <div class="board-legend">
        <span class="eyebrow">How the score is built</span>
        <div class="ledger">
          <div class="ledger-row"><span class="label">Baseline</span><span class="leader"></span><span class="value">500</span></div>
          <div class="ledger-row"><span class="label">Deal completed</span><span class="leader"></span><span class="value">+8</span></div>
          <div class="ledger-row"><span class="label">Claim won</span><span class="leader"></span><span class="value">+5</span></div>
          <div class="ledger-row"><span class="label">Claim lost</span><span class="leader"></span><span class="value">−25</span></div>
          <div class="ledger-row"><span class="label">Appeal lost</span><span class="leader"></span><span class="value">−10</span></div>
        </div>
        <p class="note mt-24">
          The score is clamped to 0–1000 and bound to a wallet address, not a username. What it
          counts is behaviour, not the size of a deal.
        </p>
      </div>
  </div>
</template>
