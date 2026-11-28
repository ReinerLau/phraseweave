<script setup lang="ts">
import { formatRate } from "../lib/format";
import { RATE_OPTIONS } from "../lib/settings";

defineProps<{
  modelValue: number;
  fill?: boolean;
}>();

const emit = defineEmits<{ "update:modelValue": [rate: number] }>();
</script>

<template>
  <div
    class="pill-group rate-picker"
    :class="{ 'is-fill': fill }"
    role="group"
    aria-label="朗读速度"
  >
    <button
      v-for="option in RATE_OPTIONS"
      :key="option"
      type="button"
      class="pill"
      :class="{ 'is-active': modelValue === option }"
      :aria-pressed="modelValue === option"
      @click="emit('update:modelValue', option)"
    >
      {{ formatRate(option) }}
    </button>
  </div>
</template>
