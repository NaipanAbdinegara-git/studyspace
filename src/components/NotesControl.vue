<script setup>
import { ref, computed, watch, onMounted, onUnmounted } from 'vue';
import { useI18n } from 'vue-i18n';

const STORAGE_KEY = 'studyspace_notes_v1';
const MAX_NOTES = 5;

const props = defineProps({
  isInRoom: Boolean,
  isHost: Boolean,
  roomNotes: Array,
  notesHostOnly: Boolean,
});

const emit = defineEmits(['note-action']);

const { t } = useI18n();
const rootRef = ref(null);
const isOpen = ref(false);
const newNoteText = ref('');
const localNotes = ref([]);

const loadNotes = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed.slice(0, MAX_NOTES) : [];
  } catch {
    return [];
  }
};

const saveNotes = (list) => {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(list.slice(0, MAX_NOTES)));
  } catch {
    // ignore quota errors
  }
};

onMounted(() => {
  localNotes.value = loadNotes();
});

watch(localNotes, (val) => saveNotes(val), { deep: true });

const activeNotes = computed(() => {
  if (props.isInRoom) return (props.roomNotes || []).slice(0, MAX_NOTES);
  return localNotes.value.slice(0, MAX_NOTES);
});

const canEdit = computed(() => {
  if (!props.isInRoom) return true;
  return !props.notesHostOnly || props.isHost;
});

const isFull = computed(() => activeNotes.value.length >= MAX_NOTES);

const addNote = () => {
  if (!canEdit.value || isFull.value) return;
  const text = newNoteText.value.trim();
  if (!text) return;

  if (props.isInRoom) {
    emit('note-action', 'add', { text });
  } else {
    localNotes.value.push({
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      text: text.slice(0, 120),
      done: false,
    });
  }
  newNoteText.value = '';
};

const toggleNote = (id) => {
  if (!canEdit.value) return;
  if (props.isInRoom) {
    emit('note-action', 'toggle', { noteId: id });
  } else {
    const target = localNotes.value.find((n) => n.id === id);
    if (target) target.done = !target.done;
  }
};

const removeNote = (id) => {
  if (!canEdit.value) return;
  if (props.isInRoom) {
    emit('note-action', 'remove', { noteId: id });
  } else {
    localNotes.value = localNotes.value.filter((n) => n.id !== id);
  }
};

const handleOutsidePointer = (event) => {
  if (!isOpen.value) return;
  if (rootRef.value && !rootRef.value.contains(event.target)) {
    isOpen.value = false;
  }
};

watch(isOpen, (open) => {
  if (open) {
    document.addEventListener('pointerdown', handleOutsidePointer);
  } else {
    document.removeEventListener('pointerdown', handleOutsidePointer);
  }
});

onUnmounted(() => {
  document.removeEventListener('pointerdown', handleOutsidePointer);
});
</script>

<template>
  <div ref="rootRef" class="notes-control">
    <button
      type="button"
      class="notes-fab"
      :class="{ 'is-active': isOpen }"
      :aria-label="t('notes.button')"
      :title="t('notes.button')"
      @click="isOpen = !isOpen"
    >
      <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
        <path d="M9 11l3 3L22 4" />
        <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
      </svg>
      <span class="notes-fab-label">{{ t('notes.button') }}</span>
    </button>

    <Transition name="music-picker">
      <section v-if="isOpen" class="notes-panel" :aria-label="t('notes.title')">
        <header class="notes-panel-header">
          <strong class="notes-panel-title">{{ t('notes.title') }}</strong>
          <span class="notes-count">{{ activeNotes.length }}/{{ MAX_NOTES }}</span>
        </header>

        <form v-if="canEdit" class="notes-add-form" @submit.prevent="addNote">
          <input
            v-model="newNoteText"
            type="text"
            maxlength="120"
            :disabled="isFull"
            :placeholder="isFull ? t('notes.maxReached') : t('notes.placeholder')"
          />
          <button
            type="submit"
            class="notes-add-btn"
            :disabled="isFull || !newNoteText.trim()"
            :aria-label="t('notes.add')"
            :title="t('notes.add')"
          >
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" aria-hidden="true">
              <line x1="12" y1="5" x2="12" y2="19" />
              <line x1="5" y1="12" x2="19" y2="12" />
            </svg>
          </button>
        </form>
        <p v-else class="notes-policy-hint">{{ t('notes.hostOnlyNote') }}</p>

        <ul class="notes-list">
          <li v-if="activeNotes.length === 0" class="notes-empty">{{ t('notes.empty') }}</li>
          <li
            v-for="note in activeNotes"
            :key="note.id"
            class="notes-item"
            :class="{ 'is-done': note.done }"
          >
            <button
              type="button"
              class="notes-checkbox"
              :class="{ 'is-checked': note.done }"
              :disabled="!canEdit"
              :aria-pressed="note.done"
              @click="toggleNote(note.id)"
            >
              <svg v-if="note.done" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polyline points="20 6 9 17 4 12" />
              </svg>
            </button>
            <span class="notes-item-text" @click="toggleNote(note.id)">{{ note.text }}</span>
            <button
              v-if="canEdit"
              type="button"
              class="notes-remove-btn"
              :aria-label="t('notes.remove')"
              :title="t('notes.remove')"
              @click="removeNote(note.id)"
            >
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <polyline points="3 6 5 6 21 6" />
                <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                <path d="M10 11v6" />
                <path d="M14 11v6" />
              </svg>
            </button>
          </li>
        </ul>
      </section>
    </Transition>

    <Teleport to="body">
      <div v-if="activeNotes.length > 0" class="notes-corner-overlay" aria-live="polite">
        <div
          v-for="note in activeNotes"
          :key="note.id"
          class="notes-corner-line"
          :class="{ 'is-done': note.done }"
        >
          - {{ note.text }}
        </div>
      </div>
    </Teleport>
  </div>
</template>
