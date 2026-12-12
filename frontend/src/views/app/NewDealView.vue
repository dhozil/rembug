<script setup>
import { computed, onMounted, reactive, ref } from "vue";
import { RouterLink, useRouter } from "vue-router";
import { ArrowRight, Loader2 } from "lucide-vue-next";
import { read, write, wallet, readableError } from "../../services/genlayer";
import { toWei, fmtGen } from "../../services/format";
import { notify, notifyError } from "../../services/toast";

const router = useRouter();
const busy = ref(false);
const error = ref("");
const created = ref(null);

// Which side the reader is on decides the whole flow, so it is asked first.
const side = ref("seller");

const baseline = {
  title: "Blue rain jacket, size M",
  description:
    "Worn four times, no tears. The left cuff has a faint mark that does not wash out. Ships with the drawstring hood, no tags.",
  listing_url: "",
  price: "0.4",
  ship_within_days: 4,
};

const blank = () => ({ title: "", description: "", listing_url: "", price: "", ship_within_days: 3 });

const form = reactive(blank());

const fieldsFilled = computed(
  () => [form.title, form.description, form.price].filter((value) => String(value).trim()).length
);

const wei = computed(() => {
  try {
    return toWei(form.price);
  } catch {
    return null;
  }
});

const validPrice = computed(() => wei.value !== null && wei.value > 0n);
const buyerPays = computed(() => (validPrice.value ? fmtGen(wei.value) : "—"));
const sellerNet = computed(() => {
  if (!validPrice.value) return "—";
  // 1% platform fee, capped at 5%, taken from the seller's portion only.
  return fmtGen(wei.value - wei.value / 100n);
});

const copy = computed(() =>
  side.value === "seller"
    ? {
        eyebrow: "For the seller",
        title: "Write the deal you are offering.",
        lede: "You write it once: the item, the flaws you know about, the price, and how fast you ship. That text is what the assessor reads if anything goes wrong, so write the flaw now and you never have to argue about it later.",
        submit: "Record the deal",
        note: "Recording costs one signature and no money. Your buyer opens the docket link and locks the price.",
      }
    : {
        eyebrow: "For the buyer",
        title: "Turn a chat deal into a record.",
        lede: "Paste what the seller promised, set the price you are about to pay, and record it. Then connect your wallet and lock the money. The seller only gets paid after you confirm receipt.",
        submit: "Record the deal",
        note: "You are recording it on your own behalf. Locking the price is the next step, on the docket page.",
      }
);

function clearForm() {
  Object.assign(form, blank());
}

function restoreTemplate() {
  Object.assign(form, baseline);
}

async function submit() {
  error.value = "";
  if (!wallet.address) {
    error.value = "Connect a wallet first, so the deal is recorded under your address.";
    return;
  }
  if (form.title.trim().length < 4) {
    error.value = "The title needs at least 4 characters.";
    return;
  }
  if (form.description.trim().length < 20) {
    error.value = "The description needs at least 20 characters. State the condition, what is included, and the flaws.";
    return;
  }
  let price;
  try {
    price = toWei(form.price);
  } catch {
    error.value = "That price is not valid.";
    return;
  }
  if (price <= 0n) {
    error.value = "The price must be above zero.";
    return;
  }

  busy.value = true;
  try {
    await write("create_deal", [
      form.title.trim(),
      form.description.trim(),
      form.listing_url.trim(),
      price,
      Number(form.ship_within_days),
    ]);
    const recent = await read("get_recent", [1]);
    const id = Array.isArray(recent) && recent[0] ? recent[0].id : null;
    created.value = id;
    notify("Deal recorded", "The docket is live. Send the link to the other side.", "success");
  } catch (err) {
    error.value = readableError(err);
    notifyError(err, "Could not create the deal");
  } finally {
    busy.value = false;
  }
}

async function share(value) {
  try {
    const url = `${window.location.origin}${window.location.pathname}#/kesepakatan/${value}`;
    await navigator.clipboard.writeText(url);
    notify("Link copied", "Paste it into the same chat where you agreed the deal.", "success");
  } catch {
    notify("Copy failed", "Select the address bar and copy the docket link by hand.", "info");
  }
}

onMounted(() => {
  if (new URLSearchParams(window.location.hash.split("?")[1] || "").get("side") === "buyer") {
    side.value = "buyer";
  }
});
</script>

