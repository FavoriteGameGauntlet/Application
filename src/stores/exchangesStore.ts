import { defineStore } from 'pinia'
import { ref } from 'vue'
import { api } from '../api-facade/api'
import type { ExchangeOffer, ExchangeUse } from '../api-facade/contracts'
import { StoreName } from '../enums/storeName'
import { formatResource } from '../utils/formatResource'
import { useJournalStore } from './journalStore'
import { useResourcesStore } from './resourcesStore'
import { useSessionStore } from './sessionStore'
import { useToastStore } from './toastStore'

export const useExchangesStore = defineStore(StoreName.Exchanges, () => {
	const list = ref<ExchangeOffer[]>([])
	const loading = ref(false)
	const failed = ref(false)

	let latestRead: symbol | undefined
	const load = async () => {
		const request = Symbol()
		latestRead = request
		const resources = useResourcesStore()
		loading.value = true
		failed.value = false
		try {
			const [offers] = await Promise.all([
				api.exchanges.list(),
				resources.loadMine(),
			])
			if (latestRead !== request) return
			const shared = new Set(resources.sharedTypes.map((type) => type.id))
			if (
				offers.some((offer) =>
					[...offer.sourceEntries, ...offer.targetEntries].some(
						(entry) => entry.kind === 'points' && shared.has(entry.id),
					),
				)
			)
				await resources.loadSharedPoints()
			if (latestRead === request) list.value = offers
		} catch (e) {
			if (latestRead !== request) return
			failed.value = true
			useToastStore().error(e)
		} finally {
			if (latestRead === request) loading.value = false
		}
	}

	const execute = async (exchange: ExchangeOffer, use?: ExchangeUse) => {
		if (useSessionStore().isReadOnly) return

		const toast = useToastStore()
		const resources = useResourcesStore()

		// a side that doesn't apply all its entries gives only the picked ones
		const received = use?.targetEntryIds
			? exchange.targetEntries.filter(
					(r) =>
						r.entryId !== undefined && use.targetEntryIds?.includes(r.entryId),
				)
			: exchange.targetEntries

		try {
			await api.exchanges.execute(exchange.id, use)

			toast.show(
				'Обмен проведён',
				received.map((r) => formatResource(r, resources.pointTypes)).join(', '),
			)

			useJournalStore().bump()
		} catch (e) {
			toast.error(e)
		}
	}

	return { list, loading, failed, load, execute }
})
