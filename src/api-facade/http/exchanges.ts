import type { AdminExchangeInput, Api, ExchangeOffer } from '../contracts'
import { http } from '../http'
import { partyPath } from './context'
import { toPaymentBody } from './payment'
import { fromActionRow } from './rows'

type ExchangeDto = AdminExchangeInput & { id: number }

const toBody = (input: AdminExchangeInput) => ({
	...input,
	sourceEntries: input.sourceEntries.map(fromActionRow),
	targetEntries: input.targetEntries.map(fromActionRow),
})

export const exchanges: Api['exchanges'] = {
	list: async () =>
		(
			await http.get<{ response: ExchangeOffer[] }>(
				`${await partyPath()}/exchanges/catalog`,
			)
		).body,

	execute: async (id, { payment, ...use } = {}) => {
		await http.post(`${await partyPath()}/exchanges/catalog/${id}/use`, {
			body: { ...use, ...(payment && { payment: toPaymentBody(payment) }) },
		})
	},
}

export const adminExchanges: Api['admin']['exchanges'] = {
	create: async (input) => {
		const exchange = (
			await http.post<{ response: ExchangeDto }>(
				`${await partyPath()}/exchanges/catalog`,
				{ body: toBody(input) },
			)
		).body

		return { ...exchange, deleted: false }
	},

	update: async (id, input) => {
		const exchange = (
			await http.patch<{ response: ExchangeDto }>(
				`${await partyPath()}/exchanges/catalog/${id}`,
				{ body: toBody(input) },
			)
		).body

		return { ...exchange, deleted: false }
	},

	restore: async (id) => {
		await http.post(`${await partyPath()}/exchanges/catalog/${id}/restore`)
	},

	list: async (includeDeleted) => {
		const path = await partyPath()
		const [active, removed] = await Promise.all([
			http.get<{ response: ExchangeDto[] }>(`${path}/exchanges/catalog`),
			includeDeleted
				? http.get<{ response: ExchangeDto[] }>(
						`${path}/exchanges/catalog/removed`,
					)
				: undefined,
		])

		return [
			...active.body.map((e) => ({ ...e, deleted: false })),
			...(removed?.body ?? []).map((e) => ({
				...e,
				deleted: true,
			})),
		]
	},

	remove: async (id) => {
		await http.delete(`${await partyPath()}/exchanges/catalog/${id}`)
	},
}
