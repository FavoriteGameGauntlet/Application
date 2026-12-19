import type {
	CostRef,
	Payment,
	UserResources,
	ItemUse,
} from '../api-facade/contracts'
import { usesCounter } from './formatResource'

export type PaymentChoice = {
	cost: CostRef
	/** Rows with the same cost share a picker. The API consumes item IDs in original row order. */
	parts: { index: number; count: number }[]
	/** the copies the user holds that can pay the row; points have none, they are not chosen */
	options: {
		id: number
		label: string
		counter?: ReturnType<typeof usesCounter>
	}[]
}

const optionsOf = (
	cost: CostRef,
	res: UserResources,
): PaymentChoice['options'] => {
	switch (cost.kind) {
		case 'item':
			return res.items
				.filter((i) => i.itemId === cost.id)
				.map((i) => ({ id: i.id, label: i.name, counter: usesCounter(i) }))
		case 'perk':
			return res.perks
				.filter((p) => !p.isConditionGranted && p.id === cost.id)
				.map((p) => ({ id: p.id, label: p.name }))
		case 'effect':
			return res.effects
				.filter(
					(e) =>
						(e.remainingTime == null || e.remainingTime > 0) &&
						e.effectId === cost.id,
				)
				.map((e) => ({ id: e.id, label: e.name }))
		case 'points':
			return []
	}
}

export const paymentChoices = (
	cost: CostRef[],
	res: UserResources,
	use?: ItemUse,
): PaymentChoice[] => {
	const available = use
		? {
				...res,
				items: res.items.filter((i) => !use.userItemIds?.includes(i.id)),
				perks: res.perks.filter(
					(p) => !use.userPerkIds?.includes(p.userPerkId),
				),
				effects: res.effects.filter((e) => !use.userEffectIds?.includes(e.id)),
			}
		: res
	const groups = new Map<string, PaymentChoice>()
	cost.forEach((row, index) => {
		const key = row.kind + ':' + row.id
		const group: PaymentChoice = groups.get(key) ?? {
			cost: { ...row, amount: 0 },
			options: optionsOf(row, available),
			parts: [],
		}
		group.cost.amount += row.amount
		group.parts.push({ index, count: row.amount })
		groups.set(key, group)
	})
	return [...groups.values()]
}

/** the user picks the copies of a row themself, also when they hold just as many as it takes; points are charged by themselves */
export const isPicked = (choice: PaymentChoice) => choice.cost.kind !== 'points'

/** `picked` holds the ids the user chose, by the index of the row; a row without them gives every copy it lists */
export const buildPayment = (
	choices: PaymentChoice[],
	picked: Record<number, number[]>,
): Payment => {
	const payment: Payment = { items: [], perks: [], effects: [] }

	const items: number[][] = []
	choices.forEach((choice, i) => {
		const ids = picked[i] ?? choice.options.map((o) => o.id)

		switch (choice.cost.kind) {
			case 'item': {
				let offset = 0
				for (const { index, count } of choice.parts) {
					items[index] = ids.slice(offset, offset + count)
					offset += count
				}
				break
			}
			case 'perk':
				payment.perks.push(...ids)
				break
			case 'effect':
				payment.effects.push(...ids)
				break
		}
	})

	payment.items = items.flat()
	return payment
}

/** how many spins the held resources pay for; undefined when the spin is free */
export const affordableSpins = (cost: CostRef[], res?: UserResources) => {
	if (!cost.length) return undefined
	if (!res) return 0

	return Math.min(
		...paymentChoices(cost, res).map(({ cost: c, options }) => {
			const held =
				c.kind === 'points' ? (res.points[c.id] ?? 0) : options.length

			return Math.floor(held / c.amount)
		}),
	)
}
