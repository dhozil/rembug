import assert from 'node:assert/strict';
import { after, test } from 'node:test';
import { createServer } from 'vite';
import { createSSRApp, h } from 'vue';
import { renderToString } from '@vue/server-renderer';
import { createRouter, createMemoryHistory } from 'vue-router';
import { claimDeadline, canReleaseEscrow, claimWindowSeconds, configuredClaimWindow } from '../src/services/claim-window.js';

// Render the actual deal page with mocked reads. No chain transactions.
const server = await createServer({server:{middlewareMode:true}, optimizeDeps:{noDiscovery:true,include:[]}, plugins:[{
 name:'claim-window-regression', enforce:'pre',
 load(id){if(id.replaceAll('\\','/').endsWith('/src/services/genlayer.js'))return "import {reactive} from 'vue';\nexport const CONTRACT_ADDRESS='0xtest'; export const scenario={};\nexport const wallet=reactive({address:'0xseller'});\nexport const readableError=e=>e.message;\nexport async function read(method){\n if(method==='get_stats'){if(scenario.fail)throw Error('RPC unavailable');return {claim_window_seconds:scenario.seconds};}\n if(method==='get_deal')return {id:'D1',title:'Claim window regression',status:scenario.status,seller:'0xseller',buyer:'0xbuyer',shipped_at:Math.floor(Date.now()/1000)-scenario.age,claimed_at:scenario.status==='claimed'?1:0,price:'1000000000000000',appeal_deadline:0};\n if(method==='get_evidence')return [];\n if(method==='get_credit')return '0';\n throw Error('Unexpected read '+method);\n}\nexport async function write(){throw Error('Tests must never submit transactions');}";},
 transform(source,id){
  // SSR does not invoke mounted hooks. Await the real page loader in setup.
  if(id.replaceAll('\\','/').endsWith('/src/views/app/DealDetailView.vue'))return source.replace('</script>','await load();\n</script>');
 }
}]});
after(()=>server.close());
const {scenario,wallet}=await server.ssrLoadModule('/src/services/genlayer.js');
const {default:DealDetail}=await server.ssrLoadModule('/src/views/app/DealDetailView.vue');
async function render(overrides={}){
 Object.assign(scenario,{seconds:300,age:301,status:'shipped',role:'seller',fail:false},overrides);
 wallet.address='0x'+scenario.role;
 const router=createRouter({history:createMemoryHistory(),routes:[{path:'/deals/:id',component:DealDetail},{path:'/:pathMatch(.*)*',component:{render:()=>null}}]});
 await router.push('/deals/D1');await router.isReady();
 return renderToString(createSSRApp({render:()=>h(DealDetail)}).use(router));
}
test('five-minute seller sees release before day 14',async()=>{
 const html=await render();assert.match(html,/Release seller payout/);assert.match(html,/5 minutes claim window/);assert.doesNotMatch(html,/14.day|14 days/);
});
test('release is rejected before and exactly at deadline',async()=>{
 const deal={status:'shipped',shipped_at:1000};assert.equal(claimDeadline(deal,300),1300);
 assert.equal(canReleaseEscrow(deal,300,1299),false);assert.equal(canReleaseEscrow(deal,300,1300),false);assert.equal(canReleaseEscrow(deal,300,1301),true);
 assert.doesNotMatch(await render({age:299}),/Release seller payout/);
});
test('14-day contract still waits 14 days',async()=>{
 assert.doesNotMatch(await render({seconds:1209600}),/Release seller payout/);
 assert.match(await render({seconds:1209600,age:1209601}),/Release seller payout/);
});
test('disputed and completed deals never show release',async()=>{
 for(const status of ['claimed','completed','resolved','settled'])assert.doesNotMatch(await render({status}),/Release seller payout/);
});
test('buyers and observers do not see seller release',async()=>{
 for(const role of ['buyer','observer'])assert.doesNotMatch(await render({role}),/Release seller payout/);
});
test('missing config and RPC failure show retry; retry recovers',async()=>{
 for(const overrides of [{fail:true},{seconds:undefined},{seconds:0}]){
 const html=await render(overrides);assert.doesNotMatch(html,/Release seller payout/);assert.match(html,/Retry claim window/);
 }
 assert.match(await render(),/Release seller payout/);
});
test('valid configuration and shipment are required',()=>{
 for(const value of [null,undefined,'',0,299,1209601,'invalid'])assert.equal(claimWindowSeconds(value),null);
 assert.equal(claimWindowSeconds('300'),300);assert.equal(claimDeadline({shipped_at:0},300),null);
 assert.equal(canReleaseEscrow({status:'shipped',shipped_at:1000,claimed_at:1100},300,1400),false);
});
test('only the verified immutable legacy deployment uses its fixed window',()=>{
 const legacy='0x59F76546569a9E8F8e9390222837c329c3210716';
 assert.equal(configuredClaimWindow({},legacy),1209600);
 assert.equal(configuredClaimWindow({claim_window_seconds:300},legacy),300);
 assert.equal(configuredClaimWindow({claim_window_seconds:null},legacy),null);
 assert.equal(configuredClaimWindow({},'0xother'),null);
 assert.equal(configuredClaimWindow(null,legacy),null);
});

