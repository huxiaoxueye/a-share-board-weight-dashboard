<script setup>
defineProps({
  title: { type: String, required: true },
  sub: { type: String, default: '' },
  rule: { type: String, default: '' },
});
</script>

<template>
  <div class="mb-2.5 flex items-baseline gap-2">
    <h2 class="text-[15px] font-bold">{{ title }}</h2>
    <span v-if="sub" class="text-xs text-muted">{{ sub }}</span>
    <span v-if="rule" class="ml-auto hidden text-xs text-dim lg:inline">{{ rule }}</span>
  </div>
</template>
