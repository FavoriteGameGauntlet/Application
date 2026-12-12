import { ref, shallowRef } from 'vue'

export type TableSortDirection = 'ascending' | 'descending'

type SortableColumn = { direction: TableSortDirection }

export const compareTableText = new Intl.Collator('ru', {
	numeric: true,
	sensitivity: 'base',
}).compare

export function useTableSort<Column extends SortableColumn | undefined>(
	initialColumn: Column,
	initialDirection?: unknown,
) {
	const sortColumn = shallowRef(initialColumn)
	const sortDirection = ref<TableSortDirection>(
		initialDirection === 'ascending' || initialDirection === 'descending'
			? initialDirection
			: (initialColumn?.direction ?? 'ascending'),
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
