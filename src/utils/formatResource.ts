import {
	isPickedResource,
	actionDelta,
	isTransfer,
	resourceNoun,
} from './actionKind'
import type {
	PointType,
	RewardEntry,
	ResourceRef,
	CostRef,
	ResourceActionRow,
} from '../api-facade/contracts'
import { plural } from './plural'
import { formatPointValue } from './format'

export const usesCounter = (item: { usesLeft: number; usesMax: number }) => ({
	label: 'Осталось применений',
	value: item.usesLeft,
	max: item.usesMax,
	showMeter: true,
})

export type Change = {
	resource?: Pick<ResourceRef, 'kind' | 'id'>
	amount?: number
	chosen?: boolean
	text: string
}

export const signedAmount = (value: number) =>
	(value > 0 ? '+' : '') + formatPointValue(value)

// Match signed amounts typed with a keyboard or copied from a badge.
export const normalizeChangeSearch = (text: string) =>
	text
		.toLowerCase()
		.trim()
		.replaceAll('−', '-')
		.replace(/(\d)[ \u00a0\u202f](?=\d)/g, '$1')

export const changeRecipient = '(выбранным игрокам)'

export const changeText = ({ amount, text, chosen }: Change) => {
	const label = chosen ? `${text} ${changeRecipient}` : text
	return amount == null ? label : `${signedAmount(amount)} ${label}`
}

export function pointUnit(
	id: number,
	amount: number,
	name: string,
	types: PointType[],
) {
	const forms = types.find((t) => t.id === id)?.unitForms
	return forms
		? plural(amount, [forms.one, forms.several, forms.many])
		: name.toLowerCase()
}

export const resourceAmount = (ref: ResourceRef | CostRef) =>
	'amount' in ref ? ref.amount : 1

export function namedChange(
	kind: ResourceRef['kind'],
	id: number | undefined,
	amount: number,
	label?: string,
): Change {
	return {
		amount,
		text: label || 'Удалённый ресурс',
		resource: label && id != null ? { kind, id } : undefined,
	}
}

function resourceChange(
	{ kind, id, name }: Pick<ResourceRef, 'kind' | 'id' | 'name'>,
	amount: number,
	types: PointType[],
): Change {
	const label = kind === 'points' ? pointUnit(id, amount, name, types) : name
	return namedChange(kind, id, amount, label)
}

export const costChange = (cost: CostRef, types: PointType[]) =>
	resourceChange(cost, -cost.amount, types)

export function withPointUnit(
	entry: ResourceActionRow,
	types: PointType[],
): ResourceActionRow {
	if (entry.resourceType !== 'points' || entry.resourceId === undefined)
		return entry
	return {
		...entry,
		resourceName: pointUnit(
			entry.resourceId,
			entry.amount,
			entry.resourceName ?? '',
			types,
		),
	}
}
export function exchangeChange(
	entry: ResourceActionRow,
	types: PointType[],
	targets?: string,
) {
	return entryChange(withPointUnit(entry, types), true, targets)
}

function transferText(
	entry: ResourceActionRow,
	what: string,
	targets?: string,
) {
	return entry.action === 'take'
		? `забрать у ${targets ?? 'выбранных игроков'} ${what}`
		: `передать ${targets ?? 'выбранным игрокам'} ${what}`
}

export const rewardChange = (
	{ kind, targetId, amount, name }: RewardEntry,
	types: PointType[],
) => resourceChange({ kind, id: targetId, name }, amount, types)

export function entryChange(
	entry: ResourceActionRow,
	withRecipient = true,
	targets?: string,
): Change {
	if (entry.resourceType === 'points' && isTransfer(entry)) {
		const amount = `${entry.amount} ${entry.resourceName || 'очков'}`
		return {
			text: transferText(entry, amount, targets),
			resource:
				entry.resourceId == null
					? undefined
					: { kind: 'points', id: entry.resourceId },
		}
	}
	if (isPickedResource(entry)) {
		const noun = resourceNoun[entry.resourceType]
		const count = entry.amount > 1 ? ` ×${entry.amount}` : ''
		const what = `выбранный ${noun}${count}`
		const chosen = entry.target === 'chosen'
		if (isTransfer(entry)) return { text: transferText(entry, what, targets) }
		if (entry.action === 'remove')
			return {
				text: chosen
					? `удалить у выбранных игроков ${what}`
					: `удалить ${what}`,
			}
		return {
			text: chosen
				? `скопировать выбранным игрокам ${what}`
				: `скопировать ${what}`,
		}
	}
	const { resourceName, resourceType, resourceId } = entry
	return {
		...namedChange(resourceType, resourceId, actionDelta(entry), resourceName),
		chosen: withRecipient && entry.target === 'chosen',
	}
}
