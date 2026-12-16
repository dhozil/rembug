<script setup>
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { RouterLink, useRoute } from "vue-router";
import { ArrowRight, Info, Loader2 } from "lucide-vue-next";
import { read, write, wallet, readableError } from "../../services/genlayer";
import {
  countdown,
  fmtDate,
  fmtGen,
  shortAddr,
  statusOf,
} from "../../services/format";
import { notify, notifyError } from "../../services/toast";
import StatusTrack from "../../components/StatusTrack.vue";
import VerdictStamp from "../../components/VerdictStamp.vue";
import { preparePhoto, photoPreview, photoBytes } from "../../services/photo";
import EvidenceList from "../../components/EvidenceList.vue";

import { useClaimWindow } from "../../services/contract-settings";
import { claimDeadline as getClaimDeadline, canReleaseEscrow } from "../../services/claim-window";

const { claimWindowSeconds, claimWindowLabel, claimSettingsError, claimSettingsLoading, refreshClaimWindow } = useClaimWindow();
const route = useRoute();
const deal = ref(null);
const evidence = ref([]);
const credit = ref("0");
const loading = ref(true);
const failed = ref("");
const busy = ref("");
const now = ref(Math.floor(Date.now() / 1000));

const shipNote = ref("");
const claimReason = ref("");
const claimUrl = ref("");
const evidenceUrl = ref("");
const evidenceNote = ref("");
const photo = ref(null);
const preparing = ref(false);
const photoError = ref("");
let selection = 0;

function resetEvidence() {
  selection++;
  photo.value = null;
  preparing.value = false;
  photoError.value = "";
  evidenceUrl.value = "";
  evidenceNote.value = "";
}

async function selectPhoto(event) {
  const file = event.target.files[0];
  event.target.value = "";
  if (!file) return;
  const token = ++selection;
  preparing.value = true;
  photoError.value = "";
  try {
    const bytes = await preparePhoto(file, deal.value.max_photo_bytes);
    if (selection === token) photo.value = bytes;
  } catch {
    if (selection === token) photoError.value = "Could not prepare this image. Try a different JPEG, PNG or WebP.";
  } finally {
    if (selection === token) preparing.value = false;
  }
}
watch(() => wallet.address, resetEvidence);
// Committing and deciding are separate: the sheet captures, the confirm freezes.
const claimStage = ref("write");
const appealConfirm = ref(false);

const me = computed(() => (wallet.address || "").toLowerCase());
const role = computed(() => {
  if (!deal.value || !me.value) return "observer";
  if (deal.value.seller?.toLowerCase() === me.value) return "seller";
  if (deal.value.buyer?.toLowerCase() === me.value) return "buyer";
  return "observer";
});

const stakes = computed(() => {
  const d = deal.value;
  if (role.value === "seller") return "You hold the listing. Your money is at stake only after the buyer locks it.";
  if (role.value === "buyer") return "Your money is in the contract until you confirm, or the claim window closes.";
  if (d?.status === "draft") return "No money has moved yet. The buyer who opens this link is the one who locks it.";
  return "You have no stake in this docket. You can read and verify every line, but not act on it.";
});

const claimDeadline = computed(() => getClaimDeadline(deal.value, claimWindowSeconds.value));
const claimWindowClosed = computed(
  () => canReleaseEscrow(deal.value, claimWindowSeconds.value, now.value)
);
const responseReady = computed(() => now.value >= (Number(deal.value?.claimed_at) || 0) + 3600);
const appealOpen = computed(
  () => deal.value?.status === "resolved" && now.value <= Number(deal.value?.appeal_deadline || 0)
);
const settleReady = computed(
  () =>
    deal.value?.status === "resolved" &&
    (!Number(deal.value?.appeal_deadline) || now.value > Number(deal.value.appeal_deadline))
);
const bond = computed(() => (BigInt(deal.value?.price || 0) * 5n) / 100n);
const evidenceSlots = computed(() => {
  const used = evidence.value.length;
  const myRole = role.value;
  const mine = evidence.value.filter((e) => (e.role || e.by) === myRole).length;
  return { used, mine, left: Math.max(0, 3 - mine), dealLeft: Math.max(0, 6 - used) };
});

