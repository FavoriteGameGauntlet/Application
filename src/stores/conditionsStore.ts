import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import { api } from '../api-facade/api'
import type { Condition, ConditionInput } from '../api-facade/contracts'
import { StoreName } from '../enums/storeName'
import { useConditionalGrantsStore } from './conditionalGrantsStore'
import { useToastStore } from './toastStore'

export const useConditionsStore = defineStore(StoreName.Conditions, () => {
	const list = ref<Condition[]>([])
	const sorted = computed(() =>
		[...list.value].sort((a, b) =>
			a.name.localeCompare(b.name, 'ru', { numeric: true }),
		),
	)
	const byId = computed(() => new Map(list.value.map((c) => [c.id, c])))
	const busy = ref(false)

	const load = async () => {
		list.value = await api.conditions.list()
	}

	const save = async (id: number | undefined, input: ConditionInput) => {
		if (busy.value) return false
		busy.value = true
		const toast = useToastStore()

		try {
			const entry =
				id === undefined
					? await api.conditions.create(input)
					: await api.conditions.update(id, input)
			list.value = [...list.value.filter((c) => c.id !== entry.id), entry]
			await useConditionalGrantsStore().refresh()
			return entry
		} catch (e) {
			toast.error(e)
			return false
		} finally {
			busy.value = false
		}
	}

	const remove = async (entry: Condition) => {
		if (busy.value) return false
		busy.value = true
		const toast = useToastStore()

		try {
			await api.conditions.remove(entry.id)
			list.value = list.value.filter((c) => c.id !== entry.id)
			const grants = useConditionalGrantsStore()
			grants.list = grants.list.filter((g) => g.conditionId !== entry.id)
			await grants.refresh()
			return true
		} catch (e) {
			toast.error(e)
			return false
		} finally {
			busy.value = false
		}
	}

	return { list, sorted, byId, busy, load, save, remove }
})
