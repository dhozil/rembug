// Seeds a few believable deals on Studionet so the deployed dApp is not empty
// on first load. Safe to re-run: it only creates deals while the book is short.
//
// Run from app/:  node scripts/seed-demo.mjs
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createAccount, createClient, isSuccessful } from "genlayer-js";
import { studionet } from "genlayer-js/chains";

const ADDRESS = process.env.REMBUG_ADDRESS || "0x59F76546569a9E8F8e9390222837c329c3210716";
const WALLET_DIR = process.env.REMBUG_WALLET_DIR?.trim();
const GEN = 10n ** 18n;

function walletFile(name) {
  if (!WALLET_DIR) {
    throw new Error("Set REMBUG_WALLET_DIR to the local directory containing the test wallet files.");
  }
  return join(WALLET_DIR, name);
}

function readEnvKey(file, name) {
  const line = readFileSync(file, "utf8")
    .split(/\r?\n/)
    .find((row) => row.trim().startsWith(`${name}=`));
  if (!line) throw new Error(`${name} not found in ${file}`);
  return line.slice(line.indexOf("=") + 1).trim().replace(/^"|"$/g, "");
}

const account = createAccount(readEnvKey(walletFile(".env"), "GENLAYER_DEV_KEY"));
const client = createClient({ chain: studionet, account });

const read = (functionName, args = []) =>
  client.readContract({ address: ADDRESS, functionName, args });

async function send(functionName, args, value = 0n) {
  const fees = await client.estimateTransactionFeesForWrite({
    address: ADDRESS,
    functionName,
    args,
    value,
  });
  const hash = await client.writeContract({ address: ADDRESS, functionName, args, value, fees });
  const receipt = await client.waitForTransactionReceipt({
    hash,
    waitUntil: "finalized",
    interval: 4000,
    retries: 120,
  });
  if (!isSuccessful(receipt)) throw new Error(`${functionName} failed`);
  console.log(`  ${functionName} ok ${hash.slice(0, 12)}…`);
}

const drafts = [
  {
    title: "Local band tee, release edition",
    description:
      "30s cotton tee, black, front and back print, size L. Four pieces left, ships from Leeds with DHL. No sticker included because the stock ran out.",
    listing_url: "https://example.test/listing/band-tee-l",
    price: 120n * 10n ** 15n,
    ship_within_days: 4,
  },
  {
    title: "Foot reflexology tool set",
    description:
      "Set of one wooden roller, one massage ball, and one tapping stick. New, the box is slightly dented on the right corner. Ships from Bristol in 3 working days.",
    listing_url: "https://example.test/listing/reflex-set",
    price: 85n * 10n ** 15n,
    ship_within_days: 3,
  },
  {
    title: "Layer cake, 20x20 cm (order 5 days ahead)",
    description:
      "Premium layer cake, 18 layers, no preservatives. Order at least 5 days before the event. Shipped in a cardboard box with ice gel, within the city only.",
    listing_url: "https://example.test/listing/layer-cake",
    price: 450n * 10n ** 15n,
    ship_within_days: 7,
  },
];

const stats = await read("get_stats");
console.log(`book currently has ${stats.deals} deals`);

const missing = Number(stats.deals) === 0 ? drafts : [];
if (!missing.length) {
  console.log("nothing to seed");
} else {
  for (const [index, deal] of missing.entries()) {
    await send("create_deal", [
      deal.title,
      deal.description,
      deal.listing_url,
      deal.price,
      deal.ship_within_days,
      "seed-demo-" + index + "-" + Date.now(),
    ]);
  }
}

const after = await read("get_recent", [10]);
console.log(
  after.map((deal) => `${deal.id}  ${deal.price.padStart(20)}  ${deal.status}  ${deal.title}`).join("\n")
);
