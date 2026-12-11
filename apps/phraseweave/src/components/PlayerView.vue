<script setup lang="ts">
import type { ContentMode, Lesson } from "../lib/types";

import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";

import { useAudioPlayer } from "../composables/useAudioPlayer";
import { useForegroundReload } from "../composables/useForegroundReload";
import { useMediaSession } from "../composables/useMediaSession";
import { useWakeLock } from "../composables/useWakeLock";
import { itemsForMode } from "../lib/pack";
import {
  clampProgress,
  loadProgress,
  loadRounds,
  saveLastMode,
  saveProgress,
  saveRounds,
} from "../lib/progress";
import { useSettings } from "../lib/settings";
import { getAudioBytes } from "../lib/storage";
import ConfirmDialog from "./ConfirmDialog.vue";
import Icon from "./Icon.vue";
import JumpListSheet from "./JumpListSheet.vue";
import PlaybackControls from "./PlaybackControls.vue";
import SubtitleCard from "./SubtitleCard.vue";

const props = defineProps<{ lesson: Lesson; mode: ContentMode; resetToken?: number }>();
const emit = defineEmits<{ back: []; settings: []; help: [] }>();

const { settings } = useSettings();

const filteredItems = computed(() => itemsForMode(props.lesson.items, props.mode));
const initialProgress = clampProgress(
  loadProgress(props.lesson.id, props.mode),
  filteredItems.value.length,
);
const prefetchedUrls = new Map<string, string>();
const storageError = ref("");
const showJumpList = ref(false);
const rounds = ref(loadRounds(props.lesson.id));
const showRoundDialog = ref(false);
const roundDialogSource = ref<"manual" | "limit">("manual");

let suppressSave = false;

function save(index: number, mode: ContentMode = props.mode) {
  saveProgress(props.lesson.id, mode, {
    index,
    updatedAt: Date.now(),
  });
}

const player = useAudioPlayer({
  getItems: () => filteredItems.value,
  getSettings: () => settings,
  initialIndex: initialProgress.index,
  resolveUrl: async (item) => {
    const cached = prefetchedUrls.get(item.id);
    if (cached) {
      prefetchedUrls.delete(item.id);
      return cached;
    }
    const bytes = await getAudioBytes(props.lesson.id, item.audio);
    if (!bytes) throw new Error("音频缺失，请重新导入课程包。");
    return URL.createObjectURL(new Blob([bytes], { type: "audio/mpeg" }));
  },
  onIndexChange: (index) => {
    if (suppressSave) return;
    save(index);
  },
  onAutoAdvance: () => {
    // Only the loop through the last item marks a finished round. A hidden page
    // wraps silently and does not count, matching the manual next-track rule.
    if (!isLastItem.value || !canPromptRound()) return false;
    openRoundDialog("limit");
    return true;
  },
});

/**
 * Restore a saved index without treating the initial load as a new position.
 * `setIndex` reports the index synchronously before it awaits audio, so the
 * suppression only needs to cover the call itself; a later user jump must save.
 */
async function restoreIndex(index: number) {
  suppressSave = true;
  const pending = player.setIndex(index, false);
  suppressSave = false;
  await pending;
}

watch(
  () => props.resetToken,
  async () => {
    rounds.value = 0;
    suppressSave = true;
    const pending = player.setIndex(0, false);
    suppressSave = false;
    await pending;
  },
);

// iOS can leave Web Audio silent after the app was in the background; a fresh
// page rebuilds the audio context. The catalog is unaffected.
useForegroundReload({
  beforeReload: () => save(player.currentIndex.value),
});

const total = computed(() => filteredItems.value.length);
const displayIndex = computed(() => Math.min(total.value, player.currentIndex.value + 1));
const progressPercent = computed(() =>
  total.value > 0 ? ((player.currentIndex.value + 1) / total.value) * 100 : 0,
);
const canNext = computed(() => total.value > 0);
const isLastItem = computed(() => total.value > 0 && player.currentIndex.value === total.value - 1);
const nextRound = computed(() => rounds.value + 1);
const roundColumns = computed(() => {
  const previous = String(rounds.value);
  const next = String(nextRound.value);
  const length = Math.max(previous.length, next.length);
  const previousDigits = previous.padStart(length, " ");
  const nextDigits = next.padStart(length, " ");
  return Array.from({ length }, (_, index) => {
    const oldDigit = (previousDigits[index] ?? "").trim();
    const newDigit = (nextDigits[index] ?? "").trim();
    return {
      key: `${index}-${oldDigit}-${newDigit}`,
      old: oldDigit,
      next: newDigit,
      leading: oldDigit === "" && newDigit !== "",
      rolling: oldDigit !== newDigit,
    };
  });
});

