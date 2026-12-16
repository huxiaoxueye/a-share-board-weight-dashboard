<script setup>
defineProps({
  active: { type: String, default: 'top' },
});
defineEmits(['select']);

const tabs = [
  { id: 'top', label: '权重榜' },
  { id: 'boards', label: '板块' },
  { id: 'detail', label: '个股' },
  { id: 'all', label: '全部' },
];
</script>

<template>
  <nav
    class="fixed right-0 bottom-0 left-0 z-30 flex h-14 items-center justify-around border-t border-line bg-bg/95 sm:hidden"
  >
    <button
      v-for="t in tabs"
      :key="t.id"
      class="flex flex-col items-center gap-1 text-xs"
      :class="active === t.id ? 'text-ink' : 'text-muted'"
      @click="$emit('select', t.id)"
    >
      <i
        class="block h-[18px] w-[18px] rounded-[5px] border"
        :class="active === t.id ? 'border-blue/70 bg-blue/30' : 'border-line2 bg-card2'"
      ></i>
      {{ t.label }}
    </button>
  </nav>
</template>
