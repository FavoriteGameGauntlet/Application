import { defineStore } from 'pinia'
import { computed, shallowRef } from 'vue'
import { api } from '../api-facade/api'
import type { Season, SystemParameter } from '../api-facade/contracts'
import { StoreName } from '../enums/storeName'
import { useSessionStore } from './sessionStore'
import { useToastStore } from './toastStore'

export const useParametersStore = defineStore(StoreName.Parameters, () => {
	const session = useSessionStore()
	const catalog = shallowRef<{
		actor: string
		party: Season
		values: SystemParameter[]
		verified: boolean
	}>()
	const currentCatalog = computed(() => {
		const read = catalog.value
		return read &&
			read.actor === session.login &&
			read.party.id === session.season?.id
			? read
			: undefined
	})
	const parameters = computed(() => currentCatalog.value?.values ?? [])
	const confirmedParty = computed(() =>
		currentCatalog.value?.verified ? currentCatalog.value.party : undefined,
	)
	let loadId = 0
	const clear = () => {
		loadId++
		catalog.value = undefined
	}
	const load = async (freshParty?: Season) => {
		const id = ++loadId
		const actor = session.login
		const partyId = session.season?.id
		if (
			!actor ||
			partyId === undefined ||
			(freshParty && freshParty.id !== partyId)
		)
			return false
		try {
			const [party, values] = await Promise.all([
				freshParty ?? api.session.getSeason(partyId),
				api.parameters.list(partyId),
			])
			if (
				id !== loadId ||
				session.login !== actor ||
				session.season?.id !== partyId ||
				party.id !== partyId
			)
				return false
			catalog.value = { actor, party, values, verified: true }
			return true
		} catch (error) {
			if (id === loadId && currentCatalog.value)
				catalog.value = { ...currentCatalog.value, verified: false }
			throw error
		}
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

	return { parameters, confirmedParty, load, clear, number, isOn, save, reset }
})
