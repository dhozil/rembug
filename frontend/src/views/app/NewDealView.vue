<script setup>
import { computed, reactive, ref } from "vue";
import { RouterLink, useRouter } from "vue-router";
import { ArrowRight, Loader2 } from "lucide-vue-next";
import { read, write, waitForWrite, wallet, readableError } from "../../services/genlayer";
import { toWei, fmtGen } from "../../services/format";
import { notify, notifyError } from "../../services/toast";

const router = useRouter();
const busy = ref(false);
const error = ref("");
const created = ref(null);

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

const copy = {
  eyebrow: "For the seller",
  title: "Write the deal you are offering.",
  lede: "Record the item, its known flaws, the price, and how soon you will ship after the buyer locks the funds. This is the promise the assessor will review if anything goes wrong.",
  submit: "Record the deal",
  note: "Recording costs one signature and no money. Share the docket with your buyer so they can fund it.",
};

const pendingCreate = ref(null);

async function recoverDealId({ seller, reference }) {
  let lastError;
  for (let attempt = 0; attempt < 5; attempt += 1) {
    try {
      const id = await read("get_deal_id_by_reference", [seller, reference]);
      if (id) return id;
    } catch (err) {
      lastError = err;
    }
    if (attempt < 4) await new Promise((resolve) => window.setTimeout(resolve, 1200));
  }
  if (lastError) throw lastError;
  throw new Error("The deal transaction finalized, but its docket ID is still syncing. Submit again to retry the lookup; the app will not create a duplicate.");
}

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
    if (pendingCreate.value) {
      await waitForWrite(pendingCreate.value.hash);
      created.value = await recoverDealId(pendingCreate.value);
      pendingCreate.value = null;
      notify("Deal recorded", "The docket is live. Send the link to the other side.", "success");
      return;
    }

    const clientReference = crypto.randomUUID();
    const creatingSeller = wallet.address;
    await write("create_deal", [
      form.title.trim(),
      form.description.trim(),
      form.listing_url.trim(),
      price,
      Number(form.ship_within_days),
      clientReference,
    ], 0n, {
      onSubmitted(hash) {
        pendingCreate.value = { seller: creatingSeller, reference: clientReference, hash };
      },
    });
    created.value = await recoverDealId(pendingCreate.value);
    pendingCreate.value = null;
    notify("Deal recorded", "The docket is live. Send the link to the other side.", "success");
  } catch (err) {
    if (err.code === "EXECUTION_FAILED") pendingCreate.value = null;
    error.value = readableError(err);
    notifyError(err, "Could not create the deal");
  } finally {
    busy.value = false;
  }
}

async function share(value) {
  try {
    const url = `${window.location.origin}${window.location.pathname}${window.location.search}#/kesepakatan/${value}`;
    await navigator.clipboard.writeText(url);
    notify("Link copied", "Paste it into the same chat where you agreed the deal.", "success");
  } catch {
    notify("Copy failed", "Select the address bar and copy the docket link by hand.", "info");
  }
}

</script>

<template>
  <div class="board">
    <RouterLink to="/kesepakatan" class="back-link"><ArrowRight :size="13" aria-hidden="true" /> Deal book</RouterLink>

    <!-- Done: the only screen where a share action belongs. -->
    <section v-if="created" class="done-block">
      <span class="eyebrow">Recorded</span>
      <h1 class="page-title">Docket {{ created }} is live.</h1>
      <p class="page-lede">
        Send this link to your buyer. They lock the price, you ship, and the money stays in the contract until the deal closes.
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
        <p class="note mt-24">
          Buying? Ask the seller to create the docket and share its link. You can open it by docket number or from the deal book.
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
