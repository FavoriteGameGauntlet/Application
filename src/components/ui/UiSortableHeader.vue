<script
	setup
	lang="ts"
	generic="Column extends { label: string; right?: boolean }"
>
import type { TableSortDirection } from '../../composables/useTableSort'
import UiIcon from './UiIcon.vue'

defineProps<{
	columns: readonly Column[]
	selected?: Column
	direction: TableSortDirection
}>()
defineEmits<{ sort: [column: Column] }>()
</script>

<template>
	<div class="row row--head" role="row">
		<span
			v-for="column in columns"
			:key="column.label"
			class="column-header"
			:class="{ 'column-header--right': column.right }"
			role="columnheader"
			:aria-sort="selected === column ? direction : undefined"
		>
			<button
				class="column-header__button"
				type="button"
				@click="$emit('sort', column)"
			>
				{{ column.label }}
				<UiIcon
					class="column-header__arrow"
					:name="direction === 'ascending' ? 'chevron-up' : 'chevron-down'"
					:size="12"
				/>
			</button>
		</span>
		<span
			class="actions-heading"
			role="columnheader"
			aria-label="Действия"
		></span>
	</div>
</template>

<style scoped>
.actions-heading {
	position: absolute;
	width: 1px;
	height: 1px;
	overflow: hidden;
	clip-path: inset(50%);
}
.column-header--right {
	justify-self: end;
}

.column-header__button {
	display: inline-flex;
	align-items: center;
	gap: var(--space-1);
	min-height: 32px;
	padding: 0;
	font: inherit;
	letter-spacing: inherit;
	text-transform: inherit;
	color: inherit;
	background: none;
	border: 0;
	border-radius: var(--radius-xs);
	cursor: pointer;
}

.column-header--right .column-header__button {
	position: relative;
	margin-inline-end: calc(-1 * var(--space-3));
	padding-inline-end: var(--space-3);
	text-align: right;
}

.column-header--right .column-header__arrow {
	position: absolute;
	inset-block-start: 50%;
	inset-inline-end: 0;
	transform: translateY(-50%);
}

.column-header:not([aria-sort]) .column-header__arrow {
	visibility: hidden;
}

.column-header__button:is(:hover, :focus-visible),
[aria-sort] > .column-header__button {
	color: var(--text-strong);
}
</style>
