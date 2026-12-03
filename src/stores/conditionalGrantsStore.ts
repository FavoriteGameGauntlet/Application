import { defineStore } from 'pinia'
import { ref } from 'vue'
import { api } from '../api-facade/api'
import type {
	ConditionalGrant,
	ConditionalGrantInput,
} from '../api-facade/contracts'
import { StoreName } from '../enums/storeName'
import { useJournalStore } from './journalStore'
import { useResourcesStore } from './resourcesStore'
import { useToastStore } from './toastStore'

export const useConditionalGrantsStore = defineStore(
	StoreName.ConditionalGrants,
	() => {
		const list = ref<ConditionalGrant[]>([])
		const busy = ref(false)

		const grantForPerk = (perkId: number) =>
			list.value.find((grant) => grant.perkId === perkId)

		const load = async () => {
			list.value = await api.conditionalGrants.list()
		}

		/** Saving a condition also reconciles grants on the server. */
		const refresh = async () => {
			useJournalStore().bump()
			const resources = useResourcesStore()
			await Promise.all([
				load(),
				resources.loadMine(),
				resources.loadSharedPoints(),
			]).catch((e) => useToastStore().error(e))
		}

		const save = async (
			id: number | undefined,
			input: ConditionalGrantInput,
		) => {
			if (busy.value) return false
			busy.value = true
			const toast = useToastStore()

			try {
				const entry =
					id === undefined
						? await api.conditionalGrants.create(input)
						: await api.conditionalGrants.update(id, input)
				list.value = [...list.value.filter((g) => g.id !== entry.id), entry]
				toast.show('Выдача сохранена')
				await refresh()
				return true
			} catch (e) {
				toast.error(e)
				return false
			} finally {
				busy.value = false
			}
		}

		const remove = async (entry: ConditionalGrant) => {
			if (busy.value) return false
			busy.value = true
			const toast = useToastStore()

			try {
				await api.conditionalGrants.remove(entry.id)
				list.value = list.value.filter((g) => g.id !== entry.id)
				toast.show('Выдача удалена', '', 'info')
				await refresh()
				return true
			} catch (e) {
				toast.error(e)
				return false
			} finally {
				busy.value = false
			}
		}

		return { list, busy, grantForPerk, load, refresh, save, remove }
	},
)
