<script setup lang="ts">
import { computed } from "vue";

import type { PlaybackState } from "../composables/useAudioPlayer";
import Icon from "./Icon.vue";

const props = defineProps<{
  state: PlaybackState;
  canPrevious: boolean;
  canNext: boolean;
  nextLabel?: string;
}>();

const emit = defineEmits<{ previous: []; toggle: []; next: [] }>();

const playing = computed(() => props.state === "playing" || props.state === "waiting");
</script>

<template>
  <div class="playback-controls">
    <button
      type="button"
      class="control-button"
      aria-label="上一句"
      :disabled="!canPrevious"
      @click="emit('previous')"
    >
      <Icon
        name="prev"
        :size="26"
      />
    </button>
    <button
      type="button"
      class="control-button is-primary"
      :aria-label="playing ? '暂停' : '播放'"
      @click="emit('toggle')"
    >
      <Icon
        :name="playing ? 'pause' : 'play'"
        :size="30"
      />
    </button>
    <button
      type="button"
      class="control-button is-next"
      :aria-label="nextLabel ?? '下一句'"
      :disabled="!canNext"
      @click="emit('next')"
    >
      <Icon
        name="next"
        :size="26"
      />
      <span class="control-label">{{ nextLabel ?? "下一句" }}</span>
    </button>
  </div>
</template>
