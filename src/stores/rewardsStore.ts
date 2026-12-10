import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api } from '../api-facade/api'
import type { RewardRule, RewardRuleInput } from '../api-facade/contracts'
import type { HttpErrorResponse } from '../api-facade/http'
import { StoreName } from '../enums/storeName'
import { useToastStore } from './toastStore'

export const duplicateRewardMessage =
	'Для этого события с таким уточнением уже есть правило награды.'

export const useRewardsStore = defineStore(StoreName.Rewards, () => {
	const list = ref<RewardRule[]>([])
	const busy = ref(false)
	let partyScope = 0
	let readId = 0

	const gameCompletion = computed(() =>
		list.value
			.filter(
				({ trigger }) =>
					trigger.eventKind === 'game_ended' &&
					(trigger.gameEndState === undefined ||
						trigger.gameEndState === 'completed'),
			)
			.flatMap(({ entries }) => entries),
	)
	const timerEnd = computed(() =>
		list.value
			.filter(({ trigger }) => trigger.eventKind === 'timer_ended')
			.flatMap(({ entries }) => entries),
	)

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
				toast.show(id === undefined ? 'Правило создано' : 'Правило сохранено')
			} else {
				list.value = list.value.filter((entry) => entry.id !== id)
				toast.show('Правило удалено', undefined, 'info')
			}
			return true
		} catch (e) {
			if (scope !== partyScope) return false
			if (
				(e as HttpErrorResponse).body?.code === 'REWARD_TRIGGER_ALREADY_EXISTS'
			)
				toast.show(
					'Не удалось сохранить правило',
					duplicateRewardMessage,
					'danger',
				)
			else toast.error(e)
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
