<script setup>
import { computed } from 'vue';
import { clock } from '../utils/format.js';

const props = defineProps({
  data: { type: Object, default: null },
  label: { type: String, default: '板块' },
  countdown: { type: String, default: '--:--' },
  refreshing: { type: Boolean, default: false },
  cooldown: { type: Number, default: 0 },
});
defineEmits(['refresh']);

const live = computed(() => ['TRADING', 'AUCTION'].includes(props.data?.session));
const sessionClass = computed(() => {
  if (props.data?.stale) return 'chip chip-warn';
  return live.value ? 'chip chip-live' : 'chip';
});
</script>

<template>
  <header class="sticky top-0 z-20 border-b border-line bg-bg/95 backdrop-blur">
    <div class="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-3 gap-y-2 px-3 py-2.5 sm:px-5">
      <div class="flex items-baseline gap-2">
        <h1 class="text-base font-bold tracking-wide sm:text-lg">A股板块权重看板</h1>
        <span class="hidden text-xs text-muted md:inline">{{ label }} · 涨幅前10板块 × 各前10个股</span>
      </div>

      <div class="flex w-full items-center gap-2 overflow-x-auto sm:ml-auto sm:w-auto">
        <span :class="sessionClass">
          <i v-if="live && !data?.stale" class="inline-block h-1.5 w-1.5 rounded-full bg-down"></i>
          <b>{{ data?.sessionLabel ?? '连接中' }}</b>
        </span>
        <span class="chip">交易日 <b class="num">{{ data?.tradeDate ?? '--' }}</b></span>
        <span class="chip">数据时间 <b class="num">{{ clock(data?.updatedAt) }}</b></span>
        <span class="chip">下次更新 <b class="num">{{ countdown }}</b></span>
        <span class="chip">源 <b>{{ data?.source?.label ?? '同花顺' }}</b></span>
        <button
          class="h-[26px] shrink-0 rounded-full border border-line2 px-3 text-xs text-ink hover:border-blue disabled:opacity-50"
          :disabled="refreshing || cooldown > 0"
          @click="$emit('refresh')"
        >
          {{ refreshing ? '刷新中' : cooldown > 0 ? `${cooldown}s` : '刷新' }}
        </button>
      </div>
    </div>
  </header>
</template>
