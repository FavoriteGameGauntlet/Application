import { formatHours } from './format'
import type { Member, UserStatus } from '../api-facade/contracts'

export const userStatusView: Record<
	UserStatus,
	{ label: string; tone: 'success' | 'neutral' | 'info' | 'danger' }
> = {
	playing: { label: 'играет', tone: 'success' },
	paused: { label: 'онлайн', tone: 'info' },
	offline: { label: 'оффлайн', tone: 'neutral' },
}

export const profileStats = (member: Member) => [
	{ label: 'Сыграно', value: formatHours(member.playedSeconds) },
	{ label: 'Пройдено', value: member.completedCount },
	{ label: 'Прокруты', value: member.spinsCount },
]
