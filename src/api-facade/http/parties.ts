import { persistentStorage, StoreKey } from '../../services/persistentStorage'
import type { Api, Party, PartyInput, PartyMember, Season } from '../contracts'
import { http } from '../http'
import {
	currentLogin,
	getAllMembers,
	getMembers,
	type MemberDto,
	partyPath,
	userRefOf,
} from './context'

const toPartyMember = (m: MemberDto): PartyMember => ({
	...userRefOf([m], m.login),
	displayName: m.displayName ?? null,
	joinedDate: m.joinedDate,
	leftDate: m.leftDate ?? null,
	role: m.role,
})

export const session: Pick<Api['session'], 'getMe' | 'getSeason'> = {
	getMe: async () => {
		const login = await currentLogin()
		const members = await getMembers()
		const me = members.find((m) => m.login === login)

		if (!me) throw new Error('The user is not a member of the party')

		return { ...userRefOf(members, login), isAdmin: me.isAdmin }
	},

	getSeason: async (partyId) => {
		const { body } = await http.get<{
			response: {
				id: number
				name: string
				startDate: string
				endDate: string | null
				role: Season['role']
				access: Season['access']
			}
		}>(await partyPath(partyId))

		return {
			id: body.id,
			name: body.name,
			startsAt: body.startDate,
			endsAt: body.endDate,
			role: body.role,
			access: body.access,
		}
	},
}

type PartyDto = Pick<
	Party,
	'id' | 'name' | 'membersCount' | 'status' | 'role'
> & {
	createdDate: string
	startDate: string
	endDate: string | null
}

const toParty = (
	{ createdDate, startDate, endDate, ...party }: PartyDto,
	selected: number | undefined,
): Party => ({
	...party,
	createdAt: createdDate,
	startsAt: startDate,
	endsAt: endDate,
	current: party.id === selected,
})

const toPartyBody = ({ name, startsAt, endsAt }: PartyInput) => ({
	name,
	startDate: startsAt,
	endDate: endsAt,
})

export const parties: Api['parties'] = {
	leave: async (id) => {
		await http.delete(
			`/parties/${id}/members/${encodeURIComponent(await currentLogin())}`,
		)
		if ((await persistentStorage.get(StoreKey.PartyId)) === id)
			await persistentStorage.delete(StoreKey.PartyId)
	},
	transferCreator: async (id, login) => {
		await http.post(`${await partyPath(id)}/creator`, { body: { login } })
	},
	remove: async (id) => {
		await http.delete(`/parties/${id}`)
		if ((await persistentStorage.get(StoreKey.PartyId)) === id)
			await persistentStorage.delete(StoreKey.PartyId)
	},

	reset: async (id) => {
		await http.post(`/parties/${id}/reset`)
	},

	list: async () => {
		const [{ body }, selected] = await Promise.all([
			http.get<{ response: PartyDto[] }>('/parties'),
			persistentStorage.get(StoreKey.PartyId),
		])

		return body.map((party) => toParty(party, selected))
	},

	create: async ({ creatorColor, ...input }) =>
		toParty(
			(
				await http.post<{ response: PartyDto }>('/parties', {
					body: { ...toPartyBody(input), creatorColor },
				})
			).body,
			await persistentStorage.get(StoreKey.PartyId),
		),

	update: async (id, input) => {
		await http.patch(`/parties/${id}`, { body: toPartyBody(input) })
	},

	select: (id) => persistentStorage.set(StoreKey.PartyId, id),

	isSelected: async () =>
		(await persistentStorage.get(StoreKey.PartyId)) !== undefined,
}

export const adminMembers: Api['admin']['members'] = {
	list: async (partyId) => (await getAllMembers(partyId)).map(toPartyMember),

	add: async (login, color, isAdmin) =>
		toPartyMember(
			(
				await http.post<{ response: MemberDto }>(
					`${await partyPath()}/members`,
					{
						body: { login, isAdmin, color },
					},
				)
			).body,
		),

	update: async (login, input) => {
		await http.patch(
			`${await partyPath()}/members/${encodeURIComponent(login)}`,
			{
				body: input,
			},
		)

		const member = (await getAllMembers()).find((m) => m.login === login)

		if (!member) throw new Error('The member is not found')

		return toPartyMember(member)
	},

	changeAvatar: async (login, file) => {
		await http.putImage(
			`${await partyPath()}/members/${encodeURIComponent(login)}/avatar`,
			file,
		)
	},

	remove: async (login) => {
		await http.delete(`${await partyPath()}/members/${login}`)
	},

	restore: async (login) => {
		await http.post(`${await partyPath()}/members/${login}/restore`)
	},
}
