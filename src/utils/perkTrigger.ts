import type {
	GameEndState,
	HistoryEventKind,
	PerkTriggerAction,
} from '../api-facade/contracts'
import { gameEndStateLabels, triggerEventLabel } from './eventTrigger'

export const triggerActionLabels: Record<PerkTriggerAction, string> = {
	add_charge: 'Добавляет заряд',
	reset_charges: 'Сбрасывает заряды',
}

/** the event of a trigger with its narrowing, as one phrase: «Очки изменились (Билеты)», «Обмен (Билет на перк)» */
export const triggerEventText = (trigger: {
	eventKind: HistoryEventKind
	pointTypeId?: number
	pointTypeName?: string | null
	exchangeId?: number
	exchangeName?: string | null
	itemId?: number
	itemName?: string | null
	gameEndState?: GameEndState
}) => {
	const event = triggerEventLabel(trigger.eventKind)

	if (trigger.pointTypeId !== undefined) {
		return `${event} (${trigger.pointTypeName ?? 'удалённые очки'})`
	}

	if (trigger.exchangeId !== undefined) {
		return `${event} (${trigger.exchangeName ?? 'удалённый обмен'})`
	}

	if (trigger.itemId !== undefined) {
		return `${event} (${trigger.itemName ?? 'удалённый предмет'})`
	}

	if (trigger.gameEndState) {
		return `${event} (${gameEndStateLabels[trigger.gameEndState].toLowerCase()})`
	}

	return event
}
