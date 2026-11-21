<script setup>
import { computed, onUnmounted, ref, watch } from 'vue';
import { useI18n } from 'vue-i18n';

const props = defineProps({
  completedSession: { type: Object, default: null },
});
const { t, locale } = useI18n();

const summaryVisible = ref(false);
const dismissedSessionId = ref(null);
const summaryMonth = ref(getLocalMonth());
const summaryData = ref({ days: [], totalMinutes: 0, totalSessions: 0 });
const summaryError = ref(false);
const completionVisible = computed(() => Boolean(props.completedSession && dismissedSessionId.value !== props.completedSession.id));
const isOpen = computed(() => completionVisible.value || summaryVisible.value);
const mode = computed(() => (completionVisible.value ? 'finished' : 'summary'));
const monthDays = computed(() => {
  const [year, month] = summaryMonth.value.split('-').map(Number);
  const count = new Date(year, month, 0).getDate();
  const byDate = new Map(summaryData.value.days.map((item) => [item.day, item]));
  return Array.from({ length: count }, (_, i) => {
    const date = `${summaryMonth.value}-${String(i + 1).padStart(2, '0')}`;
    return { date, day: i + 1, ...(byDate.get(date) || {}) };
  });
});
const formattedScore = computed(() => `${Math.floor(summaryData.value.totalMinutes / 60)} ${t('summary.hours')} ${summaryData.value.totalMinutes % 60} ${t('summary.minutes')}`);

function getLocalMonth() {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

const loadSummary = async () => {
  summaryError.value = false;
  try {
    const response = await fetch(`/api/summary?month=${summaryMonth.value}`);
    if (!response.ok) throw new Error('Summary unavailable');
    summaryData.value = await response.json();
  } catch {
    summaryError.value = true;
  }
};

const openSummary = () => { summaryVisible.value = true; };
const viewSummary = () => {
  summaryVisible.value = true;
  dismissedSessionId.value = props.completedSession?.id;
};
const close = () => {
  if (completionVisible.value) dismissedSessionId.value = props.completedSession?.id;
  summaryVisible.value = false;
};
const shiftMonth = (delta) => {
  const [year, month] = summaryMonth.value.split('-').map(Number);
  const next = new Date(year, month - 1 + delta, 1);
  summaryMonth.value = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}`;
};
const onKeydown = (event) => { if (event.key === 'Escape') close(); };

watch(summaryVisible, (visible) => { if (visible) loadSummary(); });
watch(summaryMonth, () => { if (summaryVisible.value) loadSummary(); });
watch(() => props.completedSession, async (session) => {
  if (!session) return;
  const now = new Date();
  const day = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  try {
    const response = await fetch('/api/sessions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ day, durationMinutes: session.durationMinutes }),
    });
    if (!response.ok) throw new Error('Session could not be saved');
    if (summaryVisible.value) loadSummary();
  } catch { /* Show the completion result even if local storage is temporarily unavailable. */ }
});
watch(isOpen, (visible) => {
  if (visible) document.addEventListener('keydown', onKeydown);
  else document.removeEventListener('keydown', onKeydown);
});
onUnmounted(() => document.removeEventListener('keydown', onKeydown));
</script>

<template>
  <button class="summary-fab" type="button" @click="openSummary">
    <span class="summary-indicator" aria-hidden="true"></span>{{ t('summary.button') }}
  </button>

  <Transition name="summary-overlay">
      <div v-if="isOpen" class="summary-backdrop" @click.self="close">
        <section class="summary-dialog" role="dialog" aria-modal="true" :aria-label="t(mode === 'finished' ? 'summary.finishedTitle' : 'summary.title')">
          <button class="summary-close" type="button" :aria-label="t('summary.close')" @click="close">×</button>
          <template v-if="mode === 'finished'">
            <div class="finish-mark" aria-hidden="true">✓</div>
            <p class="summary-eyebrow">{{ t('summary.finishedEyebrow') }}</p>
            <h2>{{ t('summary.finishedTitle') }}</h2>
            <p class="finish-copy">{{ t('summary.finishedCopy') }}</p>
            <div class="finish-score"><span>{{ t('summary.score') }}</span><strong>{{ completedSession?.durationMinutes }} {{ t('summary.minutes') }}</strong></div>
            <div class="summary-actions">
              <button class="summary-primary" @click="viewSummary">{{ t('summary.view') }}</button>
              <button class="summary-secondary" @click="close">{{ t('summary.close') }}</button>
            </div>
          </template>
          <template v-else>
            <p class="summary-eyebrow">{{ t('summary.eyebrow') }}</p>
            <h2>{{ t('summary.title') }}</h2>
            <div class="month-nav">
              <button :aria-label="t('summary.previousMonth')" @click="shiftMonth(-1)">‹</button>
              <strong>{{ new Date(`${summaryMonth}-02T00:00:00`).toLocaleDateString(locale, { month: 'long', year: 'numeric' }) }}</strong>
              <button :aria-label="t('summary.nextMonth')" @click="shiftMonth(1)">›</button>
            </div>
            <div class="summary-score-row">
              <div><strong>{{ formattedScore }}</strong><span>{{ t('summary.focused') }}</span></div>
              <div><strong>{{ summaryData.totalSessions }}</strong><span>{{ t('summary.sessions') }}</span></div>
            </div>
            <div class="heatmap" :aria-label="t('summary.calendarLabel')">
              <div v-for="cell in monthDays" :key="cell.date" class="heat-cell" :class="{ active: cell.minutes }" :title="cell.minutes ? `${cell.minutes} ${t('summary.minutes')}` : ''" :aria-label="`${cell.day}${cell.minutes ? `, ${cell.minutes} ${t('summary.minutes')}` : ''}`"></div>
            </div>
            <div class="heatmap-legend"><span class="heat-cell"></span>{{ t('summary.noFocus') }}<span class="heat-cell active"></span>{{ t('summary.focusedDay') }}</div>
            <p v-if="summaryError" class="summary-error">{{ t('summary.unavailable') }}</p>
            <p class="summary-footnote">{{ t('summary.calendarNote') }}</p>
          </template>
        </section>
      </div>
  </Transition>
</template>
