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
	isPickComplete,
	pickLimit,
	picksEntries,
	noActionChoice,
	pickedEntryIds,
} from '../../utils/applyMode'
import { exchangeChange, changeText } from '../../utils/formatResource'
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

export function useExchangeSides(offer: ExchangeOffer) {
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
	return { sides, source, target, selected }
}

function selection(
	entries: ResourceActionRow[],
	mode: ApplyMode,
	optional: boolean,
) {
	const picked = ref<string[]>([])
	const chooses = picksEntries(mode)
	const selected = computed(() =>
		chooses
			? entries.filter(
					(e) => e.entryId != null && picked.value.includes(String(e.entryId)),
				)
			: entries,
	)
	const ids = computed(() => pickedEntryIds(picked.value))
	return { entries, mode, picked, chooses, selected, optional, ids }
}

function useExchangeSide(
	{
		entries,
		mode,
		picked,
		chooses,
		selected,
		optional,
		ids,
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
		switch (entry.resourceType) {
			case 'points': {
				if (!type) return undefined
				return type.isShared ? resources.sharedPoints[id] : mine.points[id]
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
			// Several chosen rows may draw on the same stock. A radio replaces the previous choice.
			const others = giving
				? allSelected()
						.filter(
							(r) =>
								r !== entry &&
								isPayment(r) &&
								r.resourceType === entry.resourceType &&
								r.resourceId === id &&
								(mode !== 'one' || !entries.includes(r)),
						)
						.reduce((sum, r) => sum + r.amount, 0)
				: 0
			const needed = amount + others
			const spendable =
				before === undefined || minimum == null
					? before
					: Math.max(0, before - minimum)
			const missing =
				giving && minimum != null && spendable !== undefined
					? Math.max(0, needed - spendable)
					: 0
			const value = String(entry.entryId)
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
				value,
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
				disabled: !available || (unavailable && !picked.value.includes(value)),
				focusableWhenDisabled: !!missing,
				reason,
			}
		}),
	)

	const applied = computed(() =>
		options.value.filter((o) => !chooses || picked.value.includes(o.value)),
	)
	const ready = computed(
		() =>
			isPickComplete(mode, ids.value, optional) &&
			applied.value.every((o) => !o.unavailable) &&
			(!chooses || applied.value.length === ids.value.length),
	)

	return {
		label,
		chooses,
		limit: pickLimit(mode),
		choices: computed(() =>
			optional && mode === 'one'
				? [...options.value, noActionChoice]
				: options.value,
		),
		options,
		picked,
		selected,
		applied,
		ready,
	}
}

type ExchangeSide = ReturnType<typeof useExchangeSide>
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
