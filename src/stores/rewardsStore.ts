import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api } from '../api-facade/api'
import type { RewardRule, RewardRuleInput } from '../api-facade/contracts'
import { StoreName } from '../enums/storeName'
import { useCurrentGameStore } from './currentGameStore'
import { useSessionStore } from './sessionStore'
import { useToastStore } from './toastStore'

export const useRewardsStore = defineStore(StoreName.Rewards, () => {
	const list = ref<RewardRule[]>([])
	const busy = ref(false)
	let partyScope = 0
	let readId = 0

	// These actions start their own history branch with the player as actor and recipient.
	const preview = (kind: 'game_ended' | 'timer_ended') =>
		computed(() => {
			const login = useSessionStore().login
			const gameId =
				kind === 'game_ended'
					? useCurrentGameStore().current?.game?.id
					: undefined
			return list.value
				.filter(
					({ trigger }) =>
						trigger.eventKind === kind &&
						(trigger.subjectId === undefined || trigger.subjectId === gameId) &&
						(trigger.gameEndState === undefined ||
							trigger.gameEndState === 'completed') &&
						(trigger.actorLogin === undefined ||
							trigger.actorLogin === login) &&
						(trigger.affectedLogin === undefined ||
							trigger.affectedLogin === login) &&
						!trigger.source &&
						!trigger.ancestor,
				)
				.flatMap(({ entries }) => entries)
		})
	const gameCompletion = preview('game_ended')
	const timerEnd = preview('timer_ended')

	const reset = () => {
		partyScope++
		readId++
		list.value = []
		busy.value = false
	}

	const load = async () => {
		const request = ++readId
		const rules = await api.rewards.list()
		if (request === readId) list.value = rules
	}

	const mutate = async (
		id: number | undefined,
		request: () => Promise<RewardRule | void>,
	) => {
		if (busy.value) return false
		busy.value = true
		const scope = partyScope
		const toast = useToastStore()

		try {
			const rule = await request()
			if (scope !== partyScope) return false

			// A list requested before the mutation may still contain the old rule.
			readId++
			if (rule) {
				const index = list.value.findIndex((entry) => entry.id === rule.id)
				if (index < 0) list.value.push(rule)
				else list.value.splice(index, 1, rule)
			} else {
				list.value = list.value.filter((entry) => entry.id !== id)
			}
			return rule ?? true
		} catch (e) {
			if (scope !== partyScope) return false
			toast.error(e)
			return false
		} finally {
			if (scope === partyScope) busy.value = false
		}
	}

	const save = (id: number | undefined, input: RewardRuleInput) =>
		mutate(id, () =>
			id === undefined
				? api.rewards.create(input)
				: api.rewards.update(id, input),
		)
	const remove = (id: number) => mutate(id, () => api.rewards.remove(id))

	return {
		list,
		busy,
		gameCompletion,
		timerEnd,
		reset,
		load,
		get: api.rewards.get,
		save,
		remove,
	}
})
