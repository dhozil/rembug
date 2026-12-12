// End-to-end test of the frontend's wallet-signed write path: every receipt is
// awaited through finalization. Uses two Studionet accounts and an English-titled
// test deal, creating it on the first run and resuming it on subsequent runs.
//
// Run from app/:  node scripts/e2e-happy-path.mjs
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createAccount, createClient, isSuccessful } from "genlayer-js";
import { studionet } from "genlayer-js/chains";

const ADDRESS = process.env.REMBUG_ADDRESS || "0x75813B9e20Bf04E11e7C64289A4C8E57Ab45Df23";
const DEAL_ID = process.env.REMBUG_DEAL?.trim() || "";
const TEST_TITLE = "Handwoven Indigo Tote Bag — Finalization Test";
const TEST_DESCRIPTION =
  "Handwoven cotton tote bag in deep indigo. One adjustable strap, reinforced seams, and a brass-tone interior clasp. New and unused; ships from Leeds within two working days.";
const TEST_LISTING = "https://example.test/listing/indigo-tote-finalization";
const TEST_PRICE = 10n ** 16n; // 0.01 GEN on Studionet.
const WALLET_DIR = process.env.REMBUG_WALLET_DIR?.trim();

function walletFile(name) {
  if (!WALLET_DIR) {
    throw new Error("Set REMBUG_WALLET_DIR to the local directory containing the test wallet files.");
  }
  return join(WALLET_DIR, name);
}

function readKey(file, name) {
  const text = readFileSync(file, "utf8");
  if (file.endsWith(".json")) {
    const parsed = JSON.parse(text);
    if (!parsed[name]) throw new Error(`${name} not found in ${file}`);
    return parsed[name];
  }
  const line = text.split(/\r?\n/).find((row) => row.trim().startsWith(`${name}=`));
  if (!line) throw new Error(`${name} not found in ${file}`);
  return line.slice(line.indexOf("=") + 1).trim().replace(/^"|"$/g, "");
}

const seller = createAccount(readKey(walletFile(".env"), "GENLAYER_DEV_KEY"));
const buyer = createAccount(readKey(walletFile("recipient.json"), "privateKey"));

function clientFor(account) {
  return createClient({ chain: studionet, account });
}

async function send(client, functionName, args = [], value = 0n) {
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
  if (!isSuccessful(receipt)) {
    throw new Error(`${functionName} failed: ${JSON.stringify(receipt?.consensus_data, null, 2)}`);
  }
  console.log(`  ${functionName} finalized  ${hash.slice(0, 12)}…`);
  return receipt;
}

const read = (client, functionName, args = []) =>
  client.readContract({ address: ADDRESS, functionName, args });

if (seller.address.toLowerCase() === buyer.address.toLowerCase()) {
  throw new Error("The seller and buyer test accounts must be different.");
}

const sellerClient = clientFor(seller);
const buyerClient = clientFor(buyer);

let activeDealId = DEAL_ID;

if (!activeDealId) {
  const recent = await read(sellerClient, "get_recent", [100]);
  const existingTest = recent.find(
    (row) =>
      row.title === TEST_TITLE &&
      row.seller?.toLowerCase() === seller.address.toLowerCase()
  );

  if (existingTest) {
    activeDealId = existingTest.id;
    console.log(`resuming English finalization test ${activeDealId}`);
  } else {
    console.log(`creating English test deal: ${TEST_TITLE}`);
    await send(sellerClient, "create_deal", [
      TEST_TITLE,
      TEST_DESCRIPTION,
      TEST_LISTING,
      TEST_PRICE,
      2,
    ]);

    const created = await read(sellerClient, "get_recent", [100]);
    const match = created.find(
      (row) =>
        row.title === TEST_TITLE &&
        row.seller?.toLowerCase() === seller.address.toLowerCase()
    );
    if (!match) {
      throw new Error(`Could not find the newly finalized test deal: ${TEST_TITLE}`);
    }
    activeDealId = match.id;
  }
}

console.log(`seller ${seller.address}\nbuyer  ${buyer.address}\ndeal   ${activeDealId}\n`);

let deal = await read(sellerClient, "get_deal", [activeDealId]);
const initialStatus = deal.status;
const initialSellerProfile = await read(sellerClient, "get_profile", [seller.address]);
const initialBuyerProfile = await read(buyerClient, "get_profile", [buyer.address]);
console.log(`state  ${deal.status}  price ${deal.price} wei`);

if (deal.status === "draft") {
  console.log("funding escrow as buyer…");
  await send(buyerClient, "fund_deal", [activeDealId], BigInt(deal.price));
  deal = await read(sellerClient, "get_deal", [activeDealId]);
  if (deal.status !== "funded") throw new Error(`expected funded; got ${deal.status}`);
}

if (deal.status === "funded") {
  console.log("marking shipped as seller…");
  await send(sellerClient, "mark_shipped", [activeDealId, "TRACKING DEMO-001"]);
  deal = await read(sellerClient, "get_deal", [activeDealId]);
  if (deal.status !== "shipped") throw new Error(`expected shipped; got ${deal.status}`);
}

if (deal.status === "shipped") {
  console.log("confirming receipt as buyer…");
  await send(buyerClient, "confirm_receipt", [activeDealId]);
  deal = await read(sellerClient, "get_deal", [activeDealId]);
}

const sellerCredit = await read(sellerClient, "get_credit", [seller.address]);
const buyerCredit = await read(buyerClient, "get_credit", [buyer.address]);

console.log("\nfinal");
console.log(JSON.stringify({
  id: activeDealId,
  title: deal.title,
  status: deal.status,
  payout_seller: deal.payout_seller,
  fee_paid: deal.fee_paid,
  sellerCredit,
  buyerCredit,
}, null, 2));

if (deal.status !== "completed") throw new Error(`expected completed; got ${deal.status}`);
if (deal.title !== TEST_TITLE && !DEAL_ID) throw new Error(`unexpected English test title: ${deal.title}`);
if (BigInt(deal.payout_seller) + BigInt(deal.fee_paid) !== BigInt(deal.price)) {
  throw new Error("seller payout plus platform fee does not equal the deal price");
}
if (BigInt(sellerCredit) < BigInt(deal.payout_seller)) {
  throw new Error("seller credit is lower than the finalized payout");
}
if (initialStatus !== "completed") {
  const finalSellerProfile = await read(sellerClient, "get_profile", [seller.address]);
  const finalBuyerProfile = await read(buyerClient, "get_profile", [buyer.address]);
  if (Number(finalSellerProfile.completed) !== Number(initialSellerProfile.completed) + 1) {
    throw new Error("seller completed-deal count did not increase");
  }
  if (Number(finalBuyerProfile.completed) !== Number(initialBuyerProfile.completed) + 1) {
    throw new Error("buyer completed-deal count did not increase");
  }
  if (BigInt(finalSellerProfile.volume) - BigInt(initialSellerProfile.volume) !== BigInt(deal.price)) {
    throw new Error("seller profile volume does not match the completed deal price");
  }
  if (BigInt(finalBuyerProfile.volume) - BigInt(initialBuyerProfile.volume) !== BigInt(deal.price)) {
    throw new Error("buyer profile volume does not match the completed deal price");
  }
}
console.log("\nhappy path verified on Studionet.");
