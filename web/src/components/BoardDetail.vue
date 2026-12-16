<script setup>
import { computed, ref, watch } from 'vue';
import { fmt, pct, dirClass, arrow, upper } from '../utils/format.js';

const props = defineProps({
  boards: { type: Array, default: () => [] },
});

const current = ref(0);

// 默认选中第一个成分满 10 只的板块，避免首屏表格过短
watch(
  () => props.boards,
  (list) => {
    const idx = list.findIndex((b) => b.stocks.length >= 10);
    current.value = idx >= 0 ? idx : 0;
  },
  { immediate: true },
);

const board = computed(() => props.boards[current.value] ?? null);
</script>

<template>
  <div class="min-w-0 rounded-lg border border-line bg-card p-3.5">
    <h3 class="text-sm font-bold">板块成分明细 · 各板块涨幅前 10</h3>
    <p class="mb-3 text-xs text-muted">成分不足 10 只的板块如实显示实际只数</p>

    <div class="mb-2 flex gap-1.5 overflow-x-auto pb-2">
      <button
        v-for="(b, i) in boards"
        :key="b.code"
        class="flex h-7 shrink-0 items-center gap-1.5 rounded-full border px-3 text-xs"
        :class="
          i === current
            ? 'border-blue/60 bg-blue/15 text-[#BFD6FF]'
            : 'border-line2 bg-card2 text-muted'
        "
        @click="current = i"
      >
        {{ b.rank }}. {{ b.name }}
        <b class="num text-up">{{ fmt(b.zdf) }}%</b>
      </button>
    </div>

    <div class="overflow-x-auto">
      <table v-if="board" class="w-full border-collapse">
        <thead>
          <tr class="border-b border-line text-xs font-normal text-muted">
            <th class="py-1.5 text-left">名次</th>
            <th class="hidden py-1.5 text-right sm:table-cell">代码</th>
            <th class="py-1.5 text-right">名称</th>
            <th class="py-1.5 text-right">现价</th>
            <th class="py-1.5 text-right">涨跌幅</th>
            <th class="hidden py-1.5 text-right sm:table-cell">换手率</th>
            <th class="hidden py-1.5 text-right sm:table-cell">流通市值(亿)</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="s in board.stocks"
            :key="s.code"
            class="border-b border-line last:border-b-0 even:bg-white/[0.015]"
          >
            <td class="num py-2 text-left">{{ s.rank }}</td>
            <td class="num hidden py-2 text-right text-muted sm:table-cell">{{ upper(s.code) }}</td>
            <td class="py-2 text-right font-semibold">{{ s.name }}</td>
            <td class="num py-2 text-right">{{ fmt(s.price) }}</td>
            <td class="num py-2 text-right" :class="dirClass(s.zdf)">
              {{ arrow(s.zdf) }} {{ pct(s.zdf) }}
            </td>
            <td class="num hidden py-2 text-right sm:table-cell">{{ fmt(s.hsl) }}%</td>
            <td class="num hidden py-2 text-right sm:table-cell">{{ fmt(s.ltsz) }}</td>
          </tr>
          <tr v-if="!board.stocks.length">
            <td colspan="7" class="py-6 text-center text-xs text-muted">该板块暂无成分股数据</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
