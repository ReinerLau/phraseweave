<script setup lang="ts">
import type { ContentMode, Settings } from "../lib/types";

import { ref } from "vue";

import { setAudioDebugEnabled } from "../lib/audioDebug";
import { APP_VERSION } from "../lib/version";
import RatePicker from "./RatePicker.vue";

const props = defineProps<{
  open: boolean;
  settings: Settings;
  contentMode: ContentMode;
  wakeLockSupported: boolean;
  storageUsage?: string;
  lessonTitle?: string;
}>();

const emit = defineEmits<{
  close: [];
  update: [patch: Partial<Settings>];
  "update:contentMode": [mode: ContentMode];
  deleteLesson: [];
  clearData: [];
}>();

const loopOptions: Array<{ value: number | null; label: string }> = [
  { value: null, label: "∞" },
  { value: 3, label: "3 遍" },
  { value: 5, label: "5 遍" },
  { value: 10, label: "10 遍" },
];

function rate(value: number) {
  emit("update", { rate: value });
}

function selectMode(mode: ContentMode) {
  if (mode === props.contentMode) return;
  emit("update:contentMode", mode);
}

function toggle(
  key: "alwaysShowEnglish" | "alwaysShowChinese" | "showProgress" | "wakeLock" | "autoPlayNext",
  event: Event,
) {
  emit("update", { [key]: (event.target as HTMLInputElement).checked });
}

function loops(value: number | null) {
  emit("update", { maxLoops: value });
}

let versionTaps = 0;
let versionTapTimer: ReturnType<typeof setTimeout> | undefined;
const debugNotice = ref("");

// Hidden gesture for the temporary audio diagnostics: five taps on the
// version line. Remove with AudioDebugPanel and the debug module.
function tapVersion() {
  versionTaps += 1;
  if (versionTapTimer !== undefined) clearTimeout(versionTapTimer);
  versionTapTimer = setTimeout(() => {
    versionTaps = 0;
    versionTapTimer = undefined;
  }, 1500);
  if (versionTaps < 5) return;
  versionTaps = 0;
  if (versionTapTimer !== undefined) {
    clearTimeout(versionTapTimer);
    versionTapTimer = undefined;
  }
  setAudioDebugEnabled(true);
  debugNotice.value = "已开启音频诊断：回到播放页复现，结束后点「分享日志」发给我。";
}
</script>

