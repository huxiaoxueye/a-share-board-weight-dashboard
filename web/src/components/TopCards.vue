<script setup>
import { fmt, pct, dirClass, arrow, upper } from '../utils/format.js';

defineProps({
  ranking: { type: Array, default: () => [] },
});
</script>

<template>
  <div class="grid grid-cols-1 gap-2.5 sm:grid-cols-2 xl:grid-cols-5">
    <article
      v-for="s in ranking.slice(0, 10)"
      :key="s.code"
      class="tcard rounded-lg border border-line bg-card p-3"
      :class="{ top3: s.rank <= 3, top1: s.rank === 1 }"
    >
      <div class="flex items-center gap-2">
        <span
          class="num flex h-[22px] min-w-[22px] items-center justify-center rounded-md border px-1.5 text-xs font-bold"
          :class="
            s.rank <= 3
              ? 'border-gold/50 bg-gold/15 text-gold'
              : 'border-line2 bg-card2 text-muted'
          "
        >
          {{ s.rank }}
        </span>
        <span class="min-w-0 flex-1 truncate">
          <span class="text-[15px] font-bold">{{ s.name }}</span>
          <span class="num ml-1 text-xs text-dim">{{ upper(s.code) }}</span>
        </span>
        <span class="shrink-0 text-right text-xs text-muted">
          <span class="num block text-sm font-semibold text-ink">{{ fmt(s.price) }}</span>
          <span class="num" :class="dirClass(s.zdf)">{{ arrow(s.zdf) }} {{ pct(s.zdf) }}</span>
        </span>
      </div>

      <div class="mt-2.5 mb-1.5 flex items-baseline gap-1.5">
        <span class="num text-2xl leading-none font-bold text-gold">{{ fmt(s.totalScore, 1) }}</span>
        <span class="text-xs text-muted">权重得分</span>
        <span class="num ml-auto text-right text-xs text-muted">
          次数 {{ s.countScore }} · 板块 {{ fmt(s.boardScore, 1) }}
        </span>
      </div>

      <div class="mb-2 flex h-1.5 overflow-hidden rounded-sm bg-card2">
        <i class="bg-blue" :style="{ width: (s.countScore / s.totalScore) * 100 + '%' }"></i>
        <i class="bg-cyan" :style="{ width: (s.boardScore / s.totalScore) * 100 + '%' }"></i>
      </div>

      <div class="mb-2 flex gap-3 text-[11px] text-muted">
        <span><i class="mr-1 inline-block h-[7px] w-[7px] rounded-[2px] bg-blue"></i>次数得分</span>
        <span><i class="mr-1 inline-block h-[7px] w-[7px] rounded-[2px] bg-cyan"></i>板块得分</span>
      </div>

      <div class="flex flex-col gap-1">
        <div
          v-for="b in s.boards"
          :key="b.name + b.rank"
          class="flex items-center gap-1.5 rounded-md bg-card2 px-2 py-1 text-xs text-muted"
        >
          <span class="num min-w-[34px] font-bold text-gold">No.{{ b.rank }}</span>
          <span class="min-w-0 flex-1 truncate text-ink">{{ b.name }}</span>
          <span class="num text-cyan">+{{ fmt(b.boardScore, 1) }}</span>
        </div>
      </div>
    </article>
  </div>
</template>
