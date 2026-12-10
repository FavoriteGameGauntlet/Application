import type { WheelGroup } from '../api-facade/contracts'

export const wheelMinimumCode = {
	games: 'WheelMinimumGamesForSpin',
	changes: 'WheelMinimumChangesForSpin',
	wishlist: 'WishlistMinimumGames',
} as const satisfies Record<WheelGroup['kind'], string>

export function wheelMinimumReason(
	available: number,
	minimum: number | undefined,
) {
	if (minimum !== undefined && available < minimum)
		return `Для вращения нужно ${minimum}, доступно ${available}`
}
