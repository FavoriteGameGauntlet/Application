import { defineStore } from 'pinia'
import { ref } from 'vue'
import { api } from '../api-facade/api'
import type { CurrentGame } from '../api-facade/contracts'
import { StoreName } from '../enums/storeName'
import { rewardChange } from '../utils/formatResource'
import { useCompletedStore } from './completedStore'
import { useJournalStore } from './journalStore'
import { useMembersStore } from './membersStore'
import { useResourcesStore } from './resourcesStore'
import { useRewardsStore } from './rewardsStore'
import { useTimerStore } from './timerStore'
import { useSessionStore } from './sessionStore'
import { useToastStore } from './toastStore'
import { useWheelStore } from './wheelStore'

/** the backend grants the party's reward for the end of a game a moment after it answers */
const REWARD_DELAY_MS = 1500

export const useCurrentGameStore = defineStore(StoreName.CurrentGame, () => {
	const current = ref<CurrentGame>()

	let requestId = 0
	const load = async () => {
		const id = ++requestId
		const session = useSessionStore()
		const party = session.season?.id
		const result = await api.currentGame.get()
		if (id !== requestId || session.season?.id !== party) return
		current.value = result

		// the timer belongs to the game: it is read after the game is known, and only when there is one
		if (current.value.game) await useTimerStore().load()
		else useTimerStore().clear()
	}

	/** everything that depends on which game is being played */
	const reloadDependants = () =>
		Promise.all([
			load(),
			useMembersStore().load(),
			useCompletedStore().loadMine(),
		])

	/** reads the resources and the journal again once the reward of the action has arrived */
	const refreshAfterReward = () => {
		setTimeout(async () => {
			try {
				await useResourcesStore().loadMine()
				useJournalStore().bump()
			} catch (e) {
				useToastStore().error(e)
			}
		}, REWARD_DELAY_MS)
	}

	const complete = async () => {
		if (useSessionStore().isReadOnly) return

		const toast = useToastStore()
		const name = current.value?.game?.name
		// the reward comes after the answer, so the toast names what the party has set
		const rewards = useRewardsStore().gameCompletion.map(
			(entry) => rewardChange(entry).text,
		)

		try {
			await api.currentGame.complete()

			toast.show('Пройдено!', name ? [name, ...rewards] : rewards)

			await Promise.all([reloadDependants(), useResourcesStore().loadMine()])
			useJournalStore().bump()
			refreshAfterReward()
		} catch (e) {
			toast.error(e)
		}
	}

	const cancel = async () => {
		if (useSessionStore().isReadOnly) return

		const toast = useToastStore()
		const name = current.value?.game?.name

		try {
			await api.currentGame.cancel()
			toast.show('Игра отменена', name, 'info')
			await reloadDependants()
			refreshAfterReward()
		} catch (e) {
			toast.error(e)
		}
	}

	/** cancels the game with the status «rerolled», then a new game is spun */
	const reroll = async () => {
		if (useSessionStore().isReadOnly) return

		const toast = useToastStore()

		try {
			await api.currentGame.reroll()
			await reloadDependants()
			refreshAfterReward()
			await useWheelStore().spinGames()
		} catch (e) {
			toast.error(e)
		}
	}

	return { current, load, reloadDependants, complete, cancel, reroll }
})
