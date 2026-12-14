// Live Studionet proof with two unlocked GenLayer CLI test accounts.
// The public checkpoint stays outside the repository and makes runs resumable.
// Run from frontend: node scripts/e2e-steward-proof.mjs
// Add --photos for the 14-day photo deployment and a separate checkpoint.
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
const address = photos ? '0x1cdE453e240f2b2855935968B55D8D7ad785FdC7' : '0x9f02d34f45F658834C716bDC1e0B114583B55be0';
const path = process.env.REMBUG_PROOF_CHECKPOINT || join(process.env.TEMP,
  photos ? 'rembug-photo-proof.json' : 'rembug-steward-live-proof.json');
const json=x=>JSON.stringify(x,(_,v)=>typeof v==='bigint'?v.toString():v,2);
let ev=existsSync(path)?JSON.parse(readFileSync(path,'utf8')):{contract:address,reference:'steward-image-proof-'+randomUUID(),transactions:[],title:photos ? 'Direct Photo Evidence - Printed Card Dispute' : 'Balanced Evidence and Dispute Guards - On-chain Verification'};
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
  const fees=expectedError?ev.normalFees:await retry(()=>client.estimateTransactionFeesForWrite({address:ev.contract,functionName,args,value}));
  assert(fees,'Need successful fee estimate first');if(!expectedError){ev.normalFees=fees;save();}
  fees.feeValue=BigInt(fees.feeValue);
  const hash=await client.writeContract({address:ev.contract,functionName,args,value,fees});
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
const args=[ev.title,'A synthetic test trade: one printed Python logo card, showing the blue and yellow Python emblem. The submitted Vue and Python images are controlled test fixtures, not evidence of a real purchase. Ships within two days of escrow funding.','',1000000000000000n,2,ev.reference];
// Pin each live deployment independently of later workspace changes.
const source = await retry(() => sc.getContractCode(address));
const sha256 = createHash('sha256').update(source).digest('hex');
assert.equal(sha256, photos
  ? '424d11948dd4a4b5c71a89737c9fa2cf72a297d20a38c6890c0ef23978d3a83c'
  : 'ab8e12ead85b7bc4904f330176a045b5880fa1dd0a872d4d4ac5dccba7ef04ae');
ev.sourceVerification = {sha256, byteMatch:true};
save();
await send(sc,'create','create_deal',args);
if(!ev.dealId){ev.dealId=await read('get_deal_id_by_reference',[ev.seller,ev.reference]);assert(ev.dealId);save();}
let d=await read('get_deal',[ev.dealId]);
if(d.status==='draft'){
 await send(sc,'self_funding_rejected','fund_deal',[ev.dealId],1000000000000000n,'seller cannot fund');
 assert.equal((await read('get_deal',[ev.dealId])).status,'draft');
 await send(bc,'fund','fund_deal',[ev.dealId],1000000000000000n);
}
d=await read('get_deal',[ev.dealId]);
if(d.status==='funded'){
 await send(bc,'buyer_shipping_rejected','mark_shipped',[ev.dealId,'Unauthorized shipping attempt'],0n,'only seller');
 await send(sc,'ship','mark_shipped',[ev.dealId,'SYNTHETIC-LOGO-EVIDENCE-001']);
}
d=await read('get_deal',[ev.dealId]);
const buyerImage='https://raw.githubusercontent.com/github/explore/main/topics/vue/vue.png';
const sellerImage='https://raw.githubusercontent.com/github/explore/main/topics/python/python.png';
if (photos) {
  assert.equal(Number(d.ship_by), Number(d.funded_at) + 2 * 86400);
  if (d.status === 'shipped') {
    await send(bc, 'claim', 'open_claim', [ev.dealId, 'The printed card I received has the wrong logo. Compare the two photos.', '']);
  }
  const claimed = await read('get_deal', [ev.dealId]);
  ev.resolveAfter = Number(claimed.claimed_at) + 3600;
  ev.resolveAfterUtc = new Date(ev.resolveAfter * 1000).toISOString();
  save();
  const digest = bytes => createHash('sha256').update(bytes).digest('hex');
  const fixtures = [
    [bc, 'buyer', buyerImage, 'd5f03fd053840db191023343de773e4dd8965840738a18f9a66443cad76f2b06'],
    [sc, 'seller', sellerImage, '8f7f16bf66c09445686f1058637a336e6401e2ac3c58436b3bb3e3bb0ce499ba'],
  ];
  for (const [client, role, url, expected] of fixtures) {
    const label = role + '_photo';
    let bytes;
    if (!ev.transactions.some(t => t.label === label)) {
      const response = await retry(() => fetch(url));
      assert(response.ok);
      bytes = new Uint8Array(await response.arrayBuffer());
      assert.equal(digest(bytes), expected);
    }
    await send(client, label, 'submit_photo', [ev.dealId, bytes, role + ' printed card fixture']);
  }
  const evidence = await read('get_evidence', [ev.dealId]);
  assert.equal(evidence.length, 2);
  ev.photos = evidence.map(({role, image}, i) => {
    assert.equal(role, fixtures[i][1]);
    const bytes = photoBytes(image);
    assert.equal(digest(bytes), fixtures[i][3]);
    return {role, bytes:bytes.length, sha256:digest(bytes)};
  });
  save();
  console.log(json(ev.photos));
  if (Date.now()/1000 < ev.resolveAfter + 2) {
    console.log('WAIT_REQUIRED ' + ev.resolveAfterUtc);
    process.exit(0);
  }
  if (claimed.status === 'claimed' || ev.transactions.some(t => t.label === 'resolve')) {
    await send(sc, 'resolve', 'resolve', [ev.dealId]);
  }
  ev.resolvedDeal = await read('get_deal', [ev.dealId]);
  save();
  assert.equal(ev.resolvedDeal.status, 'resolved');
  assert.equal(ev.resolvedDeal.assessment_images, 'Image 1 = buyer evidence 1, Image 2 = seller evidence 2');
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
