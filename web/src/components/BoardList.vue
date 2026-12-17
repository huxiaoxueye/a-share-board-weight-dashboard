<script setup>
import { computed } from 'vue';
import { fmt } from '../utils/format.js';

const props = defineProps({
  boards: { type: Array, default: () => [] },
  label: { type: String, default: '板块' },
});

const maxZdf = computed(() => Math.max(0.01, ...props.boards.map((b) => b.zdf)));
</script>

<template>
  <div class="min-w-0 rounded-lg border border-line bg-card p-3.5">
    <h3 class="text-sm font-bold">涨幅前 10 {{ label }}</h3>
    <p class="mb-3 text-xs text-muted">按板块涨幅降序，名次决定板块得分</p>

    <div
      v-for="b in boards"
      :key="b.code"
      class="grid grid-cols-[20px_92px_minmax(0,1fr)_56px] items-center gap-x-2 border-b border-dashed border-line py-1.5 last:border-b-0 sm:grid-cols-[22px_104px_minmax(0,1fr)_62px_58px]"
    >
      <span class="num text-center text-xs text-muted">{{ b.rank }}</span>
      <span class="truncate text-[13px] font-semibold">{{ b.name }}</span>
      <span class="h-2.5 overflow-hidden rounded-full bg-card2">
        <i
          class="block h-full rounded-full bg-gradient-to-r from-[#8E2B26] to-up"
          :style="{ width: (b.zdf / maxZdf) * 100 + '%' }"
        ></i>
      </span>
      <span class="num text-right font-bold text-up">{{ fmt(b.zdf) }}%</span>
      <span class="num hidden text-right text-xs text-cyan sm:block">{{ fmt(b.boardScore, 1) }}分</span>
      <span class="col-span-3 col-start-2 text-[11px] text-dim sm:col-span-2 sm:col-start-3">
        涨/跌 {{ b.upDown ?? '-' }} · 成分 {{ b.stockCount }} 只 · 领涨 {{ b.leader?.name ?? '-' }}
      </span>
    </div>
  </div>
</template>
