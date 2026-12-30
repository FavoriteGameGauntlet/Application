import { actionRecipients } from './itemUse'
import type { Member } from '../api-facade/contracts'
import type {
	CostRef,
	Login,
	PointType,
	ResourceActionRow,
	UserResources,
} from '../api-facade/contracts'
import { countItems } from './userItems'
import { pointUnit } from './formatResource'

type Balance = {
	key: string
	kind: ResourceActionRow['resourceType']
	id: number
	name: string
	owner?: Login
	before: number
	after: number
	spent: number
}
type Inventory = {
	visiblePointTypes: PointType[]
	sharedPoints: Record<number, number>
	byUser: Record<Login, UserResources>
}

// Only visible, loaded balances can be projected. The server verifies all costs at use time.
export function actionBalances(
	resources: Inventory,
	entries: ResourceActionRow[],
	holder: Login,
	targets: Login[],
	members: Member[],
	wheelCost?: CostRef[],
	skipMissing: (row: ResourceActionRow) => boolean = () => false,
	excludeCopyId?: number,
) {
	const balances = new Map<string, Balance>()

	let problem = ''
	function points(id: number, user: Login, delta: number, strict: boolean) {
		const type = resources.visiblePointTypes.find((t) => t.id === id)
		if (!type) return
		const before = type.isShared
			? resources.sharedPoints[id]
			: resources.byUser[user]?.points[id]
		if (before == null) return
		const key = JSON.stringify(['points', id, type.isShared ? '' : user])
		const balance: Balance = balances.get(key) ?? {
			key,
			kind: 'points',
			id,
			name: type.name,
			owner: type.isShared ? undefined : user,
			before,
			after: before,
			spent: 0,
		}
		const minimum = type.minimum ?? -Infinity
		if (strict && delta < 0) balance.spent -= delta
		const missing = minimum + balance.spent - before
		if (missing > 0 && !problem)
			problem = `Не хватает средств (${missing}\u00a0${pointUnit(id, missing, type.name, [type])})`
		balance.after = Math.min(
			type.maximum ?? Infinity,
			Math.max(minimum, balance.after + delta),
		)
		balances.set(key, balance)
	}
	// Held copies are resolved before catalogue actions. If the player can pick a
	// copy of this kind, the catalogue count alone cannot predict what remains.
	const pickedKinds = new Set(
		entries
			.filter((row) => row.selection === 'pick')
			.map((row) => row.resourceType),
	)
	function holding(
		user: Login,
		kind: 'perk' | 'effect' | 'item',
		id: number,
		name: string | undefined,
		delta: number,
		optional: boolean,
	) {
		const inventory = resources.byUser[user]
		if (!inventory || pickedKinds.has(kind)) return
		const key = JSON.stringify([user, kind, id])
		const perk =
			kind === 'perk' ? inventory.perks.find((p) => p.id === id) : undefined
		const before =
			balances.get(key)?.after ??
			(kind === 'item'
				? countItems(inventory.items, id)
				: kind === 'perk'
					? Number(!!perk)
					: inventory.effects.filter(
							(e) =>
								e.effectId === id &&
								(e.remainingTime == null || e.remainingTime > 0),
						).length)
		name ||=
			kind === 'item'
				? 'Предмет №' + id
				: kind === 'perk'
					? 'Перк №' + id
					: 'Эффект №' + id
		let after = before + delta
		const reserved =
			kind === 'item' &&
			user === holder &&
			excludeCopyId != null &&
			inventory.items.some(
				(item) => item.id === excludeCopyId && item.itemId === id,
			)
				? 1
				: 0
		if (after < reserved && optional) after = before
		if (!problem && after < reserved)
			problem = 'Не хватает ресурса «' + name + '»'
		if (!problem && kind === 'perk' && after > 1)
			problem = 'Перк «' + name + '» уже есть'
		if (!problem && delta < 0 && perk?.isConditionGranted)
			problem = 'Перк «' + name + '» выдан по условию'
		balances.set(key, {
			key,
			kind,
			id,
			name,
			owner: user,
			before: balances.get(key)?.before ?? before,
			after: Math.max(0, after),
			spent: 0,
		})
	}
	for (const c of wheelCost ?? []) {
		if (c.kind === 'points') points(c.id, holder, -c.amount, true)
		else holding(holder, c.kind, c.id, c.name, -c.amount, false)
	}
	// Transfers precede catalogue changes. Only the spin price is a strict debit on the wheel.
	for (const row of entries) {
		const { resourceId: id, action, amount, resourceType: kind } = row
		if (
			id == null ||
			kind !== 'points' ||
			(action !== 'give' && action !== 'take')
		)
			continue
		for (const target of actionRecipients(row, holder, targets, members)) {
			const delta = action === 'give' ? -amount : amount
			points(id, holder, delta, !wheelCost)
			points(id, target, -delta, !wheelCost)
		}
	}
	for (const row of entries) {
		const { resourceId: id, action, amount, resourceType: kind } = row
		if (id == null || (action !== 'add' && action !== 'remove')) continue
		const delta = action === 'remove' ? -amount : amount
		for (const user of actionRecipients(row, holder, targets, members)) {
			if (kind === 'points') points(id, user, delta, !wheelCost)
			else holding(user, kind, id, row.resourceName, delta, skipMissing(row))
		}
	}
	return { balances: [...balances.values()], problem }
}
