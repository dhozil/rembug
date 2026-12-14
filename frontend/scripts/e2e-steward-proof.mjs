// Live Studionet proof with two unlocked GenLayer CLI test accounts.
// The public checkpoint stays outside the repository and makes runs resumable.
// Run from frontend: node scripts/e2e-steward-proof.mjs
// Add --photos for the 14-day photo deployment and a separate checkpoint.
// Add --remaining for the separate current-source test deployment.
// After preparation, rerun after the printed real one-hour response deadline.
import {createClient,createAccount,isSuccessful} from 'genlayer-js';
import {photoBytes} from '../src/services/photo.js';
import {studionet} from 'genlayer-js/chains';
import {readFileSync,writeFileSync,existsSync} from 'node:fs';
import {join} from 'node:path';
import {createRequire} from 'node:module';
import assert from 'node:assert/strict';
import {createHash,randomUUID} from 'node:crypto';
const photos = process.argv.includes('--photos');
const remaining = process.argv.includes('--remaining');
assert(!(photos && remaining), 'Choose one deployment mode');
const address = remaining ? '0x72668A384CB9441231E1C36473a4D06c9B1F17c0' : photos ? '0x1cdE453e240f2b2855935968B55D8D7ad785FdC7' : '0x9f02d34f45F658834C716bDC1e0B114583B55be0';
const path = process.env.REMBUG_PROOF_CHECKPOINT || join(process.env.TEMP,
  remaining ? 'rembug-remaining-test-proof.json' : photos ? 'rembug-photo-proof.json' : 'rembug-steward-live-proof.json');
