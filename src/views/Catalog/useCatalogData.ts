import { computed, onBeforeUnmount, ref, watch, type Ref } from 'vue'
import { useConditionsStore } from '../../stores/conditionsStore'
import { api } from '../../api-facade/api'
import type {
	CatalogEntry,
	ResourceKind,
	WheelCatalogGroup,
} from '../../api-facade/contracts'
import { useResourcesStore } from '../../stores/resourcesStore'
import { useSessionStore } from '../../stores/sessionStore'
import { useToastStore } from '../../stores/toastStore'
import { indexCatalog, type WheelKind } from './catalog'
import type { CatalogView } from '../../components/catalogTable'

type Source = ResourceKind | WheelKind
type Status = 'loading' | 'ready' | 'error'
const sources: Source[] = ['items', 'perks', 'effects', 'changes']

export function useCatalogData(
	tab: Ref<CatalogView | WheelKind>,
	managed?: Ref<CatalogEntry[]>,
) {
	const resources = useResourcesStore()
	const session = useSessionStore()
	const toast = useToastStore()
	const status = ref<Partial<Record<Source, Status>>>({})
	const wheel = ref<Partial<Record<WheelKind, WheelCatalogGroup[]>>>({})

	async function load(source: Source) {
		const current = status.value
		if (current[source] === 'loading') return
		current[source] = 'loading'
		try {
			if (source === 'changes' || source === 'games') {
				const [groups] = await Promise.all([
					api.wheel.catalog(source),
					source === 'changes' ? useConditionsStore().load() : undefined,
				])
				if (current !== status.value) return
				wheel.value[source] = groups
			} else await resources.loadCatalogEntries(source)
			current[source] = 'ready'
		} catch (error) {
			if (current !== status.value) return
			current[source] = 'error'
			toast.error(error)
		}
	}
	// Links use all change sources. Games have no changes and load on first selection.
	watch(
		() => session.season?.id,
		() => {
			status.value = {}
			wheel.value = {}
			// The admin endpoint already supplies the current section, including deleted entries.
			for (const source of sources)
				if (!managed || source !== tab.value) void load(source)
			if (tab.value === 'games') void load('games')
		},
		{ immediate: true },
	)
	onBeforeUnmount(() => {
		status.value = {}
	})
	watch(tab, (value) => {
		if (value === 'games' && !status.value.games) void load('games')
	})
	const catalog = computed(() => ({
		points: resources.personalTypes.map((p) => ({ ...p, deleted: false })),
		shared: resources.sharedTypes.map((p) => ({ ...p, deleted: false })),
		items:
			status.value.items === 'ready'
				? (resources.catalogEntries.items ?? [])
				: [],
		perks:
			status.value.perks === 'ready'
				? (resources.catalogEntries.perks ?? [])
				: [],
		effects:
			status.value.effects === 'ready'
				? (resources.catalogEntries.effects ?? [])
				: [],
	}))
	const index = computed(() =>
		indexCatalog(
			managed
				? {
						...catalog.value,
						[tab.value]: managed.value.filter((entry) => !entry.deleted),
					}
				: catalog.value,
			wheel.value.changes ?? [],
		),
	)
	const state = computed(() => {
		const key = tab.value
		if (managed || key === 'points' || key === 'shared') return
		const active = status.value[key]
		return active === 'ready' ? undefined : (active ?? 'loading')
	})
	const linksLoading = computed(() =>
		sources.some((source) => status.value[source] === 'loading'),
	)
	const incomplete = computed(
		() =>
			tab.value !== 'games' &&
			sources.some((source) => status.value[source] === 'error'),
	)
	function retry() {
		if (tab.value === 'games') void load('games')
		else
			for (const source of sources)
				if (status.value[source] === 'error') void load(source)
	}
	return {
		catalog,
		index,
		state,
		linksLoading,
		incomplete,
		retry,
		wheelGroups: wheel,
	}
}
