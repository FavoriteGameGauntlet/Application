<script setup lang="ts">
import { computed, useTemplateRef, watch } from 'vue'
import type { PointType } from '../../../api-facade/contracts'
import UiScrollTable from '../../../components/ui/UiScrollTable.vue'
import UiSortableColumnHeader from '../../../components/ui/UiSortableColumnHeader.vue'
import UiTableHeader from '../../../components/ui/UiTableHeader.vue'
import {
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

const title = resourceInterface.shared.label
const table = useTemplateRef<InstanceType<typeof UiScrollTable>>('table')

const meterOf = (type: PointType, value: number) => {
	const { minimum, maximum } = type
	if (minimum === null || maximum === null || maximum <= minimum) {
		return undefined
	}

	const share = Math.min(
		Math.max((value - minimum) / (maximum - minimum), 0),
		1,
	)

	return {
		width: `${share * 100}%`,
		label: `${formatPointValue(value)} в диапазоне от ${formatPointValue(minimum)} до ${formatPointValue(maximum)}`,
	}
}

const balances = computed(() =>
	resourcesStore.sharedTypes.map((type) => {
		const value = resourcesStore.sharedPoints[type.id] ?? 0

		return {
			type,
			value,
			unit: plural(value, [
				type.unitForms.one,
				type.unitForms.several,
				type.unitForms.many,
			]),
			meter: meterOf(type, value),
		}
	}),
)

type Balance = (typeof balances.value)[number]

function compareBounds(a: number | null, b: number | null, direction: number) {
	if (a === null || b === null) return Number(a === null) - Number(b === null)
	return direction * (a - b)
}

const typeColumn = {
	key: 'type',
	label: 'Тип',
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
			compareBounds(a.type.minimum, b.type.minimum, direction),
	},
	{
		key: 'maximum',
		label: 'Максимум',
		direction: 'ascending',
		right: true,
		compare: (a: Balance, b: Balance, direction: number) =>
			compareBounds(a.type.maximum, b.type.maximum, direction),
	},
	{
		key: 'value',
		label: 'Сейчас',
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
	return [...balances.value].sort((a, b) => column.compare(a, b, direction))
})

watch([sortColumn, sortDirection], () => table.value?.scrollToTop())
watch(
	() => journalStore.revision,
	() => resourcesStore.loadSharedPoints(),
	{
		immediate: true,
	},
)
</script>

<template>
	<UiScrollTable ref="table" label="Общие очки пати">
		<template #header>
			<UiTableHeader
				:title
				:count="rows.length"
				count-label="Количество типов общих очков"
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
		</div>

		<div
			v-for="row in rows"
			:key="row.type.id"
			class="row row--body"
			role="row"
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
				<span
					v-if="row.meter"
					class="meter"
					role="img"
					:aria-label="row.meter.label"
				>
					<i class="meter__fill" :style="{ width: row.meter.width }"></i>
				</span>
			</span>
		</div>

		<div v-if="!rows.length" class="empty" role="status">
			В пати нет общих очков
		</div>
	</UiScrollTable>
</template>

<style scoped>
.row {
	display: grid;
	grid-template-columns: minmax(0, 1fr) 112px 112px minmax(140px, 26%);
	gap: var(--space-4);
	align-items: center;
	box-sizing: border-box;
	padding: var(--space-3) var(--space-5);
}

.row--head {
	min-height: 40px;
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

.meter {
	display: block;
	width: min(160px, 100%);
	margin-top: var(--space-1);
	height: 8px;
	overflow: hidden;
	background: var(--border-subtle);
	border-radius: 4px;
}

.meter__fill {
	display: block;
	height: 100%;
	background: var(--accent);
	border-radius: 4px;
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