const json=x=>JSON.stringify(x,(_,v)=>typeof v==='bigint'?v.toString():v,2);
let ev=existsSync(path)?JSON.parse(readFileSync(path,'utf8')):{contract:address,reference:'steward-image-proof-'+randomUUID(),transactions:[],title:photos ? 'Direct Photo Evidence - Printed Card Dispute' : remaining ? 'Remaining Steward Guards - Separate Contract Test' : 'Balanced Evidence and Dispute Guards - On-chain Verification'};
assert.equal(ev.contract, address);
function save(){
 for(let i=0;i<4;i++){
  try{writeFileSync(path,json(ev));return;}
  catch(error){if(i===3)throw error;Atomics.wait(new Int32Array(new SharedArrayBuffer(4)),0,0,500);}
 }
}
save();
const cliRequire=createRequire(join(process.env.APPDATA,'npm/node_modules/genlayer/package.json'));
const keytar=cliRequire('keytar');
async function acct(name){const key=await keytar.getPassword('genlayer-cli','account:'+name);if(!key)throw Error('Unlock '+name);return createAccount(key);}
const seller=await acct('dhozil-deploy'),buyer=await acct('meme-deploy');
ev.seller=seller.address;ev.buyer=buyer.address;assert.notEqual(ev.seller.toLowerCase(),ev.buyer.toLowerCase());save();
const sc=createClient({chain:studionet,account:seller}),bc=createClient({chain:studionet,account:buyer});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
async function retry(fn){for(let i=0;i<4;i++){try{return await fn();}catch(e){if(i===3)throw e;console.log('read retry: '+String(e.shortMessage||e.message).slice(0,160));await sleep(5000);}}}
const read=(functionName,args=[])=>retry(()=>sc.readContract({address:ev.contract,functionName,args}));
function strings(v,out=[]){if(typeof v==='string'){out.push(v);if(/^[A-Za-z0-9+/=]+$/.test(v)&&v.length>12)try{out.push(Buffer.from(v,'base64').toString('utf8'));}catch{}}else if(v&&typeof v==='object')for(const x of Object.values(v))strings(x,out);return out;}
async function send(client,label,functionName,args=[],value=0n,expectedError=''){
 if(label==='resolve') console.log('Starting real adjudication after the seller-response deadline.');
 let tx=ev.transactions.find(t=>t.label===label);
 if(!tx){
  if (remaining) assert(!ev.inFlight, 'Reconcile the incomplete submission before continuing: ' + ev.inFlight);
  const fees=expectedError?ev.normalFees:await retry(()=>client.estimateTransactionFeesForWrite({address:ev.contract,functionName,args,value}));
  assert(fees,'Need successful fee estimate first');if(!expectedError){ev.normalFees=fees;save();}
  fees.feeValue=BigInt(fees.feeValue);
  if (remaining) { ev.inFlight = label; save(); }
  const hash=await client.writeContract({address:ev.contract,functionName,args,value,fees});
  if (remaining) delete ev.inFlight;
  tx={label,functionName,args:functionName==='submit_photo'?[args[0],args[1].length,args[2]]:args,hash,submittedAt:new Date().toISOString(),expectedError};ev.transactions.push(tx);save();console.log('submitted '+label+' '+hash);
 }
 if(!tx.verified){
  const receipt=await retry(()=>client.waitForTransactionReceipt({hash:tx.hash,waitUntil:'finalized',interval:8000,retries:120}));
  tx.receipt=receipt;tx.executionSuccess=isSuccessful(receipt);save();
  if(expectedError){assert.equal(tx.executionSuccess,false);const reason=strings(receipt).find(s=>s.includes(expectedError));assert(reason,'Expected guard not found: '+expectedError);tx.reason=reason;}
  else assert(tx.executionSuccess,'Failed '+label);
  tx.verified=true;save();
 }
 console.log(json({label,hash:tx.hash,success:tx.executionSuccess,reason:tx.reason}));return tx;
}
async function checkSeparateEscrow() {
  const price = 1000000000000000n;
  const ref = 'silent-' + ev.reference;
  const lookup = (seller, reference) => read('get_deal_id_by_reference', [seller, reference]);
  const release = 'release_after_claim_window';
  const guard = 'release requires shipped, undisputed escrow';
  const credit = async who => BigInt(await read('get_credit', [who]));
  if (!ev.initialCredits) {
    ev.initialCredits = [String(await credit(ev.seller)), String(await credit(ev.buyer))];
    save();
  }
  await send(sc, 'silent_create', 'create_deal', ['Silent Buyer - Five Minute Photo Contract Test',
    'Synthetic test of a shipped order with no buyer confirmation or dispute.', '', price, 2, ref]);
  const id = await lookup(ev.seller, ref);
  assert(id && id !== ev.dealId);
  const deal = () => read('get_deal', [id]);
  await send(bc, 'silent_fund', 'fund_deal', [id], price);
  await send(sc, 'silent_ship', 'mark_shipped', [id, 'TEST-SILENT-ORDER']);
  const shipment = await deal();
  assert.equal(shipment.ship_by, shipment.funded_at + 2 * 86400);
  assert(shipment.shipped_at > 0);
  const deadline = shipment.shipped_at + 300;
  ev.silent = {id, ref, deadline};
  save();
  console.log('Silent buyer deadline', new Date(deadline * 1000).toISOString());
  if (Date.now()/1000 < deadline || ev.transactions.some(t => t.label === 'release_early')) {
    await send(sc, 'release_early', release, [id], 0n, 'buyer claim window is still open');
    if (shipment.status === 'shipped') assert.equal((await deal()).status, 'shipped');
  }
  await send(sc, 'duplicate_reference_rejected', 'create_deal', args, 0n, 'client reference already used');
  await send(bc, 'other_seller', 'create_deal', ['Independent Seller Reference Test',
    'Separate synthetic listing using the first seller’s reference under a different seller address.', '', price, 2, ev.reference]);
  ev.otherSellerDeal = await lookup(ev.buyer, ev.reference);
  assert(ev.otherSellerDeal && ![ev.dealId, id].includes(ev.otherSellerDeal));
  assert.equal(await lookup(ev.seller, ev.reference), ev.dealId);
  assert.equal((await read('get_deal', [ev.otherSellerDeal])).seller.toLowerCase(), ev.buyer.toLowerCase());
  save();
  if (Date.now()/1000 < deadline + 3) await sleep((deadline + 3) * 1000 - Date.now());
  if ((await read('get_deal', [ev.dealId])).status === 'claimed') {
    await send(sc, 'disputed_release_rejected', release, [ev.dealId], 0n, guard);
    assert.equal((await read('get_deal', [ev.dealId])).status, 'claimed');
  }
  if ((await deal()).status === 'shipped' || ev.transactions.some(t => t.label === 'expired_release')) {
    await send(sc, 'expired_release', release, [id]);
  }
  const final = await deal();
  assert.equal(final.status, 'completed');
  assert.equal(final.claimed_at, 0);
  assert.equal(final.payout_buyer, '0');
  assert.equal(BigInt(final.payout_seller), price * 99n / 100n);
  assert.equal(BigInt(final.fee_paid), price / 100n);
  await send(sc, 'repeat_release_rejected', release, [id], 0n, guard);
  assert.equal(await credit(ev.seller) - BigInt(ev.initialCredits[0]), BigInt(final.payout_seller));
  assert.equal(await credit(ev.buyer) - BigInt(ev.initialCredits[1]), BigInt(final.fee_paid));
  ev.silent.final = final;
  save();
  console.log('Silent buyer and reference checks verified', id, ev.otherSellerDeal);
}