/** What happens next, whose turn it is, and whether it is the reader's. */
const nextStep = computed(() => {
  const d = deal.value;
  if (!d) return null;
  switch (d.status) {
    case "draft":
      return role.value === "seller"
        ? {
            label: "Waiting for the buyer",
            detail: "Send this docket link to who you are selling to. They connect a wallet, lock the price, and become the buyer on record. Nothing is owed until they do.",
          }
        : {
            label: `Lock ${fmtGen(d.price)} to start`,
            detail: "Locking puts your money in the contract, not in the seller's hands. They only get paid after you confirm receipt, or after the configured claim window ends with no claim.",
          };
    case "funded":
      return role.value === "seller"
        ? { label: "Ship, then mark it shipped", mine: true, detail: `Aim to ship by ${fmtDate(d.ship_by)}. The contract already holds ${fmtGen(d.price)}.` }
        : { label: "Waiting for the seller to ship", detail: `The seller is expected to ship by ${fmtDate(d.ship_by)}. If they miss it, the claim window protects you.` };
    case "shipped":
      if (claimDeadline.value === null) return { label: "Checking the claim window", detail: "Release eligibility requires the configured claim window from this contract." };
      if (role.value === "buyer") {
        return claimWindowClosed.value
          ? { label: "The claim window has closed", detail: "The seller can now release the payout. You may still confirm receipt." }
          : { label: "Check the goods, then confirm", mine: true, detail: "Confirming releases the money to the seller. You have " + countdown(claimDeadline.value, now.value) + " left to open a dispute instead." };
      }
      if (role.value === "seller") {
        return claimWindowClosed.value
          ? { label: "Ready to release the seller payout", mine: true, detail: "The buyer did not open a claim during the configured window. You can now complete the guarded release." }
          : { label: "Waiting for the buyer to confirm", detail: "The buyer has " + countdown(claimDeadline.value, now.value) + " to confirm or dispute. If they stay silent, you can release the payout when the window closes." };
      }
      return { label: "Waiting for the buyer to confirm", detail: "The buyer has " + countdown(claimDeadline.value, now.value) + " to confirm or dispute. The seller can release after the claim window." };
    case "completed":
      return { label: "Deal closed", detail: role.value === "seller" ? "The money is in your contract balance. Withdraw it from the wallet menu, or on this page." : "The funds released to the seller. Nothing further is owed by either side." };
    case "claimed":
      return role.value === "seller"
        ? { label: responseReady.value ? "Answer the claim" : "Your reply window is open", mine: true, detail: `Post evidence with your side of the story. The assessor can decide in ${countdown(Number(d.claimed_at) + 3600)}; silence is judged as it stands.` }
        : { label: "Waiting for the assessor", detail: "The seller answers first, then the assessor reads both sides. Anyone can trigger the verdict once the hour is up." };
    case "resolved":
      return appealOpen.value
        ? { label: `Verdict filed · appeal closes in ${countdown(d.appeal_deadline)}`, detail: "An appeal needs a 5% bond and a fresh reading. Without one, the split below executes." }
        : { label: "Verdict stands, funds are being split", detail: "The appeal window is closed. Releasing applies the verdict to both balances." };
    case "appealed":
      return { label: "The file is being re-read", detail: "The second reading is compared against the first verdict. Neither side can add more evidence." };
    case "settled":
      return { label: "Settled", detail: "Funds were split by the verdict. Both sides withdraw from their own balances." };
    default:
      return null;
  }
});

async function load() {
  loading.value = true;
  failed.value = "";
  try {
    const id = route.params.id;
    const [d, e] = await Promise.all([read("get_deal", [id]), read("get_evidence", [id]), refreshClaimWindow()]);
    deal.value = d;
    evidence.value = (Array.isArray(e) ? e : []).map(item =>
      item.image ? { ...item, image: photoBytes(item.image) } : item
    );
    if (wallet.address) credit.value = await read("get_credit", [wallet.address]);
  } catch (error) {
    failed.value = readableError(error);
  } finally {
    loading.value = false;
  }
}

