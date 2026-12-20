import { RouteName } from '../../router/routeNames'
import {
	interfacePages as pages,
	catalogPageNames,
	resourceInterface,
} from '../../interface/application'
import { locationTitle } from '../../interface/locations'
import type {
	RouteLocationNormalizedLoaded,
	RouteLocationRaw,
} from 'vue-router'
import { motifs } from './components/headers'

const wheel = ['changes', 'changeGroups', 'games', 'gameGroups'] as const
export type WheelTab = (typeof wheel)[number]
export function wheelTab(value: unknown): WheelTab {
	return wheel.find((k) => k === value) ?? 'changes'
}
type Page = keyof typeof pages
function section(name: Page, icon: string, tab?: WheelTab) {
	const location = tab ? pages['admin-wheel'].children[tab] : pages[name]
	const to: RouteLocationRaw = tab ? { name, query: { tab } } : { name }
	return { id: tab ?? name, icon, label: locationTitle(location), to }
}
const resources = (
	['points', 'shared', 'items', 'perks', 'effects'] as const
).map((key) => section(catalogPageNames[key], resourceInterface[key].icon))
const wheelSections = wheel.map((key, i) =>
	section(
		RouteName.AdminWheel,
		['refresh-cw', 'book-open', 'gamepad-2', 'map'][i],
		key,
	),
)
function tile(name: Page, icon: string, motif: keyof typeof motifs) {
	const page = section(name, icon)
	return {
		title: page.label,
		motif: motifs[motif],
		target: page,
		links: [page],
	}
}
export const tiles = [
	{
		title: locationTitle(pages.resources),
		motif: motifs.resources,
		target: resources[2],
		links: resources,
	},
	{
		title: locationTitle(pages['admin-wheel']),
		motif: motifs.wheel,
		target: wheelSections[0],
		links: wheelSections,
	},
	tile(RouteName.AdminExchanges, 'arrow-left-right', 'exchanges'),
	tile(RouteName.AdminRewards, 'star', 'rewards'),
	tile(RouteName.AdminConditions, 'flag', 'conditions'),
	tile(RouteName.AdminConditionalGrants, 'gift', 'grants'),
	tile(RouteName.AdminMembers, 'users', 'members'),
	tile(RouteName.AdminParameters, 'settings', 'params'),
]
export const sections = tiles.flatMap((t) => t.links)
export function sectionOf(route: RouteLocationNormalizedLoaded) {
	const id =
		route.name === RouteName.AdminWheel ? wheelTab(route.query.tab) : route.name
	return sections.find((s) => s.id === id)
}
