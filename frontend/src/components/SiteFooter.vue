<script setup>
import { RouterLink } from "vue-router";
import { CONTRACT_ADDRESS, EXPLORER } from "../services/genlayer";
import { shortAddr } from "../services/format";

const year = new Date().getFullYear();
</script>

<template>
  <footer class="site-foot">
    <div class="site-foot-inner">
      <div class="foot-brand">
        <RouterLink to="/" class="wordmark" aria-label="Rembug, back to the home page">
          <span class="docket-mark">[r]</span>
          rembug
        </RouterLink>
        <p>
          A layer of agreement and dispute for small trades in communities. Not a legal
          institution, not an insurer — a verdict is the parties' agreement, executed by a contract.
        </p>
      </div>

      <nav class="foot-nav" aria-label="Footer navigation">
        <span class="eyebrow">Product</span>
        <RouterLink to="/kesepakatan">Deal book</RouterLink>
        <RouterLink to="/baru">Write a deal</RouterLink>
        <RouterLink to="/reputasi">Reputation</RouterLink>
        <RouterLink to="/panduan">Rules &amp; time limits</RouterLink>
      </nav>

      <div class="foot-nav">
        <span class="eyebrow">Network</span>
        <a :href="EXPLORER" target="_blank" rel="noreferrer">GenLayer Explorer</a>
        <a :href="`${EXPLORER}/address/${CONTRACT_ADDRESS}`" target="_blank" rel="noreferrer">
          Contract <span class="mono">{{ shortAddr(CONTRACT_ADDRESS) }}</span>
        </a>
        <span class="mono small">Studionet · chainId 61999</span>
      </div>
    </div>

    <div class="site-foot-rule">
      <span>© {{ year }} Rembug</span>
      <span class="mono">py-genlayer · genlayer-js v2</span>
      <span>Data: on-chain, public, auditable.</span>
    </div>
  </footer>
</template>
