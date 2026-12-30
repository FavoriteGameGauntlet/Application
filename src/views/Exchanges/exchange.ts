import { actionDelta, isTransfer } from '../../utils/actionKind'
import { computed, ref } from 'vue'
import type {
	ApplyMode,
	PointType,
	CostRef,
	ResourceActionRow,
	ExchangeOffer,
} from '../../api-facade/contracts'
import { useResourcesStore } from '../../stores/resourcesStore'
import { useSessionStore } from '../../stores/sessionStore'
import {
	groupActions,
	resolveActions,
	type Picks,
	type ActionOption,
} from '../../utils/applyMode'
import {
	exchangeChange,
	changeText,
	pointUnit,
} from '../../utils/formatResource'
import { countItems } from '../../utils/userItems'

// A catalogue cost is paid separately. Held and chosen actions belong to the use.
export const isPayment = (row: ResourceActionRow) =>
	row.target === 'self' &&
	row.action === 'remove' &&
	row.selection === 'catalog'

export function paymentCosts(entries: ResourceActionRow[]) {
	const costs: CostRef[] = []
	for (const entry of entries) {
		if (!isPayment(entry) || entry.resourceId == null) continue
		const kind = entry.resourceType
		const amount = entry.amount
		costs.push({
			kind,
			id: entry.resourceId,
			amount,
			name: entry.resourceName ?? '',
		})
	}
	return costs
}

export function useExchangeSides(offer: Omit<ExchangeOffer, 'id'>) {
	const source = selection(
		offer.sourceEntries,
		offer.sourceApplyMode,
		offer.sourceAllowActionSkips,
	)
	const target = selection(
		offer.targetEntries,
		offer.targetApplyMode,
		offer.targetAllowActionSkips,
	)
	const selected = computed(() => [
		...source.selected.value,
		...target.selected.value,
	])
	const sides = [source, target].map((side, i) =>
		useExchangeSide(
			side,
			i === 0 ? 'Стоимость' : 'Результат',
			offer.available,
			() => selected.value,
		),
	)
	const selectionProblem = computed(() => {
		for (const side of sides) {
			const issue = side.applied.value.find((row) => row.unavailable)
			if (issue) return side.message(issue)
			const text = side.result.value.problem
			if (text)
				return side.label + ' — ' + text.charAt(0).toLowerCase() + text.slice(1)
		}
		return ''
	})
	const optionalRemovalIds = [
		...(offer.sourceSkipMissingRemovals ? offer.sourceEntries : []),
		...(offer.targetSkipMissingRemovals ? offer.targetEntries : []),
	].flatMap((e) => (e.entryId == null || isPayment(e) ? [] : [e.entryId]))
	return {
		sides,
		source,
		target,
		selected,
		selectionProblem,
		optionalRemovalIds,
	}
}

function selection(
	entries: ResourceActionRow[],
	mode: ApplyMode,
	optional: boolean,
) {
	const picked = ref<Picks>({})
	const list = groupActions(entries, mode, optional)
	const chooses = list.groups.length > 0
	const result = computed(() => resolveActions(list, picked.value))
	const selected = computed(() => result.value.selected)
	const ids = computed(() => result.value.ids)
	return { entries, list, picked, chooses, selected, ids, result }
}