async function act(label, fn, done = "The contract is up to date.") {
  busy.value = label;
  try {
    await fn();
    if (label === "evidence") resetEvidence();
    notify("Recorded", done, "success");
    await load();
  } catch (error) {
    notifyError(error);
  } finally {
    busy.value = "";
  }
}

const fund = () =>
  act("fund", () => write("fund_deal", [deal.value.id], BigInt(deal.value.price)), `${fmtGen(deal.value.price)} is now held by the contract.`);

const ship = () =>
  act("ship", () => {
    if (!shipNote.value.trim()) throw new Error("Add the shipping note: courier and tracking number.");
    return write("mark_shipped", [deal.value.id, shipNote.value.trim()]);
  }, "The buyer can now confirm receipt.");

const confirm = () => act("confirm", () => write("confirm_receipt", [deal.value.id]), "Funds released to the seller.");

const releaseAfterClaimWindow = () =>
  act(
    "release",
    () => write("release_after_claim_window", [deal.value.id]),
    "The claim window closed without a dispute. The seller payout is credited."
  );

const claim = () =>
  act("claim", () => {
    if (claimReason.value.trim().length < 15) {
      throw new Error("Describe the problem in at least 15 characters.");
    }
    if (claimUrl.value.trim() && !/^https?:\/\//i.test(claimUrl.value.trim())) {
      throw new Error("Use a public HTTP or HTTPS evidence link.");
    }
    return write("open_claim", [deal.value.id, claimReason.value.trim(), claimUrl.value.trim()]);
  }, "Dispute opened. The seller has one hour to answer.").then(() => {
    claimStage.value = "write";
  });

const addEvidence = () =>
  act("evidence", () => {
    if (photo.value) return write("submit_photo", [deal.value.id, photo.value, evidenceNote.value.trim()]);
    if (!/^https?:\/\//i.test(evidenceUrl.value.trim())) {
      throw new Error("Evidence must be a public link that starts with http(s)://");
    }
    return write("submit_evidence", [deal.value.id, evidenceUrl.value.trim(), evidenceNote.value.trim()]);
  }, "Evidence added to the file.");

const resolve = () => act("resolve", () => write("resolve", [deal.value.id]), "Verdict filed. The appeal window is open.");

const appeal = () =>
  act("appeal", () => write("appeal", [deal.value.id], bond.value), "Appeal filed with the bond.").then(() => {
    appealConfirm.value = false;
  });

const resolveAppeal = () => act("appeal-resolve", () => write("resolve_appeal", [deal.value.id]), "Second verdict filed.");

const settle = () => act("settle", () => write("settle", [deal.value.id]), "Funds split per the verdict.");

const withdraw = () =>
  act("withdraw", async () => {
    await write("withdraw", []);
    credit.value = "0";
  }, "GEN sent to your wallet.");

const creditValue = computed(() => BigInt(credit.value || 0));

let clockInterval;
onMounted(() => {
  now.value = Math.floor(Date.now() / 1000);
  clockInterval = window.setInterval(() => {
    now.value = Math.floor(Date.now() / 1000);
  }, 1000);
  load();
});
onUnmounted(() => window.clearInterval(clockInterval));
watch(() => route.params.id, load);
watch(
  () => wallet.address,
  async () => {
    if (wallet.address) credit.value = await read("get_credit", [wallet.address]).catch(() => "0");
  }
);
</script>

