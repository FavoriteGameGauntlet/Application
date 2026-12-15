<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import ItemUses from '../../../components/ItemUses.vue'
import JournalSourceLabel from '../../../components/JournalSourceLabel.vue'
import UiBadge from '../../../components/ui/UiBadge.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiCounter from '../../../components/ui/UiCounter.vue'
import UiRowMenu, {
	type RowMenuItems,
} from '../../../components/ui/UiRowMenu.vue'
import UiScrollTable from '../../../components/ui/UiScrollTable.vue'
import UiSortableColumnHeader from '../../../components/ui/UiSortableColumnHeader.vue'
import UiTableHeader from '../../../components/ui/UiTableHeader.vue'
import { useTableSort } from '../../../composables/useTableSort'
import { resourceInterface } from '../../../interface/application'
import { useResourcesStore } from '../../../stores/resourcesStore'
import { formatMoment } from '../../../utils/format'
import {
	columns,
	sortedRows,
	thresholdEventName,
	type InventoryView,
	type ResourceRow,
} from './resourceRows'

const { view, user, query, rows, menu } = defineProps<{
	view: InventoryView
	user: string
	rows: ResourceRow[]
	selectedId?: number
	pendingCount: number
	query: string
	failed: boolean
	loading: boolean
	menu: (row: ResourceRow) => RowMenuItems
}>()
defineEmits<{ open: [row: ResourceRow]; pending: []; retry: [] }>()
const store = useResourcesStore()
const effects = resourceInterface.effects.children
const title = computed(() =>
	view === 'effects'
		? effects.active.label
		: view === 'pending'
			? effects.pending.label
			: resourceInterface[view].label,
)
const slotsLeft = computed(() => store.itemSlotsLeft(user))
const empty = {
	items: 'Нет предметов',
	perks: 'Нет перков',
	effects: 'Нет активных эффектов',
	pending: 'Нет ожидающих изменений',
}
const table = useTemplateRef('table')
type Column = (typeof columns)[InventoryView][number]
const { sortColumn, sortDirection, sortBy } = useTableSort<Column>(
	columns[view][0],
)
const sorted = ref(false)
function sort(column: Column) {
	if (sorted.value) sortBy(column)
	else {
		sortColumn.value = column
		sortDirection.value = column.direction
		sorted.value = true
	}
}
const visible = computed(() => {
	const q = query.trim().toLowerCase()
	const found = rows.filter((row) => row.name.toLowerCase().includes(q))
	return sorted.value
		? sortedRows(found, sortColumn.value, sortDirection.value)
		: found
})
watch(
	() => user,
	() => {
		sorted.value = false
	},
)
watch([() => query, () => user, sorted, sortColumn, sortDirection], () =>
	table.value?.scrollToTop(),
)
</script>

