import type { GameEndState, HistoryEventKind } from '../api-facade/contracts'

export const triggerEventGroups = [
	{
		title: 'Очки',
		options: [{ value: 'point_changed', label: 'Очки изменились' }],
	},
	{
		title: 'Игры',
		options: [
			{ value: 'game_started', label: 'Игра началась' },
			{ value: 'game_time_changed', label: 'Изменилось игровое время' },
			{ value: 'game_ended', label: 'Игра закончилась' },
		],
	},
	{
		title: 'Таймеры',
		options: [
			{ value: 'timer_created', label: 'Таймер создан' },
			{ value: 'timer_ended', label: 'Таймер закончился' },
		],
	},
	{
		title: 'Предметы',
		options: [
			{ value: 'item_added', label: 'Получен предмет' },
			{ value: 'item_uses_changed', label: 'Использован предмет' },
			{ value: 'item_removed', label: 'Предмет удалён' },
			{ value: 'item_transferred', label: 'Предмет передан' },
			{ value: 'item_limit_reached', label: 'Предмет не поместился' },
		],
	},
	{
		title: 'Перки и эффекты',
		options: [
			{ value: 'perk_transferred', label: 'Перк передан' },
			{ value: 'perk_added', label: 'Получен перк' },
			{ value: 'perk_uses_changed', label: 'Изменились применения перка' },
			{ value: 'perk_charges_changed', label: 'Изменились заряды перка' },
			{ value: 'perk_removed', label: 'Перк удалён' },
			{ value: 'effect_transferred', label: 'Эффект передан' },
			{ value: 'effect_added', label: 'Получен эффект' },
			{ value: 'effect_removed', label: 'Эффект удалён' },
		],
	},
	{
		title: 'Другое',
		options: [
			{ value: 'exchange_used', label: 'Обмен' },
			{ value: 'wheel_row_applied', label: 'Применено колесо' },
			{ value: 'manual_granted', label: 'Ручное изменение' },
		],
	},
]

const eventLabels = new Map(
	triggerEventGroups.flatMap(({ options }) =>
		options.map(({ value, label }) => [value, label] as const),
	),
)

export const triggerEventLabel = (eventKind: HistoryEventKind) =>
	eventLabels.get(eventKind) ?? eventKind

export const gameEndStateLabels: Record<GameEndState, string> = {
	completed: 'Пройдена',
	cancelled: 'Отменена',
	rerolled: 'Перекручена',
}

export const triggerFilterOf = (
	eventKind: HistoryEventKind,
	includeItem = true,
) => {
	switch (eventKind) {
		case 'point_changed':
			return 'point-type'
		case 'game_ended':
			return 'end-state'
		case 'exchange_used':
			return 'exchange'
		case 'item_uses_changed':
			return includeItem ? 'item' : undefined
	}
}
