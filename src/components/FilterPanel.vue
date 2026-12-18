<script setup lang="ts">
import { useId } from 'vue'
import UiIconButton from './ui/UiIconButton.vue'
import UiInput from './ui/UiInput.vue'

const {
	searchLabel,
	searchDisabled,
	filtersActive = undefined,
} = defineProps<{
	filtersActive?: boolean
	searchLabel?: string
	searchDisabled?: boolean
}>()
defineEmits<{ reset: [] }>()
const resetLabelId = useId()
const query = defineModel<string>('query')
</script>

<template>
	<section class="filter-panel">
		<div v-if="$slots.default" class="filter-panel__fields"><slot /></div>
		<div
			v-if="$slots.actions || filtersActive !== undefined"
			class="filter-panel__actions"
		>
			<slot name="actions" />
			<span v-if="filtersActive !== undefined" class="filters__action">
				<UiIconButton
					type="button"
					icon="rotate-ccw"
					:aria-labelledby="resetLabelId"
					:disabled="!filtersActive"
					@click="$emit('reset')"
				/>
				<span :id="resetLabelId" class="filters__tooltip" aria-hidden="true"
					>Сбросить фильтры</span
				>
			</span>
		</div>
		<div v-if="query !== undefined" class="filter-panel__search">
			<UiInput
				v-model="query"
				compact
				icon="search"
				clear-search
				@keydown.esc="
					!$event.isComposing && !$event.defaultPrevented && (query = '')
				"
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
	--search-width: var(
		--filter-search-width,
		min(var(--list-search-width), 100%)
	);
	flex: 1 1 min(180px, var(--search-width));
	width: var(--search-width);
	min-width: 0;
	max-width: var(--search-width);
	margin-inline-start: auto;
}
.filter-panel :deep(.filters__action) {
	position: relative;
	display: inline-flex;
}
.filter-panel :deep(.filters__tooltip) {
	display: none;
	position: absolute;
	z-index: 1;
	inset-inline-end: 0;
	bottom: calc(100% + var(--space-1));
	padding: var(--space-1) var(--space-2);
	color: var(--text-on-floating);
	background: var(--surface-floating);
	border-radius: var(--radius-sm);
	font: var(--type-caption);
	white-space: nowrap;
	pointer-events: none;
}
.filter-panel :deep(.filters__action:hover .filters__tooltip),
.filter-panel :deep(.filters__action:has(:focus-visible) .filters__tooltip) {
	display: block;
}
</style>
