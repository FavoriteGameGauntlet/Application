import type {
	GameEndState,
	GameTrigger,
	EffectTrigger,
	PerkTrigger,
	CancelTrigger,
} from '../api-facade/contracts'

const eventIcons: Record<string, string> = {
	exchange_used: 'exchange',
	wheel_row_applied: 'wheel',
	manual_granted: 'pencil',
	reward_granted: 'rewards-cup',
}

function group(title: string, icon: string, labels: Record<string, string>) {
	return {
		title,
		options: Object.entries(labels).map(([value, label]) => ({
			value,
			label,
			icon: eventIcons[value] ?? icon,
		})),
	}
}

export const triggerEventGroups = [
	group('Очки', 'points-stack', {
		point_changed: 'Очки изменились',
		point_increased: 'Очки увеличились',
		point_decreased: 'Очки уменьшились',
	}),
	group('Игры', 'gamepad-2', {
		game_started: 'Игра началась',
		game_time_changed: 'Изменилось игровое время',
		game_ended: 'Игра закончилась',
	}),
	group('Таймеры', 'clock', {
		timer_created: 'Таймер создан',
		timer_ended: 'Завершился таймер',
	}),
	group('Предметы', 'item-potion', {
		item_added: 'Получен предмет',
		item_uses_changed: 'Использован предмет',
		item_removed: 'Предмет удалён',
		item_transferred: 'Предмет передан',
		item_limit_reached: 'Предмет не поместился',
	}),
	group('Перки', 'perk-wing', {
		perk_added: 'Получен перк',
		perk_charge_added: 'Получен заряд перка',
		perk_charge_completed: 'Получен последний заряд перка',
		perk_charges_reset: 'Заряды перка сброшены',
		perk_use_granted: 'Получено применение перка',
		perk_used: 'Перк использован',
		perk_uses_renewed: 'Применения перка восстановлены',
		perk_uses_changed: 'Изменились применения перка',
		perk_charges_changed: 'Изменились заряды перка',
		perk_removed: 'Перк удалён',
		perk_transferred: 'Перк передан',
	}),
	group('Эффекты', 'effect-hourglass', {
		effect_added: 'Получен эффект',
		effect_removed: 'Эффект удалён',
		effect_transferred: 'Эффект передан',
	}),
	group('Другие события', 'bolt', {
		exchange_used: 'Обмен',
		wheel_row_applied: 'Применён результат колеса',
		manual_granted: 'Ручное изменение',
		reward_granted: 'Выдана награда',
	}),
]
const events = new Map(
	triggerEventGroups.flatMap((g) => g.options).map((o) => [o.value, o]),
)
export const triggerEventLabel = (kind: string) =>
	events.get(kind)?.label ?? (kind || 'Выбери событие')
export const triggerIcon = (kind: string) => events.get(kind)?.icon ?? 'bolt'

export const gameEndStateLabels: Record<GameEndState, string> = {
	completed: 'Пройдена',
	cancelled: 'Отменена',
	rerolled: 'Перекручена',
}

export const subjectLabels = {
	point: ['Тип очков', 'Любые очки'],
	item: ['Предмет', 'Любой предмет'],
	exchange: ['Обмен', 'Любой обмен'],
	perk: ['Перк', 'Любой перк'],
	effect: ['Эффект', 'Любой эффект'],
	wheel: ['Пункт колеса', 'Любой пункт'],
	reward: ['Награда', 'Любая награда'],
}
export function subjectKind(eventKind: string) {
	const kind = eventKind.split('_')[0]
	return Object.hasOwn(subjectLabels, kind)
		? (kind as keyof typeof subjectLabels)
		: undefined
}
export const triggerSubject = (t: GameTrigger) =>
	t.subjectId ?? t.pointTypeId ?? t.itemId ?? t.exchangeId

// Match the server's canonical selector, including aliases on older party rules.
export function triggerKey(
	t: GameTrigger | EffectTrigger | PerkTrigger | CancelTrigger,
): string {
	const comparison = (c: GameTrigger['actualChangeValue']) =>
		c && [c.operator, c.value]
	const source = (s: GameTrigger['source']) => s && [s.eventKind, s.subjectId]
	return JSON.stringify([
		t.eventKind,
		triggerSubject(t),
		t.wheelGroupId,
		t.gameEndState,
		t.role ?? 'affected',
		t.actorLogin,
		t.affectedLogin,
		t.receiverLogin,
		comparison(t.desiredChangeValue),
		comparison(t.actualChangeValue),
		comparison(t.finalValue),
		source(t.source),
		source(t.ancestor),
		'action' in t ? t.action : undefined,
		'target' in t ? t.target : undefined,
		'cancel' in t && t.cancel
			? triggerKey({
					...t.cancel,
					target:
						t.cancel.target ??
						(t.cancel.eventKind === t.eventKind ? 'self' : 'consequence'),
				})
			: undefined,
	])
}
