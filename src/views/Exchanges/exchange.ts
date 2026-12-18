import { computed, ref } from 'vue'
import type {
	ApplyMode,
	PointType,
	CostRef,
	ResourceRef,
} from '../../api-facade/contracts'
import { useResourcesStore } from '../../stores/resourcesStore'
import { useSessionStore } from '../../stores/sessionStore'
import { isPickComplete, pickLimit, picksEntries } from '../../utils/applyMode'
import { formatResource } from '../../utils/formatResource'
import { countItems } from '../../utils/userItems'

const amountOf = (entry: ResourceRef) =>
	entry.kind === 'points' || entry.kind === 'item' ? entry.amount : 1

// Only payment uses totals. The choice on each side still refers to individual entries.
export function paymentCosts(entries: ResourceRef[]) {
	const costs: CostRef[] = []
	for (const entry of entries) {
		const amount = amountOf(entry)
		const existing = costs.find(
			(cost) => cost.kind === entry.kind && cost.id === entry.id,
		)
		if (existing) existing.amount += amount
		else
			costs.push({ kind: entry.kind, id: entry.id, name: entry.name, amount })
	}
	return costs
}

export function useExchangeSide(
	entries: ResourceRef[],
	mode: ApplyMode,
	giving: boolean,
	available: boolean,
) {
	const resources = useResourcesStore()
	const session = useSessionStore()
	const picked = ref<string[]>([])
	const chooses = picksEntries(mode)
	const selected = computed(() =>
		chooses
			? entries.filter(
					(entry) =>
						entry.entryId !== undefined &&
						picked.value.includes(String(entry.entryId)),
				)
			: entries,
	)

	const have = (entry: ResourceRef, type?: PointType) => {
		const mine = resources.byUser[session.login]
		switch (entry.kind) {
			case 'points': {
				if (!type) return undefined
				return type.isShared
					? resources.sharedPoints[entry.id]
					: mine.points[entry.id]
			}
			case 'item':
				return countItems(mine.items, entry.id)
			case 'perk':
				return mine.perks.some((perk) => perk.id === entry.id) ? 1 : 0
			case 'effect':
				return mine.effects.filter((effect) => effect.effectId === entry.id)
					.length
		}
	}

	const options = computed(() =>
		entries.map((entry) => {
			const amount = amountOf(entry)
			const type =
				entry.kind === 'points'
					? resources.visiblePointTypes.find((t) => t.id === entry.id)
					: undefined
			const before = have(entry, type)
			const minimum = entry.kind === 'points' ? type?.minimum : 0
			const maximum = type?.maximum
			const after =
				before === undefined
					? undefined
					: Math.min(before + amount, maximum ?? Infinity)
			const owned = entry.kind === 'perk' && before !== undefined && before > 0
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
			const others =
				giving && mode !== 'one'
					? selected.value
							.filter(
								(r) =>
									r !== entry && r.kind === entry.kind && r.id === entry.id,
							)
							.reduce((sum, r) => sum + amountOf(r), 0)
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
			const label =
				entry.kind === 'item'
					? entry.name
					: formatResource(entry, resources.pointTypes)
			const was = entry.kind === 'perk' ? (before ? 'Есть' : 'Нет') : before
			const now = entry.kind === 'perk' ? 'Есть' : after
			// Keep the balance hint accessible when the payment row has a counter.
			const hasBalance = giving && before !== undefined
			return {
				entry,
				resource: hasBalance ? undefined : entry,
				labelResource: hasBalance ? entry : undefined,
				value,
				label,
				amount,
				maximum,
				meta:
					before === undefined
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
			isPickComplete(mode, picked.value.map(Number)) &&
			applied.value.every((o) => !o.unavailable) &&
			(!chooses || applied.value.length === picked.value.length),
	)

	return {
		label: giving ? 'Отдаёшь' : 'Получаешь',
		giving,
		chooses,
		limit: pickLimit(mode),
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
	return sides.flatMap((side) =>
		side.applied.value.map((row) => {
			const { kind, id, name } = row.entry
			if (row.before === undefined)
				return {
					entry: row.entry,
					name,
					gain: !side.giving,
					delta: (side.giving ? '−' : '+') + row.amount,
					was: undefined,
					now: undefined,
				}
			const key = kind + ':' + id
			const before = balances.get(key) ?? row.before
			const after = side.giving
				? before - row.amount
				: Math.min(before + row.amount, row.maximum ?? Infinity)
			balances.set(key, after)
			return {
				entry: row.entry,
				name: kind === 'perk' ? row.label : name,
				was: kind === 'perk' ? (before ? 'Есть' : 'Нет') : before,
				now: kind === 'perk' ? (after ? 'Есть' : 'Нет') : after,
				gain: !side.giving,
				delta: (side.giving ? '−' : '+') + Math.abs(after - before),
			}
		}),
	)
}
