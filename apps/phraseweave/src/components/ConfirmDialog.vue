<script setup lang="ts">
withDefaults(
  defineProps<{
    open: boolean;
    title?: string;
    label?: string;
    message?: string;
    confirmLabel?: string;
    alternateLabel?: string;
    centered?: boolean;
    danger?: boolean;
    busy?: boolean;
  }>(),
  { message: "", confirmLabel: "确认", centered: false, danger: false, busy: false },
);

const emit = defineEmits<{ confirm: []; alternate: []; cancel: [] }>();
</script>

<template>
  <Transition name="fade">
    <div
      v-if="open"
      class="modal-backdrop"
      role="presentation"
      @click.self="emit('cancel')"
    >
      <section
        class="modal-card"
        :class="{ 'is-centered': centered }"
        role="dialog"
        aria-modal="true"
        :aria-label="label || title || '确认'"
      >
        <h2 v-if="title">{{ title }}</h2>
        <slot name="body">
          <p>{{ message }}</p>
        </slot>
        <div class="modal-actions">
          <button
            type="button"
            class="ghost-button"
            :disabled="busy"
            @click="emit('cancel')"
          >
            取消
          </button>
          <button
            v-if="alternateLabel"
            type="button"
            class="ghost-button"
            :disabled="busy"
            @click="emit('alternate')"
          >
            {{ alternateLabel }}
          </button>
          <button
            type="button"
            :class="danger ? 'danger-button' : 'primary-button'"
            :disabled="busy"
            @click="emit('confirm')"
          >
            {{ busy ? "处理中…" : confirmLabel }}
          </button>
        </div>
      </section>
    </div>
  </Transition>
</template>
