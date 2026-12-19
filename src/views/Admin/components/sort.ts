import { computed, type Ref } from 'vue'
import {
	compareTableText,
	useTableSort,
	type TableSortDirection,
} from '../../../composables/useTableSort'

type Cell = string | number | undefined | null
export type Column<Row> = {
	label: string
	get: (row: Row) => Cell
	direction: TableSortDirection
}
export function column<Row>(
	label: string,
	get: Column<Row>['get'],
	descending = false,
): Column<Row> {
	return { label, get, direction: descending ? 'descending' : 'ascending' }
}
export function useColumns<Row>(source: Ref<Row[]>, columns: Column<Row>[]) {
	const { sortColumn, sortDirection, sortBy } = useTableSort<
		Column<Row> | undefined
	>(columns, undefined)
	const sorted = computed(() => {
		const key = sortColumn.value?.get
		if (!key) return source.value
		const factor = sortDirection.value === 'descending' ? -1 : 1
		return [...source.value].sort((a, b) => {
			const x = key(a),
				y = key(b)
			if (x == null || y == null) return Number(x == null) - Number(y == null)
			return (
				factor *
				(typeof x === 'number' && typeof y === 'number'
					? x - y
					: compareTableText(String(x), String(y)))
			)
		})
	})
	return {
		sorted,
		selected: sortColumn,
		direction: sortDirection,
		sort: sortBy,
		reset: () => {
			sortColumn.value = undefined
		},
	}
}