<template>
	<UiScrollTable ref="table" :label="title">
		<template #header>
			<UiTableHeader
				:title
				:count="failed || loading ? 0 : visible.length"
				live-count
			>
				<template v-if="!failed && !loading" #actions>
					<span v-if="view === 'items' && slotsLeft !== undefined" class="slots"
						>Свободно мест <b>{{ slotsLeft }}</b></span
					>
					<button
						v-else-if="view === 'effects' && pendingCount"
						type="button"
						class="waiting-link"
						@click="$emit('pending')"
					>
						{{ effects.pending.label }}
						<UiBadge tone="accent">{{ pendingCount }}</UiBadge>
					</button>
				</template>
			</UiTableHeader>
		</template>
		<div v-if="failed" class="empty" role="status">
			Не удалось загрузить ресурсы
			<UiButton variant="outline" size="sm" @click="$emit('retry')"
				>Повторить</UiButton
			>
		</div>
		<div v-else-if="loading" class="empty" role="status">Загрузка…</div>
		<template v-else>
			<div class="row row--head" :class="view" role="row">
				<UiSortableColumnHeader
					v-for="column in columns[view]"
					:key="column.label"
					:label="column.label"
					:right="column.right"
					:direction="
						sorted && sortColumn === column ? sortDirection : undefined
					"
					@sort="sort(column)"
				/>
				<span
					class="actions-heading"
					role="columnheader"
					aria-label="Действия"
				></span>
			</div>
			<UiRowMenu
				v-for="row in visible"
				:key="row.id"
				class="row row--body"
				:class="[view, { chosen: row.id === selectedId }]"
				show-trigger
				role="row"
				:items="menu(row)"
				:label="'Действия с ресурсом «' + row.name + '»'"
				@click="$emit('open', row)"
			>
				<div class="col" role="cell">
					<button type="button" class="name">{{ row.name }}</button>
					<span
						v-if="
							(row.kind === 'items' || row.kind === 'perks') && row.description
						"
						class="desc"
						:title="row.description"
						>{{ row.description }}</span
					>
					<UiBadge v-if="row.kind === 'pending' && row.change.isManualChange"
						>Ручное изменение</UiBadge
					>
				</div>
				<template v-if="row.kind === 'effects'">
					<JournalSourceLabel
						v-if="row.effect.source"
						:source="row.effect.source"
						role="cell"
					/><span role="cell" v-else>{{
						row.effect.sourceUnavailable ? 'Скрыт' : '—'
					}}</span>
				</template>
				<template v-if="row.kind === 'perks' || row.kind === 'effects'">
					<div
						v-for="(tags, column) in row.kind === 'perks'
							? [row.modifiers, row.abilityChanges]
							: [row.modifiers]"
						:key="column"
						class="tags"
						role="cell"
					>
						<span
							v-for="(tag, i) in tags"
							:key="i"
							:class="['change', tag.tone]"
							>{{ tag.text }}</span
						>
						<span v-if="!tags.length">—</span>
					</div>
				</template>
				<template v-if="row.kind === 'items'">
					<span class="value" role="cell">{{ row.copies.length }}</span>
					<div class="copies" role="cell">
						<ItemUses :copies="row.copies" />
					</div>
				</template>
				<template v-else-if="row.kind === 'perks'">
					<span role="cell" class="value">
						<UiCounter
							v-if="row.perk.usesMax !== undefined"
							label="Осталось применений"
							show-meter
							:max="row.perk.usesMax"
							:value="row.perk.usesLeft ?? 0"
						/>
						<template v-else>{{
							row.perk.kind === 'active' ? 'Без лимита' : '—'
						}}</template>
					</span>
				</template>
				<template v-else-if="row.kind === 'effects'">
					<span v-if="row.entry?.endCondition" class="threshold" role="cell">
						<span>{{ row.entry.endCondition.eventCount }}</span>
						<span>{{ thresholdEventName(row.entry.endCondition) }}</span>
					</span>
					<span v-else role="cell">—</span>
					<span class="effect-end" role="cell">{{
						store.effectTimeLeft(user, row.effect) ?? '—'
					}}</span>
				</template>
				<template v-else>
					<div class="changes">
						<template v-for="(line, index) in row.lines" :key="index">
							<span role="cell">{{ line.recipient }}</span>
							<span role="cell"
								><span :class="['change', line.tone]">{{
									line.text
								}}</span></span
							>
						</template>
						<template v-if="!row.lines.length"
							><span role="cell">—</span><span role="cell">—</span></template
						>
					</div>
					<span class="effect-end" role="cell">{{
						formatMoment(row.change.completedDate)
					}}</span>
				</template>
			</UiRowMenu>
			<div v-if="!visible.length" class="empty" role="status">
				{{ query.trim() ? 'Ничего не найдено' : empty[view] }}
			</div>
		</template>
	</UiScrollTable>
