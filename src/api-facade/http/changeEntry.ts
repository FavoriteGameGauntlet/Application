import type { ResourceRef } from '../contracts'

/** NamedChangeEntry: exactly one target is set, the name is left out when the target is gone */
export type NamedChangeEntryDto = {
	/** names the entry in the `entryIds` of a use */
	entryId?: number
	pointTypeId?: number | null
	pointTypeName?: string | null
	itemId?: number | null
	itemName?: string | null
	perkId?: number | null
	perkName?: string | null
	effectId?: number | null
	effectName?: string | null
	amount: number
}

/** Exchange quantities are absolute. The side determines the displayed sign. */
export const toResourceRef = (entry: NamedChangeEntryDto): ResourceRef => {
	const amount = Math.abs(entry.amount)
	const entryId = entry.entryId === undefined ? {} : { entryId: entry.entryId }

	if (entry.pointTypeId != null) {
		return {
			kind: 'points',
			id: entry.pointTypeId,
			name: entry.pointTypeName ?? '',
			amount,
			...entryId,
		}
	}

	if (entry.itemId != null) {
		return {
			kind: 'item',
			id: entry.itemId,
			name: entry.itemName ?? '',
			amount,
			...entryId,
		}
	}

	if (entry.perkId != null) {
		return {
			kind: 'perk',
			id: entry.perkId,
			name: entry.perkName ?? '',
			...entryId,
		}
	}

	if (entry.effectId != null) {
		return {
			kind: 'effect',
			id: entry.effectId,
			name: entry.effectName ?? '',
			...entryId,
		}
	}

	throw new Error('A change entry has no target')
}

/** NamedItemEntry: a NamedChangeEntry that also says whom it acts on */
export type NamedItemEntryDto = NamedChangeEntryDto & {
	/** `catalog` names a target; the other kinds have none, their copies are picked when the item is used */
	kind: 'catalog' | 'user_item' | 'user_item_transfer'
	/** for a transfer, the side that loses the copies */
	target: 'self' | 'chosen'
}

export const entryName = (entry: NamedChangeEntryDto) =>
	entry.pointTypeName ??
	entry.itemName ??
	entry.perkName ??
	entry.effectName ??
	''

/** PointModifier: a point change an effect or a perk applies while it is active */
export type NamedPointModifierDto = {
	pointTypeId: number
	pointTypeName?: string | null
	amount: number
}
