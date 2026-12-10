import { defineStore } from 'pinia'
import { ref } from 'vue'
import { api } from '../api-facade/api'
import type { SystemParameter } from '../api-facade/contracts'
import { StoreName } from '../enums/storeName'
import { useSessionStore } from './sessionStore'
import { useToastStore } from './toastStore'

export const useParametersStore = defineStore(StoreName.Parameters, () => {
	const parameters = ref<SystemParameter[]>([])

	let loadId = 0
	const clear = () => {
		loadId++
		parameters.value = []
	}
	const load = async () => {
		const id = ++loadId
		const session = useSessionStore()
		const partyId = session.season?.id
		if (partyId === undefined) return false
		const loaded = await api.parameters.list(partyId)
		if (id !== loadId || session.season?.id !== partyId) return false
		parameters.value = loaded
		return true
	}

	/** a `bool` setting is on; false until the settings are read */
	const isOn = (code: string) =>
		parameters.value.find((p) => p.code === code)?.value === 'true'

	const number = (code: string) => {
		const value = parameters.value.find(
			(p) => p.code === code && p.type === 'int',
		)?.value
		return value == null ? undefined : Number(value)
	}
	const run = async (
		parameter: SystemParameter,
		request: () => Promise<void>,
		toast: { title: string; tone?: 'success' | 'info' },
	) => {
		const toastStore = useToastStore()

		try {
			await request()
			toastStore.show(toast.title, parameter.name, toast.tone)
			if (
				[
					'PlayerReadBeforeStartAllowed',
					'PlayerWriteBeforeStartAllowed',
					'PartyPauseAtEnd',
				].includes(parameter.code)
			)
				useSessionStore().invalidateAccess()
			await load()
			return true
		} catch (e) {
			toastStore.error(e)
			return false
		}
	}

	const save = (parameter: SystemParameter, value: string | null) =>
		run(parameter, () => api.parameters.save(parameter.code, value), {
			title: 'Сохранено',
		})

	const reset = (parameter: SystemParameter) =>
		run(parameter, () => api.parameters.reset(parameter.code), {
			title: 'Вернули значение по умолчанию',
			tone: 'info',
		})

	return { parameters, load, clear, number, isOn, save, reset }
})
