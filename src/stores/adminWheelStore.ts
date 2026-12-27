import { defineStore } from 'pinia'
import { ref } from 'vue'
import { useConditionsStore } from './conditionsStore'
import { api } from '../api-facade/api'
import type {
	WheelCatalogEntry,
	WheelCatalogGroup,
	SpinCostRow,
} from '../api-facade/contracts'
import { StoreName } from '../enums/storeName'
import { useToastStore } from './toastStore'

export const useAdminWheelStore = defineStore(StoreName.AdminWheel, () => {
	const kind = ref<WheelCatalogGroup['kind']>('changes')
	const groups = ref<WheelCatalogGroup[]>([])
	const state = ref<'error' | 'loading'>()
	const busy = ref(false)
	const wheel = api.admin.wheel
	let requestId = 0
	async function load(next = kind.value, refresh = false) {
		const id = ++requestId
		kind.value = next
		if (!refresh) {
			state.value = 'loading'
			groups.value = []
		}
		try {
			const [loaded] = await Promise.all([
				wheel.groups(next),
				next === 'changes' ? useConditionsStore().load() : undefined,
			])
			if (requestId !== id) return
			groups.value = loaded
			state.value = undefined
		} catch (e) {
			if (requestId !== id) return
			state.value = 'error'
			useToastStore().error(e)
		}
	}
	async function run(request: () => Promise<void>, refreshOnError = false) {
		if (busy.value || state.value) return false
		busy.value = true
		const id = requestId
		let changed = false
		try {
			await request()
			changed = true
			return true
		} catch (e) {
			useToastStore().error(e)
			return false
		} finally {
			if (requestId === id && (changed || refreshOnError))
				await load(kind.value, true)
			busy.value = false
		}
	}
	async function saveGroup(
		target: WheelCatalogGroup | undefined,
		name: string,
		noRepeat: boolean,
		cost: SpinCostRow[],
	) {
		// Keep the new id if a later request fails, so a retry edits the same group.
		let group = target
		const ok = await run(async () => {
			group ??= await wheel.createGroup(kind.value, name)
			if (group.name !== name) await wheel.renameGroup(group.id, name)
			if (group.noRepeat !== noRepeat)
				await wheel.setNoRepeat(group.id, noRepeat)
			if (
				group.kind === 'changes' &&
				(group.cost.length !== cost.length ||
					group.cost.some(
						(r, i) =>
							r.kind !== cost[i].kind ||
							r.id !== cost[i].targetId ||
							r.amount !== cost[i].amount,
					))
			) {
				await wheel.saveSpinCost(group.id, cost)
			}
		}, true)
		return { ok, group: groups.value.find((g) => g.id === group?.id) ?? group }
	}
	const removeGroup = (group: WheelCatalogGroup) =>
		run(() => wheel.removeGroup(group.id))
	const saveEntry = (
		group: WheelCatalogGroup,
		entry: WheelCatalogEntry | undefined,
		input: Parameters<typeof wheel.saveEntry>[2],
	) => run(() => wheel.saveEntry(group.id, entry?.id, input))
	const removeEntry = (group: WheelCatalogGroup, entry: WheelCatalogEntry) =>
		run(() => wheel.removeEntry(group.id, entry.id))
	return {
		kind,
		groups,
		state,
		busy,
		load,
		saveGroup,
		removeGroup,
		saveEntry,
		removeEntry,
	}
})
