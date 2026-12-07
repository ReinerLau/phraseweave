<script setup lang="ts">
import { computed, nextTick, ref, watch } from "vue";

import {
  audioDebugEnabled,
  audioDebugEntries,
  clearAudioDebugLog,
  copyAudioDebugLog,
  setAudioDebugEnabled,
  shareAudioDebugLog,
} from "../lib/audioDebug";
import { APP_VERSION } from "../lib/version";

const open = ref(true);
const status = ref("");
const logBox = ref<HTMLElement>();

const entries = computed(() => audioDebugEntries.value.slice(-160));

watch(
  () => audioDebugEntries.value.length,
  async () => {
    await nextTick();
    const box = logBox.value;
    if (box) box.scrollTop = box.scrollHeight;
  },
);

function clock(at: number): string {
  const date = new Date(at);
  const pad = (value: number, width = 2) => String(value).padStart(width, "0");
  return `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}.${pad(
    date.getMilliseconds(),
    3,
  )}`;
}

async function share() {
  const result = await shareAudioDebugLog();
  status.value =
    result === "shared"
      ? "已打开分享"
      : result === "copied"
        ? "已复制到剪贴板"
        : "分享失败，请截图";
}

async function copy() {
  status.value = (await copyAudioDebugLog()) ? "已复制到剪贴板" : "复制失败，请截图";
}

function clear() {
  clearAudioDebugLog();
  status.value = "已清空";
}

function disable() {
  setAudioDebugEnabled(false);
  open.value = true;
  status.value = "";
}
</script>

<template>
  <section
    v-if="audioDebugEnabled"
    class="audio-debug"
  >
    <button
      v-if="!open"
      type="button"
      class="audio-debug-fab"
      @click="open = true"
    >
      音频日志
    </button>

    <div
      v-else
      class="audio-debug-panel"
    >
      <header class="audio-debug-header">
        <div>
          <p class="audio-debug-eyebrow">v{{ APP_VERSION }} · 仅诊断用</p>
          <h2>音频日志</h2>
        </div>
        <button
          type="button"
          class="audio-debug-close"
          @click="open = false"
        >
          收起
        </button>
      </header>

      <p class="audio-debug-hint">
        复现问题后点「分享日志」，把文本发给我。日志跨刷新保留；一次复现即可。
      </p>

      <div
        ref="logBox"
        class="audio-debug-log"
      >
        <p
          v-for="(entry, index) in entries"
          :key="index"
          class="audio-debug-row"
        >
          <span class="audio-debug-time">{{ clock(entry.at) }}</span>
          <span class="audio-debug-event">{{ entry.event }}</span>
          <span class="audio-debug-details">{{ JSON.stringify(entry.details) }}</span>
        </p>
        <p
          v-if="!entries.length"
          class="audio-debug-empty"
        >
          暂无事件：开始播放后这里会记录音频上下文状态和提示音调度。
        </p>
      </div>

      <div class="audio-debug-actions">
        <button
          type="button"
          class="audio-debug-primary"
          @click="share"
        >
          分享日志
        </button>
        <button
          type="button"
          @click="copy"
        >
          复制
        </button>
        <button
          type="button"
          @click="clear"
        >
          清空
        </button>
        <button
          type="button"
          @click="disable"
        >
          关闭诊断
        </button>
      </div>

      <p
        v-if="status"
        class="audio-debug-status"
      >
        {{ status }}
      </p>
    </div>
  </section>
</template>

<style scoped>
.audio-debug-fab {
  position: fixed;
  right: 14px;
  bottom: calc(96px + env(safe-area-inset-bottom));
  z-index: 30;
  border: 0;
  border-radius: 999px;
  padding: 10px 14px;
  background: rgba(17, 17, 17, 0.82);
  color: #f4f4f4;
  font-size: 12px;
  letter-spacing: 0.04em;
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.25);
}

.audio-debug-panel {
  position: fixed;
  inset: max(10px, env(safe-area-inset-top)) 10px max(10px, env(safe-area-inset-bottom));
  z-index: 35;
  display: flex;
  flex-direction: column;
  gap: 8px;
  padding: 14px;
  border-radius: 14px;
  background: rgba(16, 16, 18, 0.96);
  color: #f2f2f2;
  font-size: 12px;
  box-shadow: 0 18px 60px rgba(0, 0, 0, 0.45);
}

.audio-debug-header {
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 12px;
}

.audio-debug-header h2 {
  margin: 2px 0 0;
  font-size: 16px;
}

.audio-debug-eyebrow {
  margin: 0;
  color: #9a9aa2;
  font-size: 10px;
  letter-spacing: 0.08em;
  text-transform: uppercase;
}

.audio-debug-close {
  border: 1px solid #3a3a40;
  border-radius: 999px;
  padding: 6px 12px;
  background: transparent;
  color: #d8d8dc;
  font-size: 12px;
}

.audio-debug-hint {
  margin: 0;
  color: #b6b6be;
  line-height: 1.45;
}

.audio-debug-log {
  flex: 1;
  overflow: auto;
  padding: 8px;
  border: 1px solid #2a2a30;
  border-radius: 8px;
  background: #0b0b0d;
  font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  font-size: 10.5px;
  line-height: 1.5;
  -webkit-overflow-scrolling: touch;
}

.audio-debug-row {
  display: flex;
  gap: 6px;
  margin: 0 0 2px;
  word-break: break-all;
}

.audio-debug-time {
  flex: none;
  color: #77777f;
}

.audio-debug-event {
  flex: none;
  color: #8fd3ff;
}

.audio-debug-details {
  color: #c9c9d1;
}

.audio-debug-empty {
  margin: 0;
  color: #77777f;
}

.audio-debug-actions {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.audio-debug-actions button {
  flex: 1 1 auto;
  min-width: 72px;
  border: 1px solid #3a3a40;
  border-radius: 8px;
  padding: 9px 10px;
  background: #1c1c20;
  color: #f0f0f3;
  font-size: 12px;
}

.audio-debug-actions .audio-debug-primary {
  border-color: #2f6f4f;
  background: #1f4d37;
}

.audio-debug-status {
  margin: 0;
  color: #9fe2b7;
  font-size: 11px;
}
</style>
