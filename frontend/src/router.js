import { createRouter, createWebHashHistory } from "vue-router";

const Landing = () => import("./views/landing/LandingView.vue");
const Deals = () => import("./views/app/DealsView.vue");
const NewDeal = () => import("./views/app/NewDealView.vue");
const DealDetail = () => import("./views/app/DealDetailView.vue");
const Reputation = () => import("./views/app/ReputationView.vue");
const Guide = () => import("./views/GuideView.vue");

const routes = [
  {
    path: "/",
    name: "landing",
    component: Landing,
    meta: { shell: "landing", section: "Deals" },
  },
  {
    path: "/kesepakatan",
    name: "deals",
    component: Deals,
    meta: { section: "Deals", title: "Everything on record", docket: "LEDGER · DEAL REGISTER" },
  },
  {
    path: "/baru",
    name: "new",
    component: NewDeal,
    meta: { section: "New", title: "Write the promise", docket: "FORM · NEW DEAL" },
  },
  {
    path: "/kesepakatan/:id",
    name: "deal",
    component: DealDetail,
    props: true,
    meta: { section: "Deals", docket: "DOCKET" },
  },
  {
    path: "/reputasi",
    name: "reputation",
    component: Reputation,
    meta: { section: "Reputation", title: "Reputation, not stars", docket: "REPUTATION · PORTABLE" },
  },
  {
    path: "/panduan",
    name: "guide",
    component: Guide,
    meta: { section: "Rules", title: "The rules, in the open", docket: "RULES · HOW IT WORKS" },
  },
  { path: "/:pathMatch(.*)*", redirect: "/" },
];

const router = createRouter({
  history: createWebHashHistory(),
  routes,
  scrollBehavior(to, from, saved) {
    if (saved) return saved;
    if (to.hash) return { el: to.hash, behavior: "smooth" };
    return { top: 0 };
  },
});

export default router;