<template>
  <div class="board">
    <RouterLink to="/kesepakatan" class="back-link"><ArrowRight :size="13" aria-hidden="true" /> Deal book</RouterLink>

    <!-- Done: the only screen where a share action belongs. -->
    <section v-if="created" class="done-block">
      <span class="eyebrow">Recorded</span>
      <h1 class="page-title">Docket {{ created }} is live.</h1>
      <p class="page-lede">
        {{ side === "seller"
          ? "Send this link to your buyer. They lock the price, you ship, and the money stays in the contract until the deal closes."
          : "Open the docket and lock the price. The seller only gets paid after you confirm receipt or the claim window runs out." }}
      </p>
      <div class="actions">
        <RouterLink :to="`/kesepakatan/${created}`" class="btn btn-primary">
          Open docket {{ created }} <ArrowRight :size="15" aria-hidden="true" />
        </RouterLink>
        <button class="btn btn-quiet" @click="share(created)">Copy the link</button>
      </div>
      <p class="mt-24 small">
        Docket number <span class="mono">{{ created }}</span> can be typed into the search in the header at any time.
      </p>
    </section>

    <template v-else>
      <header class="board-head">
        <span class="eyebrow">{{ copy.eyebrow }}</span>
        <h1 class="page-title">{{ copy.title }}</h1>
        <p class="page-lede">{{ copy.lede }}</p>
      </header>

      <div class="side-switch" role="radiogroup" aria-label="Which side are you on">
        <button
          class="side-option"
          role="radio"
          :aria-checked="side === 'seller'"
          :class="{ 'is-active': side === 'seller' }"
          @click="side = 'seller'"
        >
          <span class="mono side-k">I am the seller</span>
          <span class="side-n">I write what I am selling and ship after the money is locked.</span>
        </button>
        <button
          class="side-option"
          role="radio"
          :aria-checked="side === 'buyer'"
          :class="{ 'is-active': side === 'buyer' }"
          @click="side = 'buyer'"
        >
          <span class="mono side-k">I am the buyer</span>
          <span class="side-n">I record the agreed deal, then lock the money so the seller can ship.</span>
        </button>
      </div>

      <form class="wide" @submit.prevent="submit">
        <div class="form-bar">
          <span class="mono">3 fields required · {{ fieldsFilled }} filled</span>
          <span class="form-bar-tools">
            <button v-if="form.title" type="button" class="linkish" @click="clearForm">Start blank</button>
            <button v-else type="button" class="linkish" @click="restoreTemplate">Use a worked example</button>          </span>
        </div>

        <label class="field">
          <span>Item title</span>
          <input v-model="form.title" maxlength="90" placeholder="White sneakers, size 42" />
          <span class="hint">{{ 90 - form.title.length }} characters left.</span>
        </label>

        <label class="field">
          <span>What is being sold, including the flaws</span>
          <textarea
            v-model="form.description"
            maxlength="1200"
            placeholder="New, both insoles, a glue mark on the left sole. Ships from Leeds, no box."
          ></textarea>
          <span class="hint">
            20 characters minimum. This is the sentence the assessor compares the goods against —
            write flaws and exclusions in it.
          </span>
        </label>

        <label class="field">
          <span>Listing link <span class="field-opt">optional</span></span>
          <input v-model="form.listing_url" placeholder="https://instagram.com/p/…" />
          <span class="hint">The assessor opens this link to compare the goods with the advert.</span>
        </label>

        <div class="field-row">
          <label class="field">
            <span>Price (GEN)</span>
            <input v-model="form.price" inputmode="decimal" placeholder="1.5" />
            <span class="hint">Held by the contract, never by Rembug.</span>
          </label>

          <label class="field">
            <span>Ship within (days)</span>
            <input v-model.number="form.ship_within_days" type="number" min="1" max="30" />
            <span class="hint">1–30 days after the funds are locked.</span>
          </label>
        </div>

        <div class="ledger mt-24">
          <div class="ledger-row">
            <span class="label">Buyer locks</span>
            <span class="leader"></span>
            <span class="value">{{ buyerPays }}</span>
          </div>
          <div class="ledger-row">
            <span class="label">Seller receives after fees</span>
            <span class="leader"></span>
            <span class="value">{{ sellerNet }}</span>
          </div>
          <div class="ledger-row">
            <span class="label">If disputed</span>
            <span class="leader"></span>
            <span class="value">split 0–100% by verdict</span>
          </div>
        </div>

        <p v-if="error" class="error-note" role="alert">{{ error }}</p>
        <p v-if="!wallet.address" class="note mt-24">
          No wallet connected. You can fill the form in; recording it needs a signature from the
          wallet that will appear on the docket.
        </p>

        <div class="actions mt-40">
          <button class="btn btn-primary" type="submit" :disabled="busy">
            <Loader2 v-if="busy" :size="15" class="spin" aria-hidden="true" />
            {{ busy ? "Recording…" : copy.submit }}
          </button>
          <button class="btn btn-quiet" type="button" @click="router.push('/kesepakatan')">
            Close form
          </button>
        </div>
        <p class="small mt-24">{{ copy.note }}</p>
      </form>
    </template>
  </div>
</template>
