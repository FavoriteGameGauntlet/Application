import { compareText } from '../../../utils/alphabetical'
import { computed, type Ref } from 'vue'
import {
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
export function useColumns<Row>(
	source: Ref<Row[]>,
	columns: Column<Row>[],
	defaultCompare: (a: Row, b: Row) => number,
) {
	const { sortColumn, sortDirection, sortBy } = useTableSort<
		Column<Row> | undefined
	>(columns, undefined)
	const sorted = computed(() => {
		const key = sortColumn.value?.get
		if (!key) return [...source.value].sort(defaultCompare)
		const factor = sortDirection.value === 'descending' ? -1 : 1
		return [...source.value].sort((a, b) => {
			const x = key(a),
				y = key(b)
			if (x == null || y == null) return Number(x == null) - Number(y == null)
			return (
				factor *
				(typeof x === 'number' && typeof y === 'number'
					? x - y
					: compareText(String(x), String(y)))
			)
		})
	})
	const options = [
		{ value: '', label: 'По умолчанию' },
		...columns.map(({ label }, i) => ({ label, value: String(i) })),
	]
	const reset = () => {
		sortColumn.value = undefined
	}
	const sort = computed(() => ({
		key: sortColumn.value ? String(columns.indexOf(sortColumn.value)) : '',
		descending: sortDirection.value === 'descending',
		options,
		select(key: string) {
			if (key === '') reset()
			else sortBy(columns[Number(key)])
		},
		toggleDirection() {
			if (sortColumn.value) sortBy(sortColumn.value)
		},
	}))
	return { sorted, selected: sortColumn, sort, reset }
}
