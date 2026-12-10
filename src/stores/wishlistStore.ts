import { wishlistEntryActions } from '../utils/wishlist'
import { useParametersStore } from './parametersStore'
import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api } from '../api-facade/api'
import type {
	Login,
	RemovedWishlistEntry,
	WishlistEntry,
} from '../api-facade/contracts'
import type { HttpErrorResponse } from '../api-facade/http'
import { StoreName } from '../enums/storeName'
import { useSessionStore } from './sessionStore'
import { useMembersStore } from './membersStore'
import { useToastStore } from './toastStore'

export const useWishlistStore = defineStore(StoreName.Wishlist, () => {
	const lists = ref<Record<Login, WishlistEntry[]>>({})

	const removed = ref<Record<Login, RemovedWishlistEntry[]>>({})
	const session = useSessionStore(),
		parameters = useParametersStore()
	const mine = computed(() => lists.value[session.login] ?? [])
	const full = (login: Login) => {
		const max = parameters.number('WishlistMaximumGames')
		return max !== undefined && (lists.value[login]?.length ?? 0) >= max
	}
	const addReason = (login: Login) =>
		session.readOnlyReason ??
		(full(login)
			? 'Достигнут лимит игр в списке'
			: login !== session.login &&
				  !session.isAdmin &&
				  !parameters.isOn('WishlistAddForOthersAllowed')
				? 'Добавление в чужой список запрещено'
				: undefined)
	const actionsFor = (login: Login, party = session.season) =>
		wishlistEntryActions({
			ownList: login === session.login,
			admin: party?.role === 'admin',
			readOnly: !party?.access.canWrite || !party.access.canRead,
			renameAllowed: parameters.isOn('WishlistEditAllowed'),
			removeAllowed: parameters.isOn('WishlistRemoveAllowed'),
		})
	const refreshEntryActions = async (login: Login) => {
		const id = session.season?.id
		const actor = session.login
		if (id === undefined || !actor) return
		const [party, applied] = await Promise.all([
			api.session.getSeason(id),
			parameters.load(),
		])
		if (!applied || session.season?.id !== id || actor !== session.login) return
		if (
			session.season.role !== party.role ||
			session.season.access.canWrite !== party.access.canWrite ||
			session.season.access.canRead !== party.access.canRead
		)
			session.invalidateAccess()
		return actionsFor(login, party)
	}

	const confirmEntryAction = async (
		login: Login,
		action: 'rename' | 'remove',
	) => {
		const partyId = session.season?.id
		if (partyId === undefined || !actionsFor(login)[action]) return
		if ((await refreshEntryActions(login))?.[action]) return partyId
	}

	const canRestore = (login: Login, game: RemovedWishlistEntry) =>
		!session.isReadOnly &&
		!full(login) &&
		useMembersStore()
			.list.find((member) => member.user.login === login)
			?.currentGame?.trim()
			.toLowerCase() !== game.name.trim().toLowerCase() &&
		(game.removalKind !== 'started' || parameters.isOn('GameRepeatAllowed'))
	const load = async (login: Login) => {
		lists.value[login] = await api.wishlist.list(login)
	}

	const loadMine = () => load(useSessionStore().login)

	/**
	 * A refusal that the user fixes in the name they typed comes back to the form
	 * instead of a toast.
	 */
	const add = async (
		login: Login,
		name: string,
	): Promise<'added' | 'exists' | 'picked' | 'failed'> => {
		if (addReason(login)) return 'failed'

		const toast = useToastStore()
		const owner =
			login === useSessionStore().login
				? ''
				: ` ${useMembersStore().nameOf(login)}`

		try {
			const game = await api.wishlist.add(login, name)

			lists.value[login] = [...(lists.value[login] ?? []), game]
			toast.show(`Добавлено в список желаемого${owner}`, name)
			return 'added'
		} catch (e) {
			const code = (e as HttpErrorResponse).body?.code

			if (code === 'WISHLIST_GAME_ALREADY_EXISTS') return 'exists'
			if (code === 'GAME_ALREADY_PICKED') return 'picked'

			toast.error(e)
			return 'failed'
		}
	}

	const rename = async (login: Login, id: number, name: string) => {
		try {
			const partyId = await confirmEntryAction(login, 'rename')
			if (partyId === undefined) return false
			const game = await api.wishlist.rename(partyId, login, id, name)

			lists.value[login] = lists.value[login].map((g) =>
				g.id === id ? game : g,
			)
			return true
		} catch (e) {
			if ((e as HttpErrorResponse).body?.code === 'WISHLIST_EDIT_DISABLED')
				session.invalidateAccess()
			useToastStore().error(e)
			return false
		}
	}

	const remove = async (login: Login, game: WishlistEntry) => {
		try {
			const partyId = await confirmEntryAction(login, 'remove')
			if (partyId === undefined) return
			await api.wishlist.remove(partyId, login, game.id)

			lists.value[login] = lists.value[login].filter((g) => g.id !== game.id)
			removed.value[login] = [
				...(removed.value[login] ?? []),
				{ ...game, removalKind: 'removed' },
			]
			useToastStore().show(
				'Игра убрана из списка желаемого и с колеса',
				game.name,
				'info',
			)
		} catch (e) {
			if ((e as HttpErrorResponse).body?.code === 'WISHLIST_REMOVE_DISABLED')
				session.invalidateAccess()
			useToastStore().error(e)
		}
	}

	const loadRemoved = async (login: Login) => {
		removed.value[login] = await api.wishlist.listRemoved(login)
	}

	const restore = async (login: Login, game: RemovedWishlistEntry) => {
		if (!canRestore(login, game)) return

		const toast = useToastStore()

		try {
			await api.wishlist.restore(login, game.id)
			toast.show('Игра вернулась в список желаемого', game.name)
			await Promise.all([load(login), loadRemoved(login)])
		} catch (e) {
			toast.error(e)
		}
	}

	return {
		addReason,
		actionsFor,
		refreshEntryActions,
		confirmEntryAction,
		canRestore,
		lists,
		mine,
		removed,
		load,
		loadMine,
		loadRemoved,
		add,
		rename,
		remove,
		restore,
	}
})
