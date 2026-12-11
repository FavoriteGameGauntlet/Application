<script setup lang="ts">
import UiScrollArea from '../../../components/ui/UiScrollArea.vue'

defineProps<{ label: string }>()
</script>

<template>
	<section class="games-table">
		<header class="games-table__title"><slot name="title" /></header>
		<UiScrollArea class="games-table__scroll" role="table" :aria-label="label">
			<slot />
		</UiScrollArea>
	</section>
</template>

<style scoped>
.games-table {
	display: flex;
	flex: 1;
	flex-direction: column;
	min-height: 0;
	overflow: hidden;
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
	box-shadow: var(--shadow-1);
}
.games-table__title {
	display: flex;
	align-items: center;
	gap: var(--space-2);
	padding: var(--space-3) var(--space-5);
}
.games-table__scroll {
	flex: 1;
}
.games-table__scroll :slotted(.row--head) {
	position: sticky;
	top: 0;
	z-index: 1;
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
	white-space: nowrap;
	background: var(--surface-sunken);
}
</style>
