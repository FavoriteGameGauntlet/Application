<script setup lang="ts">
defineProps<{ title?: string; columns: number; emptyText?: string }>()
</script>
<template>
	<div v-if="title" class="section-title" role="row">
		<span role="rowheader" :aria-colspan="columns">{{ title }}</span>
	</div>
	<div v-if="emptyText" class="empty" role="row">
		<span role="cell" :aria-colspan="columns">{{ emptyText }}</span>
	</div>
	<slot v-else />
</template>
<style scoped>
.section-title {
	padding: var(--space-2) var(--space-5);
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
	background: var(--surface-sunken);
}
.empty {
	padding: var(--space-3) var(--space-5);
	font: var(--type-body-sm);
	color: var(--text-muted);
}
</style>
