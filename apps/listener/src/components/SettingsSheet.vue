<script setup lang="ts">
import type { ContentMode, Settings } from "../lib/types";
import RatePicker from "./RatePicker.vue";

defineProps<{
  open: boolean;
  settings: Settings;
  wakeLockSupported: boolean;
  storageUsage?: string;
}>();

const emit = defineEmits<{
  close: [];
  update: [patch: Partial<Settings>];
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

function interval(event: Event) {
  emit("update", { intervalMs: Number((event.target as HTMLInputElement).value) * 1000 });
}

function defaultMode(mode: ContentMode) {
  emit("update", { defaultMode: mode });
}

function toggle(
  key: "alwaysShowEnglish" | "alwaysShowChinese" | "wakeLock" | "autoPlayNext",
  event: Event,
) {
  emit("update", { [key]: (event.target as HTMLInputElement).checked });
}

function loops(value: number | null) {
  emit("update", { maxLoops: value });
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
            <h3>默认朗读内容</h3>
            <div
              class="pill-group"
              role="group"
              aria-label="默认朗读内容"
            >
              <button
                type="button"
                class="pill"
                :class="{ 'is-active': settings.defaultMode === 'sentence' }"
                :aria-pressed="settings.defaultMode === 'sentence'"
                @click="defaultMode('sentence')"
              >
                完整句
              </button>
              <button
                type="button"
                class="pill"
                :class="{ 'is-active': settings.defaultMode === 'all' }"
                :aria-pressed="settings.defaultMode === 'all'"
                @click="defaultMode('all')"
              >
                全部分句
              </button>
            </div>
            <p class="setting-note">已经打开过的课程会记住上次使用的内容模式。</p>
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
            <div class="setting-row">
              <h3>循环间隔</h3>
              <output>{{ (settings.intervalMs / 1000).toFixed(1) }}s</output>
            </div>
            <input
              class="range"
              type="range"
              min="0"
              max="10"
              step="0.5"
              :value="settings.intervalMs / 1000"
              aria-label="每遍之间的停顿"
              @input="interval"
            />
            <p class="setting-note">每一遍播放结束后的停顿；0 表示紧接着重播。</p>
          </section>

          <section class="setting-group">
            <h3>每项最多循环</h3>
            <div
              class="pill-group"
              role="group"
              aria-label="每项最多循环"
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
            <p class="setting-note">达到上限只会停下等待确认，不会自动切到下一句。</p>
          </section>

          <section class="setting-group">
            <h3>字幕显示</h3>
            <label class="toggle-row">
              <span>
                <strong>常驻显示原文</strong>
                <small>默认隐藏；关闭时可在播放页临时查看当前句英文</small>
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
                <small>默认隐藏；关闭时可在播放页临时查看当前句译文</small>
              </span>
              <input
                type="checkbox"
                :checked="settings.alwaysShowChinese"
                @change="toggle('alwaysShowChinese', $event)"
              />
            </label>
            <p class="setting-note">
              两项独立设置；临时查看只在当前句有效，切句后自动收起，不会改动这里。
            </p>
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
            <button
              type="button"
              class="danger-button"
              @click="emit('clearData')"
            >
              清空全部课程和进度
            </button>
          </section>

          <section class="setting-group is-note">
            <h3>关于 iOS 后台</h3>
            <p class="setting-note">
              本应用为前台听读设计。锁屏或切到其他应用会暂停播放，回来后点“继续”；iOS
              不保证网页在后台按间隔循环。
            </p>
          </section>
        </div>
      </section>
    </div>
  </Transition>
</template>
