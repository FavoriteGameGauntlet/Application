<script setup lang="ts">
import UiIcon from './ui/UiIcon.vue'
import UiProblemDot from './ui/UiProblemDot.vue'
defineProps<{ invalid?: boolean }>()
</script>
<template>
	<button type="button" class="page-link">
		<span class="page-link__content"><slot /></span>
		<slot name="value" />
		<UiProblemDot v-if="invalid" />
		<UiIcon name="chevron-right" :size="16" />
	</button>
</template>
<style scoped>
.page-link {
	display: flex;
	align-items: center;
	width: 100%;
	text-align: left;
	gap: var(--space-3);
	min-height: 54px;
	padding: var(--space-3) var(--space-2);
	color: var(--text-muted);
	font: var(--type-body-sm);
	cursor: pointer;
	overflow-wrap: anywhere;
}
.page-link:hover {
	background: var(--surface-page);
	border-radius: var(--radius-sm);
}
.page-link + .page-link {
	border-top: 1px solid var(--border-subtle);
}
.page-link__content {
	flex: 1;
	min-width: 0;
	color: var(--text-strong);
	font: var(--form-control-font);
}
.page-link .attention-dot {
	position: static;
	flex: none;
}
</style>
