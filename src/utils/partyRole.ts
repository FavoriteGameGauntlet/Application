import type { PartyMember, PartyRole } from '../api-facade/contracts'

export const partyRoleLabel: Record<PartyRole, string> = {
	creator: 'создатель',
	admin: 'админ',
	user: 'игрок',
}

export const hasPartyAdminRights = (role: PartyRole | undefined) =>
	role === 'creator' || role === 'admin'

export const creatorOnlyReason = 'Только для создателя партии'

export const leavePartyReason = (role: PartyRole) =>
	role === 'creator' ? 'Сначала передай роль создателя' : undefined

export const creatorRecipientReason = (member: PartyMember) =>
	member.leftDate
		? 'Участник вышел из партии'
		: member.role === 'creator'
			? 'Участник уже создатель'
			: undefined
