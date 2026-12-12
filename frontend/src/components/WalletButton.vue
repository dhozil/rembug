<script setup>
import { computed, onMounted, reactive, ref } from "vue";
import { Check, CircleAlert, Link2, Loader2, LogOut, Wallet } from "lucide-vue-next";
import { read, readableError, wallet, write, connectWallet, disconnectWallet } from "../services/genlayer";
import { fmtGen, shortAddr } from "../services/format";
import { notify, notifyError } from "../services/toast";

const open = ref(false);
const busy = reactive({ connect: false, withdraw: false });
const credit = ref("0");
const copied = ref("");

const label = computed(() => {
  if (busy.connect || wallet.connecting) return "Connecting…";
  if (wallet.address) return shortAddr(wallet.address);
  return "Connect wallet";
});

const creditValue = computed(() => BigInt(credit.value || 0));

async function refreshCredit() {
  if (!wallet.address) {
    credit.value = "0";
    return;
  }
  try {
    credit.value = await read("get_credit", [wallet.address]);
  } catch {
    credit.value = "0";
  }
}

async function connect() {
  busy.connect = true;
  await connectWallet();
  busy.connect = false;
  if (wallet.address) {
    open.value = true;
    notify(
      "Wallet connected",
      `${shortAddr(wallet.address)} can now sign transactions on Studionet.`,
      "success"
    );
    await refreshCredit();
  }
}

async function withdraw() {
  busy.withdraw = true;
  try {
    await write("withdraw", []);
    notify("Balance withdrawn", "GEN was sent to your wallet.", "success");
    await refreshCredit();
  } catch (error) {
    notifyError(error, "Could not withdraw the balance");
  } finally {
    busy.withdraw = false;
  }
}

async function copyAddress() {
  try {
    await navigator.clipboard.writeText(wallet.address);
    copied.value = "Address copied.";
  } catch {
    copied.value = "Copy it by hand from the line below.";
  }
}

function close() {
  open.value = false;
  copied.value = "";
}

function signOut() {
  disconnectWallet();
  close();
  credit.value = "0";
  notify("Wallet disconnected", "You can connect again at any time.", "info");
}

onMounted(() => {
  if (wallet.address) refreshCredit();
});
</script>

<template>
  <div class="wallet">
    <button
      v-if="!wallet.address"
      class="btn btn-primary btn-small"
      :disabled="busy.connect || wallet.connecting"
      @click="connect"
    >
      <Loader2 v-if="busy.connect || wallet.connecting" :size="14" class="spin" aria-hidden="true" />
      <Wallet v-else :size="14" aria-hidden="true" />
      {{ label }}
    </button>

    <button
      v-else
      class="btn btn-quiet btn-small mono wallet-chip"
      :aria-expanded="open"
      aria-haspopup="dialog"
      @click="open = !open"
    >
      <span class="dot"></span>
      {{ label }}
    </button>

    <div v-if="wallet.error && !wallet.address" class="wallet-error" role="alert">
      <CircleAlert :size="14" aria-hidden="true" />
      <span>{{ wallet.error }}</span>
    </div>

    <div v-if="open && wallet.address" class="wallet-panel" role="dialog" aria-label="Wallet">
      <span class="eyebrow">Wallet connected</span>
      <p class="mono wallet-address">{{ wallet.address }}</p>
      <div class="ledger">
        <div class="ledger-row">
          <span class="label">Contract balance</span>
          <span class="leader"></span>
          <span class="value">{{ fmtGen(credit) }}</span>
        </div>
        <div class="ledger-row">
          <span class="label">Network</span>
          <span class="leader"></span>
          <span class="value">Studionet · 61999</span>
        </div>
      </div>

      <div class="wallet-actions">
        <button
          class="btn btn-small btn-primary"
          :disabled="creditValue === 0n || busy.withdraw"
          @click="withdraw"
        >
          <Loader2 v-if="busy.withdraw" :size="14" class="spin" aria-hidden="true" />
          <Check v-else :size="14" aria-hidden="true" />
          {{ busy.withdraw ? "Withdrawing…" : "Withdraw to wallet" }}
        </button>
        <button class="btn btn-small btn-quiet" @click="copyAddress">
          <Link2 :size="14" aria-hidden="true" />
          Copy address
        </button>
        <button class="btn btn-small btn-quiet" @click="signOut">
          <LogOut :size="14" aria-hidden="true" />
          Disconnect
        </button>
      </div>
      <p v-if="copied" class="small">{{ copied }}</p>
      <p v-if="wallet.error" class="error-note">{{ wallet.error }}</p>
      <p class="small">
        Rembug never holds your keys. Every signature happens in your wallet, and network fees
        are shown before you confirm.
      </p>
      <button class="linkish" @click="close">Close</button>
    </div>
  </div>
</template>
