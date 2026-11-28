<script setup lang="ts">
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";

import type { ContentMode, Lesson } from "../lib/types";
import { useAudioPlayer } from "../composables/useAudioPlayer";
import { useMediaSession } from "../composables/useMediaSession";
import { useWakeLock } from "../composables/useWakeLock";
import { formatClock } from "../lib/format";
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
const completed = ref(initialProgress.completed);
const currentIndexRef = ref(initialProgress.index);
const prefetchedUrls = new Map<string, string>();
const showAB = ref(false);
const storageError = ref("");

let suppressSave = false;

function save(index: number, isCompleted: boolean) {
  saveProgress(props.lesson.id, mode.value, {
    index,
    completed: isCompleted,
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
    completed.value = false;
    save(index, false);
  },
  onCompleted: () => {
    completed.value = true;
    save(currentIndexRef.value, true);
  },
});

const total = computed(() => filteredItems.value.length);
const displayIndex = computed(() => Math.min(total.value, player.currentIndex.value + 1));
const progressPercent = computed(() =>
  total.value > 0 ? ((player.currentIndex.value + 1) / total.value) * 100 : 0,
);
const atLast = computed(() => total.value > 0 && player.currentIndex.value >= total.value - 1);
const nextLabel = computed(() => (atLast.value ? "完成" : "下一句"));
const canNext = computed(() => total.value > 0 && player.state.value !== "done");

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
  if (state === "done") return "本模式已完成";
  if (state === "error") return player.error.value || "播放失败";
  return "准备开始";
});

const showCompletion = computed(
  () => player.state.value === "done" || (completed.value && player.state.value === "idle"),
);

const errorText = computed(() => storageError.value || player.error.value);

const footerHint = computed(() =>
  atLast.value
    ? "当前条目会一直循环，点“完成”结束本模式 · 锁屏/后台会暂停"
    : "当前条目会一直循环，只有点“下一句”才切换 · 锁屏/后台会暂停",
);

async function switchMode(nextMode: ContentMode) {
  if (nextMode === mode.value) return;
  save(player.currentIndex.value, completed.value);
  player.stop();
  mode.value = nextMode;
  saveLastMode(props.lesson.id, nextMode);
  const items = itemsForMode(props.lesson.items, nextMode);
  const progress = clampProgress(loadProgress(props.lesson.id, nextMode), items.length);
  completed.value = progress.completed;
  currentIndexRef.value = progress.index;
  suppressSave = true;
  try {
    await player.setIndex(progress.index, false);
  } finally {
    suppressSave = false;
  }
}

async function togglePlay() {
  if (completed.value) {
    completed.value = false;
    save(player.currentIndex.value, false);
  }
  await player.toggle();
}

async function next() {
  completed.value = false;
  await player.next();
}

async function previous() {
  completed.value = false;
  await player.previous();
}

async function restart() {
  completed.value = false;
  currentIndexRef.value = 0;
  await player.restart();
  save(0, false);
}

async function replay() {
  await player.replay();
}

function setRate(rate: number) {
  update({ rate });
}

function toggleAB() {
  showAB.value = !showAB.value;
}

function enableAB(enabled: boolean) {
  player.enableAB(enabled);
}

function setA() {
  player.setA();
}

function setB() {
  player.setB();
}

function resetAB() {
  player.resetAB();
}

function seekPosition(event: Event) {
  player.seek(Number((event.target as HTMLInputElement).value));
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
  [player.currentItem, () => player.currentIndex.value, () => props.lesson.title],
  () => {
    mediaSession.update(
      props.lesson.title,
      player.currentItem.value,
      player.currentIndex.value,
      filteredItems.value.length,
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
  const nextItem = filteredItems.value[index + 1];
  for (const [id, url] of prefetchedUrls) {
    if (id === nextItem?.id) continue;
    URL.revokeObjectURL(url);
    prefetchedUrls.delete(id);
  }
  if (!nextItem || prefetchedUrls.has(nextItem.id)) return;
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
  save(player.currentIndex.value, completed.value);
  for (const url of prefetchedUrls.values()) URL.revokeObjectURL(url);
  prefetchedUrls.clear();
});

function clock(seconds: number) {
  return formatClock(seconds);
}

function showChinese() {
  update({ showChinese: !settings.showChinese });
}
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
      <div class="player-progress">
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
        :show-chinese="settings.showChinese"
        :playing="player.state.value === 'playing'"
        @toggle-chinese="showChinese"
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

      <section
        v-if="showCompletion"
        class="completion-banner"
      >
        <div>
          <strong>本模式已完成</strong>
          <p>可以换一种模式继续，或从头再听一遍。</p>
        </div>
        <div class="completion-actions">
          <button
            type="button"
            class="ghost-button"
            @click="restart"
          >
            重新开始
          </button>
          <button
            type="button"
            class="ghost-button"
            @click="switchMode(mode === 'sentence' ? 'all' : 'sentence')"
          >
            切换模式
          </button>
        </div>
      </section>

      <section class="ab-panel">
        <button
          type="button"
          class="ab-toggle"
          :aria-expanded="showAB"
          :aria-pressed="player.abEnabled.value"
          @click="toggleAB"
        >
          <Icon
            name="loop"
            :size="17"
          />
          A-B 循环
          <span v-if="player.abEnabled.value">
            {{ clock(player.abA.value) }} –
            {{ player.abB.value === null ? "句末" : clock(player.abB.value) }}
          </span>
        </button>
        <div
          v-if="showAB"
          class="ab-body"
        >
          <label class="toggle-row compact-toggle">
            <span>
              <strong>只循环 A-B 范围</strong>
              <small>默认是整句；播放到想要的位置后点“设 A/B”即可</small>
            </span>
            <input
              type="checkbox"
              :checked="player.abEnabled.value"
              @change="enableAB(($event.target as HTMLInputElement).checked)"
            />
          </label>
          <div class="ab-scrub">
            <input
              class="range"
              type="range"
              min="0"
              :max="player.duration.value || 0"
              step="0.05"
              :value="player.position.value"
              aria-label="当前播放位置"
              @input="seekPosition"
            />
            <div class="ab-times">
              <span>{{ clock(player.position.value) }}</span>
              <span>{{ clock(player.duration.value) }}</span>
            </div>
          </div>
          <div class="ab-actions">
            <button
              type="button"
              class="ghost-button compact"
              @click="setA"
            >
              设 A
            </button>
            <button
              type="button"
              class="ghost-button compact"
              @click="setB"
            >
              设 B
            </button>
            <button
              type="button"
              class="ghost-button compact"
              @click="resetAB"
            >
              重置
            </button>
            <button
              type="button"
              class="ghost-button compact"
              @click="replay"
            >
              从头重播
            </button>
          </div>
        </div>
      </section>
    </main>

    <footer class="player-footer">
      <PlaybackControls
        :state="player.state.value"
        :can-previous="player.currentIndex.value > 0"
        :can-next="canNext"
        :next-label="nextLabel"
        @previous="previous"
        @toggle="togglePlay"
        @next="next"
      />
      <p class="footer-hint">{{ footerHint }}</p>
    </footer>
  </div>
</template>
