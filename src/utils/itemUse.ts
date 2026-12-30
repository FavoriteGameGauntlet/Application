import { useConditionsStore } from '../stores/conditionsStore'
import { isTransfer, isPickedResource } from './actionKind'
import { hasGroups } from './applyMode'
import type {
	ApplyMode,
	HeldResource,
	ResourceActionRow,
	Login,
	Member,
} from '../api-facade/contracts'

/** the copies the user picks for one entry, for one user it acts on */
export type UseSlot = {
	kind: HeldResource
	optional?: boolean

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
	entry: Pick<ResourceActionRow, 'action' | 'target' | 'recipients'>,
) => !entry.recipients && (entry.target === 'chosen' || isTransfer(entry))

/** an entry that acts on the chosen users needs them named */
export const needsTargets = (entries: ResourceActionRow[]) =>
	entries.some(actsOnChosen)

/** Pick one set per recipient for removals and transfers, one shared source for copies. */
export const useSlots = (
	entries: ResourceActionRow[],
	holder: Login,
	targets: Login[],
	members: Member[],
	skipsRemoval?: (row: ResourceActionRow) => boolean,
): UseSlot[] =>
	entries.flatMap<UseSlot>((entry) => {
		const recipients = actionRecipients(entry, holder, targets, members)
		const count = entry.amount
		const entryId = entry.entryId
		if (entry.resourceType === 'item' && entry.action === 'remove') {
			return recipients.map((owner) => ({
				kind: 'item' as const,
				optional: skipsRemoval?.(entry),
				entryId,
				owner,
				count,
				itemId: entry.resourceId,
			}))
		}
		if (!isPickedResource(entry)) return []
		const kind = entry.resourceType
		if (isTransfer(entry))
			return recipients.map((target) =>
				entry.action === 'take'
					? { kind, entryId, owner: target, count, receiver: holder }
					: { kind, entryId, owner: holder, count, receiver: target },
			)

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
	applyMode: ApplyMode,
) =>
	!!entries &&
	(applyMode !== 'all' ||
		hasGroups(entries) ||
		needsTargets(entries) ||
		entries.some(
			(e) =>
				isPickedResource(e) ||
				(e.action === 'remove' && e.resourceType === 'item'),
		))

function eligible(m: Member, holder: Login, entry: ResourceActionRow) {
	const r = entry.recipients
	if (
		m.leftDate != null ||
		(m.user.login === holder && (isTransfer(entry) || r?.includeSelf === false))
	)
		return false
	if (!r) return true
	const condition = useConditionsStore().byId.get(r.conditionId)
	switch (condition?.kind) {
		case 'any':
			return true
		case 'offline':
			return m.status === 'offline'
		case 'online':
			return m.status === 'playing' || m.status === 'paused'
		case 'points':
			return condition.matchingLogins?.includes(m.user.login) ?? false
		default:
			return false
	}
}

export function actionRecipients(
	entry: ResourceActionRow,
	holder: Login,
	targets: Login[],
	members: Member[],
) {
	if (!isTransfer(entry) && entry.target !== 'chosen') return [holder]
	if (!entry.recipients) return targets
	return members
		.filter((m) => eligible(m, holder, entry))
		.map((m) => m.user.login)
		.sort()
}

export const allowedTargets = (
	members: Member[],
	holder: Login,
	entries: ResourceActionRow[],
) => {
	const manual = entries.filter(actsOnChosen)
	return members.filter((m) => manual.every((e) => eligible(m, holder, e)))
}
