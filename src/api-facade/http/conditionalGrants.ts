import type { Api, ConditionalGrant } from '../contracts'
import { http } from '../http'
import { partyPath } from './context'

export const conditionalGrants: Api['conditionalGrants'] = {
	list: async () =>
		(
			await http.get<{ response: ConditionalGrant[] }>(
				`${await partyPath()}/grants/conditional`,
			)
		).body,

	create: async (input) =>
		(
			await http.post<{ response: ConditionalGrant }>(
				`${await partyPath()}/grants/conditional`,
				{ body: input },
			)
		).body,

	update: async (id, input) =>
		(
			await http.patch<{ response: ConditionalGrant }>(
				`${await partyPath()}/grants/conditional/${id}`,
				{ body: input },
			)
		).body,

	remove: async (id) => {
		await http.delete(`${await partyPath()}/grants/conditional/${id}`)
	},
}
