import { isHeldAction, resourceKind } from '../../utils/actionKind'
import { pointUnit } from '../../utils/formatResource'
import type {
	ChangeRow,
	ItemEntryRow,
	PointModifierRow,
	PointType,
	SpinCostRow,
} from '../contracts'
import {
	type NamedChangeEntryDto,
	type NamedItemEntryDto,
	type NamedPointModifierDto,
	entryName,
} from './changeEntry'

/** ChangeEntry of the backend: exactly one target id is set */
export type ChangeEntryDto = {
	pointTypeId?: number
	itemId?: number
	perkId?: number
	effectId?: number
	amount: number
}

/** ItemEntry: a change entry that also says whom it acts on, or a `kind` without a target */
export type ItemEntryDto = ChangeEntryDto & {
	kind: NamedItemEntryDto['kind']
	target: 'self' | 'chosen'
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

const toItemEntryRow = (
	entry: NamedItemEntryDto,
	types?: PointType[],
): ItemEntryRow => {
	const who = entry.target
	const entryId = entry.entryId === undefined ? {} : { entryId: entry.entryId }

	if (entry.kind !== 'catalog' && entry.kind !== 'point_transfer') {
		const kind = entry.kind.replaceAll('_', '-')
		if (!isHeldAction(kind)) throw new Error('Unknown action kind')
		return { kind, amount: entry.amount, who, ...entryId }
	}
	const row = toChangeRow(entry)
	const name = entryName(entry)
	return {
		...row,
		kind: entry.kind === 'point_transfer' ? 'point-transfer' : row.kind,
		who,
		...entryId,
		label:
			row.kind === 'points' && types
				? pointUnit(row.targetId, row.amount, name, types)
				: name,
	}
}

export const toUseEntries = (
	entries: NamedItemEntryDto[],
	pointTypes?: PointType[],
): ItemEntryRow[] => entries.map((e) => toItemEntryRow(e, pointTypes))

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

export const fromItemEntryRow = (row: ItemEntryRow): ItemEntryDto => {
	const { kind, targetId, amount, who: target } = row
	if (isHeldAction(kind))
		return {
			kind: kind.replaceAll('-', '_') as ItemEntryDto['kind'],
			amount,
			target,
		}
	if (targetId === undefined) throw new Error('An action has no target')
	return {
		...fromChangeRow({ kind: resourceKind(kind), targetId, amount }),
		kind: kind === 'point-transfer' ? 'point_transfer' : 'catalog',
		target,
	}
}

/** the contract keeps a cost positive, the backend keeps it negative; a perk or an effect is held once */
export const fromCostRow = ({ kind, targetId, amount }: SpinCostRow) =>
	fromChangeRow({
		kind,
		targetId,
		amount: kind === 'perk' ? -1 : -Math.abs(amount),
	})