function useExchangeSide(
	{
		entries,
		list,
		picked,
		chooses,
		selected,
		result,
	}: ReturnType<typeof selection>,
	label: string,
	available: boolean,
	allSelected: () => ResourceActionRow[],
) {
	const resources = useResourcesStore()
	const session = useSessionStore()
	const have = (entry: ResourceActionRow, type?: PointType) => {
		if (
			entry.resourceId == null ||
			entry.target === 'chosen' ||
			isTransfer(entry)
		)
			return undefined
		const id = entry.resourceId
		const mine = resources.byUser[session.login]
		if (!mine && !type?.isShared) return undefined
		switch (entry.resourceType) {
			case 'points': {
				if (!type) return undefined
				return type.isShared ? resources.sharedPoints[id] : mine?.points[id]
			}
			case 'item':
				return countItems(mine.items, id)
			case 'perk':
				return mine.perks.some(
					(perk) =>
						perk.id === id &&
						(entry.action === 'add' || !perk.isConditionGranted),
				)
					? 1
					: 0
			case 'effect':
				return mine.effects.filter(
					(effect) =>
						effect.effectId === id &&
						(effect.remainingTime == null || effect.remainingTime > 0),
				).length
		}
	}

	const options = computed(() =>
		entries.map((entry) => {
			const amount = entry.amount
			const id = entry.resourceId
			const giving = isPayment(entry)
			const dynamic =
				isTransfer(entry) ||
				entry.selection === 'pick' ||
				entry.target === 'chosen'
			const type =
				entry.resourceType === 'points'
					? resources.visiblePointTypes.find((t) => t.id === id)
					: undefined
			const before = have(entry, type)
			const minimum = entry.resourceType === 'points' ? type?.minimum : 0
			const maximum = type?.maximum
			const after =
				before === undefined
					? undefined
					: Math.min(before + amount, maximum ?? Infinity)
			const owned =
				!dynamic &&
				entry.resourceType === 'perk' &&
				before !== undefined &&
				before > 0
			const reason =
				!giving && owned
					? 'Уже есть'
					: !giving &&
						  maximum != null &&
						  before !== undefined &&
						  before >= maximum
						? 'Максимум'
						: ''
			// Price the complete option, replacing the current radio choice in this group only.
			const group = list.groups.find((g) =>
				g.options.some((o) => o.rows.includes(entry)),
			)
			const bundle = group?.options.find((o) => o.rows.includes(entry))
			const other = allSelected().filter(
				(r) =>
					r !== entry &&
					!bundle?.rows.includes(r) &&
					!(group?.max === 1 && group.options.some((o) => o.rows.includes(r))),
			)
			const needed = giving
				? [...other, ...(bundle?.rows ?? [entry])].reduce(
						(total, r) =>
							isPayment(r) &&
							r.resourceType === entry.resourceType &&
							r.resourceId === id
								? total + r.amount
								: total,
						0,
					)
				: amount
			const spendable =
				before === undefined || minimum == null
					? before
					: Math.max(0, before - minimum)
			const missing =
				giving && minimum != null && spendable !== undefined
					? Math.max(0, needed - spendable)
					: 0
			const unavailable = !!(reason || missing)
			const change = exchangeChange(entry, resources.pointTypes)
			const was =
				entry.resourceType === 'perk' ? (before ? 'Есть' : 'Нет') : before
			const now = entry.resourceType === 'perk' ? 'Есть' : after
			// Keep the balance hint accessible when the payment row has a counter.
			const hasBalance = giving && before !== undefined
			return {
				entry,
				resource: hasBalance ? undefined : change.resource,
				dynamic,
				giving,
				label: changeText(change),
				change,
				amount,
				maximum,
				meta: dynamic
					? ''
					: before === undefined
						? '—'
						: reason || (!giving ? was + ' → ' + now : ''),
				needed,
				minimum,
				spendable,
				before,
				missing,
				unavailable,
				reason,
			}
		}),
	)

	const applied = computed(() =>
		options.value.filter((o) => selected.value.includes(o.entry)),
	)
	const ready = computed(
		() => !result.value.problem && applied.value.every((o) => !o.unavailable),
	)
	const optionFor = (row: ResourceActionRow) =>
		options.value[entries.indexOf(row)]
	const message = (row: (typeof options.value)[number]) => {
		if (row.reason) return row.reason
		if (!row.missing) return ''
		const entry = row.entry
		if (entry.resourceType === 'points' && entry.resourceId != null)
			return (
				'Нужно ещё ' +
				row.missing +
				' ' +
				pointUnit(
					entry.resourceId,
					row.missing,
					entry.resourceName ?? '',
					resources.pointTypes,
				)
			)
		return 'Не хватает ресурса «' + row.change.text + '»'
	}
	const issue = (option: ActionOption) => {
		if (selected.value.includes(option.rows[0])) return ''
		const row = option.rows.map(optionFor).find((o) => o.unavailable)
		return row ? message(row) : ''
	}
	const blocked = () => !available
	return {
		label,
		message,
		issue,
		result,
		chooses,
		list,
		options,
		picked,
		selected,
		applied,
		ready,
		blocked,
	}
}

export type ExchangeSide = ReturnType<typeof useExchangeSide>
export type ExchangeRow = ExchangeSide['options']['value'][number]

// A later row starts from the balance left by the preceding rows of the same resource.
export function confirmationRows(sides: ExchangeSide[]) {
	const balances = new Map<string, number>()
	// Payments run before grants, regardless of which list contains them.
	return sides
		.flatMap((side) => side.applied.value)
		.sort((a, b) => Number(b.giving) - Number(a.giving))
		.map((row) => {
			const {
				resourceType: kind,
				resourceId: id,
				resourceName: name,
			} = row.entry
			if (row.before === undefined)
				return {
					entry: row.entry,
					resource: row.change.resource,
					name,
					delta: row.dynamic ? undefined : actionDelta(row.entry),
					was: undefined,
					now: undefined,
				}
			const key = kind + ':' + id
			const before = balances.get(key) ?? row.before
			const after = row.giving
				? before - row.amount
				: Math.min(before + row.amount, row.maximum ?? Infinity)
			balances.set(key, after)
			return {
				entry: row.entry,
				resource: row.change.resource,
				name: kind === 'perk' ? 'перк ' + name : name,
				was: kind === 'perk' ? (before ? 'Есть' : 'Нет') : before,
				now: kind === 'perk' ? (after ? 'Есть' : 'Нет') : after,
				delta: after - before,
			}
		})
}
