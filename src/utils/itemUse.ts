import { isTransfer, isPickedResource } from './actionKind'
import { picksEntries } from './applyMode'
import type {
	ApplyMode,
	HeldResource,
	ItemCondition,
	ResourceActionRow,
	Login,
	Member,
} from '../api-facade/contracts'

/** the copies the user picks for one entry, for one user it acts on */
export type UseSlot = {
	kind: HeldResource

	/** whose inventory the copies are taken from, or the whole party */
	owner?: Login
	entryId?: number
	/** a catalogue item the copies have to be of; undefined = a copy of any item */
	itemId?: number
	/** how many copies the entry takes, duplicates or moves */
	count: number
	/** the player the copies are moved to; set on a transfer only */
	receiver?: Login
	/** players receiving a new copy */
	copyTo?: Login[]
}

export const actsOnChosen = (
	entry: Pick<ResourceActionRow, 'action' | 'target'>,
) => entry.target === 'chosen' || isTransfer(entry)

/** an entry that acts on the chosen users needs them named */
export const needsTargets = (entries: ResourceActionRow[]) =>
	entries.some(actsOnChosen)

/** Pick one set per recipient for removals and transfers, one shared source for copies. */
export const useSlots = (
	entries: ResourceActionRow[],
	holder: Login,
	targets: Login[],
): UseSlot[] =>
	entries.flatMap<UseSlot>((entry) => {
		const count = entry.amount
		const entryId = entry.entryId
		if (entry.resourceType === 'item' && entry.action === 'remove') {
			return (entry.target === 'chosen' ? targets : [holder]).map((owner) => ({
				kind: 'item' as const,
				entryId,
				owner,
				count,
				itemId: entry.resourceId,
			}))
		}
		if (!isPickedResource(entry)) return []
		const kind = entry.resourceType
		if (isTransfer(entry))
			return targets.map((target) =>
				entry.action === 'take'
					? { kind, entryId, owner: target, count, receiver: holder }
					: { kind, entryId, owner: holder, count, receiver: target },
			)
		const recipients = entry.target === 'chosen' ? targets : [holder]
		if (entry.action === 'copy')
			return [{ kind, entryId, count, copyTo: recipients }]
		return recipients.map((owner) => ({
			kind,
			entryId,
			owner,
			count,
		}))
	})

/** the use needs a form when the user picks the entries, names targets or picks copies */
export const needsUseForm = (
	entries: ResourceActionRow[] | undefined,
	holder: Login,
	applyMode: ApplyMode,
) =>
	!!entries &&
	(picksEntries(applyMode) ||
		needsTargets(entries) ||
		useSlots(entries, holder, []).length > 0)

/** the entries a use applies: all of them, or the ones the user picked by `entryId` */
export const appliedEntries = (
	entries: ResourceActionRow[],
	applyMode: ApplyMode,
	pickedIds: number[],
) =>
	!picksEntries(applyMode)
		? entries
		: entries.filter(
				(e) => e.entryId !== undefined && pickedIds.includes(e.entryId),
			)

/** whom the holder may name, by the conditions of the item; a transfer never names the holder */
export const allowedTargets = (
	members: Member[],
	holder: Login,
	conditions: ItemCondition[] = [],
	transfers = false,
) =>
	members.filter((m) => {
		if (
			(transfers || conditions.includes('target_not_self')) &&
			m.user.login === holder
		)
			return false
		if (conditions.includes('target_online') && m.status === 'offline')
			return false
		if (conditions.includes('target_offline') && m.status !== 'offline')
			return false

		return true
	})
