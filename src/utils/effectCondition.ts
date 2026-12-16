import type { EffectEndCondition } from '../api-facade/contracts'
import { quantityUnit } from './quantity'

function singleTrigger({ triggers }: EffectEndCondition) {
	return triggers.length === 1 ? triggers[0] : undefined
}

export function thresholdEventName(
	condition: EffectEndCondition,
	expanded = false,
) {
	const { eventCount: n } = condition
	const trigger = singleTrigger(condition)
	if (trigger?.eventKind === 'exchange_used') return quantityUnit(n, 'обмен')
	if (trigger?.eventKind === 'game_ended') {
		if (trigger.gameEndState !== 'completed')
			return quantityUnit(n, 'завершение игры')
		return quantityUnit(n, expanded ? 'пройденная игра' : 'прохождение')
	}
	return quantityUnit(n, 'событие')
}

/** The server gives the threshold, not the number of events still needed. */
export function effectThreshold(condition: EffectEndCondition) {
	return `${condition.eventCount} ${thresholdEventName(condition, true)}`
}

/** Only show trigger details that the short threshold does not already describe. */
export function effectTriggerDetails(condition: EffectEndCondition) {
	const trigger = singleTrigger(condition)
	if (
		trigger?.eventKind === 'game_ended' &&
		(!trigger.gameEndState || trigger.gameEndState === 'completed')
	)
		return []
	if (
		trigger?.eventKind === 'exchange_used' &&
		trigger.exchangeId === undefined
	)
		return []
	return condition.triggers
}
