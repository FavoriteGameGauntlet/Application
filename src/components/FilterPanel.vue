<script setup lang="ts">
import UiInput from './ui/UiInput.vue'

const { searchLabel, searchDisabled } = defineProps<{
	searchLabel?: string
	searchDisabled?: boolean
}>()
const query = defineModel<string>('query')
</script>

<template>
	<section class="filter-panel">
		<div v-if="$slots.default" class="filter-panel__fields"><slot /></div>
		<div v-if="$slots.actions" class="filter-panel__actions">
			<slot name="actions" />
		</div>
		<div v-if="query !== undefined" class="filter-panel__search">
			<UiInput
				v-model="query"
				compact
				icon="search"
				label="Поиск"
				:aria-label="searchLabel"
				:disabled="searchDisabled"
			/>
		</div>
	</section>
</template>

<style scoped>
.filter-panel {
	display: flex;
	flex-wrap: wrap;
	align-items: flex-end;
	gap: var(--space-3);
	padding: var(--space-4) var(--list-panel-inset);
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
}
.filter-panel__fields {
	display: contents;
}
.filter-panel__fields > :deep(*) {
	width: var(--filter-field-width, min(224px, 100%));
}
.filter-panel__actions {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	min-height: var(--form-control-height);
	gap: var(--space-2);
}
.filter-panel__actions:only-child {
	min-height: calc(
		var(--form-label-size) + var(--form-label-gap) + var(--form-control-height)
	);
}
.filter-panel__search {
	width: var(--filter-search-width, min(var(--list-search-width), 100%));
	margin-inline-start: auto;
}
</style>