</template>
<style scoped>
.slots,
.row--body {
	font: var(--type-body-sm);
}
.slots {
	color: var(--text-muted);
}
.slots b,
.value {
	font: var(--type-mono);
	font-weight: var(--fw-semibold);
	color: var(--text-strong);
}
.slots b {
	margin-left: var(--space-2);
}
.row {
	display: grid;
	grid-template-columns: minmax(0, 1fr) 124px 206px;
	align-items: center;
	gap: var(--space-6);
	padding: var(--space-3) 60px var(--space-3) var(--list-panel-inset);
	min-width: 610px;
}
.row.perks,
.row.effects,
.row.pending {
	gap: var(--space-4);
	min-width: 770px;
}
.row.perks {
	grid-template-columns: minmax(0, 1.3fr) minmax(144px, 1fr) minmax(
			150px,
			1.2fr
		) 200px;
}
.row.effects {
	grid-template-columns:
		minmax(0, 1.3fr) minmax(0, 1fr) minmax(134px, 0.9fr)
		minmax(133px, 0.9fr) 92px;
}
.row.pending {
	grid-template-columns:
		minmax(0, 1.3fr) minmax(145px, 1fr) minmax(116px, 1fr)
		144px;
}
.row--body:is(.effects, .pending) {
	min-height: 60px;
}
.row--body:is(.effects, .pending):hover {
	background: var(--surface-sunken);
}
.threshold {
	display: grid;
	grid-template-columns: max-content 1fr;
	gap: var(--space-2);
}
.effect-end {
	text-align: right;
	font: var(--type-mono);
	color: var(--text-body);
}
.row--body {
	min-height: 76px;
	border-top: 1px solid var(--border-subtle);
	cursor: pointer;
	overflow-wrap: anywhere;
}
.row--body:hover {
	background: var(--surface-page);
}
.row.chosen {
	box-shadow: inset 3px 0 var(--accent);
	background: var(--surface-sunken);
}
.changes {
	grid-column: span 2;
	display: grid;
	grid-template-columns: subgrid;
	row-gap: var(--space-1);
	align-items: center;
}
.tags {
	display: flex;
	flex-wrap: wrap;
	gap: var(--space-1);
}
.change {
	display: inline-flex;
	font: var(--type-caption);
	font-weight: var(--fw-semibold);
	color: var(--text-body);
	background: var(--surface-sunken);
	padding: 4px 8px;
	border-radius: var(--radius-sm);
}
.plus {
	color: var(--success-text);
	background: var(--success-soft);
}
.minus {
	background: var(--danger-soft);
	color: var(--danger-text);
}
.waiting-link {
	display: flex;
	align-items: center;
	gap: var(--space-2);
	font: var(--type-body-sm);
	font-weight: var(--fw-medium);
	cursor: pointer;
	color: var(--text-strong);
	padding: 6px;
	border-radius: var(--radius-sm);
}
.waiting-link:hover {
	background: var(--surface-sunken);
}
.col {
	display: flex;
	flex-direction: column;
	min-width: 0;
	gap: var(--space-1);
	align-items: flex-start;
}
.copies {
	justify-self: end;
}
.name {
	font: var(--form-control-font);
	font-weight: var(--fw-semibold);
	color: var(--text-strong);
	text-align: left;
	overflow-wrap: anywhere;
	cursor: pointer;
	max-width: 100%;
}
.name:hover {
	text-decoration: underline;
	text-decoration-color: var(--accent);
	text-underline-offset: 3px;
}
.desc {
	white-space: nowrap;
	overflow: hidden;
	text-overflow: ellipsis;
	font: var(--type-caption);
	color: var(--text-muted);
	max-width: 100%;
}
.value {
	text-align: right;
}
.empty {
	padding: var(--space-4) var(--list-panel-inset);
	display: flex;
	align-items: center;
	gap: var(--space-3);
	color: var(--text-muted);
	font: var(--type-body-sm);
	border-top: 1px solid var(--border-subtle);
}
.actions-heading {
	position: absolute;
	width: 1px;
	height: 1px;
	overflow: hidden;
	clip-path: inset(50%);
}
</style>
