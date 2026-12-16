<script setup>
import { useClaimWindow } from "../../services/contract-settings";
const { claimWindowLabel } = useClaimWindow();
import { computed, onMounted, onUnmounted, ref } from "vue";

// One deal, written once. Each beat is a field of the docket filling in, in the
// order a real deal passes through them, so the reader meets the contract's
// four facts before any paragraph argues for them.
const BEATS = [
  {
    key: "promise",
    at: 350,
    field: "promise",
    value: "Blue rain jacket, size M",
    trace: "The seller's words.",
  },
  {
    key: "price",
    at: 1250,
    field: "price",
    value: "0.40 GEN",
    trace: "Locked by the buyer.",
  },
  {
    key: "window",
    at: 2150,
    field: "window",
    get value() { return claimWindowLabel.value + " after shipping"; },
    trace: "Written in the contract.",
  },
];

const TALLY_AT = 3200;
const VERDICT_AT = 4300;
const TOTAL = 5400;

const step = ref(0);
const settled = ref(false);
const done = ref(false);
const timers = [];
const docket = ref(null);
let observer;

const revealed = computed(() => {
  const shown = {};
  BEATS.forEach((beat, index) => {
    if (step.value > index) shown[beat.field] = beat.value;
  });
  return shown;
});

const visible = computed(() => step.value >= 2);

function clearTimers() {
  while (timers.length) window.clearTimeout(timers.pop());
}

function jumpToEnd() {
  clearTimers();
  step.value = BEATS.length;
  settled.value = true;
  done.value = true;
}

function play() {
  clearTimers();
  const reduce = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (reduce) {
    jumpToEnd();
    return;
  }
  BEATS.forEach((beat, index) => {
    timers.push(window.setTimeout(() => (step.value = index + 1), beat.at));
  });
  timers.push(window.setTimeout(() => (step.value = BEATS.length), TALLY_AT));
  timers.push(window.setTimeout(() => (settled.value = true), VERDICT_AT));
  timers.push(window.setTimeout(() => (done.value = true), TOTAL));
}

function replayBeat() {
  step.value = 0;
  settled.value = false;
  done.value = false;
  play();
}

onMounted(() => {
  // Below the desk size the sheet should already be settled: a stamp that
  // lands four seconds after the reader arrives is a delay, not an argument.
  if (window.matchMedia("(max-width: 980px), (prefers-reduced-motion: reduce)").matches || !("IntersectionObserver" in window)) {
    jumpToEnd();
    return;
  }
  observer = new IntersectionObserver(([entry]) => {
    if (!entry.isIntersecting) return;
    play();
    observer.disconnect();
  }, { threshold: 0.2 });
  observer.observe(docket.value);
});

onUnmounted(() => {
  clearTimers();
  observer?.disconnect();
});
</script>

<template>
  <div ref="docket" class="hero-docket" :class="{ 'is-settled': settled }">
    <div class="docket-sheet">
      <div class="sheet-head">
        <span>Docket <strong>D-014</strong></span>
        <span v-if="done" class="sheet-replay">
          <button class="linkish" type="button" @click="replayBeat">Replay</button>
        </span>
        <span v-else>{{ settled ? "Verdict filed" : "Writing…" }}</span>
      </div>

      <div class="sheet-body">
        <div class="sheet-field">
          <span class="k">Promise</span>
          <transition name="field" mode="out-in">
            <span v-if="revealed.promise" key="p" class="v">{{ revealed.promise }}</span>
            <button v-else key="t" class="interactive" type="button" @click="jumpToEnd">
              What the seller promised
            </button>
          </transition>
        </div>

        <div class="sheet-field">
          <span class="k">Price</span>
          <transition name="field" mode="out-in">
            <span v-if="revealed.price" key="v" class="v money">{{ revealed.price }}</span>
            <button v-else key="t" class="interactive" type="button" @click="jumpToEnd">Held, not sent</button>
          </transition>
        </div>

        <div class="sheet-field">
          <span class="k">Claim window</span>
          <transition name="field" mode="out-in">
            <span v-if="revealed.window" key="v" class="v">{{ revealed.window }}</span>
            <button v-else key="t" class="interactive" type="button" @click="jumpToEnd">Set by code</button>
          </transition>
        </div>
      </div>

      <!-- The line that answers "why would I trust this". -->
      <transition name="privacy">
        <div v-if="visible" class="privacy">
          <span class="privacy-mark" aria-hidden="true">OK</span>
          <p>
            <strong>Rembug never holds it.</strong>
            The contract does — an address, not an account. Ordinary deals never expose your name,
            address, or phone number.
          </p>
        </div>
      </transition>

      <transition name="privacy">
        <div v-if="settled" class="sheet-verdict">
          <div class="line">
            <span>jacket arrived with a torn lining</span>
            <span>refund</span>
          </div>
          <div class="amounts">
            <div>
              <span class="k">Buyer</span>
              <span class="v">0.40 GEN</span>
            </div>
            <div>
              <span class="k">Seller</span>
              <span class="v">0.00 GEN</span>
            </div>
          </div>
        </div>
      </transition>
    </div>

    <div class="hero-stamp" aria-hidden="true">
      <div class="hero-stamp-inner">
        <span class="t">Verdict · D-014</span>
        <span class="m">Full refund</span>
      </div>
    </div>

    <p class="hero-caption">
      Worked example, not a live deal. The real ones are in the deal book.
    </p>
  </div>
</template>
