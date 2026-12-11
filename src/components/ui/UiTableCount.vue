<script setup lang="ts">
const { value, label = 'Количество записей' } = defineProps<{
	value: number
	label?: string
}>()
</script>

<template>
	<span class="table-count">
		<span class="table-count__label">{{ label }}: </span
		>{{ value.toLocaleString('ru-RU') }}
	</span>
</template>

<style scoped>
.table-count {
	flex-shrink: 0;
	padding-inline-start: var(--space-2);
	border-inline-start: 1px solid var(--border-default);
	color: var(--text-muted);
	font: var(--type-mono);
	font-variant-numeric: tabular-nums;
	white-space: nowrap;
}

.table-count__label {
	position: absolute;
	width: 1px;
	height: 1px;
	overflow: hidden;
	clip-path: inset(50%);
}
</style>
