import { defineStore } from 'pinia'
import { computed, ref } from 'vue'
import type { Me, Season } from '../api-facade/contracts'
import { StoreName } from '../enums/storeName'

export const useSessionStore = defineStore(StoreName.Session, () => {
	const me = ref<Me>()
	const season = ref<Season>()

	const login = computed(() => me.value?.login ?? '')
	const isAdmin = computed(() => me.value?.isAdmin ?? false)

	const isReadOnly = computed(
		() =>
			season.value?.access.canRead === true && !season.value.access.canWrite,
	)
	return { me, season, login, isAdmin, isReadOnly }
})
