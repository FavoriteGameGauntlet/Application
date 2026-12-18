import { usePageState } from './usePageState'
import { ref, shallowRef, watch } from 'vue'

export type TableSortDirection = 'ascending' | 'descending'

type SortableColumn = { direction: TableSortDirection }

export const compareTableText = new Intl.Collator('ru', {
	numeric: true,
	sensitivity: 'base',
}).compare

export function compareTableBounds(
	a: number | null,
	b: number | null,
	direction: number,
) {
	if (a === null || b === null) return Number(a === null) - Number(b === null)
	return direction * (a - b)
}

export function useTableSort<Column extends SortableColumn | undefined>(
	columns: readonly NonNullable<Column>[],
	initialColumn: Column,
	initialDirection?: unknown,
) {
	// Store a position, not a column whose comparator can capture a page instance.
	const saved = usePageState<{ index: number; direction: TableSortDirection }>(
		'sort',
	)
	const previous =
		initialDirection === undefined && saved.value
			? columns[saved.value.index]
			: undefined
	const sortColumn = shallowRef<Column>(previous ?? initialColumn)
	const sortDirection = ref<TableSortDirection>(
		initialDirection === 'ascending' || initialDirection === 'descending'
			? initialDirection
			: previous
				? saved.value!.direction
				: (initialColumn?.direction ?? 'ascending'),
	)
	watch(
		[sortColumn, sortDirection],
		([column, direction]) => {
			saved.value = column
				? { index: columns.findIndex((c) => c === column), direction }
				: undefined
		},
		{ immediate: true },
	)

	function sortBy(column: NonNullable<Column>) {
		sortDirection.value =
			column === sortColumn.value
				? sortDirection.value === 'ascending'
					? 'descending'
					: 'ascending'
				: column.direction
		sortColumn.value = column
	}

	return { sortColumn, sortDirection, sortBy }
}
