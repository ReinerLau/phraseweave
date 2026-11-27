<script setup lang="ts">
import type { ContentMode } from "../lib/types";

const props = defineProps<{
  modelValue: ContentMode;
  sentenceCount: number;
  allCount: number;
  disabled?: boolean;
}>();

const emit = defineEmits<{ "update:modelValue": [mode: ContentMode] }>();

function select(mode: ContentMode) {
  if (props.disabled || mode === props.modelValue) return;
  emit("update:modelValue", mode);
}
</script>

<template>
  <div
    class="mode-switch"
    role="group"
    aria-label="朗读内容"
  >
    <button
      type="button"
      class="mode-option"
      :class="{ 'is-active': modelValue === 'sentence' }"
      :aria-pressed="modelValue === 'sentence'"
      :disabled="disabled || sentenceCount === 0"
      @click="select('sentence')"
    >
      <span>完整句</span>
      <span class="mode-count">{{ sentenceCount }}</span>
    </button>
    <button
      type="button"
      class="mode-option"
      :class="{ 'is-active': modelValue === 'all' }"
      :aria-pressed="modelValue === 'all'"
      :disabled="disabled || allCount === 0"
      @click="select('all')"
    >
      <span>全部分句</span>
      <span class="mode-count">{{ allCount }}</span>
    </button>
  </div>
</template>
