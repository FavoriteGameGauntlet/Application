import {
	inject,
	provide,
	ref,
	watch,
	toRef,
	type InjectionKey,
	type Ref,
} from 'vue'
import type { ScrollPosition } from './useScrollPosition'
import { useRoute, type RouteLocationRaw } from 'vue-router'
import { useSessionStore } from '../stores/sessionStore'
import { RouteName } from '../router/routeNames'

type Fields = Map<string, Ref<unknown>>
const pageKey: InjectionKey<(name?: string) => Fields> = Symbol('page')
const tabKey: InjectionKey<() => string> = Symbol('tab')

/** Owned by the party workspace. Views store preferences and IDs. An open editor also owns its unsaved draft. */
export function providePageState() {
	const route = useRoute()
	const session = useSessionStore()
	const pages = new Map<string, Fields>()
	const positions = new Map<string, ScrollPosition>()
	function viewport(key: string) {
		if (!positions.has(key)) positions.set(key, { top: 0, left: 0 })
		return positions.get(key)!
	}
	const player = ref<RouteLocationRaw>({ name: RouteName.Home })
	const admin = ref<RouteLocationRaw>({ name: RouteName.Admin })
	const revision = toRef(session, 'pageRevision')
	provide(pageKey, (name = String(route.name)) => {
		let fields = pages.get(name)
		if (!fields) {
			fields = new Map()
			pages.set(name, fields)
		}
		return fields
	})
	watch(
		revision,
		() => {
			pages.clear()
			positions.clear()
			player.value = { name: RouteName.Home }
			admin.value = { name: RouteName.Admin }
		},
		{ flush: 'sync' },
	)
	watch(
		[() => route.fullPath, () => session.season?.access.canRead],
		() => {
			const name = route.name
			if (name === RouteName.Login) {
				session.clearPageState()
				return
			}
			if (
				!name ||
				!session.season?.access.canRead ||
				name === RouteName.Parties ||
				name === RouteName.Feedback
			)
				return
			if (route.meta.admin) {
				if (session.isAdmin)
					admin.value =
						name === RouteName.AdminWheel ? route.fullPath : { name }
			} else {
				player.value = name === RouteName.UserDetail ? route.fullPath : { name }
			}
		},
		{ immediate: true },
	)
	const navigation = { player, admin, revision, viewport }
	provide(navigationKey, navigation)
	return navigation
}

// A panel in the workspace can outlive the route that opened it.
export function providePanelState<T>(key: string, initial: T) {
	const fields = inject(pageKey, null)?.(key) ?? new Map<string, Ref<unknown>>()
	provide(pageKey, () => fields)
	return field(fields, 'panel', initial).value
}

/** Descendants capture the active tab when they mount. */
export function providePageTab(tab: () => string) {
	provide(tabKey, tab)
}

export function usePageState<T>(key: string, initial: T): Ref<T>
export function usePageState<T>(key: string): Ref<T | undefined>
export function usePageState<T>(key: string, initial?: T) {
	const fields = inject(pageKey, null)?.()
	const tab = inject(tabKey, null)?.()
	const id = tab ? `${tab}:${key}` : key
	return field(fields, id, initial)
}

function field<T>(fields: Fields | undefined, id: string, initial: T): Ref<T> {
	const existing = fields?.get(id)
	if (existing) return existing as Ref<T>
	const value = ref(initial) as Ref<T>
	fields?.set(id, value)
	return value
}

const navigationKey: InjectionKey<ReturnType<typeof providePageState>> =
	Symbol('navigation')
export const usePageNavigation = () => inject(navigationKey)!
