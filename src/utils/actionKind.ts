import type { ResourceActionRow, ResourceAction } from '../api-facade/contracts'

export const isTransfer = (entry: { action: ResourceAction }) =>
	entry.action === 'give' || entry.action === 'take'

export const actionDelta = (entry: ResourceActionRow) =>
	entry.action === 'remove' || entry.action === 'give'
		? -entry.amount
		: entry.amount

export function isPickedResource(
	entry: ResourceActionRow,
): entry is ResourceActionRow & { resourceType: 'item' | 'effect' | 'perk' } {
	return entry.selection === 'pick' && entry.resourceType !== 'points'
}

export const resourceNoun = {
	item: 'предмет',
	perk: 'перк',
	effect: 'эффект',
} as const
