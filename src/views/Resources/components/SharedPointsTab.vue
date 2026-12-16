<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import FilterPanel from '../../../components/FilterPanel.vue'
import UiRowMenu from '../../../components/ui/UiRowMenu.vue'
import UiScrollTable from '../../../components/ui/UiScrollTable.vue'
import UiSortableColumnHeader from '../../../components/ui/UiSortableColumnHeader.vue'
import UiTableHeader from '../../../components/ui/UiTableHeader.vue'
import {
	compareTableBounds,
	compareTableText,
	useTableSort,
} from '../../../composables/useTableSort'
import { resourceInterface } from '../../../interface/application'
import { useJournalStore } from '../../../stores/journalStore'
import { useResourcesStore } from '../../../stores/resourcesStore'
import { formatPointBound, formatPointValue } from '../../../utils/format'
import { plural } from '../../../utils/plural'

const resourcesStore = useResourcesStore()
const journalStore = useJournalStore()

const location = resourceInterface.shared
const title = location.label
const query = ref('')
const table = useTemplateRef<InstanceType<typeof UiScrollTable>>('table')

const balances = computed(() =>
	resourcesStore.sharedTypes
		.filter((t) => resourcesStore.sharedPoints[t.id] !== undefined)
		.map((type) => {
			const value = resourcesStore.sharedPoints[type.id]

			return {
				type,
				value,
				unit: plural(value, [
					type.unitForms.one,
					type.unitForms.several,
					type.unitForms.many,
				]),
			}
		}),
)

type Balance = (typeof balances.value)[number]

const typeColumn = {
	key: 'type',
	label: 'Название',
	direction: 'ascending',
	right: false,
	compare: (a: Balance, b: Balance, direction: number) =>
		direction * compareTableText(a.type.name, b.type.name),
} as const
const columns = [
	typeColumn,
	{
		key: 'minimum',
		label: 'Минимум',
		direction: 'ascending',
		right: true,
		compare: (a: Balance, b: Balance, direction: number) =>
			compareTableBounds(a.type.minimum, b.type.minimum, direction),
	},
	{
		key: 'maximum',
		label: 'Максимум',
		direction: 'ascending',
		right: true,
		compare: (a: Balance, b: Balance, direction: number) =>
			compareTableBounds(a.type.maximum, b.type.maximum, direction),
	},
	{
		key: 'value',
		label: 'Значение',
		direction: 'descending',
		right: true,
		compare: (a: Balance, b: Balance, direction: number) =>
			direction * (a.value - b.value),
	},
] as const
type Column = (typeof columns)[number]
const { sortColumn, sortDirection, sortBy } = useTableSort<Column>(typeColumn)

const rows = computed(() => {
	const column = sortColumn.value
	const direction = sortDirection.value === 'ascending' ? 1 : -1
	const search = query.value.trim().toLowerCase()
	return balances.value
		.filter(({ type }) => type.name.toLowerCase().includes(search))
		.sort((a, b) => column.compare(a, b, direction))
})

watch([query, sortColumn, sortDirection], () => table.value?.scrollToTop())
watch(
	() => journalStore.revision,
	() => resourcesStore.loadSharedPoints(),
	{
		immediate: true,
	},
)
</script>

<template>
	<div class="shared-points">
		<FilterPanel
			v-model:query="query"
			class="filters"
			:aria-label="location.children.filters.label"
			search-label="Поиск по названию типа общих очков"
		/>

		<UiScrollTable ref="table" label="Общие очки пати">
			<template #header>
				<UiTableHeader
					:title
					:count="rows.length"
					count-label="Количество типов общих очков"
					live-count
				/>
			</template>

			<div class="row row--head" role="row">
				<UiSortableColumnHeader
					v-for="column in columns"
					:key="column.key"
					:label="column.label"
					:direction="column === sortColumn ? sortDirection : undefined"
					:right="column.right"
					@sort="sortBy(column)"
				/>
				<span
					class="actions-heading"
					role="columnheader"
					aria-label="Действия"
				></span>
			</div>

			<UiRowMenu
				v-for="row in rows"
				:key="row.type.id"
				class="row row--body"
				role="row"
				:label="`Действия с типом очков «${row.type.name}»`"
			>
				<span class="col" role="cell">
					<span class="name">{{ row.type.name }}</span>
					<span v-if="row.type.description" class="text">{{
						row.type.description
					}}</span>
				</span>

				<span class="bound" role="cell">{{
					formatPointBound(row.type.minimum)
				}}</span>
				<span class="bound" role="cell">{{
					formatPointBound(row.type.maximum)
				}}</span>

				<span class="col col--value" role="cell">
					<span class="value">{{ formatPointValue(row.value) }}</span>
					<span class="text">{{ row.unit }}</span>
				</span>
			</UiRowMenu>

			<div v-if="!rows.length" class="empty" role="status">
				{{
					balances.length ? 'Типы очков не найдены' : 'В пати нет общих очков'
				}}
			</div>
		</UiScrollTable>
	</div>
</template>

<style scoped>
.shared-points {
	display: flex;
	flex: 1;
	flex-direction: column;
	gap: var(--space-4);
	min-height: 0;
}

.filters {
	flex-shrink: 0;
}

.row {
	display: grid;
	grid-template-columns: minmax(0, 1fr) repeat(
			3,
			var(--table-compact-column-width)
		);
	gap: var(--space-3);
	align-items: center;
	box-sizing: border-box;
	padding: var(--space-3) 60px var(--space-3) var(--space-5);
}

.actions-heading {
	position: absolute;
	width: 1px;
	height: 1px;
	overflow: hidden;
	clip-path: inset(50%);
}

.row--body {
	min-height: 84px;
	border-top: 1px solid var(--border-subtle);
}

.col {
	display: flex;
	flex-direction: column;
	gap: 4px;
	min-width: 0;
}

.col--value {
	align-items: flex-end;
}

.name {
	font: 600 15px / 1.35 var(--font-body);
	color: var(--text-strong);
	overflow-wrap: anywhere;
}

.text {
	font: var(--type-caption);
	color: var(--text-muted);
}

.bound {
	font: var(--type-mono);
	color: var(--text-muted);
	text-align: right;
	overflow-wrap: anywhere;
}

.value {
	font: 600 20px / 1 var(--font-mono);
	font-variant-numeric: tabular-nums;
	color: var(--text-strong);
	text-align: right;
	overflow-wrap: anywhere;
}

.empty {
	padding: var(--space-5);
	color: var(--text-muted);
	border-top: 1px solid var(--border-subtle);
}
</style>
