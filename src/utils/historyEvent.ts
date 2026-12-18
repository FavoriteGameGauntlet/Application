import type { JournalEntry, ResourceRef } from '../api-facade/contracts'
import { gameEndStateLabels, triggerEventGroups } from './eventTrigger'

const labels = new Map([
	['game_started', 'Начало игры'],
	['game_ended', 'Завершение игры'],
	['game_time_changed', 'Изменение игрового времени'],
	['reward_granted', 'Выдача награды'],
	['point_changed', 'Изменение очков'],
	['manual_granted', 'Ручное изменение'],
	['item_transferred', 'Передача предмета'],
	['item_added', 'Получение предмета'],
	['item_removed', 'Удаление предмета'],
	['item_uses_changed', 'Изменение применений предмета'],
	['item_limit_reached', 'Достигнут лимит предметов'],
	['perk_added', 'Получение перка'],
	['perk_removed', 'Удаление перка'],
	['perk_uses_changed', 'Изменение применений перка'],
	['perk_charges_changed', 'Изменение зарядов перка'],
	['effect_added', 'Получение эффекта'],
	['effect_removed', 'Завершение эффекта'],
	['timer_created', 'Создание таймера'],
	['timer_ended', 'Завершение таймера'],
	['exchange_used', 'Обмен'],
	['wheel_row_applied', 'Результат колеса'],
])

const groupByKind = new Map(
	triggerEventGroups.flatMap(({ title, options }) =>
		options.map(({ value }) => [value, title] as const),
	),
)

const kindOptions = Array.from(labels, ([value, label]) => ({ value, label }))
export const historyKindGroups = triggerEventGroups.map(({ title }) => ({
	title,
	options: kindOptions.filter(
		({ value }) => (groupByKind.get(value) ?? 'Другое') === title,
	),
}))

export const historyEventTitle = (entry: JournalEntry) =>
	entry.parent?.kind === 'correction'
		? 'Ручное исправление'
		: (labels.get(entry.eventKind) ?? entry.eventKind)

export const historyResourceKind = (
	kind: string,
): ResourceRef['kind'] | undefined => {
	if (kind === 'point_changed') return 'points'
	if (kind.startsWith('item_')) return 'item'
	if (kind.startsWith('perk_')) return 'perk'
	if (kind.startsWith('effect_')) return 'effect'
}

export const otherParticipant = (entry: JournalEntry) =>
	entry.affectedLogin !== entry.actorLogin ? entry.affectedLogin : undefined

export const historyValue = (entry: JournalEntry, value: number) =>
	entry.eventKind === 'point_changed' && value > 0
		? `+${value}`
		: String(value).replace('-', '−')

export const historyDetails = (
	entry: JournalEntry,
	nameOf: (login: string) => string,
) =>
	[
		{ label: 'Инициатор', value: nameOf(entry.actorLogin) },
		{
			label: 'Участник',
			value: entry.affectedLogin && nameOf(entry.affectedLogin),
		},
		{
			label: 'Получатель',
			value: entry.receiverLogin && nameOf(entry.receiverLogin),
		},
		{
			label: 'Группа колеса',
			value: entry.wheelGroupId,
			resource:
				entry.wheelGroupId == null
					? undefined
					: {
							kind: 'wheel-ref' as const,
							category:
								entry.eventKind === 'wheel_row_applied'
									? ('changes' as const)
									: ('games' as const),
							groupId: entry.wheelGroupId,
						},
		},
		{
			label: 'Исход игры',
			value: entry.endState && gameEndStateLabels[entry.endState],
		},
		{
			label: 'Запрошено',
			value:
				entry.desiredChangeValue != null
					? historyValue(entry, entry.desiredChangeValue)
					: undefined,
		},
		{
			label: 'Применено',
			value:
				entry.actualChangeValue != null
					? historyValue(entry, entry.actualChangeValue)
					: undefined,
		},
		{ label: 'Итоговый баланс', value: entry.finalValue },
	].filter((fact) => fact.value != null && fact.value !== '')
