import { defineStore } from 'pinia'
import { useParametersStore } from './parametersStore'
import { computed, ref } from 'vue'
import { api } from '../api-facade/api'
import type {
	Party,
	PartyCreateInput,
	PartyInput,
} from '../api-facade/contracts'
import { StoreName } from '../enums/storeName'
import { useCompletedStore } from './completedStore'
import { useCurrentGameStore } from './currentGameStore'
import { useJournalStore } from './journalStore'
import { useManualStore } from './manualStore'
import { useMembersStore } from './membersStore'
import { useResourcesStore } from './resourcesStore'
import { useSessionStore } from './sessionStore'
import { useTimerStore } from './timerStore'
import { useTimerSoundStore } from './timerSoundStore'
import { useToastStore } from './toastStore'
import { useWheelStore } from './wheelStore'
import { useWishlistStore } from './wishlistStore'

export const usePartiesStore = defineStore(StoreName.Parties, () => {
	const list = ref<Party[]>([])
	const busy = ref(false)

	const clearProgress = () => {
		useManualStore().draft = null
		useCurrentGameStore().current = undefined
		useTimerStore().clear()
		useTimerSoundStore().stop()
		const resources = useResourcesStore()
		resources.byUser = {}
		resources.sharedPoints = {}
		resources.standings = []
		resources.summaries = {}
		resources.pendingEndChanges = {}
		useCompletedStore().lists = {}
		useWishlistStore().lists = {}
		useWishlistStore().removed = {}
		const wheel = useWheelStore()
		wheel.result = null
		wheel.landing = null
		wheel.pendingChoices = null
		wheel.pendingUse = undefined
	}

	const canLeave = computed(
		() =>
			!!useSessionStore().season &&
			!useSessionStore().isReadOnly &&
			(useSessionStore().isAdmin ||
				useParametersStore().isOn('MemberLeaveAllowed')),
	)
	const leave = async () => {
		const season = useSessionStore().season
		if (!season || !canLeave.value || busy.value) return false
		busy.value = true
		try {
			await api.parties.leave(season.id)
			clearProgress()
			list.value = list.value.filter((p) => p.id !== season.id)
			return true
		} catch (e) {
			useToastStore().error(e)
			return false
		} finally {
			busy.value = false
		}
	}
	const remove = async (party: Party) => {
		if (busy.value || party.role !== 'admin') return false
		busy.value = true
		try {
			await api.parties.remove(party.id)
			list.value = list.value.filter((p) => p.id !== party.id)
			if (party.current) clearProgress()
			return true
		} finally {
			busy.value = false
		}
	}

	const reset = async (party: Party) => {
		if (busy.value || party.role !== 'admin') return false
		busy.value = true
		try {
			await api.parties.reset(party.id)
			if (!party.current) return true
			clearProgress()
			useJournalStore().bump()
			// The party screen can open before the session has ever been loaded.
			if (useSessionStore().season?.id !== party.id) return true
			await Promise.all([
				useMembersStore().load(),
				useResourcesStore().loadMine(),
				useResourcesStore().loadSharedPoints(),
				useCurrentGameStore().load(),
			]).catch((e) => useToastStore().error(e))
			return true
		} finally {
			busy.value = false
		}
	}

	const load = async () => {
		list.value = await api.parties.list()
	}

	const access = async (id: number) => (await api.session.getSeason(id)).access

	const select = (party: Party) => api.parties.select(party.id)

	const isSelected = () => api.parties.isSelected()

	const create = async (input: PartyCreateInput) => {
		await api.parties.create(input)
		await load()
	}

	const update = async (id: number, input: PartyInput) => {
		await api.parties.update(id, input)
		await load()
	}

	return {
		canLeave,
		leave,
		list,
		busy,
		load,
		access,
		select,
		isSelected,
		create,
		update,
		remove,
		reset,
	}
})
