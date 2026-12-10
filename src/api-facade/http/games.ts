import { Temporal } from '@js-temporal/polyfill'
import type {
	Api,
	GameHistoryEntry,
	Login,
	RemovedWishlistEntry,
	WishlistEntry,
} from '../contracts'
import { type HttpErrorResponse, http } from '../http'
import { currentLogin, partyPath, toSeconds } from './context'

type GameHistoryEntryDto = Omit<
	GameHistoryEntry,
	'timeSpent' | 'rating' | 'reviewComment'
> & {
	/** ISO 8601 duration */
	timeSpent: string
}

type GameReviewDto = { rating: number; reviewComment?: string }

const getReview = async (gameId: number, login: Login) => {
	try {
		return (
			await http.get<{ response: GameReviewDto }>(
				`${await partyPath()}/games/${gameId}/reviews/${login}`,
			)
		).body
	} catch (e) {
		// the user has not rated the game
		if (
			(e as HttpErrorResponse).status === 404 ||
			(e as HttpErrorResponse).body?.code === 'GAME_REVIEWS_HIDDEN'
		)
			return null

		throw e
	}
}

const listHistory = async (
	login: Login,
	withReviews: boolean,
): Promise<GameHistoryEntry[]> => {
	const entries = (
		await http.get<{ response: GameHistoryEntryDto[] }>(
			`${await partyPath()}/games/users/${login}/history`,
		)
	).body

	return Promise.all(
		entries.map(async (e) => {
			const review = withReviews ? await getReview(e.gameId, login) : null

			return {
				...e,
				timeSpent: Temporal.Duration.from(e.timeSpent).total('seconds'),
				rating: review?.rating ?? null,
				reviewComment: review?.reviewComment ?? null,
			}
		}),
	)
}

type CurrentGameDto = {
	gameId: number
	name: string
	/** ISO 8601 duration */
	timeSpent: string
	startDate: string
}

export const currentGame: Pick<
	Api['currentGame'],
	'get' | 'complete' | 'cancel' | 'reroll'
> = {
	get: async () => {
		const { body: game } = await http.get<{ response: CurrentGameDto | '' }>(
			`${await partyPath()}/games/users/${await currentLogin()}/current`,
		)

		// 204: the user has no current game, the empty body is parsed as ''
		if (game === '') return { game: null, playedSeconds: 0 }

		return {
			game: { id: game.gameId, name: game.name },
			playedSeconds: toSeconds(game.timeSpent),
		}
	},

	complete: async () => {
		await http.post(`${await partyPath()}/games/current/actions`, {
			body: { action: 'finish' },
		})
	},

	cancel: async () => {
		await http.post(`${await partyPath()}/games/current/actions`, {
			body: { action: 'cancel' },
		})
	},

	reroll: async () => {
		await http.post(`${await partyPath()}/games/current/actions`, {
			body: { action: 'reroll' },
		})
	},
}

export const wishlist: Api['wishlist'] = {
	list: async (login) =>
		(
			await http.get<{ response: WishlistEntry[] }>(
				`${await partyPath()}/games/users/${login}/wishlist`,
			)
		).body,

	add: async (login, name) =>
		(
			await http.post<{ response: WishlistEntry }>(
				`${await partyPath()}/games/users/${login}/wishlist`,
				{ body: { name } },
			)
		).body,

	rename: async (partyId, login, id, name) =>
		(
			await http.patch<{ response: WishlistEntry }>(
				`/parties/${partyId}/games/users/${login}/wishlist/${id}`,
				{ body: { name } },
			)
		).body,

	remove: async (partyId, login, id) => {
		await http.delete(`/parties/${partyId}/games/users/${login}/wishlist/${id}`)
	},

	listRemoved: async (login) =>
		(
			await http.get<{ response: RemovedWishlistEntry[] }>(
				`${await partyPath()}/games/users/${login}/wishlist/removed`,
			)
		).body,

	restore: async (login, id) =>
		(
			await http.post<{ response: WishlistEntry }>(
				`${await partyPath()}/games/users/${login}/wishlist/${id}/restore`,
			)
		).body,
}

export const completed: Api['completed'] = {
	list: listHistory,

	saveReview: async (gameId, review) => {
		await http.put(`${await partyPath()}/games/${gameId}/review`, {
			body: review,
		})

		const game = (await listHistory(await currentLogin(), true)).find(
			(g) => g.gameId === gameId,
		)

		if (!game) throw new Error('The game is not in the history')

		return game
	},
}
