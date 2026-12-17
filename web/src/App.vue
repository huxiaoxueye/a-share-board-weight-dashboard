<script setup>
import { computed, onMounted, onUnmounted, ref } from 'vue';
import StatusBar from './components/StatusBar.vue';
import SectionTitle from './components/SectionTitle.vue';
import TopCards from './components/TopCards.vue';
import BoardList from './components/BoardList.vue';
import BoardDetail from './components/BoardDetail.vue';
import RankingTable from './components/RankingTable.vue';
import MobileTabs from './components/MobileTabs.vue';
import { countdown } from './utils/format.js';

const data = ref(null);
const loading = ref(true);
const error = ref('');
const refreshing = ref(false);
const now = ref(Date.now());
const cooldown = ref(0);
const activeTab = ref('top');

let clockTimer;
let pollTimer;
let cooldownTimer;

const nextMs = computed(() => (data.value?.nextUpdateAt ? Date.parse(data.value.nextUpdateAt) : 0));
const countdownText = computed(() => (nextMs.value ? countdown(nextMs.value - now.value) : '--:--'));

async function load() {
  refreshing.value = true;
  try {
    const res = await fetch('/api/snapshot', { cache: 'no-store' });
    if (!res.ok) throw new Error(`接口返回 ${res.status}`);
    data.value = await res.json();
    error.value = '';
  } catch (e) {
    error.value = `数据获取失败：${e.message}`;
  } finally {
    loading.value = false;
    refreshing.value = false;
  }
}

function manualRefresh() {
  if (cooldown.value > 0 || refreshing.value) return;
  load();
  cooldown.value = 10;
  clearInterval(cooldownTimer);
  cooldownTimer = setInterval(() => {
    cooldown.value -= 1;
    if (cooldown.value <= 0) clearInterval(cooldownTimer);
  }, 1000);
}

function selectTab(id) {
  activeTab.value = id;
  const el = document.getElementById(`sec-${id}`);
  if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
}

onMounted(() => {
  load();
  clockTimer = setInterval(() => {
    now.value = Date.now();
  }, 1000);
  // 后端按 nextUpdateAt 更新，前端到点后拉取最新快照
  pollTimer = setInterval(() => {
    if (nextMs.value && Date.now() >= nextMs.value + 1500) load();
  }, 5000);
});

onUnmounted(() => {
  clearInterval(clockTimer);
  clearInterval(pollTimer);
  clearInterval(cooldownTimer);
});
</script>

<template>
  <StatusBar
    :data="data"
    :countdown="countdownText"
    :refreshing="refreshing"
    :cooldown="cooldown"
    @refresh="manualRefresh"
  />

  <div
    v-if="data?.stale"
    class="border-b border-gold/40 bg-gold/10 px-3 py-2 text-xs text-gold sm:px-5"
  >
    数据滞后：{{ data.staleReason }}
  </div>
  <div v-if="error" class="border-b border-up/40 bg-up/10 px-3 py-2 text-xs text-up sm:px-5">
    {{ error }}
  </div>

  <main class="mx-auto max-w-[1440px] px-3 pb-24 sm:px-5 sm:pb-12">
    <div v-if="loading" class="py-20 text-center text-sm text-muted">正在加载数据…</div>

    <template v-else>
      <section id="sec-top" class="mt-4 scroll-mt-28 sm:scroll-mt-16">
        <SectionTitle
          title="权重得分 TOP 10"
          sub="次数得分 + 所在板块得分"
          rule="板块分：2.0 / 1.9 / 1.8 / 1.7 / 1.6 / 1.5 / 1.4 / 1.3 / 1.2 / 1.1"
        />
        <TopCards :ranking="data?.ranking ?? []" />
      </section>

      <section
        class="mt-5 grid grid-cols-[minmax(0,1fr)] gap-3 lg:grid-cols-[minmax(0,1.05fr)_minmax(0,1.35fr)]"
      >
        <div id="sec-boards" class="min-w-0 scroll-mt-28 sm:scroll-mt-16">
          <BoardList :boards="data?.boards ?? []" />
        </div>
        <div id="sec-detail" class="min-w-0 scroll-mt-28 sm:scroll-mt-16">
          <BoardDetail :boards="data?.boards ?? []" />
        </div>
      </section>

      <section id="sec-all" class="mt-5 scroll-mt-28 sm:scroll-mt-16">
        <SectionTitle title="完整权重榜单" :sub="`共 ${data?.ranking?.length ?? 0} 只个股`" />
        <RankingTable :ranking="data?.ranking ?? []" />
      </section>

      <footer class="mt-5 text-xs leading-relaxed text-dim">
        口径：同花顺概念板块（共 {{ data?.boardTotal ?? '--' }} 个）涨幅前 10，每个板块取涨幅前 10
        只个股，剔除 ST 与停牌；同一股票出现在多个板块时板块分累加。<br />
        并列排序：权重得分 → 出现板块数 → 最靠前板块名次 → 个股涨幅。<br />
        更新节奏：交易日集合竞价 09:15–09:25 每分钟，交易时段每 5 分钟；其余时段展示最近一次快照。<br />
        数据来源：同花顺金融数据。数据仅供参考，不构成投资建议。
      </footer>
    </template>
  </main>

  <MobileTabs :active="activeTab" @select="selectTab" />
</template>
