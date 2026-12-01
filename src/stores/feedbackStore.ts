import { defineStore } from 'pinia'
import { ref, watch } from 'vue'
import { api } from '../api-facade/api'
import type { Feedback, FeedbackInput } from '../api-facade/contracts'
import { StoreName } from '../enums/storeName'
import { applicationInfo } from '../services/applicationInfo'
import { useAuthStore } from './authStore'
import { useToastStore } from './toastStore'

export const useFeedbackStore = defineStore(StoreName.Feedback, () => {
	const auth = useAuthStore()
	const list = ref<Feedback[]>([])
	const busy = ref(false)

	watch(
		() => auth.login,
		() => {
			list.value = []
		},
		{ flush: 'sync' },
	)

	const load = async () => {
		const login = auth.login
		list.value = []
		const entries = await api.feedback.list()
		if (auth.login === login) list.value = entries
	}

	const send = async (input: FeedbackInput) => {
		if (busy.value) return false
		busy.value = true
		const login = auth.login
		const toast = useToastStore()

		try {
			const entry = await api.feedback.create({
				...input,
				context: { ...applicationInfo },
			})
			if (auth.login !== login) return false
			list.value = [entry, ...list.value]
			toast.show('Обращение отправлено')
			return true
		} catch (e) {
			if (auth.login === login) toast.error(e)
			return false
		} finally {
			busy.value = false
		}
	}

	return { list, busy, load, send }
})
