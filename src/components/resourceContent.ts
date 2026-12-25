import type { Perk, Effect } from '../api-facade/contracts'
import { effectSummary } from '../utils/effectCondition'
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
): ResourceRowContent {
	const summary = effectSummary(effect.endPlan)
	const facts: NonNullable<ResourceRowContent['facts']> = []
	if (time)
		facts.push({
			text: time,
			icon: 'clock',
			label: 'Осталось времени: ' + time,
		})
	if (!time || summary.icon !== 'clock') facts.push(summary)

	return { name: effect.name, brief: modifierSummary(effect), facts }
}