const args=[ev.title,'A synthetic test trade: one printed Python logo card, showing the blue and yellow Python emblem. The submitted Vue and Python images are controlled test fixtures, not evidence of a real purchase. Ships within two days of escrow funding.','',1000000000000000n,2,ev.reference];
// Pin each live deployment independently of later workspace changes.
const source = await retry(() => sc.getContractCode(address));
const sha256 = createHash('sha256').update(source).digest('hex');
assert.equal(sha256, photos || remaining
  ? '424d11948dd4a4b5c71a89737c9fa2cf72a297d20a38c6890c0ef23978d3a83c'
  : 'ab8e12ead85b7bc4904f330176a045b5880fa1dd0a872d4d4ac5dccba7ef04ae');
ev.sourceVerification = {sha256, byteMatch:true};
if (remaining) {
  const stats = await read('get_stats');
  assert.equal(stats.claim_window_seconds, 300);
  assert.equal(stats.fee_bps, 100);
  assert.equal(stats.treasury.toLowerCase(), ev.buyer.toLowerCase());
  assert.equal(ev.seller.toLowerCase(), '0x646454e139609564ae2bbda7762bb4adaa01b467');
  if (!ev.transactions.length) assert.equal(stats.deals, 0, 'Recover the original checkpoint');
}
save();
await send(sc,'create','create_deal',args);
if(!ev.dealId){ev.dealId=await read('get_deal_id_by_reference',[ev.seller,ev.reference]);assert(ev.dealId);save();}
let d=await read('get_deal',[ev.dealId]);
if(d.status==='draft'){
 assert.equal(d.seller.toLowerCase(),ev.seller.toLowerCase());
 assert.equal(d.buyer,'');
 assert.equal(d.ship_by,0);
 await send(sc,'self_funding_rejected','fund_deal',[ev.dealId],1000000000000000n,'seller cannot fund');
 assert.equal((await read('get_deal',[ev.dealId])).status,'draft');
 await send(bc,'fund','fund_deal',[ev.dealId],1000000000000000n);
}
d=await read('get_deal',[ev.dealId]);
if(d.status==='funded'){
 assert.equal(d.buyer.toLowerCase(),ev.buyer.toLowerCase());
 assert.equal(d.ship_by,d.funded_at+2*86400);
 await send(bc,'buyer_shipping_rejected','mark_shipped',[ev.dealId,'Unauthorized shipping attempt'],0n,'only seller');
 await send(sc,'ship','mark_shipped',[ev.dealId,'SYNTHETIC-LOGO-EVIDENCE-001']);
}
d=await read('get_deal',[ev.dealId]);
const buyerImage='https://raw.githubusercontent.com/github/explore/main/topics/vue/vue.png';
const sellerImage='https://raw.githubusercontent.com/github/explore/main/topics/python/python.png';
if (photos || remaining) {
  assert.equal(Number(d.ship_by), Number(d.funded_at) + 2 * 86400);
  if (d.status === 'shipped') {
    await send(bc, 'claim', 'open_claim', [ev.dealId, 'The printed card I received has the wrong logo. Compare the two photos.', '']);
  }
  const claimed = await read('get_deal', [ev.dealId]);
  ev.resolveAfter = Number(claimed.claimed_at) + 3600;
  ev.resolveAfterUtc = new Date(ev.resolveAfter * 1000).toISOString();
  console.log('Response deadline', ev.resolveAfterUtc);
  if (remaining && claimed.status === 'claimed' && Date.now()/1000 < ev.resolveAfter) {
    await send(sc, 'early_resolution_rejected', 'resolve', [ev.dealId], 0n, 'seller response window still open');
  }
  save();
  const digest = bytes => createHash('sha256').update(bytes).digest('hex');
  const fixtures = [
    [bc, 'buyer', buyerImage, 'd5f03fd053840db191023343de773e4dd8965840738a18f9a66443cad76f2b06'],
    [sc, 'seller', sellerImage, '8f7f16bf66c09445686f1058637a336e6401e2ac3c58436b3bb3e3bb0ce499ba'],
  ];
  // Fill the buyer's full quota before adding the first seller attachment.
  if (remaining) fixtures.splice(1, 0, fixtures[0], fixtures[0]);
  for (const [i, [client, role, url, expected]] of fixtures.entries()) {
    const label = role + '_photo' + (remaining ? '_' + (i + 1) : '');
    let bytes;
    if (!ev.transactions.some(t => t.label === label)) {
      const response = await retry(() => fetch(url));
      assert(response.ok);
      bytes = new Uint8Array(await response.arrayBuffer());
      assert.equal(digest(bytes), expected);
    }
    await send(client, label, 'submit_photo', [ev.dealId, bytes, role + ' printed card fixture']);
    if (remaining && i === 2) {
      const fourth = bytes ?? photoBytes((await read('get_evidence', [ev.dealId]))[0].image);
      await send(bc, 'fourth_buyer_photo_rejected', 'submit_photo', [ev.dealId, fourth, 'Fourth entry exceeds the buyer limit'], 0n, 'this party has submitted enough evidence');
    }
  }
  const evidence = await read('get_evidence', [ev.dealId]);
  assert.equal(evidence.length, fixtures.length);
  ev.photos = evidence.map(({role, image}, i) => {
    assert.equal(role, fixtures[i][1]);
    const bytes = photoBytes(image);
    assert.equal(digest(bytes), fixtures[i][3]);
    return {role, bytes:bytes.length, sha256:digest(bytes)};
  });
  save();
  console.log(json(ev.photos));
  if (remaining && !ev.silent?.final) await checkSeparateEscrow();
  if (Date.now()/1000 < ev.resolveAfter + 2) {
    console.log('WAIT_REQUIRED ' + ev.resolveAfterUtc);
    process.exit(0);
  }
  if ((await read('get_deal', [ev.dealId])).status === 'claimed' || ev.transactions.some(t => t.label === 'resolve')) {
    await send(sc, 'resolve', 'resolve', [ev.dealId]);
  }
  ev.resolvedDeal = await read('get_deal', [ev.dealId]);
  save();
  assert.equal(ev.resolvedDeal.status, 'resolved');
  assert(ev.resolvedDeal.resolved_at >= ev.resolveAfter);
  assert.equal(ev.resolvedDeal.appeal_deadline, ev.resolvedDeal.resolved_at + 3 * 86400);
  assert.equal(ev.resolvedDeal.assessment_images, 'Image 1 = buyer evidence 1, Image 2 = seller evidence ' + fixtures.length);
  console.log('PHOTO REVIEW VERIFIED', json(ev.resolvedDeal));
  process.exit(0);
}
if(d.status==='shipped')await send(bc,'claim','open_claim',[ev.dealId,'Synthetic fixture: the delivered card shows a Vue logo, whereas the written description promised a Python logo card. Compare buyer and seller images and the recorded shipping times.',buyerImage]);
d=await read('get_deal',[ev.dealId]);
ev.claimedDeal=d;ev.resolveAfter=d.claimed_at+3600;ev.resolveAfterUtc=new Date(ev.resolveAfter*1000).toISOString();save();console.log('REAL RESPONSE DEADLINE '+ev.resolveAfterUtc);
if(d.status==='claimed'){
 await send(bc,'buyer_image_2','submit_evidence',[ev.dealId,buyerImage+'?evidence=2','Synthetic buyer fixture 2; same delivered Vue emblem.']);
 await send(bc,'buyer_image_3','submit_evidence',[ev.dealId,buyerImage+'?evidence=3','Synthetic buyer fixture 3; same delivered Vue emblem.']);
 await send(bc,'fourth_buyer_image_rejected','submit_evidence',[ev.dealId,buyerImage+'?evidence=4','Fourth buyer image must not exclude seller evidence.'],0n,'this party has submitted enough evidence');
 await send(sc,'seller_image','submit_evidence',[ev.dealId,sellerImage,'Synthetic seller fixture; the promised blue and yellow Python emblem before dispatch.']);
 await send(sc,'disputed_release_rejected','release_after_claim_window',[ev.dealId],0n,'release requires shipped, undisputed escrow');
 assert.equal((await read('get_deal',[ev.dealId])).status,'claimed');
 if(Date.now()/1000<ev.resolveAfter)await send(sc,'early_resolution_rejected','resolve',[ev.dealId],0n,'seller response window still open');
}
ev.evidence=await read('get_evidence',[ev.dealId]);
assert.equal(ev.evidence.filter(e=>e.role==='buyer').length,3);assert.equal(ev.evidence.filter(e=>e.role==='seller').length,1);
assert.deepEqual(ev.evidence.map(e=>e.role),['buyer','buyer','buyer','seller']);
assert.equal(Number(d.ship_by),Number(d.funded_at)+2*86400);
if(!ev.interferenceReference){ev.interferenceReference='interference-'+randomUUID();save();}
await send(sc,'interfering_create','create_deal',['Independent Reference Recovery - Interference Test','Separate synthetic listing created between lookup checks to show the newest global deal cannot identify a previous create.','',1000000000000000n,2,ev.interferenceReference]);
ev.interferenceDeal=await read('get_deal_id_by_reference',[ev.seller,ev.interferenceReference]);
assert.notEqual(ev.interferenceDeal,ev.dealId);
assert.equal(await read('get_deal_id_by_reference',[ev.seller,ev.reference]),ev.dealId);
if(!ev.transactions.some(t=>t.label==='seller_scoped_same_reference'))assert.equal(await read('get_deal_id_by_reference',[ev.buyer,ev.reference]),'');
const recent=await read('get_recent',[1]);if(!ev.transactions.some(t=>t.label==='seller_scoped_same_reference'))assert.equal(recent[0].id,ev.interferenceDeal);ev.recentAfterInterference=recent;
await send(sc,'duplicate_reference_rejected','create_deal',args,0n,'client reference already used');
await send(bc,'seller_scoped_same_reference','create_deal',['Seller Scoped Reference - On-chain Verification','A separate synthetic seller listing with the same reference as the other seller to prove that lookup keys are scoped by address.','',1000000000000000n,2,ev.reference]);
ev.otherSellerDeal=await read('get_deal_id_by_reference',[ev.buyer,ev.reference]);assert(ev.otherSellerDeal);assert.notEqual(ev.otherSellerDeal,ev.dealId);assert.equal(await read('get_deal_id_by_reference',[ev.seller,ev.reference]),ev.dealId);
ev.preparationVerified=true;ev.preparationVerifiedAt=new Date().toISOString();save();
console.log('PREPARATION VERIFIED '+json({contract:ev.contract,dealId:ev.dealId,responseDeadline:ev.resolveAfterUtc,evidence:ev.evidence,interferenceDeal:ev.interferenceDeal}));
if(Date.now()/1000<ev.resolveAfter+2){console.log('WAIT_REQUIRED '+ev.resolveAfterUtc);process.exit(0);}
if(ev.transactions.some(t=>t.label==='resolve') || (await read('get_deal',[ev.dealId])).status==='claimed')await send(sc,'resolve','resolve',[ev.dealId]);
ev.resolvedDeal=await read('get_deal',[ev.dealId]);assert.equal(ev.resolvedDeal.status,'resolved');assert(ev.resolvedDeal.resolved_at>=ev.resolveAfter);assert.equal(ev.resolvedDeal.appeal_deadline,ev.resolvedDeal.resolved_at+3*86400);ev.adjudicationVerified=true;save();console.log('ADJUDICATION VERIFIED '+json(ev.resolvedDeal));
