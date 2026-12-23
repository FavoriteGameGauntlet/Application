import type { Perk, Effect, EffectEndCondition } from '../api-facade/contracts'
import { effectThreshold } from '../utils/effectCondition'
import { modifierSummary, perkSummary } from './catalogDetails'
import type { ResourceRowContent } from './ResourceRow.vue'
export function perkContent(perk: Perk): ResourceRowContent {
	return {
		name: perk.name,
		perkKind: perk.kind,
		brief: perkSummary(perk),
		meters:
			perk.kind === 'active' && perk.usesMax
				? [
						{
							id: perk.id,
							value: perk.usesLeft ?? 0,
							max: perk.usesMax,
							label: 'Осталось применений',
						},
					]
				: undefined,
		unlimited: perk.kind === 'active' && !perk.usesMax,
	}
}
export function effectContent(
	effect: Effect,
	time?: string,
	condition?: EffectEndCondition | null,
): ResourceRowContent {
	const threshold = condition && effectThreshold(condition)
	const facts: NonNullable<ResourceRowContent['facts']> = []
	if (time)
		facts.push({
			text: time,
			icon: 'clock',
			label: 'Осталось времени: ' + time,
		})
	if (threshold)
		facts.push({
			text: threshold,
			icon: 'condition',
			label: 'Условие завершения: ' + threshold,
		})

	return { name: effect.name, brief: modifierSummary(effect), facts }
}
