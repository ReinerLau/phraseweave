<script setup lang="ts">
import type { ContentMode, Lesson, Settings } from "./lib/types";

import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";

import CatalogView from "./components/CatalogView.vue";
import ConfirmDialog from "./components/ConfirmDialog.vue";
import HelpSheet from "./components/HelpSheet.vue";
import ImportDialog from "./components/ImportDialog.vue";
import PlayerView from "./components/PlayerView.vue";
import SettingsSheet from "./components/SettingsSheet.vue";
import ToastMessage from "./components/ToastMessage.vue";
import { useHashRoute } from "./composables/useHashRoute";
import { usePackImport } from "./composables/usePackImport";
import { formatBytes } from "./lib/format";
import {
  clearAllProgress,
  clearProgressForLesson,
  loadLastMode,
  resetLessonPractice,
  saveLastLesson,
} from "./lib/progress";
import { useSettings } from "./lib/settings";
import { clearStorage, deleteLesson, getAllLessons } from "./lib/storage";

const { settings, update } = useSettings();
const { route, goCatalog, goLesson } = useHashRoute();
const {
  busy: importBusy,
  error: importError,
  preview: importPreview,
  selectFile,
  commit,
  cancel: cancelImport,
  clearError,
} = usePackImport();

const lessons = ref<Lesson[]>([]);
const loading = ref(true);
const loadError = ref("");
const showSettings = ref(false);
const showHelp = ref(false);
const pendingDelete = ref<Lesson | null>(null);
const deleting = ref(false);
const confirmingReset = ref(false);
const playerResetToken = ref(0);
const confirmingClear = ref(false);
const clearing = ref(false);
const storageUsage = ref("");
const toast = ref("");
const fileInput = ref<HTMLInputElement>();
let toastTimer: ReturnType<typeof setTimeout> | undefined;

const currentLesson = computed(() => {
  const current = route.value;
  if (current.name !== "lesson") return undefined;
  return lessons.value.find((lesson) => lesson.id === current.id);
});

const contentMode = ref<ContentMode>(settings.defaultMode);
watch(
  () => currentLesson.value?.id,
  (id) => {
    if (!id) return;
    contentMode.value = loadLastMode(id) ?? settings.defaultMode;
  },
  { immediate: true },
);

const settingsContentMode = computed<ContentMode>(() =>
  currentLesson.value ? contentMode.value : settings.defaultMode,
);

const wakeLockSupported =
  typeof navigator !== "undefined" && "wakeLock" in (navigator as Navigator);

function notify(message: string) {
  toast.value = message;
  if (toastTimer !== undefined) clearTimeout(toastTimer);
  toastTimer = setTimeout(() => {
    toast.value = "";
    toastTimer = undefined;
  }, 3200);
}

async function refreshStorageUsage() {
  if (typeof navigator === "undefined" || !navigator.storage?.estimate) return;
  try {
    const estimate = await navigator.storage.estimate();
    storageUsage.value = estimate.usage ? formatBytes(estimate.usage) : "";
  } catch {
    storageUsage.value = "";
  }
}

async function refresh(options: { redirect?: boolean } = {}) {
  loading.value = true;
  loadError.value = "";
  try {
    lessons.value = await getAllLessons();
    const current = route.value;
    if (
      options.redirect !== false &&
      current.name === "lesson" &&
      !lessons.value.some((lesson) => lesson.id === current.id)
    ) {
      goCatalog();
      notify("课程不存在，可能已被删除。");
    }
  } catch (cause) {
    loadError.value = cause instanceof Error ? cause.message : "无法读取本地课程。";
  } finally {
    loading.value = false;
  }
}

function openLesson(lesson: Lesson) {
  saveLastLesson(lesson.id);
  goLesson(lesson.id);
}

function openSettings() {
  showSettings.value = true;
  void refreshStorageUsage();
}

function updateSettings(patch: Partial<Settings>) {
  update(patch);
  void refreshStorageUsage();
}

function changeContentMode(mode: ContentMode) {
  contentMode.value = mode;
  update({ defaultMode: mode });
}

function triggerImport() {
  clearError();
  fileInput.value?.click();
}

async function handleFile(file: File | undefined) {
  if (!file) return;
  await selectFile(file, (id) => lessons.value.find((lesson) => lesson.id === id));
  if (!importPreview.value && importError.value) notify(importError.value);
}

async function onFileChange(event: Event) {
  const input = event.target as HTMLInputElement;
  const file = input.files?.[0];
  input.value = "";
  await handleFile(file);
}

async function onDrop(event: DragEvent) {
  const file = event.dataTransfer?.files?.[0];
  if (file) await handleFile(file);
}

async function confirmImport() {
  const lesson = await commit();
  if (!lesson) {
    if (importError.value) notify(importError.value);
    return;
  }
  notify(`已导入「${lesson.title}」`);
  await refresh({ redirect: false });
  goLesson(lesson.id);
}

function cancelImportDialog() {
  cancelImport();
  clearError();
}

function requestResetCurrentLesson() {
  if (!currentLesson.value) return;
  confirmingReset.value = true;
}

