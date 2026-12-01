import type { Api, Condition } from '../contracts'
import { http } from '../http'
import { partyPath } from './context'

export const conditions: Api['conditions'] = {
	list: async () =>
		(
			await http.get<{ response: Condition[] }>(
				`${await partyPath()}/conditions`,
			)
		).body,

	create: async (input) =>
		(
			await http.post<{ response: Condition }>(
				`${await partyPath()}/conditions`,
				{ body: input },
			)
		).body,

	update: async (id, input) =>
		(
			await http.patch<{ response: Condition }>(
				`${await partyPath()}/conditions/${id}`,
				{ body: input },
			)
		).body,

	remove: async (id) => {
		await http.delete(`${await partyPath()}/conditions/${id}`)
	},
}
