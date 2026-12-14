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
    path: "/deals",
    name: "deals",
    component: Deals,
    meta: { section: "Deals", title: "Everything on record", docket: "LEDGER · DEAL REGISTER" },
  },
  {
    path: "/new-deal",
    name: "new",
    component: NewDeal,
    meta: { section: "New", title: "Write the promise", docket: "FORM · NEW DEAL" },
  },
  {
    path: "/deals/:id",
    name: "deal",
    component: DealDetail,
    props: true,
    meta: { section: "Deals", docket: "DOCKET" },
  },
  {
    path: "/reputation",
    name: "reputation",
    component: Reputation,
    meta: { section: "Reputation", title: "Reputation, not stars", docket: "REPUTATION · PORTABLE" },
  },
  {
    path: "/rules",
    name: "guide",
    component: Guide,
    meta: { section: "Rules", title: "The rules, in the open", docket: "RULES · HOW IT WORKS" },
  },
  // Keep existing bookmarks and shared deal links working.
  { path: "/kesepakatan", redirect: { name: "deals" } },
  { path: "/kesepakatan/:id", redirect: { name: "deal" } },
  { path: "/baru", redirect: { name: "new" } },
  { path: "/reputasi", redirect: { name: "reputation" } },
  { path: "/panduan", redirect: { name: "guide" } },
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