function confirmReset() {
  const lesson = currentLesson.value;
  if (!lesson) {
    confirmingReset.value = false;
    return;
  }
  resetLessonPractice(lesson.id);
  confirmingReset.value = false;
  showSettings.value = false;
  playerResetToken.value += 1;
  notify(`已重置「${lesson.title}」的轮次和进度。`);
}

function requestDeleteCurrentLesson() {
  if (!currentLesson.value) return;
  pendingDelete.value = currentLesson.value;
}

async function confirmDelete() {
  const lesson = pendingDelete.value;
  if (!lesson) return;
  deleting.value = true;
  try {
    await deleteLesson(lesson);
    clearProgressForLesson(lesson.id);
    pendingDelete.value = null;
    await refresh({ redirect: false });
    if (route.value.name === "lesson" && route.value.id === lesson.id) goCatalog();
    showSettings.value = false;
    notify(`已删除「${lesson.title}」`);
  } catch (cause) {
    notify(cause instanceof Error ? cause.message : "删除失败。");
  } finally {
    deleting.value = false;
  }
}

async function confirmClear() {
  clearing.value = true;
  try {
    await clearStorage();
    clearAllProgress();
    lessons.value = [];
    confirmingClear.value = false;
    goCatalog();
    notify("已清空全部课程和进度。");
    await refreshStorageUsage();
  } catch (cause) {
    notify(cause instanceof Error ? cause.message : "清空失败。");
  } finally {
    clearing.value = false;
  }
}

onMounted(() => {
  void refresh();
  void refreshStorageUsage();
});

onBeforeUnmount(() => {
  if (toastTimer !== undefined) clearTimeout(toastTimer);
});
</script>

<template>
  <div
    class="app-shell"
    :class="{ 'app-shell-player': route.name === 'lesson' && currentLesson }"
    @dragover.prevent
    @drop.prevent="onDrop"
  >
    <input
      ref="fileInput"
      class="visually-hidden"
      type="file"
      accept=".zip,application/zip"
      @change="onFileChange"
    />

    <div
      v-if="loading"
      class="loading-screen"
      role="status"
    >
      <div class="loading-mark"><span></span><span></span><span></span></div>
      <p>正在读取本地课程…</p>
    </div>

    <template v-else>
      <div
        v-if="loadError"
        class="fatal-error"
      >
        <p class="eyebrow">本地存储不可用</p>
        <h1>读不到课程</h1>
        <p>{{ loadError }}</p>
        <button
          type="button"
          class="primary-button"
          @click="refresh()"
        >
          重试
        </button>
      </div>

      <PlayerView
        v-else-if="route.name === 'lesson' && currentLesson"
        :key="currentLesson.id"
        :lesson="currentLesson"
        :mode="contentMode"
        :reset-token="playerResetToken"
        @back="goCatalog"
        @settings="openSettings"
        @help="showHelp = true"
      />

      <CatalogView
        v-else
        :lessons="lessons"
        :busy="importBusy"
        @open="openLesson"
        @import="triggerImport"
        @settings="openSettings"
        @help="showHelp = true"
      />
    </template>

    <SettingsSheet
      :open="showSettings"
      :settings="settings"
      :content-mode="settingsContentMode"
      :wake-lock-supported="wakeLockSupported"
      :storage-usage="storageUsage"
      :lesson-title="currentLesson?.title"
      @close="showSettings = false"
      @update="updateSettings"
      @update:content-mode="changeContentMode"
      @reset-lesson="requestResetCurrentLesson"
      @delete-lesson="requestDeleteCurrentLesson"
      @clear-data="confirmingClear = true"
    />

    <HelpSheet
      :open="showHelp"
      @close="showHelp = false"
    />

    <ImportDialog
      :preview="importPreview"
      :busy="importBusy"
      :error="importError"
      @confirm="confirmImport"
      @cancel="cancelImportDialog"
    />

    <ConfirmDialog
      :open="confirmingReset"
      title="重置轮次和进度？"
      :message="`会把「${currentLesson?.title ?? ''}」的轮次归零，两种模式的进度都回到第一条；课程和音频保留。`"
      confirm-label="重置"
      @confirm="confirmReset"
      @cancel="confirmingReset = false"
    />

    <ConfirmDialog
      :open="Boolean(pendingDelete)"
      title="删除课程？"
      :message="`会从本机删除「${pendingDelete?.title ?? ''}」的课程、音频、进度和轮次。原始 zip 不受影响。`"
      confirm-label="删除"
      danger
      :busy="deleting"
      @confirm="confirmDelete"
      @cancel="pendingDelete = null"
    />

    <ConfirmDialog
      :open="confirmingClear"
      title="清空全部数据？"
      message="会删除本机所有课程、音频、进度和轮次，但保留播放设置。此操作不能撤销，请确认已保留课程 zip。"
      confirm-label="全部清空"
      danger
      :busy="clearing"
      @confirm="confirmClear"
      @cancel="confirmingClear = false"
    />

    <ToastMessage
      :message="toast"
      @close="toast = ''"
    />
  </div>
</template>