<template>
  <div class="board">
    <div v-if="loading" class="loading"><Loader2 :size="14" class="spin" aria-hidden="true" /> Opening the docket…</div>

    <!-- Not found is a dead end without an exit; give the reader one. -->
    <div v-else-if="failed" class="not-found">
      <h1 class="page-title">No docket by that number.</h1>
      <p class="page-lede">{{ failed }}</p>
      <div class="actions">
        <RouterLink to="/deals" class="btn btn-primary">Open the deal book</RouterLink>
        <RouterLink to="/new-deal" class="btn btn-quiet">Write a deal</RouterLink>
      </div>
    </div>

    <template v-else-if="deal">
      <RouterLink to="/deals" class="back-link"><ArrowRight :size="13" aria-hidden="true" /> Deal book</RouterLink>

      <header class="docket-head">
        <div class="docket-idline">
          <span class="docket-no mono">{{ deal.id }}</span>
          <span class="status-badge" :class="statusOf(deal).tone">{{ statusOf(deal).label }}</span>
          <span class="docket-amount mono">{{ fmtGen(deal.price) }}{{ deal.buyer ? " held" : "" }}</span>
        </div>
        <h1 class="page-title">{{ deal.title }}</h1>
        <p class="page-lede">{{ deal.description }}</p>
        <a v-if="deal.listing_url" :href="deal.listing_url" target="_blank" rel="noreferrer" class="small docket-listing">
          Original listing
        </a>
      </header>

      <StatusTrack :status="deal.status" />
      <p v-if="claimSettingsError" role="alert" class="note">
        {{ claimSettingsError }}
        <button class="btn btn-small btn-quiet" :disabled="claimSettingsLoading" @click="refreshClaimWindow">Retry claim window</button>
      </p>

      <!-- The one thing every visitor asks first. -->
      <section class="next-step" :class="{ 'is-mine': nextStep?.mine }" aria-labelledby="next-title">
        <span class="eyebrow">Next step</span>
        <h2 id="next-title" class="next-title">{{ nextStep?.label }}</h2>
        <p class="next-detail">{{ nextStep?.detail }}</p>
        <p class="next-stakes">
          <Info :size="13" aria-hidden="true" />
          <span><strong>{{ role === "observer" ? "Observer" : role === "seller" ? "You are the seller" : "You are the buyer" }}.</strong> {{ stakes }}</span>
        </p>

        <div class="next-actions">
          <!-- draft: buyer locks -->
          <template v-if="deal.status === 'draft' && wallet.address && role !== 'seller'">
            <button class="btn btn-stamp btn-lg" :disabled="busy === 'fund'" @click="fund">
              {{ busy === "fund" ? "Locking…" : `Lock ${fmtGen(deal.price)}` }}
            </button>
            <span class="small">A wallet signature moves the money into the contract.</span>
          </template>
          <template v-else-if="deal.status === 'draft' && !wallet.address">
            <span class="small">Connect a wallet to lock the price as the buyer.</span>
          </template>

          <!-- funded: seller ships -->
          <template v-if="deal.status === 'funded' && role === 'seller'">
            <label class="field field-inline">
              <span>Courier and tracking number</span>
              <input v-model="shipNote" class="mono" placeholder="DHL 1234567890" />
            </label>
            <button class="btn btn-primary" :disabled="busy === 'ship'" @click="ship">
              {{ busy === "ship" ? "Saving…" : "Mark as shipped" }}
            </button>
          </template>

          <!-- shipped: buyer confirms -->
          <template v-if="deal.status === 'shipped' && role === 'buyer'">
            <button class="btn btn-primary" :disabled="busy === 'confirm'" @click="confirm">
              {{ busy === "confirm" ? "Releasing…" : "Goods received, release funds" }}
            </button>
          </template>

          <template v-if="deal.status === 'shipped' && role === 'seller' && claimWindowClosed">
            <button class="btn btn-primary" :disabled="busy === 'release'" @click="releaseAfterClaimWindow">
              {{ busy === "release" ? "Releasing…" : "Release seller payout" }}
            </button>
            <span class="small">The contract checks that the deal is still shipped, undisputed, and past its {{ claimWindowLabel }} claim window.</span>
          </template>

          <!-- claimed: anyone may trigger the verdict -->
          <template v-if="deal.status === 'claimed'">
            <button
              class="btn btn-primary"
              :disabled="!responseReady || busy === 'resolve'"
              @click="resolve"
            >
              {{ busy === "resolve" ? "Weighing evidence…" : "Ask the assessor for a verdict" }}
            </button>
            <span v-if="!responseReady" class="small">
              Opens in {{ countdown(Number(deal.claimed_at) + 3600) }}, once the seller's reply window closes.
            </span>
          </template>

          <!-- resolved: appeal or release -->
          <template v-if="deal.status === 'resolved'">
            <template v-if="!appealConfirm">
              <button
                v-if="appealOpen && (role === 'buyer' || role === 'seller')"
                class="btn btn-quiet"
                @click="appealConfirm = true"
              >
                Appeal this verdict
              </button>
              <button v-if="settleReady" class="btn btn-primary" :disabled="busy === 'settle'" @click="settle">
                {{ busy === "settle" ? "Splitting funds…" : "Release funds per the verdict" }}
              </button>
            </template>
            <div v-else class="confirm-block">
              <span class="eyebrow">Appeal · this cannot be undone</span>
              <p>
                You are filing an appeal against the verdict and paying a bond of
                <strong class="mono">{{ fmtGen(bond) }}</strong> (5% of the price). The file is re-read
                from the start. If the verdict changes, the bond returns to you; if it stands, the bond
                goes to the other side. Appeal closes in {{ countdown(deal.appeal_deadline) }}.
              </p>
              <div class="actions">
                <button class="btn btn-stamp" :disabled="busy === 'appeal'" @click="appeal">
                  {{ busy === "appeal" ? "Filing…" : `Pay ${fmtGen(bond)} and file the appeal` }}
                </button>
                <button class="btn btn-quiet" :disabled="busy === 'appeal'" @click="appealConfirm = false">
                  Keep the verdict
                </button>
              </div>
            </div>
          </template>

          <!-- appealed -->
          <template v-if="deal.status === 'appealed'">
            <button class="btn btn-primary" :disabled="busy === 'appeal-resolve'" @click="resolveAppeal">
              {{ busy === "appeal-resolve" ? "Re-reading…" : "Decide the appeal" }}
            </button>
          </template>

          <!-- credit -->
          <template v-if="creditValue > 0n">
            <button class="btn btn-primary" :disabled="busy === 'withdraw'" @click="withdraw">
              {{ busy === "withdraw" ? "Withdrawing…" : `Withdraw ${fmtGen(credit)}` }}
            </button>
          </template>
        </div>
      </section>

      <template v-if="deal.claim_reason">
        <section class="section">
          <h2 class="section-title">The claim</h2>
          <p class="claim-reason">{{ deal.claim_reason }}</p>
          <p v-if="deal.status === 'appealed'" class="note mt-24">
            Under appeal by the
            {{ deal.appellant?.toLowerCase() === deal.buyer?.toLowerCase() ? "buyer" : "seller" }}.
            The assessor re-reads the file against the first verdict.
          </p>
          <p v-if="deal.status === 'claimed'" class="note mt-24">
            The seller can still answer for {{ countdown(Number(deal.claimed_at) + 3600) }}. The
            assessor can decide once that window closes.
          </p>
        </section>
      </template>

      <section class="section">
        <div class="section-bar">
          <h2 class="section-title">Evidence</h2>
          <span class="mono section-meta">{{ evidenceSlots.used }} / 6 filed</span>
        </div>
        <EvidenceList :items="evidence" :me="wallet.address || ''" />

        <p v-if="deal.assessment_images" class="small mt-24">Images in the assessment · {{ deal.assessment_images }}</p>
        <template v-if="deal.status === 'claimed'">
          <div v-if="role !== 'observer'" class="sheet mt-24">
            <span class="eyebrow">
              Add evidence · {{ evidenceSlots.left }} of your 3 slots left
            </span>
            <div v-if="deal.max_photo_bytes && !evidenceUrl.trim()" class="field">
              <label v-if="!photo">
                <span>Photo from your device</span>
                <input type="file" accept="image/jpeg,image/png,image/webp" :disabled="preparing || !!busy || !evidenceSlots.left" @change="selectPhoto" />
              </label>
              <span v-if="preparing" role="status">Preparing preview…</span>
              <span v-if="photoError" role="alert">{{ photoError }}</span>
              <template v-if="photo">
                <img :src="photoPreview(photo)" alt="Photo that will be published" style="max-width: 100%; max-height: 280px; object-fit: contain" />
                <span class="small">JPEG · {{ (photo.length / 1024).toFixed(1) }} KiB</span>
                <button type="button" class="btn btn-quiet" :disabled="!!busy" @click="photo = null">Remove photo</button>
              </template>
              <span class="hint">Photos are compressed locally and published permanently on-chain. Check the preview for private details. Only your first uploaded photo enters the assessment.</span>
            </div>
            <label v-if="!photo && !preparing" class="field">
              <span>{{ deal.max_photo_bytes ? "Or use a public link" : "Public link" }}</span>
              <input v-model="evidenceUrl" maxlength="300" placeholder="https://…/parcel-photo.jpg" />
              <span class="hint">For photos, use a direct PNG or JPEG link under 2 MB that opens without signing in.</span>
            </label>
            <label class="field">
              <span>Short note</span>
              <input v-model="evidenceNote" maxlength="300" placeholder="Photo of the parcel as it was opened" />
            </label>
            <button
              class="btn btn-primary"
              :disabled="!!busy || preparing || (!photo && !evidenceUrl.trim()) || evidenceSlots.left === 0 || evidenceSlots.dealLeft === 0"
              @click="addEvidence"
            >
              {{ busy === "evidence" ? "Sending…" : "Add to the file" }}
            </button>
          </div>
          <p v-else class="small mt-24">
            Only the two parties can add evidence. Everything they file appears here.
          </p>
        </template>
      </section>

      <section
        v-if="deal.status === 'resolved' || deal.status === 'appealed' || deal.status === 'settled'"
        class="section"
      >
        <h2 class="section-title">Verdict</h2>
        <div class="verdict-grid">
          <VerdictStamp :deal="deal" />
          <div class="ledger">
            <div class="ledger-row">
              <span class="label">Assessor</span><span class="leader"></span>
              <span class="value">GenVM · web + LLM</span>
            </div>
            <div v-if="deal.resolved_at" class="ledger-row">
              <span class="label">Decided</span><span class="leader"></span>
              <span class="value">{{ fmtDate(deal.resolved_at) }}</span>
            </div>
            <div v-if="deal.appeal_deadline" class="ledger-row">
              <span class="label">Appeal closes</span><span class="leader"></span>
              <span class="value">{{ fmtDate(deal.appeal_deadline) }}</span>
            </div>
            <div class="ledger-row">
              <span class="label">Appeals filed</span><span class="leader"></span>
              <span class="value">{{ deal.appeals }}×</span>
            </div>
            <div v-if="Number(deal.payout_seller) || Number(deal.payout_buyer)" class="ledger-row">
              <span class="label">Paid out</span><span class="leader"></span>
              <span class="value">seller {{ fmtGen(deal.payout_seller) }} · buyer {{ fmtGen(deal.payout_buyer) }}</span>
            </div>
          </div>
        </div>
      </section>

      <section class="section">
        <h2 class="section-title">Deal record</h2>
        <div class="ledger">
          <div class="ledger-row">
            <span class="label">Seller</span><span class="leader"></span>
            <span class="value">{{ shortAddr(deal.seller) }}{{ role === "seller" ? " · you" : "" }}</span>
          </div>
          <div class="ledger-row">
            <span class="label">Buyer</span><span class="leader"></span>
            <span class="value">{{ deal.buyer ? `${shortAddr(deal.buyer)}${role === "buyer" ? " · you" : ""}` : "not locked yet" }}</span>
          </div>
          <div class="ledger-row">
            <span class="label">Created</span><span class="leader"></span>
            <span class="value">{{ fmtDate(deal.created_at) }}</span>
          </div>
          <div class="ledger-row">
            <span class="label">Ship by</span><span class="leader"></span>
            <span class="value">{{ fmtDate(deal.ship_by) }}</span>
          </div>
          <div v-if="deal.shipped_at" class="ledger-row">
            <span class="label">Shipped</span><span class="leader"></span>
            <span class="value">{{ fmtDate(deal.shipped_at) }}</span>
          </div>
          <div v-if="deal.shipping_note" class="ledger-row">
            <span class="label">Shipping note</span><span class="leader"></span>
            <span class="value">{{ deal.shipping_note }}</span>
          </div>
          <div v-if="deal.claimed_at" class="ledger-row">
            <span class="label">Dispute opened</span><span class="leader"></span>
            <span class="value">{{ fmtDate(deal.claimed_at) }}</span>
          </div>
          <div v-if="deal.settled_at" class="ledger-row">
            <span class="label">Settled</span><span class="leader"></span>
            <span class="value">{{ fmtDate(deal.settled_at) }}</span>
          </div>
          <div v-if="Number(deal.payout_seller)" class="ledger-row">
            <span class="label">Paid to seller</span><span class="leader"></span>
            <span class="value">{{ fmtGen(deal.payout_seller) }}</span>
          </div>
          <div v-if="Number(deal.payout_buyer)" class="ledger-row">
            <span class="label">Returned to buyer</span><span class="leader"></span>
            <span class="value">{{ fmtGen(deal.payout_buyer) }}</span>
          </div>
          <div v-if="deal.fee_paid" class="ledger-row">
            <span class="label">Platform fee</span><span class="leader"></span>
            <span class="value">{{ fmtGen(deal.fee_paid) }}</span>
          </div>
          <div class="ledger-row">
            <span class="label">Your contract balance</span><span class="leader"></span>
            <span class="value">{{ wallet.address ? fmtGen(credit) : "connect a wallet" }}</span>
          </div>
        </div>
      </section>

      <!-- A dispute is the one action that stops someone else's money. It gets
           its own sheet, its own stake line, and a confirm that echoes the claim. -->
      <section
        v-if="deal.status === 'shipped' && role === 'buyer' && claimDeadline !== null && !claimWindowClosed"
        class="section dispute-block"
      >
        <h2 class="section-title">Something wrong with the goods?</h2>
        <p class="section-lede">
          Opening a dispute freezes the {{ fmtGen(deal.price) }} in the contract. No one can withdraw
          it until a verdict is filed or the parties settle. You have
          {{ countdown(claimDeadline, now) }} of the {{ claimWindowLabel }} window left.
        </p>

        <template v-if="claimStage === 'write'">
          <label class="field">
            <span>What is wrong</span>
            <textarea
              v-model="claimReason"
              maxlength="700"
              placeholder="Size 40 arrived, the listing said 42. Yellow stain on the front."
            ></textarea>
            <span class="hint">Minimum 15 characters. The assessor reads exactly this sentence.</span>
          </label>
          <label class="field">
            <span>First evidence link (optional)</span>
            <input v-model="claimUrl" maxlength="300" placeholder="https://…/parcel-photo.jpg" />
            <span v-if="deal.max_photo_bytes" class="hint">To upload a photo from your device, open the claim first, then add it under Evidence.</span>
          </label>
          <button
            class="btn btn-stamp"
            :disabled="claimReason.trim().length < 15"
            @click="claimStage = 'confirm'"
          >
            Review the claim
          </button>
          <p v-if="claimReason.trim().length < 15" class="small mt-24">
            A claim needs at least 15 characters before it can be reviewed.
          </p>
        </template>

        <div v-else class="confirm-block">
          <span class="eyebrow">Confirm · this freezes {{ fmtGen(deal.price) }}</span>
          <p class="claim-preview">“{{ claimReason.trim() }}”</p>
          <div class="ledger">
            <div class="ledger-row">
              <span class="label">Freezes</span><span class="leader"></span>
              <span class="value">{{ fmtGen(deal.price) }}</span>
            </div>
            <div class="ledger-row">
              <span class="label">Seller must answer within</span><span class="leader"></span>
              <span class="value">1 hour</span>
            </div>
            <div class="ledger-row">
              <span class="label">Evidence</span><span class="leader"></span>
              <span class="value">{{ claimUrl.trim() ? "1 link attached" : "none attached yet" }}</span>
            </div>
          </div>
          <div class="actions mt-24">
            <button class="btn btn-stamp" :disabled="busy === 'claim'" @click="claim">
              {{ busy === "claim" ? "Opening…" : "Open the dispute" }}
            </button>
            <button class="btn btn-quiet" :disabled="busy === 'claim'" @click="claimStage = 'write'">
              Edit the claim
            </button>
          </div>
        </div>
      </section>
    </template>
  </div>
</template>
