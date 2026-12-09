import { defineStore } from 'pinia'
import { ref } from 'vue'
import { api } from '../api-facade/api'
import type { SystemParameter } from '../api-facade/contracts'
import { StoreName } from '../enums/storeName'
import { useSessionStore } from './sessionStore'
import { useToastStore } from './toastStore'

export const useParametersStore = defineStore(StoreName.Parameters, () => {
	const parameters = ref<SystemParameter[]>([])

	const load = async () => {
		parameters.value = await api.parameters.list()
	}

	/** a `bool` setting is on; false until the settings are read */
	const isOn = (code: string) =>
		parameters.value.find((p) => p.code === code)?.value === 'true'

	const run = async (
		parameter: SystemParameter,
		request: () => Promise<void>,
		toast: { title: string; tone?: 'success' | 'info' },
	) => {
		const toastStore = useToastStore()

		try {
			await request()
			useSessionStore().invalidateAccess()
			toastStore.show(toast.title, parameter.name, toast.tone)
			await load()
			return true
		} catch (e) {
			toastStore.error(e)
			return false
		}
	}

	const save = (parameter: SystemParameter, value: string) =>
		run(parameter, () => api.parameters.save(parameter.code, value), {
			title: 'Сохранено',
		})

	const reset = (parameter: SystemParameter) =>
		run(parameter, () => api.parameters.reset(parameter.code), {
			title: 'Вернули значение по умолчанию',
			tone: 'info',
		})

	return { parameters, load, isOn, save, reset }
})
