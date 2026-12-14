<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { RouterLink, useRoute } from "vue-router";
import { CircleAlert, Search } from "lucide-vue-next";
import WalletButton from "./components/WalletButton.vue";
import ContractMargin from "./components/ContractMargin.vue";
import SiteFooter from "./components/SiteFooter.vue";
import ToastHost from "./components/ToastHost.vue";
import { photoBook, read, restoreSession } from "./services/genlayer";

const route = useRoute();
const mainContent = ref(null);

const isLanding = computed(() => route.meta?.shell === "landing");
const dealId = computed(() => (route.params.id ? String(route.params.id) : ""));

const latest = ref(null);
const mobileOpen = ref(false);

// Docket lookup: a buyer arrives with a deal number, not a URL. This is the
// fastest honest path from "someone told me about this" to the deal itself.
const lookup = ref("");
const lookupError = ref("");

function openDocket() {
  const raw = lookup.value.trim().toUpperCase();
  const match = raw.match(/(?:D-?)?0*(\d+)$/);
  if (!match) {
    lookupError.value = "A docket number looks like D-014.";
    return;
  }
  lookupError.value = "";
  mobileOpen.value = false;
  window.location.hash = `#/deals/D${match[1]}`;
}

async function loadLatest() {
  try {
    const rows = await read("get_recent", [1]);
    latest.value = Array.isArray(rows) && rows[0] ? rows[0] : null;
  } catch {
    // The margin says so in words. A failed read must never look like an empty book.
    latest.value = { unavailable: true };
  }
}

function onKey(event) {
  if (event.key === "Escape") mobileOpen.value = false;
}

watch(() => route.fullPath, () => {
  mobileOpen.value = false;
  lookupError.value = "";
});

onMounted(() => {
  loadLatest();
  restoreSession();
  window.addEventListener("keydown", onKey);
});

onUnmounted(() => window.removeEventListener("keydown", onKey));
</script>

<template>
  <a class="skip-link" href="#content" @click.prevent="mainContent?.focus()">Skip to content</a>

  <!-- Background motion: ruled paper being drafted. Pure CSS, fixed, and far
       below the text. Frozen for reduced motion (see base.css). -->
  <div class="bg-draft" aria-hidden="true">
    <div class="bg-wash"></div>
    <div class="bg-rules"></div>
  </div>

  <div class="site-head">
    <div class="site-head-inner">
      <RouterLink to="/" class="wordmark" aria-label="Rembug, back to the home page">
        <span class="docket-mark">[r]</span>
        rembug
      </RouterLink>

      <nav class="site-nav" aria-label="Main navigation">
        <RouterLink to="/deals" class="site-nav-link">Deal book</RouterLink>
        <RouterLink to="/new-deal" class="site-nav-link">Write a deal</RouterLink>
        <RouterLink to="/reputation" class="site-nav-link">Reputation</RouterLink>
        <RouterLink to="/rules" class="site-nav-link">Rules</RouterLink>
      </nav>

      <form class="head-lookup" role="search" @submit.prevent="openDocket">
        <label class="head-lookup-inner">
          <Search :size="13" aria-hidden="true" />
          <span class="sr-only">Open a docket by number</span>
          <input
            v-model="lookup"
            class="mono"
            placeholder="Open D-014"
            maxlength="12"
            autocomplete="off"
            spellcheck="false"
            @input="lookupError = ''"
          />
        </label>
        <p v-if="lookupError" class="head-lookup-error" role="alert">{{ lookupError }}</p>
      </form>

      <div class="site-head-tools">
        <span class="pill">
          <span class="dot"></span>
          Studionet
        </span>
        <WalletButton />
        <button
          class="nav-toggle"
          :aria-expanded="mobileOpen"
          aria-controls="nav-mobile"
          aria-label="Menu"
          @click="mobileOpen = !mobileOpen"
        >
          <span></span>
          <span></span>
          <span></span>
        </button>
      </div>
    </div>

    <div v-if="mobileOpen" id="nav-mobile" class="nav-mobile">
      <form class="head-lookup head-lookup--mobile" role="search" @submit.prevent="openDocket">
        <label class="head-lookup-inner">
          <Search :size="14" aria-hidden="true" />
          <span class="sr-only">Open a docket by number</span>
          <input v-model="lookup" class="mono" placeholder="Open D-014" maxlength="12" />
        </label>
        <p v-if="lookupError" class="head-lookup-error" role="alert">{{ lookupError }}</p>
      </form>
      <RouterLink to="/" class="site-nav-link">Home</RouterLink>
      <RouterLink to="/deals" class="site-nav-link">Deal book</RouterLink>
      <RouterLink to="/new-deal" class="site-nav-link">Write a deal</RouterLink>
      <RouterLink to="/reputation" class="site-nav-link">Reputation</RouterLink>
      <RouterLink to="/rules" class="site-nav-link">Rules</RouterLink>
    </div>
  </div>

  <nav v-if="!isLanding" class="book-switch small" aria-label="Contract version">
    <span>{{ photoBook ? "Photo evidence book" : "Original deal book" }}</span>
    <a :href="photoBook ? '?book=original#/deals' : '?book=photos#/deals'">
      {{ photoBook ? "Open original deals" : "Open photo deals" }} &rarr;
    </a>
  </nav>
  <main id="content" ref="mainContent" tabindex="-1" :class="isLanding ? 'main-landing' : 'main-app'">
    <RouterView v-slot="{ Component }">
      <Transition name="page" mode="out-in">
        <component :is="Component" :key="dealId" />
      </Transition>
    </RouterView>

    <!-- Contextual on app pages (the live docket the reader is not on), a
         summary on the landing. Never a second copy of the page beside it. -->
    <ContractMargin :landing="isLanding" :latest="latest" :current-id="dealId" />
  </main>

  <SiteFooter />
  <ToastHost />
</template>

<style>
.book-switch { display: flex; flex-wrap: wrap; justify-content: center; gap: 8px 24px; padding: 12px; }
.book-switch a { color: var(--accent); text-decoration: underline; }
.skip-link {
  position: absolute;
  left: -999px;
  top: 12px;
  z-index: 60;
  background: var(--accent);
  color: var(--on-cover);
  padding: 8px 14px;
  font-size: 13px;
}

.skip-link:focus {
  left: 12px;
}

.page-enter-active {
  transition: opacity 260ms cubic-bezier(0.16, 1, 0.3, 1),
    transform 260ms cubic-bezier(0.16, 1, 0.3, 1);
}

.page-leave-active {
  transition: opacity 160ms cubic-bezier(0.4, 0, 1, 1);
}

.page-enter-from {
  opacity: 0;
  transform: translateY(8px);
}

.page-leave-to {
  opacity: 0;
}
</style>
