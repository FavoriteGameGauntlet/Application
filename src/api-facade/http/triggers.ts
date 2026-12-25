import type { EffectEndLeaf, EffectEndPlan, GameTrigger } from '../contracts'

/** Only selectors go back to the server. Catalogue names are read-only. */
export const fromTrigger = (trigger: GameTrigger) => ({
	eventKind: trigger.eventKind,
	subjectId: trigger.subjectId,
	pointTypeId: trigger.pointTypeId,
	exchangeId: trigger.exchangeId,
	itemId: trigger.itemId,
	wheelGroupId: trigger.wheelGroupId,
	gameEndState: trigger.gameEndState,
	actorLogin: trigger.actorLogin,
	affectedLogin: trigger.affectedLogin,
	receiverLogin: trigger.receiverLogin,
	role: trigger.role,
	desiredChangeValue: trigger.desiredChangeValue,
	actualChangeValue: trigger.actualChangeValue,
	finalValue: trigger.finalValue,
	source: trigger.source,
	ancestor: trigger.ancestor,
})

export const fromEndPlan = (
	plan: EffectEndPlan,
	updating: boolean,
): EffectEndPlan => {
	const leaf = (rule: EffectEndLeaf): EffectEndLeaf => {
		// Moving a condition or editing its threshold keeps existing progress by id.
		const id = updating ? rule.id : undefined
		if ('durationInSeconds' in rule)
			return { id, durationInSeconds: rule.durationInSeconds }
		return {
			id,
			eventCount: rule.eventCount,
			triggers: rule.triggers.map((trigger) => ({
				...fromTrigger(trigger),
				...(trigger.cancel && {
					cancel: {
						...fromTrigger(trigger.cancel),
						target: trigger.cancel.target,
					},
				}),
			})),
		}
	}
	return {
		mode: plan.mode,
		rules: plan.rules.map((rule) =>
			'rules' in rule
				? { name: rule.name, mode: rule.mode, rules: rule.rules.map(leaf) }
				: leaf(rule),
		),
	}
}
