<script setup lang="ts">
defineProps<{ message: string }>();
const emit = defineEmits<{ close: [] }>();
</script>

<template>
  <Transition name="toast">
    <div
      v-if="message"
      class="toast"
      role="status"
      aria-live="polite"
    >
      <span>{{ message }}</span>
      <button
        type="button"
        aria-label="关闭提示"
        @click="emit('close')"
      >
        ×
      </button>
    </div>
  </Transition>
</template>
