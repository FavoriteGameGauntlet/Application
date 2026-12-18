import type {
	PointType,
	RewardEntry,
	ResourceRef,
	CostRef,
	ItemEntryRow,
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

export const exchangeChange = (
	ref: ResourceRef,
	giving: boolean,
	types: PointType[],
) =>
	resourceChange(
		ref,
		giving ? -resourceAmount(ref) : resourceAmount(ref),
		types,
	)

export const rewardChange = (
	{ kind, targetId, amount, name }: RewardEntry,
	types: PointType[],
) => resourceChange({ kind, id: targetId, name }, amount, types)

function pickedAction(entry: ItemEntryRow) {
	const count = Math.abs(entry.amount) > 1 ? ` ×${Math.abs(entry.amount)}` : ''

	if (entry.kind === 'user-item-transfer') {
		return entry.who === 'chosen'
			? `забрать у выбранных игроков выбранный предмет${count}`
			: `передать выбранным игрокам выбранный предмет${count}`
	}

	if (entry.amount < 0) {
		return entry.who === 'chosen'
			? `удалить у выбранных игроков выбранный предмет${count}`
			: `удалить выбранный предмет${count}`
	}

	return entry.who === 'chosen'
		? `скопировать выбранным игрокам выбранный предмет${count}`
		: `скопировать выбранный предмет${count}`
}

export function entryChange(entry: ItemEntryRow, withRecipient = true): Change {
	if (entry.kind === 'user-item' || entry.kind === 'user-item-transfer')
		return { text: pickedAction(entry) }
	const { amount, label, kind, targetId } = entry
	return {
		...namedChange(kind, targetId, amount, label),
		chosen: withRecipient && entry.who === 'chosen',
	}
}
