import { pointUnit, withPointUnit } from '../../utils/formatResource'
import type {
	ActionList,
	ChangeRow,
	ResourceActionRow,
	PointModifierRow,
	PointType,
	SpinCostRow,
} from '../contracts'
import {
	type NamedChangeEntryDto,
	type NamedPointModifierDto,
} from './changeEntry'

/** ChangeEntry of the backend: exactly one target id is set */
export type ChangeEntryDto = {
	pointTypeId?: number
	itemId?: number
	perkId?: number
	effectId?: number
	amount: number
}

const idKey = {
	points: 'pointTypeId',
	item: 'itemId',
	perk: 'perkId',
	effect: 'effectId',
} as const satisfies Record<ChangeRow['kind'], keyof ChangeEntryDto>

export const toChangeRow = (entry: NamedChangeEntryDto): ChangeRow => {
	if (entry.pointTypeId != null) {
		return { kind: 'points', targetId: entry.pointTypeId, amount: entry.amount }
	}

	if (entry.itemId != null) {
		return { kind: 'item', targetId: entry.itemId, amount: entry.amount }
	}

	if (entry.perkId != null) {
		return { kind: 'perk', targetId: entry.perkId, amount: entry.amount }
	}

	if (entry.effectId != null) {
		return { kind: 'effect', targetId: entry.effectId, amount: entry.amount }
	}

	throw new Error('A change entry has no target')
}

function mapActionList(
	{
		entries = [],
		isManualChange = false,
		allowActionSkips = false,
		skipMissingRemovals = false,
		applyMode = 'all',
	}: Partial<ActionList>,
	map: (entry: ResourceActionRow) => ResourceActionRow,
): ActionList {
	return {
		entries: entries.map(map),
		isManualChange,
		allowActionSkips,
		skipMissingRemovals,
		applyMode,
	}
}

export const toActionList = (list: Partial<ActionList>, types: PointType[]) =>
	mapActionList(list, (entry) => withPointUnit(entry, types))
export const fromActionList = (list: Partial<ActionList>) =>
	mapActionList(list, fromActionRow)

export const toModifiers = (
	modifiers: NamedPointModifierDto[],
	types: PointType[],
): PointModifierRow[] =>
	modifiers.map(({ pointTypeId, pointTypeName, amount }) => ({
		pointTypeId,
		amount,
		label: pointUnit(pointTypeId, amount, pointTypeName ?? '', types),
	}))

export const fromChangeRow = ({
	kind,
	targetId,
	amount,
}: ChangeRow): ChangeEntryDto => ({ [idKey[kind]]: targetId, amount })

export const fromActionRow = ({
	recipients,
	choice,
	action,
	resourceType,
	selection,
	resourceId,
	target,
	amount,
}: ResourceActionRow) => ({
	recipients,
	choice,
	action,
	resourceType,
	selection,
	resourceId,
	target,
	amount,
})

/** the contract keeps a cost positive, the backend keeps it negative; a perk or an effect is held once */
export const fromCostRow = ({ kind, targetId, amount }: SpinCostRow) =>
	fromChangeRow({
		kind,
		targetId,
		amount: kind === 'perk' ? -1 : -Math.abs(amount),
	})
