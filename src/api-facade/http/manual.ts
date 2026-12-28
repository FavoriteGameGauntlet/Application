import type { Api, Login, ManualChange } from '../contracts'
import { http } from '../http'
import { partyPath } from './context'
import { type ChangeEntryDto, fromChangeRow } from './rows'

type ManualEntryDto = ChangeEntryDto & {
	targetLogin?: Login
	userItemId?: number
}

const toEntry = (change: ManualChange): ManualEntryDto => {
	switch (change.kind) {
		case 'shared-points':
			return fromChangeRow({
				kind: 'points',
				targetId: change.id,
				amount: change.delta,
			})
		case 'points':
		case 'item':
			return {
				...fromChangeRow({
					kind: change.kind,
					targetId: change.id,
					amount: change.delta,
				}),
				targetLogin: change.user,
			}
		case 'item-removal':
			return {
				targetLogin: change.user,
				userItemId: change.userItemId,
				amount: -1,
			}
		default:
			return {
				...fromChangeRow({
					kind: change.kind,
					targetId: change.id,
					amount: change.op === 'grant' ? 1 : -1,
				}),
				targetLogin: change.user,
			}
	}
}

export const manual: Api['manual'] = {
	apply: async (changes, comment) => {
		await http.post(`${await partyPath()}/grants`, {
			body: { entries: changes.map(toEntry), comment },
		})
	},
	correct: async (eventId, changes, comment) => {
		await http.post(`${await partyPath()}/history/${eventId}/corrections`, {
			body: { entries: changes.map(toEntry), comment },
		})
	},
}
