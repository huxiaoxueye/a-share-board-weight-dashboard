<script setup>
import { computed, ref } from 'vue';
import { fmt, pct, dirClass, arrow, upper } from '../utils/format.js';

const props = defineProps({
  ranking: { type: Array, default: () => [] },
});

const keyword = ref('');
const onlyMulti = ref(false);

const filtered = computed(() => {
  const kw = keyword.value.trim().toLowerCase();
  return props.ranking.filter((s) => {
    if (onlyMulti.value && s.countScore < 2) return false;
    if (!kw) return true;
    return s.code.toLowerCase().includes(kw) || s.name.toLowerCase().includes(kw);
  });
});

const multiCount = computed(() => props.ranking.filter((s) => s.countScore > 1).length);
</script>

<template>
  <div class="rounded-lg border border-line bg-card p-3.5">
    <div class="mb-2 flex flex-wrap items-center gap-2">
      <input
        v-model="keyword"
        class="h-[30px] min-w-[180px] rounded-lg border border-line2 bg-card2 px-2.5 text-[13px] text-ink outline-none focus:border-blue"
        placeholder="搜索代码 / 名称"
      />
      <button
        class="h-[30px] rounded-full border px-3 text-xs"
        :class="onlyMulti ? 'border-blue/60 bg-blue/15 text-[#BFD6FF]' : 'border-line2 bg-card2 text-muted'"
        @click="onlyMulti = !onlyMulti"
      >
        仅多板块共振
      </button>
      <span class="ml-auto text-xs text-muted">
        共 {{ ranking.length }} 只 · 多板块共振 {{ multiCount }} 只
      </span>
    </div>

    <div class="overflow-x-auto">
      <table class="w-full border-collapse">
        <thead>
          <tr class="border-b border-line text-xs font-normal text-muted">
            <th class="py-1.5 text-left">名次</th>
            <th class="hidden py-1.5 text-right sm:table-cell">代码</th>
            <th class="py-1.5 text-right">名称</th>
            <th class="py-1.5 text-right">现价</th>
            <th class="py-1.5 text-right">涨跌幅</th>
            <th class="hidden py-1.5 text-right sm:table-cell">次数得分</th>
            <th class="hidden py-1.5 text-right sm:table-cell">板块得分</th>
            <th class="py-1.5 text-right">权重得分</th>
            <th class="hidden py-1.5 text-left sm:table-cell">所在板块（名次）</th>
          </tr>
        </thead>
        <tbody>
          <tr
            v-for="s in filtered"
            :key="s.code"
            class="border-b border-line last:border-b-0 even:bg-white/[0.015]"
          >
            <td class="num py-2 text-left">{{ s.rank }}</td>
            <td class="num hidden py-2 text-right text-muted sm:table-cell">{{ upper(s.code) }}</td>
            <td class="py-2 text-right font-semibold">
              {{ s.name }}
              <span class="wrap-cell mt-0.5 block text-[11px] font-normal text-muted sm:hidden">
                {{ s.boards.map((b) => `${b.name}(${b.rank})`).join('、') }}
              </span>
            </td>
            <td class="num py-2 text-right">{{ fmt(s.price) }}</td>
            <td class="num py-2 text-right" :class="dirClass(s.zdf)">
              {{ arrow(s.zdf) }} {{ pct(s.zdf) }}
            </td>
            <td class="num hidden py-2 text-right sm:table-cell">{{ s.countScore }}</td>
            <td class="num hidden py-2 text-right sm:table-cell">{{ fmt(s.boardScore, 1) }}</td>
            <td class="num py-2 text-right font-bold text-gold">{{ fmt(s.totalScore, 1) }}</td>
            <td class="wrap-cell hidden py-2 text-left text-xs text-muted sm:table-cell">
              {{ s.boards.map((b) => `${b.name}(${b.rank})`).join('、') }}
            </td>
          </tr>
          <tr v-if="!filtered.length">
            <td colspan="9" class="py-6 text-center text-xs text-muted">没有符合条件的个股</td>
          </tr>
        </tbody>
      </table>
    </div>
  </div>
</template>
