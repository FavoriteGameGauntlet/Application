import type {
	ChangeRow,
	HeldAction,
	HeldResource,
	ItemEntryRow,
	PickedKind,
} from '../api-facade/contracts'

export const heldKinds = {
	'user-item': 'item',
	'user-item-transfer': 'item',
	'user-perk': 'perk',
	'user-perk-transfer': 'perk',
	'user-effect': 'effect',
	'user-effect-transfer': 'effect',
} as const satisfies Record<HeldAction, HeldResource>

export const isHeldAction = (kind: string): kind is HeldAction =>
	Object.hasOwn(heldKinds, kind)
export const pickedKind = (kind: HeldAction): PickedKind =>
	`user-${heldKinds[kind]}`
export const isTransfer = (entry: { kind: string }) =>
	entry.kind.endsWith('-transfer')
export const resourceKind = (kind: ItemEntryRow['kind']): ChangeRow['kind'] =>
	isHeldAction(kind)
		? heldKinds[kind]
		: kind === 'point-transfer'
			? 'points'
			: kind

export const resourceNoun = {
	item: 'предмет',
	perk: 'перк',
	effect: 'эффект',
} as const
