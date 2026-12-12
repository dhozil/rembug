<script setup>
import { CircleAlert, CircleCheck, Info } from "lucide-vue-next";
import { toasts, dismiss } from "../services/toast";

const icons = { success: CircleCheck, error: CircleAlert, info: Info };
</script>

<template>
  <div class="toast-region" aria-live="polite" aria-atomic="false">
    <TransitionGroup name="toast">
      <div
        v-for="toast in toasts"
        :key="toast.id"
        class="toast"
        :class="toast.kind"
        role="status"
      >
        <component :is="icons[toast.kind] || Info" :size="16" class="toast-icon" aria-hidden="true" />
        <div>
          <div class="tt">{{ toast.title }}</div>
          <div v-if="toast.detail" class="td">{{ toast.detail }}</div>
        </div>
        <button class="toast-close" aria-label="Dismiss notification" @click="dismiss(toast.id)">×</button>
      </div>
    </TransitionGroup>
  </div>
</template>
