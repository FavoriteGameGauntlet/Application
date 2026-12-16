import type { EffectEndCondition } from '../api-facade/contracts'
import { plural } from './plural'

function singleTrigger({ triggers }: EffectEndCondition) {
	return triggers.length === 1 ? triggers[0] : undefined
}

export function thresholdEventName(
	condition: EffectEndCondition,
	expanded = false,
) {
	const { eventCount: n } = condition
	const trigger = singleTrigger(condition)
	if (trigger?.eventKind === 'exchange_used')
		return plural(n, ['обмен', 'обмена', 'обменов'])
	if (trigger?.eventKind === 'game_ended') {
		if (trigger.gameEndState !== 'completed')
			return plural(n, [
				'завершение игры',
				'завершения игры',
				'завершений игры',
			])
		return expanded
			? plural(n, ['пройденная игра', 'пройденные игры', 'пройденных игр'])
			: plural(n, ['прохождение', 'прохождения', 'прохождений'])
	}
	return plural(n, ['событие', 'события', 'событий'])
}

/** The server gives the threshold, not the number of events still needed. */
export function effectThreshold(condition: EffectEndCondition) {
	return `${condition.eventCount} ${thresholdEventName(condition, true)}`
}

export function effectCompletion(condition: EffectEndCondition) {
	const { eventCount: n, triggers } = condition
	const trigger = singleTrigger(condition)
	if (
		trigger?.eventKind === 'game_ended' &&
		trigger.gameEndState === 'completed'
	)
		return {
			after: `${n} ${plural(n, ['пройденной игры', 'пройденных игр', 'пройденных игр'])}`,
			details: [],
		}
	if (
		trigger?.eventKind === 'exchange_used' &&
		trigger.exchangeId === undefined
	)
		return {
			after: `${n} ${plural(n, ['обмена', 'обменов', 'обменов'])}`,
			details: [],
		}
	return {
		after: `${n} ${plural(n, ['события', 'событий', 'событий'])}`,
		details: triggers,
	}
}
