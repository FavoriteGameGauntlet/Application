import type { Api, JournalEntry } from '../contracts'
import { http } from '../http'
import { partyPath } from './context'

export const journal: Api['journal'] = {
	list: async (query) => {
		const params = new URLSearchParams()

		if (query.user) params.set('user', query.user)
		if (query.resource) {
			params.set(
				'resource[kind]',
				query.resource.kind === 'points' ? 'point' : query.resource.kind,
			)
			if (query.resource.id !== undefined) {
				params.set('resource[id]', String(query.resource.id))
			}
		}
		// the array is sent as a repeated parameter (`form`, `explode: true`)
		query.sourceEventKinds?.forEach((kind) =>
			params.append('sourceEventKinds', kind),
		)
		if (query.from) params.set('from', query.from)
		if (query.to) params.set('to', query.to)
		if (query.limit !== undefined) params.set('limit', String(query.limit))
		if (query.cursor) params.set('cursor', query.cursor)

		const { body } = await http.get<{
			response: { events: JournalEntry[]; nextCursor?: number | null }
		}>(`${await partyPath()}/history?${params}`)
		return {
			items: body.events,
			...(body.nextCursor != null && { nextCursor: String(body.nextCursor) }),
		}
	},
	get: async (id) =>
		(
			await http.get<{ response: JournalEntry }>(
				`${await partyPath()}/history/${id}`,
			)
		).body,
	chain: async (id) =>
		(
			await http.get<{ response: JournalEntry[] }>(
				`${await partyPath()}/history/${id}/chain`,
			)
		).body,
}
