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
import { formatBounds, formatPointValue } from '../../../utils/format'
import { plural } from '../../../utils/plural'

const resourcesStore = useResourcesStore()
const journalStore = useJournalStore()

const title = resourceInterface.shared.label
const table = useTemplateRef<InstanceType<typeof UiScrollTable>>('table')

/** a bar needs both ends; an open side is written out as text */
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
		minimum: formatPointValue(minimum),
		maximum: formatPointValue(maximum),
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
			bounds: formatBounds(type.minimum, type.maximum),
		}
	}),
)

type Balance = (typeof balances.value)[number]
const typeColumn = {
	label: 'Тип',
	direction: 'ascending',
	compare: (a: Balance, b: Balance) =>
		compareTableText(a.type.name, b.type.name),
} as const
const valueColumn = {
	label: 'Сейчас',
	direction: 'descending',
	compare: (a: Balance, b: Balance) => a.value - b.value,
} as const

const { sortColumn, sortDirection, sortBy } = useTableSort<
	typeof typeColumn | typeof valueColumn | undefined
>(undefined)

const rows = computed(() => {
	const column = sortColumn.value
	const direction = sortDirection.value === 'ascending' ? 1 : -1
	return column
		? [...balances.value].sort((a, b) => direction * column.compare(a, b))
		: balances.value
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
				:label="typeColumn.label"
				:direction="sortColumn === typeColumn ? sortDirection : undefined"
				@sort="sortBy(typeColumn)"
			/>
			<span role="columnheader">Где значение между границами</span>
			<UiSortableColumnHeader
				:label="valueColumn.label"
				:direction="sortColumn === valueColumn ? sortDirection : undefined"
				right
				@sort="sortBy(valueColumn)"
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

			<span v-if="row.meter" class="col col--meter" role="cell">
				<span class="meter" role="img" :aria-label="row.meter.label"
					><i class="meter__fill" :style="{ width: row.meter.width }"></i
				></span>
				<span class="ends">
					<span>{{ row.meter.minimum }}</span>
					<span>{{ row.meter.maximum }}</span>
				</span>
			</span>
			<span v-else class="bounds" role="cell">{{ row.bounds }}</span>

			<span class="col col--value" role="cell">
				<span class="value">{{ formatPointValue(row.value) }}</span>
				<span class="text">{{ row.unit }}</span>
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
	grid-template-columns: minmax(0, 1.5fr) minmax(0, 1.6fr) 110px;
	gap: var(--space-6);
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

.col--meter {
	gap: 8px;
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

.ends {
	display: flex;
	justify-content: space-between;
	font: 500 13px / 1 var(--font-mono);
	font-variant-numeric: tabular-nums;
	color: var(--text-muted);
}

.bounds {
	font: var(--type-body-sm);
	color: var(--text-muted);
}

.value {
	font: 600 20px / 1 var(--font-mono);
	font-variant-numeric: tabular-nums;
	color: var(--text-strong);
}

.empty {
	padding: var(--space-5);
	color: var(--text-muted);
	border-top: 1px solid var(--border-subtle);
}
</style>
