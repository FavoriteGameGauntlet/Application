import { Temporal } from '@js-temporal/polyfill'
import { MEMBER_COLORS } from '../../constants/memberColors'
import { persistentStorage, StoreKey } from '../../services/persistentStorage'
import type {
	ISODate,
	Login,
	PartyRole,
	PointType,
	Seconds,
	UserRef,
	UserStatus,
} from '../contracts'
import { http } from '../http'

/** shown for a login that is not in the member list */
const FALLBACK_COLOR = MEMBER_COLORS[0]

export const currentLogin = async () => {
	const login = await persistentStorage.get(StoreKey.Login)

	if (login === undefined) throw new Error('The user is not logged in')

	return login
}

export const partyPath = async (partyId?: number) => {
	const id = partyId ?? (await persistentStorage.get(StoreKey.PartyId))

	if (id === undefined) throw new Error('The party is not selected')

	return `/parties/${id}`
}

/** an ISO 8601 duration ("PT2h10m5s") of the backend in seconds */
export const toSeconds = (duration: string): Seconds =>
	Temporal.Duration.from(duration).total('seconds')

export type MemberDto = {
	login: Login
	displayName?: string
	role: PartyRole
	isAdmin: boolean
	joinedDate: ISODate
	/** null for a current member */
	leftDate: ISODate | null
	/** lowercase hex */
	color: string
	avatarUrl: string | null
	status: UserStatus
	/** the name of the current game */
	currentGame: string | null
	/** ISO 8601 duration */
	timeSpent: string
	completedCount: number
	spinsCount: number
}

/** the members of the party with those who left, the admins restore them from here */
export const getAllMembers = async (partyId?: number) =>
	(
		await http.get<{ response: MemberDto[] }>(
			`${await partyPath(partyId)}/members`,
		)
	).body

/** the current members: the backend lists the ones who left too */
export const getMembers = async () =>
	(await getAllMembers()).filter((m) => !m.leftDate)

export const userRefOf = (members: MemberDto[], login: Login): UserRef => {
	const member = members.find((m) => m.login === login)

	return {
		login,
		color: member?.color ?? FALLBACK_COLOR,
		avatarUrl: member?.avatarUrl ?? null,
	}
}

export const getPointTypes = async () =>
	(
		await http.get<{ response: PointType[] }>(
			`${await partyPath()}/points/types`,
		)
	).body
