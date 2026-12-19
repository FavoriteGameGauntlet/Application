import { isTransfer, isHeldAction, heldKinds } from './actionKind'
import { picksEntries } from './applyMode'
import type {
	ApplyMode,
	HeldResource,
	ItemCondition,
	ItemEntryRow,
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

/**
 * An entry acts on the chosen users when its who is `chosen`, and a transfer
 * always does: it moves copies to them or from them, whatever its who. The
 * item form takes its rows as text, so only these two fields are required.
 */
export const actsOnChosen = (entry: { kind: string; who: 'self' | 'chosen' }) =>
	entry.who === 'chosen' || isTransfer(entry)

/** an entry that acts on the chosen users needs them named */
export const needsTargets = (entries: ItemEntryRow[]) =>
	entries.some(actsOnChosen)

/**
 * The copies the entries take, duplicate or move, in the order of the entries.
 * An entry with a negative amount, or a transfer, takes its copies for each
 * chosen user in turn, in the order of `targets`; a positive amount of a held
 * resource duplicates copies taken from any inventory of the party. A transfer
 * takes from the holder (`self`) and gives to the chosen players, or takes from
 * the chosen players and gives to the holder.
 */
export const useSlots = (
	entries: ItemEntryRow[],
	holder: Login,
	targets: Login[],
): UseSlot[] =>
	entries.flatMap<UseSlot>((entry) => {
		const count = Math.abs(entry.amount)
		const entryId = entry.entryId
		if (entry.kind === 'item' && entry.amount < 0) {
			return (entry.who === 'chosen' ? targets : [holder]).map((owner) => ({
				kind: 'item' as const,
				entryId,
				owner,
				count,
				itemId: entry.targetId,
			}))
		}
		if (!isHeldAction(entry.kind)) return []
		const kind = heldKinds[entry.kind]
		if (isTransfer(entry))
			return targets.map((target) =>
				entry.who === 'chosen'
					? { kind, entryId, owner: target, count, receiver: holder }
					: { kind, entryId, owner: holder, count, receiver: target },
			)
		const recipients = entry.who === 'chosen' ? targets : [holder]
		if (entry.amount > 0) return [{ kind, entryId, count, copyTo: recipients }]
		return recipients.map((owner) => ({
			kind,
			entryId,
			owner,
			count,
		}))
	})

/** the use needs a form when the user picks the entries, names targets or picks copies */
export const needsUseForm = (
	entries: ItemEntryRow[] | undefined,
	holder: Login,
	applyMode: ApplyMode,
) =>
	!!entries &&
	(picksEntries(applyMode) ||
		needsTargets(entries) ||
		useSlots(entries, holder, []).length > 0)

/** the entries a use applies: all of them, or the ones the user picked by `entryId` */
export const appliedEntries = (
	entries: ItemEntryRow[],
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
