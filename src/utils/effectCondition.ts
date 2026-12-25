import type {
	EffectEndLeaf,
	EffectEndMode,
	EffectEndPlan,
} from '../api-facade/contracts'
import { triggerIcon } from './eventTrigger.ts'
import { formatSpan, formatSpanExact } from './format.ts'
import { quantity } from './quantity.ts'

export const modeTitle = (mode: EffectEndMode) =>
	mode === 'all' ? 'Все условия' : 'Любое условие'

export function effectLeaves(plan?: EffectEndPlan | null): EffectEndLeaf[] {
	return (
		plan?.rules.flatMap((rule) => ('rules' in rule ? rule.rules : [rule])) ?? []
	)
}

export function minimumEventCount(plan?: EffectEndPlan | null) {
	const counts = effectLeaves(plan).flatMap((rule) =>
		'eventCount' in rule ? [rule.eventCount] : [],
	)
	return counts.length ? Math.min(...counts) : null
}

export function shortestDuration(plan?: EffectEndPlan | null) {
	const times = effectLeaves(plan).flatMap((rule) =>
		'durationInSeconds' in rule ? [rule.durationInSeconds] : [],
	)
	return times.length ? Math.min(...times) : null
}

export function effectCountdown(left: number, minuteUnit?: 'м' | 'мин') {
	return left < 60 ? formatSpanExact(left) : formatSpan(left, minuteUnit)
}

export function hasCancellation(plan?: EffectEndPlan | null) {
	return effectLeaves(plan).some(
		(rule) => 'triggers' in rule && rule.triggers.some((t) => t.cancel),
	)
}

function threshold(plan?: EffectEndPlan | null) {
	if (!plan?.rules.length) return { text: 'Пока не снимут' }
	const [rule] = plan.rules
	if (plan.rules.length > 1)
		return { text: modeTitle(plan.mode), icon: 'trigger-group' }
	if ('rules' in rule)
		return { text: rule.name || modeTitle(rule.mode), icon: 'trigger-group' }
	if ('durationInSeconds' in rule)
		return { text: formatSpanExact(rule.durationInSeconds), icon: 'clock' }
	const trigger = rule.triggers.length === 1 ? rule.triggers[0] : undefined
	const unit =
		trigger?.eventKind === 'exchange_used'
			? 'обмен'
			: trigger?.eventKind === 'game_ended'
				? trigger.gameEndState === 'completed'
					? 'пройденная игра'
					: 'завершение игры'
				: 'событие'
	return {
		text: quantity(rule.eventCount, unit),
		icon: trigger ? triggerIcon(trigger.eventKind) : 'trigger-event',
	}
}

export function effectSummary(plan?: EffectEndPlan | null) {
	const summary = threshold(plan)
	const skip = hasCancellation(plan)
	return {
		...summary,
		label:
			'Завершение: ' + summary.text + (skip ? '. С пропуском действия' : ''),
		skip,
	}
}
