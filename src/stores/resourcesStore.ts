import { effectCountdown } from '../utils/effectCondition'
import { defineStore } from 'pinia'
import { computed, ref, watch } from 'vue'
import { api } from '../api-facade/api'
import type {
	CatalogEntry,
	CatalogOption,
	Effect,
	ItemUse,
	Login,
	PendingEffectEndChange,
	Perk,
	UserItem,
	UserResources,
	PointsStanding,
	PointType,
	ResourceKind,
} from '../api-facade/contracts'
import { StoreName } from '../enums/storeName'
import { useJournalStore } from './journalStore'
import { useManualStore } from './manualStore'
import { useParametersStore } from './parametersStore'
import { useSessionStore } from './sessionStore'
import { useToastStore } from './toastStore'

export const useResourcesStore = defineStore(StoreName.Resources, () => {
	/** both personal and shared types */
	const pointTypes = ref<PointType[]>([])
	const visiblePointTypes = computed(() =>
		pointTypes.value.filter(
			(t) =>
				t.visibility === 'all' ||
				(t.visibility === 'admins' && useSessionStore().isAdmin),
		),
	)
	// Only a change of access should refresh dependent screens on a periodic catalogue read.
	const visiblePointIds = computed<Set<number>>((previous) => {
		const ids = new Set(visiblePointTypes.value.map((t) => t.id))
		if (
			previous &&
			previous.size === ids.size &&
			[...ids].every((id) => previous.has(id))
		)
			return previous
		return ids
	})
	const personalTypes = computed(() =>
		visiblePointTypes.value.filter((t) => !t.isShared),
	)
	const sharedTypes = computed(() =>
		visiblePointTypes.value.filter((t) => t.isShared),
	)
	/** by the id of the shared point type */
	const sharedPoints = ref<Record<number, number>>({})
	const byUser = ref<Record<Login, UserResources>>({})
	const standings = ref<PointsStanding[]>([])
	const catalogs = ref<Partial<Record<ResourceKind, CatalogOption[]>>>({})
	const catalogEntries = ref<Partial<Record<ResourceKind, CatalogEntry[]>>>({})
	const endingEffect = ref(false)
	const pendingEndChanges = ref<Record<Login, PendingEffectEndChange[]>>({})
	const applyingEndChange = ref(false)

	/** acting on the resources of another member, own ones are always allowed */
	const canActFor = (login: Login) => {
		const parameters = useParametersStore()
		const session = useSessionStore()

		return (
			login === session.login ||
			session.isAdmin ||
			parameters.parameters.some(
				(p) => p.code === 'ActingForOthersAdminOnly' && p.value === 'false',
			)
		)
	}

	const canEndEffect = (login: Login) =>
		useParametersStore().isOn('EffectManualEndAllowed') && canActFor(login)

	const canDiscard = (login: Login) =>
		!useSessionStore().isReadOnly &&
		canActFor(login) &&
		useParametersStore().isOn('ItemDiscardAllowed')
	const discardItem = async (login: Login, item: UserItem) => {
		if (!canDiscard(login)) return
		try {
			await api.resources.discardItem(login, item.id)
			useJournalStore().bump()
			await refreshUser(login)
		} catch (e) {
			useToastStore().error(e)
		}
	}
	const canApplyEndChange = (login: Login) => canActFor(login)

	let latestTypesRead: symbol | undefined
	const loadPointTypes = async () => {
		const request = Symbol()
		latestTypesRead = request
		const session = useSessionStore()
		const party = session.season?.id
		const types = await api.resources.pointTypes()
		if (request === latestTypesRead && session.season?.id === party)
			pointTypes.value = types
	}

	const loadSharedPoints = async () => {
		sharedPoints.value = await api.resources.sharedPoints()
	}

	const sampledAt = ref<Record<Login, number>>({})
	const effectSecondsLeft = (login: Login, remaining: number) => {
		const now = useSessionStore().gameTime
		const elapsed = Math.max(0, now - (sampledAt.value[login] ?? now))
		return Math.max(0, Math.ceil(remaining - elapsed / 1000))
	}

	const effectTimeLeft = (
		login: Login,
		effect: Effect,
		minuteUnit?: 'м' | 'мин',
	) => {
		if (effect.remainingTime === null) return undefined
		return effectCountdown(
			effectSecondsLeft(login, effect.remainingTime),
			minuteUnit,
		)
	}

	// The page and the panel can request the same inventory on a journal update.
	const inventoryReads = new Map<
		Login,
		{
			party: number | undefined
			viewer: Login
			revision: number
			request: Promise<void>
		}
	>()
	const requestUser = (login: Login, refresh: boolean) => {
		const session = useSessionStore()
		const party = session.season?.id
		const viewer = session.login
		const revision = useJournalStore().revision
		const pending = inventoryReads.get(login)
		if (
			!refresh &&
			pending &&
			pending.party === party &&
			pending.viewer === viewer &&
			pending.revision === revision
		)
			return pending.request

		const request = api.resources
			.user(login)
			.then((resources) => {
				if (
					session.season?.id !== party ||
					session.login !== viewer ||
					inventoryReads.get(login)?.request !== request
				)
					return
				sampledAt.value[login] = session.gameTimeAt(Date.now())
				byUser.value[login] = resources
			})
			.finally(() => {
				if (inventoryReads.get(login)?.request === request)
					inventoryReads.delete(login)
			})
		inventoryReads.set(login, { party, viewer, revision, request })
		return request
	}

	const loadUser = (login: Login) => requestUser(login, false)
	// Writes can finish before the journal revision changes.
	const refreshUser = (login: Login) => requestUser(login, true)

	const itemSlotsLeft = (
		login: Login,
		held = byUser.value[login]?.items.length,
	) => {
		const maximum = useParametersStore().number('ItemMaximumHeld')
		return maximum === undefined || held === undefined
			? undefined
			: Math.max(0, maximum - held)
	}

	const loadMine = () => refreshUser(useSessionStore().login)

	let latestStandingsRead: symbol | undefined
	const loadStandings = async () => {
		const request = Symbol()
		latestStandingsRead = request
		const session = useSessionStore()
		const party = session.season?.id
		const login = session.login
		const result = await api.resources.standings()

		if (
			request === latestStandingsRead &&
			session.season?.id === party &&
			session.login === login
		)
			standings.value = result
	}

	const loadCatalog = async (kind: ResourceKind) => {
		const entries = await api.resources.catalog(kind)
		catalogs.value[kind] = entries
		return entries
	}

	const catalogReads = new Map<ResourceKind, symbol>()
	const invalidateCatalog = (kind: ResourceKind) => {
		catalogReads.delete(kind)
		delete catalogEntries.value[kind]
	}
	const loadCatalogEntries = async (kind: ResourceKind) => {
		const request = Symbol()
		catalogReads.set(kind, request)
		const session = useSessionStore()
		const party = session.season?.id
		try {
			const entries = await api.resources.catalogEntries(kind)
			if (session.season?.id === party && catalogReads.get(kind) === request)
				catalogEntries.value[kind] = entries
		} finally {
			if (catalogReads.get(kind) === request) catalogReads.delete(kind)
		}
	}

	// The bell and the effects tab can request the same list at the same time.
	const pendingReads = new Map<
		Login,
		{ revision: number; request: Promise<void> }
	>()
	const session = useSessionStore()
	watch(
		[() => session.login, () => session.season?.id, () => session.pageRevision],
		() => {
			pendingReads.clear()
			pendingEndChanges.value = {}
		},
		{ flush: 'sync' },
	)
	const loadPendingEndChanges = (login: Login) => {
		const revision = useJournalStore().revision
		const pending = pendingReads.get(login)
		if (pending?.revision === revision) return pending.request
		const request = api.resources
			.effectEndChanges(login)
			.then((changes) => {
				if (pendingReads.get(login)?.request === request)
					pendingEndChanges.value[login] = changes
			})
			.finally(() => {
				if (pendingReads.get(login)?.request === request)
					pendingReads.delete(login)
			})
		pendingReads.set(login, { revision, request })
		return request
	}

	const catalogEntryOf = (
		kind: 'points' | ResourceKind,
		id: number,
		configuration = false,
	): CatalogEntry | undefined => {
		if (kind === 'points') {
			const types = configuration ? pointTypes : visiblePointTypes
			const type = types.value.find((t) => t.id === id)

			return type && { ...type, deleted: false }
		}

		return catalogEntries.value[kind]?.find((e) => e.id === id)
	}

	// A newly granted resource can be newer than the cached catalogue.
	const ensureCatalogEntry = (kind: 'points' | ResourceKind, id: number) => {
		if (kind === 'points' || catalogReads.has(kind) || catalogEntryOf(kind, id))
			return
		loadCatalogEntries(kind).catch((e) => useToastStore().error(e))
	}

	const refreshUse = (holder: Login, use?: ItemUse) =>
		Promise.all(
			[
				...new Set([
					holder,
					useSessionStore().login,
					...(use?.targetLogins ?? []),
				]),
			].map(refreshUser),
		)

	const useItem = async (login: Login, item: UserItem, use?: ItemUse) => {
		if (useSessionStore().isReadOnly || !canActFor(login)) return

		const toast = useToastStore()

		try {
			if (
				item.isManualChange &&
				useManualStore().canAccess &&
				!(await useManualStore().confirmReplacement())
			)
				return

			await api.resources.useItem(login, item.id, use)
			await refreshUse(login, use)
			useJournalStore().bump()

			if (item.isManualChange) {
				await useManualStore().startUse({
					source: 'items',
					resource: { kind: 'item', id: item.itemId },
					name: item.name,
					description: item.description,
					entries: item.entries,
				})
			}
		} catch (e) {
			toast.error(e)
		}
	}

	const usePerk = async (login: Login, perk: Perk, use?: ItemUse) => {
		if (useSessionStore().isReadOnly || !canActFor(login)) return

		const toast = useToastStore()

		try {
			if (
				perk.ability?.isManualChange &&
				useManualStore().canAccess &&
				!(await useManualStore().confirmReplacement())
			)
				return

			await api.resources.usePerk(login, perk.id, use)
			await refreshUse(login, use)
			useJournalStore().bump()

			if (perk.ability?.isManualChange) {
				await useManualStore().startUse({
					source: 'perks',
					resource: { kind: 'perk', id: perk.id },
					name: perk.name,
					description: perk.description,
				})
			}
		} catch (e) {
			toast.error(e)
		}
	}

	const endEffect = async (login: Login, effect: Effect) => {
		if (
			useSessionStore().isReadOnly ||
			endingEffect.value ||
			!canEndEffect(login)
		)
			return

		endingEffect.value = true
		const inventory = byUser.value[login]
		try {
			await api.resources.endEffect(login, effect.id)
			// Only natural completion can grant an end change.
			if (inventory && byUser.value[login] === inventory)
				inventory.effects = inventory.effects.filter((e) => e.id !== effect.id)
			useJournalStore().bump()
		} catch (e) {
			useToastStore().error(e)
		} finally {
			endingEffect.value = false
		}
	}

	const applyEndChange = async (
		login: Login,
		change: PendingEffectEndChange,
		use?: ItemUse,
	) => {
		if (
			useSessionStore().isReadOnly ||
			applyingEndChange.value ||
			!canApplyEndChange(login)
		)
			return

		const manual = useManualStore()
		const toast = useToastStore()

		applyingEndChange.value = true
		const revision = session.pageRevision

		try {
			if (
				change.isManualChange &&
				manual.canAccess &&
				!(await manual.confirmReplacement())
			)
				return

			await api.resources.applyEffectEndChange(login, change.id, use)
			if (session.pageRevision !== revision) return
			// A background read started before the write cannot confirm it.
			pendingReads.delete(login)
			if (pendingEndChanges.value[login])
				pendingEndChanges.value[login] = pendingEndChanges.value[login].filter(
					(item) => item.id !== change.id,
				)
			await Promise.all([
				loadPendingEndChanges(login),
				refreshUser(login),
				loadSharedPoints(),
			])
			useJournalStore().bump()

			if (change.isManualChange && manual.canAccess) {
				await manual.startUse({
					source: 'effects',
					resource: { kind: 'effect', id: change.effectId },
					name: change.effectName,
					entries: change.entries,
					description: '',
				})
			}
		} catch (e) {
			toast.error(e)
		} finally {
			applyingEndChange.value = false
		}
	}

	return {
		pointTypes,
		visiblePointTypes,
		visiblePointIds,
		personalTypes,
		sharedTypes,
		sharedPoints,
		byUser,
		standings,
		catalogs,
		catalogEntries,
		loadPointTypes,
		loadSharedPoints,
		effectSecondsLeft,
		effectTimeLeft,
		loadUser,
		itemSlotsLeft,
		loadMine,
		loadStandings,
		loadCatalog,
		invalidateCatalog,
		loadCatalogEntries,
		catalogEntryOf,
		ensureCatalogEntry,
		canDiscard,
		discardItem,
		useItem,
		usePerk,
		canActFor,
		canEndEffect,
		endingEffect,
		endEffect,
		pendingEndChanges,
		loadPendingEndChanges,
		canApplyEndChange,
		applyingEndChange,
		applyEndChange,
	}
})