<template>
  <Transition name="sheet">
    <div
      v-if="open"
      class="sheet-backdrop"
      role="presentation"
      @click.self="emit('close')"
      @keydown.esc="emit('close')"
    >
      <section
        class="sheet-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="settings-title"
      >
        <header class="sheet-header">
          <div>
            <p class="eyebrow">播放偏好</p>
            <h2 id="settings-title">设置</h2>
          </div>
          <button
            type="button"
            class="icon-button"
            aria-label="关闭设置"
            @click="emit('close')"
          >
            <span aria-hidden="true">×</span>
          </button>
        </header>

        <div class="sheet-body">
          <section class="setting-group">
            <h3>朗读模式</h3>
            <div class="setting-block">
              <div
                class="pill-group"
                role="group"
                aria-label="朗读模式"
              >
                <button
                  type="button"
                  class="pill"
                  :class="{ 'is-active': contentMode === 'sentence' }"
                  :aria-pressed="contentMode === 'sentence'"
                  @click="selectMode('sentence')"
                >
                  完整句
                </button>
                <button
                  type="button"
                  class="pill"
                  :class="{ 'is-active': contentMode === 'all' }"
                  :aria-pressed="contentMode === 'all'"
                  @click="selectMode('all')"
                >
                  全部分句
                </button>
              </div>
            </div>
            <p class="setting-note">
              播放中切换会立即生效；打开过的课程会沿用上次的模式，新课程使用这里的选择。
            </p>
          </section>

          <section class="setting-group">
            <h3>朗读速度</h3>
            <div class="setting-block">
              <RatePicker
                :model-value="settings.rate"
                @update:model-value="rate"
              />
            </div>
            <p class="setting-note">
              点一下即可切换，播放中立即生效；之前保存的速度会自动对齐到最近档位。
            </p>
          </section>

          <section class="setting-group">
            <h3>循环次数</h3>
            <div class="setting-block">
              <div
                class="pill-group"
                role="group"
                aria-label="循环次数"
              >
                <button
                  v-for="option in loopOptions"
                  :key="option.label"
                  type="button"
                  class="pill"
                  :class="{ 'is-active': settings.maxLoops === option.value }"
                  :aria-pressed="settings.maxLoops === option.value"
                  @click="loops(option.value)"
                >
                  {{ option.label }}
                </button>
              </div>
            </div>
            <p class="setting-note">达到上限只会停下等待确认，不会自动切到下一句。</p>
          </section>

          <section class="setting-group">
            <h3>字幕显示</h3>
            <label class="toggle-row">
              <span>
                <strong>常驻显示原文</strong>
                <small>默认隐藏；点播放页卡片可临时查看本句</small>
              </span>
              <input
                type="checkbox"
                :checked="settings.alwaysShowEnglish"
                @change="toggle('alwaysShowEnglish', $event)"
              />
            </label>
            <label class="toggle-row">
              <span>
                <strong>常驻显示中文</strong>
                <small>默认隐藏；点播放页卡片可临时查看本句</small>
              </span>
              <input
                type="checkbox"
                :checked="settings.alwaysShowChinese"
                @change="toggle('alwaysShowChinese', $event)"
              />
            </label>
            <p class="setting-note">
              两项独立设置；临时查看会同时显示原文和中文，切句后自动收起，不会改动这里。
            </p>
          </section>

          <section class="setting-group">
            <h3>界面显示</h3>
            <label class="toggle-row">
              <span>
                <strong>显示顶部进度</strong>
                <small>关闭后播放页顶部不显示模式、序号和进度条；播放进度仍会保存</small>
              </span>
              <input
                type="checkbox"
                :checked="settings.showProgress"
                @change="toggle('showProgress', $event)"
              />
            </label>
          </section>

          <section class="setting-group">
            <h3>播放行为</h3>
            <label class="toggle-row">
              <span>
                <strong>播放时保持屏幕常亮</strong>
                <small>
                  {{
                    wakeLockSupported
                      ? "使用 Wake Lock，离开页面会自动释放"
                      : "当前浏览器不支持 Wake Lock"
                  }}
                </small>
              </span>
              <input
                type="checkbox"
                :checked="settings.wakeLock"
                :disabled="!wakeLockSupported"
                @change="toggle('wakeLock', $event)"
              />
            </label>
            <label class="toggle-row">
              <span>
                <strong>确认后自动播放下一句</strong>
                <small>仍需手动点箭头切句</small>
              </span>
              <input
                type="checkbox"
                :checked="settings.autoPlayNext"
                @change="toggle('autoPlayNext', $event)"
              />
            </label>
          </section>

          <section class="setting-group">
            <h3>本地数据</h3>
            <p class="setting-note">
              课程和音频只保存在这台设备的浏览器里；清理 Safari 数据或卸载应用会丢失，请保留 zip
              备份。
            </p>
            <p
              v-if="storageUsage"
              class="setting-note"
            >
              已用空间：{{ storageUsage }}
            </p>
            <div
              v-if="lessonTitle"
              class="setting-block"
            >
              <button
                type="button"
                class="danger-button"
                @click="emit('deleteLesson')"
              >
                删除这门课程
              </button>
              <p class="setting-note">
                只删除本机上的「{{ lessonTitle }}」课程、音频和进度；原始 zip 不受影响。
              </p>
            </div>
            <div class="setting-block">
              <button
                type="button"
                class="danger-button"
                @click="emit('clearData')"
              >
                清空全部课程和进度
              </button>
            </div>
          </section>

          <section class="setting-group is-note">
            <h3>关于 iOS 后台</h3>
            <p class="setting-note">
              本应用为前台听读设计。锁屏或切到其他应用会暂停播放，回来后点“继续”；iOS
              不保证网页在后台继续按停顿重播。
            </p>
          </section>

          <p
            class="sheet-version"
            @click="tapVersion"
          >
            Phraseweave v{{ APP_VERSION }}
          </p>
          <p
            v-if="debugNotice"
            class="setting-note"
          >
            {{ debugNotice }}
          </p>
        </div>
      </section>
    </div>
  </Transition>
</template>