const atLoopLimit = computed(
  () => settings.maxLoops !== null && player.loopCount.value >= settings.maxLoops,
);

const loopStatus = computed(() => {
  const state = player.state.value;
  if (state === "playing") return `第 ${player.loopCount.value + 1} 遍`;
  if (state === "waiting") {
    if (atLoopLimit.value && player.gapPhase.value === null) {
      return `已循环 ${player.loopCount.value} 遍，等待确认轮次`;
    }
    const seconds = (player.gapRemainingMs.value / 1000).toFixed(1);
    switch (player.gapPhase.value) {
      case "lead-in":
        return `准备跟读 · ${seconds}s`;
      case "cue-start":
        return "开始跟读";
      case "shadow":
        return `跟读中 · 还剩 ${seconds}s`;
      case "cue-end":
        return "跟读结束";
      case "tail":
        return atLoopLimit.value ? `准备下一句 · ${seconds}s` : `准备下一遍 · ${seconds}s`;
      default:
        return `${seconds}s 后重播`;
    }
  }
  if (state === "paused") {
    return player.pausedByVisibility.value ? "已暂停（离开页面）" : "已暂停";
  }
  if (state === "error") return player.error.value || "播放失败";
  return "准备开始";
});

const errorText = computed(() => storageError.value || player.error.value);

watch(
  () => props.mode,
  async (nextMode, previousMode) => {
    if (!previousMode || nextMode === previousMode) return;
    showJumpList.value = false;
    save(player.currentIndex.value, previousMode);
    player.stop();
    saveLastMode(props.lesson.id, nextMode);
    const items = itemsForMode(props.lesson.items, nextMode);
    const progress = clampProgress(loadProgress(props.lesson.id, nextMode), items.length);
    await restoreIndex(progress.index);
  },
);

async function togglePlay() {
  await player.toggle();
}

function canPromptRound() {
  return typeof document === "undefined" || document.visibilityState !== "hidden";
}

async function next() {
  if (showRoundDialog.value) return;
  if (isLastItem.value && canPromptRound()) {
    openRoundDialog("manual");
    return;
  }
  await player.next();
}

function openRoundDialog(source: "manual" | "limit") {
  showJumpList.value = false;
  roundDialogSource.value = source;
  showRoundDialog.value = true;
}

async function countRound() {
  showRoundDialog.value = false;
  rounds.value += 1;
  saveRounds(props.lesson.id, rounds.value);
  await player.next();
}

async function skipRound() {
  showRoundDialog.value = false;
  await player.next();
}

function cancelRound() {
  showRoundDialog.value = false;
  if (roundDialogSource.value !== "limit") return;
  // The finite-loop limit stopped the player on the last item; "cancel" means
  // keep practising it, so replay it with a fresh count for the next round.
  void player.setIndex(player.currentIndex.value, true);
}

async function previous() {
  await player.previous();
}

async function jumpTo(index: number) {
  const same = index === player.currentIndex.value;
  showJumpList.value = false;
  // Re-selecting the current item must not restart it from the beginning.
  if (same) return;
  await player.setIndex(index, player.state.value === "playing");
}

function openHelp() {
  showJumpList.value = false;
  emit("help");
}

function openSettings() {
  showJumpList.value = false;
  emit("settings");
}

const wakeLock = useWakeLock();
watch(
  [player.state, () => settings.wakeLock],
  ([state, enabled]) => {
    if (enabled && (state === "playing" || state === "waiting")) void wakeLock.request();
    else void wakeLock.release();
  },
  { immediate: true },
);

const mediaSession = useMediaSession();
mediaSession.setHandlers({
  play: () => void player.play(),
  pause: () => player.pause(),
  next: () => void next(),
  previous: () => void previous(),
});

watch(
  [
    player.currentItem,
    () => player.currentIndex.value,
    () => props.lesson.title,
    () => settings.alwaysShowEnglish,
  ],
  () => {
    mediaSession.update(
      props.lesson.title,
      player.currentItem.value,
      player.currentIndex.value,
      filteredItems.value.length,
      { exposeEnglish: settings.alwaysShowEnglish },
    );
  },
  { immediate: true },
);

onMounted(async () => {
  await restoreIndex(initialProgress.index);
});

