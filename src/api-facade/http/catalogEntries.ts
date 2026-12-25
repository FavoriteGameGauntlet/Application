import type {
	ActionList,
	CatalogEntry,
	EffectEndChange,
	EffectEndCondition,
	EffectEndPlan,
	PerkTrigger,
	PointType,
	ResourceKind,
} from '../contracts'
import { http } from '../http'
import { type NamedPointModifierDto } from './changeEntry'
import { getMembers, partyPath, toSeconds } from './context'
import { toActionList, toModifiers } from './rows'

export type ItemDto = ActionList & {
	id: number
	name: string
	description: string
	usesMax: number
	conditions: NonNullable<CatalogEntry['conditions']>
}

export type EffectDto = {
	id: number
	name: string
	description: string
	endPlan?: EffectEndPlan
	endCondition?: EffectEndCondition
	endChange?: EffectEndChange
	modifiers: NamedPointModifierDto[]
}

// A simple plan also has a named projection of its only event counter.
const toEndPlan = ({
	endPlan,
	endCondition,
}: EffectDto): EffectEndPlan | null => {
	if (!endPlan || !endCondition) return endPlan ?? null
	return {
		mode: endPlan.mode,
		rules: endPlan.rules.map((rule) =>
			'triggers' in rule
				? {
						...rule,
						triggers: rule.triggers.map((trigger, index) => ({
							...trigger,
							pointTypeName: endCondition.triggers[index]?.pointTypeName,
							exchangeName: endCondition.triggers[index]?.exchangeName,
						})),
					}
				: rule,
		),
	}
}

export type PerkDto = {
	id: number
	name: string
	description: string
	modifiers: NamedPointModifierDto[]
	/** left out for a perk that is only a passive one */
	ability?: ActionList & {
		uses?: { max: number; start: number }
		chargesMax: number
		/** ISO 8601 duration */
		renewalPeriod?: string
		/** `pointTypeName` and `exchangeName` are null for a removed point type or exchange */
		triggers: PerkTrigger[]
	}
}

export type CatalogDto = { items: ItemDto; perks: PerkDto; effects: EffectDto }

/** the key of an owned resource in the backend answer: «itemId» of a copy, «perkId», «effectId» */
const ownedIdKey = {
	items: 'itemId',
	perks: 'perkId',
	effects: 'effectId',
} as const

export const toCatalogEntry = <K extends ResourceKind>(
	kind: K,
	dto: CatalogDto[K],
	pointTypes: PointType[],
): CatalogEntry => {
	const base = {
		id: dto.id,
		name: dto.name,
		description: dto.description,
		deleted: false,
	}

	switch (kind) {
		case 'items': {
			const item = dto as ItemDto

			return {
				...base,
				...toActionList(item, pointTypes),
				conditions: item.conditions,
				usesMax: item.usesMax,
			}
		}
		case 'perks': {
			const perk = dto as PerkDto
			const { ability } = perk

			return {
				...base,
				modifiers: toModifiers(perk.modifiers, pointTypes),
				perkKind: ability ? 'active' : 'passive',
				...(ability && {
					ability: {
						...toActionList(ability, pointTypes),
						...(ability.uses && { uses: ability.uses }),
						chargesMax: ability.chargesMax,
						...(ability.renewalPeriod && {
							renewalPeriod: toSeconds(ability.renewalPeriod),
						}),
						triggers: ability.triggers,
					},
				}),
				...(ability?.uses && { usesMax: ability.uses.max }),
			}
		}
		case 'effects': {
			const effect = dto as EffectDto
			const endChange =
				effect.endChange && toActionList(effect.endChange, pointTypes)

			return {
				...base,
				modifiers: toModifiers(effect.modifiers, pointTypes),
				endPlan: toEndPlan(effect),
				...(endChange && { endChange }),
			}
		}
	}

	throw new Error(`Unknown catalog kind: ${String(kind)}`)
}

export const toPointTypeEntry = (type: PointType): CatalogEntry => ({
	id: type.id,
	name: type.name,
	description: type.description,
	deleted: false,
	unitForms: type.unitForms,
	startValue: type.startValue,
	visibility: type.visibility,
	isShared: type.isShared,
	minimum: type.minimum,
	maximum: type.maximum,
})

/** how many copies (items) or holders (perks, effects) of each catalogue entry the users have */
export const countHolders = async (kind: ResourceKind) => {
	const path = await partyPath()
	const owned = await Promise.all(
		(await getMembers()).map(
			async ({ login }) =>
				(
					await http.get<{ response: Record<string, number>[] }>(
						`${path}/${kind}/${login}`,
					)
				).body,
		),
	)
	const counts = new Map<number, number>()

	for (const entry of owned.flat()) {
		const id = entry[ownedIdKey[kind]]

		counts.set(id, (counts.get(id) ?? 0) + 1)
	}

	return counts
}

/** the total of each point type over the users, and the value of the shared ones */
export const countPointHolders = async () => {
	const path = await partyPath()
	const [users, party] = await Promise.all([
		http.get<{
			response: { points: { pointType: PointType; value: number }[] }[]
		}>(`${path}/points/users`),
		http.get<{ response: { pointType: PointType; value: number }[] }>(
			`${path}/points/party`,
		),
	])
	const totals = new Map<number, number>()

	for (const { pointType, value } of [
		...users.body.flatMap((u) => u.points),
		...party.body,
	]) {
		totals.set(pointType.id, (totals.get(pointType.id) ?? 0) + value)
	}

	return totals
}
