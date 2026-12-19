import {
	isHeldAction,
	isTransfer,
	resourceKind,
	resourceNoun,
	heldKinds,
} from './actionKind'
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

export function exchangeChange(
	entry: ItemEntryRow,
	types: PointType[],
	targets?: string,
) {
	if (resourceKind(entry.kind) === 'points' && entry.targetId !== undefined)
		entry = {
			...entry,
			label: pointUnit(entry.targetId, entry.amount, entry.label ?? '', types),
		}
	return entryChange(entry, true, targets)
}

function transferText(entry: ItemEntryRow, what: string, targets?: string) {
	return entry.who === 'chosen'
		? `забрать у ${targets ?? 'выбранных игроков'} ${what}`
		: `передать ${targets ?? 'выбранным игрокам'} ${what}`
}

export const rewardChange = (
	{ kind, targetId, amount, name }: RewardEntry,
	types: PointType[],
) => resourceChange({ kind, id: targetId, name }, amount, types)

export function entryChange(
	entry: ItemEntryRow,
	withRecipient = true,
	targets?: string,
): Change {
	if (entry.kind === 'point-transfer') {
		const amount = `${entry.amount} ${entry.label || 'очков'}`
		return {
			text: transferText(entry, amount, targets),
			resource:
				entry.targetId == null
					? undefined
					: { kind: 'points', id: entry.targetId },
		}
	}
	if (isHeldAction(entry.kind)) {
		const noun = resourceNoun[heldKinds[entry.kind]]
		const count =
			Math.abs(entry.amount) > 1 ? ` ×${Math.abs(entry.amount)}` : ''
		const what = `выбранный ${noun}${count}`
		const chosen = entry.who === 'chosen'
		if (isTransfer(entry)) return { text: transferText(entry, what, targets) }
		if (entry.amount < 0)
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
	const { amount, label, kind, targetId } = entry
	return {
		...namedChange(kind, targetId, amount, label),
		chosen: withRecipient && entry.who === 'chosen',
	}
}
