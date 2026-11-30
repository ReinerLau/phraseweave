<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";

import type { ContentMode, Lesson } from "../lib/types";
import { useAudioPlayer } from "../composables/useAudioPlayer";
import { useMediaSession } from "../composables/useMediaSession";
import { useWakeLock } from "../composables/useWakeLock";
import { itemsForMode } from "../lib/pack";
import {
  clampProgress,
  loadLastMode,
  loadProgress,
  saveLastMode,
  saveProgress,
} from "../lib/progress";
import { useSettings } from "../lib/settings";
import { getAudioBytes } from "../lib/storage";
import Icon from "./Icon.vue";
import ModeSwitch from "./ModeSwitch.vue";
import PlaybackControls from "./PlaybackControls.vue";
import RatePicker from "./RatePicker.vue";
import SubtitleCard from "./SubtitleCard.vue";

const props = defineProps<{ lesson: Lesson }>();
const emit = defineEmits<{ back: []; settings: []; help: [] }>();

const { settings, update } = useSettings();
const counts = computed(() => ({
  sentence: itemsForMode(props.lesson.items, "sentence").length,
  all: props.lesson.items.length,
}));

const initialMode = loadLastMode(props.lesson.id) ?? settings.defaultMode;
const mode = ref<ContentMode>(initialMode);
const filteredItems = computed(() => itemsForMode(props.lesson.items, mode.value));
const initialProgress = clampProgress(
  loadProgress(props.lesson.id, mode.value),
  filteredItems.value.length,
);
const currentIndexRef = ref(initialProgress.index);
const prefetchedUrls = new Map<string, string>();
const storageError = ref("");

let suppressSave = false;

function save(index: number) {
  saveProgress(props.lesson.id, mode.value, {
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
    currentIndexRef.value = index;
    if (suppressSave) return;
    save(index);
  },
});

const total = computed(() => filteredItems.value.length);
const displayIndex = computed(() => Math.min(total.value, player.currentIndex.value + 1));
const progressPercent = computed(() =>
  total.value > 0 ? ((player.currentIndex.value + 1) / total.value) * 100 : 0,
);
const atLast = computed(() => total.value > 0 && player.currentIndex.value >= total.value - 1);
const canNext = computed(() => total.value > 0);

const loopStatus = computed(() => {
  const state = player.state.value;
  if (state === "playing") return `第 ${player.loopCount.value + 1} 遍`;
  if (state === "waiting") {
    if (settings.maxLoops !== null && player.loopCount.value >= settings.maxLoops) {
      return `已循环 ${player.loopCount.value} 遍，等待确认`;
    }
    return `${(player.gapRemainingMs.value / 1000).toFixed(1)}s 后重播`;
  }
  if (state === "paused") {
    return player.pausedByVisibility.value ? "已暂停（离开页面）" : "已暂停";
  }
  if (state === "error") return player.error.value || "播放失败";
  return "准备开始";
});

const errorText = computed(() => storageError.value || player.error.value);

const footerHint = computed(() =>
  atLast.value
    ? "当前条目会一直循环，点箭头回到第一句 · 锁屏/后台会暂停"
    : "当前条目会一直循环，只有点箭头才切句 · 锁屏/后台会暂停",
);

async function switchMode(nextMode: ContentMode) {
  if (nextMode === mode.value) return;
  save(player.currentIndex.value);
  player.stop();
  mode.value = nextMode;
  saveLastMode(props.lesson.id, nextMode);
  const items = itemsForMode(props.lesson.items, nextMode);
  const progress = clampProgress(loadProgress(props.lesson.id, nextMode), items.length);
  currentIndexRef.value = progress.index;
  suppressSave = true;
  try {
    await player.setIndex(progress.index, false);
  } finally {
    suppressSave = false;
  }
}

async function togglePlay() {
  await player.toggle();
}

async function next() {
  await player.next();
}

async function previous() {
  await player.previous();
}

function setRate(rate: number) {
  update({ rate });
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
  suppressSave = true;
  try {
    await player.setIndex(initialProgress.index, false);
  } finally {
    suppressSave = false;
  }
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
        <p class="eyebrow">正在听</p>
        <h1>{{ lesson.title }}</h1>
      </div>
      <div class="header-actions">
        <button
          type="button"
          class="icon-button"
          aria-label="使用说明"
          @click="emit('help')"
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
          @click="emit('settings')"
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

      <ModeSwitch
        :model-value="mode"
        :sentence-count="counts.sentence"
        :all-count="counts.all"
        @update:model-value="switchMode"
      />

      <SubtitleCard
        :item="player.currentItem.value"
        :always-show-english="settings.alwaysShowEnglish"
        :always-show-chinese="settings.alwaysShowChinese"
        :playing="player.state.value === 'playing'"
      />

      <div
        class="loop-status"
        aria-live="polite"
      >
        <span
          class="loop-dot"
          :class="{ 'is-active': player.state.value === 'playing' }"
        ></span>
        <span>{{ loopStatus }}</span>
      </div>

      <div class="speed-row">
        <RatePicker
          :model-value="settings.rate"
          fill
          @update:model-value="setRate"
        />
      </div>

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
      <p class="footer-hint">{{ footerHint }}</p>
    </footer>
  </div>
</template>
