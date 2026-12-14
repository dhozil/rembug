import { computed, reactive } from "vue";
import { createClient, isSuccessful } from "genlayer-js";
import { studionet } from "genlayer-js/chains";
import { notify } from "./toast";

// Keep unversioned links on their original contract. Never take arbitrary addresses from a URL.
const PHOTO_ADDRESS = "0x1cdE453e240f2b2855935968B55D8D7ad785FdC7";
const ORIGINAL_ADDRESS = "0x59F76546569a9E8F8e9390222837c329c3210716";
const book = new URLSearchParams(window.location.search).get("book");
export const CONTRACT_ADDRESS = book === "photos" ? PHOTO_ADDRESS
  : book === "original" ? ORIGINAL_ADDRESS
  : import.meta.env.VITE_REMBUG_ADDRESS || ORIGINAL_ADDRESS;
export const photoBook = CONTRACT_ADDRESS.toLowerCase() === PHOTO_ADDRESS.toLowerCase();

export const EXPLORER = "https://explorer-studio.genlayer.com";
export const CHAIN = studionet;

const STUDIO_CHAIN_PARAMS = {
  chainId: `0x${studionet.id.toString(16)}`,
  chainName: "GenLayer Studionet",
  nativeCurrency: { name: "GEN", symbol: "GEN", decimals: 18 },
  rpcUrls: ["https://studio.genlayer.com/api"],
  blockExplorerUrls: [EXPLORER],
};

export const readClient = createClient({ chain: CHAIN });

export const wallet = reactive({
  address: null,
  connecting: false,
  error: "",
  chainId: null,
});

export const isConnected = computed(() => Boolean(wallet.address));

let writeClient = null;
let listenersBound = false;

function syncAddress(next) {
  const address = next?.[0] || null;
  if (address === wallet.address) return;
  wallet.address = address;
  writeClient = null;
  if (!address) {
    notify("Wallet disconnected", "The account in your wallet changed. Reconnect to sign transactions.", "info");
  }
}

function bindWalletEvents() {
  if (listenersBound || !window.ethereum?.on) return;
  listenersBound = true;
  window.ethereum.on("accountsChanged", (accounts) => syncAddress(accounts));
  window.ethereum.on("chainChanged", () => {
    writeClient = null;
  });
}

function ensureStudioChain() {
  return window.ethereum.request({ method: "eth_chainId" }).then(async (current) => {
    if (Number.parseInt(current, 16) === CHAIN.id) return;
    try {
      await window.ethereum.request({
        method: "wallet_switchEthereumChain",
        params: [{ chainId: `0x${CHAIN.id.toString(16)}` }],
      });
    } catch (switchError) {
      if (switchError?.code === 4902) {
        await window.ethereum.request({
          method: "wallet_addEthereumChain",
          params: [STUDIO_CHAIN_PARAMS],
        });
      } else {
        throw switchError;
      }
    }
  });
}

export async function connectWallet() {
  wallet.error = "";
  if (!window.ethereum) {
    wallet.error = "No EVM wallet found. Install MetaMask or another wallet.";
    return;
  }
  wallet.connecting = true;
  try {
    bindWalletEvents();
    const accounts = await window.ethereum.request({ method: "eth_requestAccounts" });
    const address = accounts?.[0];
    if (!address) throw new Error("The wallet returned no address.");

    await ensureStudioChain();

    wallet.address = address;
    wallet.chainId = CHAIN.id;
    writeClient = null;
  } catch (error) {
    wallet.error = readableError(error);
  } finally {
    wallet.connecting = false;
  }
}

export function disconnectWallet() {
  wallet.address = null;
  writeClient = null;
}

/**
 * Restores an already-authorised account without prompting. `eth_accounts`
 * never opens a wallet popup, so a returning visitor is never asked twice and
 * we never race a competing EVM request.
 */
export async function restoreSession() {
  if (!window.ethereum?.request || wallet.address) return;
  try {
    bindWalletEvents();
    const accounts = await window.ethereum.request({ method: "eth_accounts" });
    if (accounts?.[0]) {
      wallet.address = accounts[0];
      wallet.chainId = CHAIN.id;
      writeClient = null;
    }
  } catch {
    /* a locked or missing wallet is not an error: reads still work */
  }
}

/** Reads another wallet's balance so the UI never asks for its own address. */
export async function creditOf(address) {
  if (!address) return "0";
  try {
    return await read("get_credit", [address]);
  } catch {
    return "0";
  }
}

export async function read(functionName, args = []) {
  return readClient.readContract({
    address: CONTRACT_ADDRESS,
    functionName,
    args,
  });
}

