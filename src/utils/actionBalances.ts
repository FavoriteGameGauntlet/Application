import type {
	CostRef,
	Login,
	PointType,
	ResourceActionRow,
	UserResources,
} from '../api-facade/contracts'
import { pointUnit } from './formatResource'

type Balance = {
	key: string
	type: PointType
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
	wheelCost?: CostRef[],
	skipMissing = false,
) {
	const balances = new Map<string, Balance>()
	const holdings = new Map<string, number>()
	let problem = ''
	function points(id: number, user: Login, delta: number, strict: boolean) {
		const type = resources.visiblePointTypes.find((t) => t.id === id)
		if (!type) return
		const before = type.isShared
			? resources.sharedPoints[id]
			: resources.byUser[user]?.points[id]
		if (before == null) return
		const key = JSON.stringify([id, type.isShared ? '' : user])
		const balance: Balance = balances.get(key) ?? {
			key,
			type,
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
		kind: 'perk' | 'effect',
		id: number,
		name: string | undefined,
		delta: number,
		optional: boolean,
	) {
		const inventory = resources.byUser[user]
		if (!inventory || pickedKinds.has(kind) || problem) return
		const key = JSON.stringify([user, kind, id])
		const perk =
			kind === 'perk' ? inventory.perks.find((p) => p.id === id) : undefined
		const before =
			holdings.get(key) ??
			(kind === 'perk'
				? Number(!!perk)
				: inventory.effects.filter(
						(e) =>
							e.effectId === id &&
							(e.remainingTime == null || e.remainingTime > 0),
					).length)
		name ||= kind === 'perk' ? 'Перк №' + id : 'Эффект №' + id
		const after = before + delta
		if (after < 0 && !optional) problem = 'Не хватает ресурса «' + name + '»'
		if (kind === 'perk' && after > 1) problem = 'Перк «' + name + '» уже есть'
		if (delta < 0 && perk?.isConditionGranted)
			problem = 'Перк «' + name + '» выдан по условию'
		holdings.set(key, Math.max(0, after))
	}
	for (const c of wheelCost ?? []) {
		if (c.kind === 'points') points(c.id, holder, -c.amount, true)
		else if (c.kind !== 'item')
			holding(holder, c.kind, c.id, c.name, -c.amount, false)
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
		for (const target of targets) {
			const delta = action === 'give' ? -amount : amount
			points(id, holder, delta, !wheelCost)
			points(id, target, -delta, !wheelCost)
		}
	}
	for (const row of entries) {
		const { resourceId: id, action, amount, resourceType: kind } = row
		if (
			id == null ||
			kind === 'item' ||
			(action !== 'add' && action !== 'remove')
		)
			continue
		const delta = action === 'remove' ? -amount : amount
		for (const user of row.target === 'chosen' ? targets : [holder]) {
			if (kind === 'points') points(id, user, delta, !wheelCost)
			else holding(user, kind, id, row.resourceName, delta, skipMissing)
		}
	}
	return { balances: [...balances.values()], problem }
}
