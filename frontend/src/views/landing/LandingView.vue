<script setup>
import { computed, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";
import { ArrowRight, ArrowUpRight } from "lucide-vue-next";
import HeroDocket from "../../components/landing/HeroDocket.vue";
import SealStage from "../../components/landing/SealStage.vue";
import EvidenceList from "../../components/EvidenceList.vue";
import VerdictStamp from "../../components/VerdictStamp.vue";
import { read, wallet } from "../../services/genlayer";
import { fmtGen } from "../../services/format";
import { useReveal } from "../../lib/animate";

useReveal(".landing");

const stats = ref(null);

const sampleVerdict = {
  id: "D-014",
  liable: "seller",
  refund_bps: 10000,
  reason_codes: "not_as_described",
  appeals: 0,
  appeal_bond: "0",
};

const sampleEvidence = [
  {
    role: "buyer",
    at: "",
    note: "Photo taken while unboxing. The lining is torn at the seam, not mentioned in the listing.",
    url: "https://example.evidence/rembug/parcel-unboxed",
  },
  {
    role: "seller",
    at: "",
    note: "Listing said printed, not faded. I shipped it new and folded, in the same parcel.",
    url: "https://example.evidence/rembug/original-listing",
  },
];

// Each scenario answers one question a real trader asks before opening a docket.
const scenarios = [
  {
    question: "Will they actually ship?",
    role: "Pre-orders",
    title: "Paid up front, ships in May",
    body: "Merch, zines, band shirts. The money sits in the contract until the parcel is confirmed, so a missed week has a consequence instead of an apology.",
  },
  {
    question: "What if it arrives wrong?",
    role: "COD and thrift",
    title: "Sold over a chat group",
    body: "Home coffee, tray bakes, cuttings, used trainers. You write the flaws in the listing; the assessor compares the goods with the words you wrote.",
  },
  {
    question: "Can I be held to this?",
    role: "Buy-for-me",
    title: "Someone buys on your behalf",
    body: "A personal shopper in another city takes the cost and a fee. If it breaks on the way back, the evidence decides who carries the loss.",
  },
];

const beats = [
  { k: "Write", v: "A seller records the promise, the flaws, and the shipping deadline. No money yet." },
  { k: "Lock", v: "The buyer sends the price into the contract. The seller ships knowing it is really there." },
  { k: "Confirm", v: "The buyer confirms, and the money releases on its own. After the configured claim window, anyone can submit a release transaction if no claim was opened." },
  { k: "Claim", v: "If the goods are wrong, the buyer freezes the money and both sides file public evidence." },
  { k: "Verdict", v: "An assessor reads the file, sets the split, and the contract pays it out." },
];

const faq = [
  {
    q: "Who decides a dispute?",
    a: "The GenLayer assessor: a model run by several independent validators that must agree on who is liable and on the refund range. Not an admin, not us.",
  },
  {
    q: "What does it cost?",
    a: "1% of the seller's portion, capped at 5%, and only from money that is actually paid out. A refund is never charged a fee.",
  },
  {
    q: "What if I disagree with the verdict?",
    a: "Appeal within 3 days with a bond of 5% of the price. If the verdict changes, the bond comes back. If it stands, the bond goes to the other side.",
  },
  {
    q: "Does Rembug hold my keys or my money?",
    a: "Neither. The contract holds the money, and your wallet signs every transaction. Rembug only reads and writes the public contract on Studionet.",
  },
  {
    q: "What if the seller disappears?",
    a: "After a claim the seller has one hour; then anyone can trigger the verdict. Funds stay in the contract until there is a decision.",
  },
];

const opened = ref(-1);
function openFaq(index, event) {
  const target = event.target;
  if (!target.open) return;
  opened.value = index;
  document.querySelectorAll(".faq-item").forEach((item) => {
    if (item !== target) item.open = false;
  });
}

const escrowLabel = computed(() => {
  if (!stats.value) return "—";
  return fmtGen(stats.value.escrowed);
});

onMounted(async () => {
  try {
    const s = await read("get_stats");
    stats.value = { deals: Number(s.deals), escrowed: Number(s.escrowed) };
  } catch {
    stats.value = null;
  }
});
</script>

<template>
  <div class="landing">
    <!-- The cover pairs the promise with its seal. The worked docket follows
         on paper, with enough room to read every field. -->
    <section class="hero on-cover" aria-labelledby="hero-title">
      <div class="hero-argument">
        <span class="hero-eyebrow"><span class="dot" aria-hidden="true"></span>Built for chat deals</span>
        <h1 id="hero-title" class="hero-h1">
          The money waits until the <em>goods arrive</em>.
        </h1>
        <p class="hero-lede">
          A deal book for trades too small for a marketplace and too expensive to lose. The buyer's
          money is held by a contract, the seller's promise is on record, and when the goods do not
          match, evidence decides the split.
        </p>

        <div class="hero-cta">
          <RouterLink to="/new-deal" class="btn btn-primary btn-lg">
            Write a deal <ArrowUpRight :size="16" aria-hidden="true" />
          </RouterLink>
          <RouterLink to="/deals" class="btn btn-quiet btn-lg">Open the deal book</RouterLink>
        </div>

        <div class="hero-facts">
          <div class="hero-fact">
            <span class="k">Deals on record</span>
            <span class="v">{{ stats ? String(stats.deals).padStart(2, "0") : "—" }}</span>
          </div>
          <div class="hero-fact">
            <span class="k">Held by the contract</span>
            <span class="v">{{ escrowLabel }}</span>
          </div>
          <div class="hero-fact">
            <span class="k">Platform fee</span>
            <span class="v">1%</span>
          </div>
        </div>
      </div>

      <div class="hero-visual">
        <SealStage />
        <div class="hero-sequence mono" aria-hidden="true">
          <span>Promise recorded</span><span class="sequence-rule"></span><span>Deal sealed</span>
        </div>
      </div>
    </section>

    <!-- What the hero just showed, said plainly once. -->
    <section class="seal-legend" aria-labelledby="seal-title">
      <div class="seal-legend-copy">
        <span class="mono seal-legend-k">A page from the deal book</span>
        <h2 id="seal-title" class="chapter-title">A promise.<br />A record.<br /><em>A fair outcome.</em></h2>
        <p>
          Every docket keeps the original promise and the money in the same place. If the goods
          do not match, an assessor reads the evidence and sets the split. The contract carries it out.
        </p>
      </div>
      <HeroDocket />
    </section>

    <!-- WHY THIS EXISTS: one contrast, not four rows of theory. -->
    <section id="why" class="why" aria-labelledby="why-title">
      <h2 id="why-title" class="why-title">A transfer is a promise. A docket is a record.</h2>
      <div class="why-pair">
        <div class="why-side">
          <span class="mono why-k">Today</span>
          <p>You pay first. The only proof of what was agreed lives in a chat screenshot, and the money is already gone.</p>
        </div>
        <div class="why-side is-ours">
          <span class="mono why-k">With Rembug</span>
          <p>The price sits in the contract. The words you both agreed on are the file the assessor reads. A verdict moves the money.</p>
        </div>
      </div>
      <p class="why-note">
        Not a legal institution and not an insurer. A verdict is the parties' agreement, executed
        by a contract. GEN on Studionet carries no monetary value.
      </p>
    </section>

    <!-- HOW: five beats, each one a real contract call. -->
    <section id="how" class="how" aria-labelledby="how-title">
      <header class="how-head">
        <h2 id="how-title" class="chapter-title">Five beats, one record.</h2>
        <p class="chapter-lede">
          Each side can only do their own part. Nobody — not the seller, not the buyer, not us —
          can move the money alone.
        </p>
      </header>
      <ol class="beats">
        <li v-for="(beat, index) in beats" :key="beat.k" class="beat" data-reveal :data-delay="index * 70">
          <span class="beat-k mono">{{ beat.k }}</span>
          <span class="beat-v">{{ beat.v }}</span>
        </li>
      </ol>
      <div class="ledger how-ledger">
        <div class="ledger-row">
          <span class="label">Money held from the buyer</span><span class="leader"></span>
          <span class="value">100% of the price</span>
        </div>
        <div class="ledger-row">
          <span class="label">Released by</span><span class="leader"></span>
          <span class="value">confirm · settle · withdraw</span>
        </div>
        <div class="ledger-row">
          <span class="label">Refund range a verdict can set</span><span class="leader"></span>
          <span class="value">0–100%</span>
        </div>
      </div>
    </section>

    <!-- THE DISPUTE: the part people actually fear, shown as a real file. -->
    <section id="evidence" class="evidence-chapter" aria-labelledby="ev-title">
      <div class="ev-copy">
        <h2 id="ev-title" class="chapter-title">When it goes wrong, the file does the talking.</h2>
        <p class="chapter-lede">
          A claim opens with a sentence. Both sides then add public links — photos, video, the
          original listing — up to three each. The assessor opens the links instead of trusting a
          summary, and the reason codes it returns are fixed.
        </p>
        <div class="docket-file" data-reveal>
          <div class="file-head mono">
            <span>File · D-014</span>
            <span>2 of 6 evidence slots used</span>
          </div>
          <div class="file-body">
            <EvidenceList :items="sampleEvidence" :columns="2" />
          </div>
          <p class="file-foot mono">Worked example, built to show the shape of a real dispute file.</p>
        </div>
      </div>

      <div class="ev-side">
        <VerdictStamp :deal="sampleVerdict" />
        <div class="ledger ev-ledger">
          <div class="ledger-row">
            <span class="label">Seller must answer within</span><span class="leader"></span>
            <span class="value">1 hour</span>
          </div>
          <div class="ledger-row">
            <span class="label">Appeal window</span><span class="leader"></span>
            <span class="value">3 days · 5% bond</span>
          </div>
          <div class="ledger-row">
            <span class="label">Validator agreement</span><span class="leader"></span>
            <span class="value">liability ±5%</span>
          </div>
          <div class="ledger-row">
            <span class="label">Split granularity</span><span class="leader"></span>
            <span class="value">5% steps</span>
          </div>
        </div>
      </div>
    </section>

    <!-- WHEN IT MAKES SENSE: three situations, each framed as the doubt. -->
    <section id="when" class="when" aria-labelledby="when-title">
      <h2 id="when-title" class="chapter-title">Use it when trust has to be earned first.</h2>
      <div class="scenarios">
        <article v-for="(item, i) in scenarios" :key="item.role" class="scenario" data-reveal :data-delay="i * 60">
          <span class="scenario-q">{{ item.question }}</span>
          <span class="mono scenario-tag">{{ item.role }}</span>
          <h3>{{ item.title }}</h3>
          <p>{{ item.body }}</p>
        </article>
      </div>
      <p class="not-for">
        <strong>Not for</strong> banned goods, cash hand-offs with no delivery to prove, or anything
        that needs a court's ruling.
      </p>
    </section>

    <!-- FAQ -->
    <section id="questions" class="faq-chapter" aria-labelledby="faq-title">
      <h2 id="faq-title" class="chapter-title">The questions that come up first.</h2>
      <div class="faq">
        <details
          v-for="(item, index) in faq"
          :key="item.q"
          class="faq-item"
          :open="index === opened"
          @toggle="openFaq(index, $event)"
        >
          <summary>
            <span>{{ item.q }}</span>
            <span class="faq-sign mono" aria-hidden="true">+</span>
          </summary>
          <p>{{ item.a }}</p>
        </details>
      </div>
    </section>

    <section class="closing" aria-labelledby="closing-title">
      <h2 id="closing-title" class="closing-title">
        Write the promise.<br />Lock the money.<br />Let the evidence work.
      </h2>
      <div class="closing-actions">
        <RouterLink to="/new-deal" class="btn btn-primary btn-lg">
          Write a deal <ArrowRight :size="16" aria-hidden="true" />
        </RouterLink>
        <RouterLink to="/rules" class="btn btn-quiet btn-lg">Read the rules</RouterLink>
      </div>
      <p class="small">
        <template v-if="wallet.address">Signed in. </template>Every page reads without a wallet;
        only signing needs one.
      </p>
    </section>
  </div>
</template>
