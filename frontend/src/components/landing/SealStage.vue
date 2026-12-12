<script setup>
import { onBeforeUnmount, onMounted, ref } from "vue";

// The hero's moving object: a vermilion wax seal under an indigo stamp die.
// Decorative, so it is aria-hidden and never carries meaning on its own.
// Every fallback below renders the *composed still* — the die lifted, the seal
// pressed — so the frame is never an empty rectangle.
const canvas = ref(null);
const live = ref(false);

let api = null;
let mounted = false;
let revision = 0;
let motionQuery;
let sizeQuery;

function stop() {
  live.value = false;
  api?.destroy();
  api = null;
}

// Three.js is ~40% of the bundle. Loading it only when the hero will actually
// animate keeps the ledger pages cheap to reach.
async function start() {
  const current = ++revision;
  stop();
  if (!mounted || motionQuery.matches || sizeQuery.matches || navigator.connection?.saveData) return;

  try {
    const { createSealScene } = await import("../../lib/seal-scene.js");
    // A route change or preference change can happen while the chunk loads.
    if (!mounted || current !== revision || !canvas.value) return;
    api = createSealScene(canvas.value);
    live.value = true;
  } catch {
    stop();
  }
}

function contextLost(event) {
  event.preventDefault();
  ++revision;
  stop();
}

onMounted(() => {
  mounted = true;
  motionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
  sizeQuery = window.matchMedia("(max-width: 720px)");
  motionQuery.addEventListener("change", start);
  sizeQuery.addEventListener("change", start);
  navigator.connection?.addEventListener("change", start);
  start();
});

onBeforeUnmount(() => {
  mounted = false;
  ++revision;
  motionQuery?.removeEventListener("change", start);
  sizeQuery?.removeEventListener("change", start);
  navigator.connection?.removeEventListener("change", start);
  stop();
});
</script>

<template>
  <div class="seal-stage" :class="{ 'is-live': live }" aria-hidden="true">
    <canvas ref="canvas" class="seal-canvas" @webglcontextlost="contextLost"></canvas>

    <!-- Composed still: what the 3D scene shows at rest, drawn in CSS. It is
         also the reduced-motion and no-WebGL answer. -->
    <div class="seal-still" aria-hidden="true">
      <div class="still-die">
        <span class="still-knob"></span>
        <span class="still-handle"></span>
        <span class="still-block"></span>
      </div>
      <div class="still-wax">
        <span class="still-ring"></span>
        <span class="still-ring is-inner"></span>
        <span class="still-mark mono">[r]</span>
      </div>
    </div>
    <span class="seal-plate-label mono">Rembug · agreement seal</span>
    <span class="seal-plate-caption mono">A promise, made permanent.</span>
  </div>
</template>
