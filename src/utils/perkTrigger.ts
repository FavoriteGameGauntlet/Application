import type {
	GameTrigger,
	EffectTrigger,
	PerkTriggerAction,
} from '../api-facade/contracts'
import {
	gameEndStateLabels,
	triggerEventLabel,
	subjectKind,
	subjectLabels,
	triggerSubject,
} from './eventTrigger.ts'

export const triggerActionLabels: Record<PerkTriggerAction, string> = {
	add_charge: 'Добавить заряд',
	reset_charges: 'Сбросить заряды',
}
export function triggerDetail(t: GameTrigger, name?: string) {
	if (t.gameEndState) return gameEndStateLabels[t.gameEndState]
	const id = triggerSubject(t)
	if (id == null) return ''
	const kind = subjectKind(t.eventKind)
	return (
		name ||
		t.pointTypeName ||
		t.itemName ||
		t.exchangeName ||
		(kind ? subjectLabels[kind][0] : 'Игра') + ' №' + id
	)
}
export function triggerEventText(t: GameTrigger, name?: string) {
	if (t.gameEndState)
		return 'Игра ' + gameEndStateLabels[t.gameEndState].toLowerCase()
	const event = triggerEventLabel(t.eventKind)
	const detail = triggerDetail(t, name)
	if (!detail) return event
	const verb: Record<string, string> = {
		point_changed: 'Изменение',
		point_increased: 'Начисление',
		point_decreased: 'Списание',
	}
	return (verb[t.eventKind] ?? event) + ' «' + detail + '»'
}
export function skipHint(trigger: EffectTrigger, name?: string) {
	const c = trigger.cancel
	if (!c) return ''
	const label = triggerDetail(c, name)
	if (c.eventKind === 'point_increased')
		return 'Не начислять ' + (label ? '«' + label + '»' : 'очки')
	if (c.eventKind === 'point_decreased')
		return 'Не списывать ' + (label ? '«' + label + '»' : 'очки')
	if (c.eventKind === 'reward_granted')
		return 'Не выдавать награду' + (label ? ' «' + label + '»' : '')
	return 'Пропустить «' + triggerEventText(c, name) + '»'
}
