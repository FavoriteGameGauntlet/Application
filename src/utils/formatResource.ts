import { useConditionsStore } from '../stores/conditionsStore'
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
	if (!r) return genitive ? 'выбранных игроков' : 'выбранным игрокам'
	const name = useConditionsStore().byId.get(r.conditionId)?.name
	return (
		(genitive ? 'игроков' : 'игрокам') +
		(name ? ' по условию «' + name + '»' : '') +
		(!r.includeSelf && !isTransfer(entry) ? ', кроме владельца' : '')
	)
}

export const changeText = ({ amount, text }: Change) =>
	amount == null ? text : `${signedAmount(amount)} ${text}`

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
	return entryChange(withPointUnit(entry, types), targets)
}

function transferText(
	entry: ResourceActionRow,
	what: string,
	targets?: string,
) {
	if (entry.action === 'take')
		return (
			'забрать у ' +
			(entry.recipients ? 'игроков' : (targets ?? 'выбранных игроков')) +
			' ' +
			what
		)
	return (
		'передать ' +
		(entry.recipients ? 'игрокам' : (targets ?? 'выбранным игрокам')) +
		' ' +
		what
	)
}

export const rewardChange = (
	{ kind, targetId, amount, name }: RewardEntry,
	types: PointType[],
) => resourceChange({ kind, id: targetId, name }, amount, types)

export function entryChange(
	entry: ResourceActionRow,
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
					? `удалить у ${entry.recipients ? 'игроков' : 'выбранных игроков'} ${what}`
					: `удалить ${what}`,
			}
		return {
			text: chosen
				? `скопировать ${entry.recipients ? 'игрокам' : 'выбранным игрокам'} ${what}`
				: `скопировать ${what}`,
		}
	}
	const { resourceName, resourceType, resourceId } = entry
	return namedChange(resourceType, resourceId, actionDelta(entry), resourceName)
}

function actionText(entry: ResourceActionRow, what: string, labelled: boolean) {
	const from = entry.action === 'take' || entry.action === 'remove'
	const verb =
		entry.action === 'give'
			? 'Передать'
			: entry.action === 'take'
				? 'Забрать'
				: entry.action === 'remove'
					? 'Удалить'
					: 'Скопировать'
	if (labelled || (!isTransfer(entry) && entry.target !== 'chosen'))
		return verb + ' ' + what
	if (entry.recipients)
		return (
			verb + ' ' + what + (from ? ' у ' : ' ') + recipientLabel(entry, from)
		)
	const players = from ? 'указанных игроков' : 'указанным игрокам'
	return verb + (from ? ' у ' : ' ') + players + ' ' + what
}

function pickedName(kind: 'item' | 'perk' | 'effect', count: number) {
	const noun = resourceNoun[kind]
	if (count === 1) return noun + ' на выбор'
	return (
		formatPointValue(count) +
		' ' +
		plural(count, [noun, noun + 'а', noun + 'ов']) +
		' на выбор'
	)
}

export function labelledChange(entry: ResourceActionRow): Change {
	return wheelChange(entry, true)
}

export function wheelChange(
	entry: ResourceActionRow,
	labelled = false,
): Change {
	if (entry.resourceType === 'points' && isTransfer(entry)) {
		const amount =
			formatPointValue(entry.amount) +
			' ' +
			(entry.resourceName || plural(entry.amount, ['очко', 'очка', 'очков']))
		return {
			text: actionText(entry, amount, labelled),
			resource:
				entry.resourceId == null
					? undefined
					: { kind: 'points', id: entry.resourceId },
		}
	}
	if (isPickedResource(entry))
		return {
			text: actionText(
				entry,
				pickedName(entry.resourceType, entry.amount),
				labelled,
			),
		}
	return entryChange(entry)
}