function prefetchNext() {
  const current = player.currentItem.value;
  if (!current) return;
  const index = filteredItems.value.findIndex((item) => item.id === current.id);
  if (index < 0) return;
  const nextItem = filteredItems.value[(index + 1) % filteredItems.value.length];
  for (const [id, url] of prefetchedUrls) {
    if (id === nextItem?.id) continue;
    URL.revokeObjectURL(url);
    prefetchedUrls.delete(id);
  }
  if (!nextItem || nextItem.id === current.id || prefetchedUrls.has(nextItem.id)) return;
  void (async () => {
    try {
      const bytes = await getAudioBytes(props.lesson.id, nextItem.audio);
      if (!bytes) return;
      const url = URL.createObjectURL(new Blob([bytes], { type: "audio/mpeg" }));
      if (
        filteredItems.value.some((item) => item.id === nextItem.id) &&
        player.currentItem.value?.id !== nextItem.id
      ) {
        prefetchedUrls.set(nextItem.id, url);
      } else {
        URL.revokeObjectURL(url);
      }
    } catch {
      // Prefetch is only an optimization; playback reports the real error later.
    }
  })();
}

watch(
  () => player.currentItem.value?.id,
  () => prefetchNext(),
  { immediate: true },
);

onBeforeUnmount(() => {
  save(player.currentIndex.value);
  for (const url of prefetchedUrls.values()) URL.revokeObjectURL(url);
  prefetchedUrls.clear();
});
</script>

<template>
  <div class="player-view">
    <header class="player-header">
      <button
        type="button"
        class="icon-button"
        aria-label="返回课程列表"
        @click="emit('back')"
      >
        <Icon
          name="back"
          :size="22"
        />
      </button>
      <div class="player-heading">
        <p class="eyebrow player-rounds">第 {{ nextRound }} 轮</p>
        <h1>{{ lesson.title }}</h1>
      </div>
      <div class="header-actions">
        <button
          type="button"
          class="icon-button"
          aria-label="句子列表"
          @click="showJumpList = true"
        >
          <Icon
            name="list"
            :size="21"
          />
        </button>
        <button
          type="button"
          class="icon-button"
          aria-label="使用说明"
          @click="openHelp"
        >
          <Icon
            name="help"
            :size="21"
          />
        </button>
        <button
          type="button"
          class="icon-button"
          aria-label="设置"
          @click="openSettings"
        >
          <Icon
            name="settings"
            :size="21"
          />
        </button>
      </div>
    </header>

    <main class="player-main">
      <div
        v-if="settings.showProgress"
        class="player-progress"
      >
        <div class="progress-copy">
          <span>{{ mode === "sentence" ? "完整句" : "全部分句" }}</span>
          <span>{{ displayIndex }} / {{ total }}</span>
        </div>
        <div
          class="progress-bar"
          role="progressbar"
          :aria-valuenow="displayIndex"
          :aria-valuemax="total"
        >
          <i :style="{ width: `${progressPercent}%` }"></i>
        </div>
      </div>

      <SubtitleCard
        :item="player.currentItem.value"
        :always-show-english="settings.alwaysShowEnglish"
        :always-show-chinese="settings.alwaysShowChinese"
        :playing="player.state.value === 'playing'"
        :status="loopStatus"
      />

      <p
        class="visually-hidden"
        aria-live="polite"
      >
        {{ loopStatus }}
      </p>

      <p
        v-if="errorText"
        class="inline-error"
      >
        {{ errorText }}
      </p>
    </main>

    <footer class="player-footer">
      <PlaybackControls
        :state="player.state.value"
        :can-previous="player.currentIndex.value > 0"
        :can-next="canNext"
        @previous="previous"
        @toggle="togglePlay"
        @next="next"
      />
    </footer>

    <JumpListSheet
      :open="showJumpList"
      :items="filteredItems"
      :mode="mode"
      :current-index="player.currentIndex.value"
      @close="showJumpList = false"
      @select="jumpTo"
    />

    <ConfirmDialog
      :open="showRoundDialog"
      label="计入轮次"
      confirm-label="计入本轮"
      alternate-label="不计入"
      centered
      @confirm="countRound"
      @alternate="skipRound"
      @cancel="cancelRound"
    >
      <template #body>
        <p class="round-figure">
          <span
            class="round-digits"
            aria-hidden="true"
          >
            <span
              v-for="column in roundColumns"
              :key="column.key"
              class="round-column"
              :class="{ 'is-leading': column.leading }"
            >
              <span class="round-window">
                <span
                  v-if="column.rolling"
                  class="round-track"
                >
                  <span class="round-cell round-old">{{ column.old }}</span>
                  <span class="round-cell round-new">{{ column.next }}</span>
                </span>
                <span
                  v-else
                  class="round-cell round-new"
                >
                  {{ column.next }}
                </span>
              </span>
            </span>
          </span>
          <span class="visually-hidden">{{ nextRound }}</span>
        </p>
      </template>
    </ConfirmDialog>
  </div>
</template>
