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
	recipient?: string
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

export function recipientLabel(entry: ResourceActionRow, genitive = false) {
	const r = entry.recipients
	const group = r?.automatic
		? genitive
			? 'всех игроков'
			: 'всем игрокам'
		: genitive
			? 'выбранных игроков'
			: 'выбранным игрокам'
	const presence =
		r?.presence === 'online'
			? ' онлайн'
			: r?.presence === 'offline'
				? ' офлайн'
				: ''
	const except =
		r && !r.includeSelf && !isTransfer(entry) ? ', кроме владельца' : ''
	return group + presence + except
}

export const changeRecipient = '(выбранным игрокам)'

export const changeText = ({ amount, text, chosen, recipient }: Change) => {
	const label = chosen ? `${text} ${recipient ?? changeRecipient}` : text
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
		? `забрать у ${entry.recipients?.automatic ? recipientLabel(entry, true) : (targets ?? recipientLabel(entry, true))} ${what}`
		: `передать ${entry.recipients?.automatic ? recipientLabel(entry) : (targets ?? recipientLabel(entry))} ${what}`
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
					? `удалить у ${recipientLabel(entry, true)} ${what}`
					: `удалить ${what}`,
			}
		return {
			text: chosen
				? `скопировать ${recipientLabel(entry)} ${what}`
				: `скопировать ${what}`,
		}
	}
	const { resourceName, resourceType, resourceId } = entry
	return {
		...namedChange(resourceType, resourceId, actionDelta(entry), resourceName),
		recipient: entry.recipients ? '(' + recipientLabel(entry) + ')' : undefined,
		chosen: withRecipient && entry.target === 'chosen',
	}
}
