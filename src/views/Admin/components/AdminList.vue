<script setup lang="ts" generic="Row">
import { computed, useTemplateRef, watch, toRef } from 'vue'
import type { InterfaceLocation } from '../../../interface/locations'
import UiTag from '../../../components/ui/UiTag.vue'
import UiPicker from '../../../components/ui/UiPicker.vue'
import UiPageHeader from '../../../components/ui/UiPageHeader.vue'
import UiSortableHeader from '../../../components/ui/UiSortableHeader.vue'
import { useColumns, type Column } from './sort'
import { motifs } from './headers'
import FilterPanel from '../../../components/FilterPanel.vue'
import UiScrollTable from '../../../components/ui/UiScrollTable.vue'
import UiTableHeader from '../../../components/ui/UiTableHeader.vue'
import UiButton from '../../../components/ui/UiButton.vue'

const props = defineProps<{
	embedded?: boolean
	location: InterfaceLocation
	title: string
	hasEntries?: boolean
	columns: Column<Row>[]
	rows: Row[]
	motif: keyof typeof motifs
	filters?: (string | number | undefined)[]
	filterTag?: string
	statuses?: { value: string; label: string }[]
	addDisabledReason?: string
	noAdd?: boolean
	busy?: boolean
	error?: string
	empty: string
}>()
const emit = defineEmits<{ clear: []; removeTag: []; add: []; retry: [] }>()
const status = defineModel<string>('status')
const query = defineModel<string>('query', { required: true })
function reset() {
	if (props.statuses) status.value = 'active'
	emit('clear')
}
const filtered = computed(() => props.filters?.some(Boolean))
const table = useTemplateRef('table')
const { sorted, selected, direction, sort } = useColumns(toRef(props, 'rows'))
watch([query, status, () => props.filters?.join(), selected, direction], () =>
	table.value?.scrollToTop(),
)
</script>

<template>
	<section class="admin-list">
		<UiPageHeader v-if="!embedded" :location :motif="motifs[motif]" />
		<FilterPanel
			v-model:query="query"
			:filters-active="
				$slots.fields || statuses
					? !!filtered || (!!statuses && status !== 'active')
					: undefined
			"
			@reset="reset"
			aria-label="Фильтры"
		>
			<template v-if="$slots.fields || statuses" #default
				><slot name="fields" /><UiPicker
					v-if="statuses"
					v-model="status"
					label="Статус"
					:active="status !== 'active'"
					:options="statuses"
			/></template>
			<template v-if="filterTag" #actions>
				<UiTag removable @remove="$emit('removeTag')">{{ filterTag }}</UiTag>
			</template>
		</FilterPanel>
		<UiScrollTable ref="table" :label="title" :aria-busy="busy && !error">
			<template #header>
				<UiTableHeader
					:title
					:count="busy || error ? 0 : rows.length"
					:add-label="noAdd ? undefined : 'Добавить'"
					:add-disabled-reason
					live-count
					@add="$emit('add')"
				/>
			</template>
			<UiSortableHeader :columns :selected :direction @sort="sort" />
			<div class="state" v-if="error" role="alert">
				<span>{{ error }}</span>
				<UiButton variant="outline" size="sm" @click="$emit('retry')"
					>Повторить загрузку</UiButton
				>
			</div>
			<div class="state" v-else-if="busy" role="status">Загрузка…</div>
			<div class="state" v-else-if="!rows.length" role="status">
				{{
					query.trim() || filtered
						? 'Ничего не найдено.'
						: status === 'deleted'
							? 'Удалённых записей нет.'
							: status === 'active' && hasEntries
								? 'Действующих записей нет.'
								: empty
				}}
			</div>
			<slot v-else :sorted="sorted" />
		</UiScrollTable>
	</section>
</template>
<style scoped>
.admin-list {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: var(--space-4);
	min-width: 0;
	min-height: 0;
	container-type: inline-size;
}
.row,
.admin-list :deep(.scroll-table__scroll > .ui-row-menu) {
	display: grid;
	grid-template-columns: var(--columns);
	gap: var(--space-3);
	align-items: center;
	padding: var(--space-3) 68px var(--space-3) var(--space-5);
	min-width: var(--row-width, 690px);
}
.admin-list :deep(.scroll-table__scroll > .ui-row-menu) {
	border-top: 1px solid var(--border-subtle);
	min-height: 64px;
	overflow-wrap: anywhere;
}
.admin-list :deep(.ui-row-menu:is(:hover, :focus-within)),
.admin-list :deep(.ui-row-menu--open) {
	background: var(--surface-sunken);
}
.state {
	display: flex;
	align-items: center;
	justify-content: center;
	flex-wrap: wrap;
	gap: var(--space-3);
	padding: var(--space-6);
	font: var(--type-body-sm);
	color: var(--text-muted);
}
:deep(.ui-tag) {
	height: auto;
	min-height: 30px;
	max-width: min(440px, 100%);
	padding-block: 5px;
	overflow-wrap: anywhere;
}
.admin-list :deep(.ui-row-menu) {
	font: var(--type-body-sm);
	color: var(--text-body);
}
.admin-list :deep(.ui-row-menu .num) {
	font: 500 14px/1.2 var(--font-mono);
	text-align: right;
	color: var(--text-strong);
	font-variant-numeric: tabular-nums;
}
.admin-list :deep(.ui-row-menu .primary) {
	font: 600 15px/1.35 var(--font-body);
	color: var(--text-strong);
}
.admin-list :deep(.ui-row-menu .subtle) {
	font: var(--type-caption);
	color: var(--text-muted);
}
.admin-list :deep(.ui-row-menu.chosen) {
	background: var(--accent-soft);
}
.admin-list :deep(.ui-row-menu.chosen)::before {
	position: absolute;
	content: '';
	inset: 16px auto 16px 0;
	width: 3px;
	border-radius: 2px;
	background: var(--accent);
}
.admin-list :deep(.ui-row-menu .cell) {
	min-width: 0;
}
.admin-list :deep(.ui-row-menu .ui-badge) {
	width: fit-content;
}
.admin-list :deep(.filter-panel) {
	--filter-field-width: clamp(165px, 21cqw, 224px);
	flex: none;
}
.admin-list :deep(.ui-change) {
	font-weight: var(--fw-semibold);
	border-radius: var(--radius-sm);
	padding: 4px 8px;
	max-width: 100%;
}
@container (max-width:850px) {
	.row,
	.admin-list :deep(.scroll-table__scroll > .ui-row-menu) {
		gap: 10px;
		padding-inline: 16px 58px;
	}
}
</style>