function getWriteClient() {
  if (!wallet.address) {
    const error = new Error("Connect a wallet first to send a transaction.");
    error.code = "NO_WALLET";
    throw error;
  }
  if (!writeClient) {
    writeClient = createClient({
      chain: CHAIN,
      account: wallet.address,
      provider: window.ethereum,
    });
  }
  return writeClient;
}

export async function write(functionName, args = [], value = 0n, { onSubmitted } = {}) {
  const client = getWriteClient();
  const fees = await client.estimateTransactionFeesForWrite({
    address: CONTRACT_ADDRESS,
    functionName,
    args,
    value,
  });
  const hash = await client.writeContract({
    address: CONTRACT_ADDRESS,
    functionName,
    args,
    value,
    fees,
  });
  onSubmitted?.(hash);
  return waitForWrite(hash);
}

export async function waitForWrite(hash) {
  const receipt = await readClient.waitForTransactionReceipt({
    hash,
    waitUntil: "finalized",
    interval: 4000,
    retries: 90,
  });
  assertExecuted(receipt);
  return receipt;
}

function assertExecuted(receipt) {
  if (isSuccessful(receipt)) return;
  const consensus = receipt?.consensus_data || receipt?.consensusData;
  const leaders = consensus?.leader_receipt || consensus?.leaderReceipt;
  const leader = Array.isArray(leaders) ? leaders[0] : leaders;
  const result = leader?.execution_result || leader?.executionResult;
  const stderr = leader?.genvm_result?.stderr || leader?.genvmResult?.stderr || "";
  const payload = leader?.result?.payload || "";
  const error = new Error(readableError(stderr || payload || result || "Contract execution failed."));
  error.code = "EXECUTION_FAILED";
  throw error;
}

export function readableError(error) {
  if (error?.code === "NO_WALLET") {
    return "Connect a wallet first — this transaction needs your signature.";
  }
  const raw =
    typeof error === "string"
      ? error
      : error?.shortMessage || error?.message || error?.reason || String(error);
  // A docket number that does not exist is the most common failure by far.
  if (/missing or invalid parameters|could not decode|invalid argument|invalid params/i.test(raw)) {
    return "That docket number does not exist on this contract. Check the number, or open the deal book to look it up.";
  }
  const expected = raw.match(/\[EXPECTED\]\s*([^"\\\n]+)/);
  if (expected) return humanize(expected[1].trim());
  if (/user rejected|denied transaction|User denied/i.test(raw)) return "Transaction cancelled in your wallet.";
  if (/insufficient funds|does not have enough funds/i.test(raw)) return "Not enough GEN to cover network fees.";
  if (/fees are required/i.test(raw)) return "Network fees were not ready. Try again.";
  if (/HTTP 429|rate limit/i.test(raw)) return "The network is busy. Wait a moment and try again.";
  if (/failed to fetch|networkerror|timeout/i.test(raw)) {
    return "Could not reach Studionet. Check your connection and try again.";
  }
  if (/execution_result.*ERROR|execution failed/i.test(raw)) {
    return "The contract rejected this transaction. Check the deal status and try again.";
  }
  return raw.length > 220 ? `${raw.slice(0, 220)}…` : raw;
}

function humanize(message) {
  const text = message.toLowerCase();
  if (text.includes("only owner")) return "Only the contract owner can do this.";
  if (text.includes("appeal bond mismatch")) return "The appeal bond is wrong: it must be 5% of the price.";
  if (text.includes("appeal window closed")) return "The appeal window has closed.";
  if (text.includes("deal is not under review")) return "This deal is not under review.";
  if (text.includes("seller response window still open")) {
    return "The seller still has their one-hour window to respond.";
  }
  if (text.includes("appeal window still open")) return "Wait for the 3-day appeal window to close.";
  if (text.includes("nothing to withdraw")) return "There is no balance to withdraw.";
  if (text.includes("not a party")) return "This wallet is not a party to the deal.";
  if (text.includes("evidence limit")) return "All 6 evidence slots are taken.";
  if (text.includes("evidence is closed")) return "Evidence is closed for this deal.";
  if (text.includes("fee_bps above")) return "The platform fee cannot exceed 5%.";
  if (text.includes("title too short")) return "The title is too short.";
  if (text.includes("description too short")) return "The description is too short (20 characters minimum).";
  if (text.includes("price must be positive")) return "The price must be above zero.";
  if (text.includes("ship window")) return "The shipping window must be 1–30 days.";
  return message;
}
