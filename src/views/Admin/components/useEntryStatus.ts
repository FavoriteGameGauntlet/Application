import { usePageState } from '../../../composables/usePageState'
import { computed, type Ref } from 'vue'
import type { RowMenuItems } from '../../../components/ui/UiRowMenu.vue'
const statuses = [
	{ value: 'active', label: 'Действующие' },
	{ value: 'deleted', label: 'Удалённые' },
	{ value: 'all', label: 'Все', pinned: true },
]
export function useEntryStatus<Row extends { deleted: boolean }>(
	source: Ref<Row[]>,
) {
	const status = usePageState('status', 'active')
	const rows = computed(() =>
		source.value.filter(
			(e) =>
				status.value === 'all' || e.deleted === (status.value === 'deleted'),
		),
	)
	return { rows, status, statuses }
}

export function entryMenu(
	deletedReason: string | undefined,
	edit: () => void,
	setDeleted: (deleted: boolean) => void,
) {
	return [
		{
			label: 'Изменить',
			icon: 'pencil',
			disabledReason: deletedReason,
			select: edit,
		},
		{
			label: 'Вернуть',
			icon: 'rotate-ccw',
			disabledReason: deletedReason ? undefined : 'Восстановление не требуется',
			select: () => setDeleted(false),
		},
		{
			label: 'Удалить',
			icon: 'trash-2',
			danger: true,
			disabledReason: deletedReason,
			select: () => setDeleted(true),
		},
	] as const satisfies RowMenuItems
}
