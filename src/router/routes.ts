import type { RouteRecordRaw } from 'vue-router'
import AdminCatalogEffectsView from '../views/Admin/AdminCatalogEffectsView.vue'
import AdminCatalogItemsView from '../views/Admin/AdminCatalogItemsView.vue'
import AdminCatalogPerksView from '../views/Admin/AdminCatalogPerksView.vue'
import AdminCatalogPointsView from '../views/Admin/AdminCatalogPointsView.vue'
import AdminCatalogSharedView from '../views/Admin/AdminCatalogSharedView.vue'
import AdminConditionsView from '../views/Admin/AdminConditionsView.vue'
import AdminConditionalGrantsView from '../views/Admin/AdminConditionalGrantsView.vue'
import AdminExchangesView from '../views/Admin/AdminExchangesView.vue'
import AdminMembersView from '../views/Admin/AdminMembersView.vue'
import AdminParametersView from '../views/Admin/AdminParametersView.vue'
import AdminRewardsView from '../views/Admin/AdminRewardsView.vue'
import AdminWheelView from '../views/Admin/AdminWheelView.vue'
import AuthView from '../views/Auth/AuthView.vue'
import CatalogView from '../views/Catalog/CatalogView.vue'
import ExchangesView from '../views/Exchanges/ExchangesView.vue'
import FeedbackView from '../views/Feedback/FeedbackView.vue'
import GamesView from '../views/Games/GamesView.vue'
import HistoryView from '../views/History/HistoryView.vue'
import HomeView from '../views/Home/HomeView.vue'
import ManualView from '../views/Manual/ManualView.vue'
import PartiesView from '../views/Parties/PartiesView.vue'
import ResourcesView from '../views/Resources/ResourcesView.vue'
import RootView from '../views/Root/RootView.vue'
import UserProfileView from '../views/Users/UserProfileView.vue'
import UsersView from '../views/Users/UsersView.vue'
import WheelView from '../views/Wheel/WheelView.vue'
import { RouteName } from './routeNames'
import { interfacePages } from '../interface/application'
import type { InterfaceLocation } from '../interface/locations'

declare module 'vue-router' {
	interface RouteMeta {
		location?: InterfaceLocation
	}
}

const definitions: RouteRecordRaw[] = [
	{
		path: '/',
		component: RootView,
		name: RouteName.Root,

		children: [
			{
				path: '',
				component: HomeView,
				name: RouteName.Home,
			},

			{
				path: 'games',
				component: GamesView,
				name: RouteName.Games,
			},

			{
				path: 'wheel',
				component: WheelView,
				name: RouteName.Wheel,
			},

			{
				path: 'users',
				component: UsersView,
				name: RouteName.Users,
			},

			{
				path: 'users/:login',
				component: UserProfileView,
				name: RouteName.UserDetail,
			},

			{
				path: 'resources/:tab?',
				component: ResourcesView,
				name: RouteName.Resources,
			},

			{
				path: 'history',
				component: HistoryView,
				name: RouteName.History,
			},
			{
				path: 'exchanges',
				component: ExchangesView,
				name: RouteName.Exchanges,
			},

			{
				path: 'catalog',
				component: CatalogView,
				name: RouteName.Catalog,
			},

			{
				path: 'manual',
				component: ManualView,
				name: RouteName.Manual,
			},

			{
				path: 'admin',
				// the admin panel has a sidebar of its own, only admins of the party get in
				meta: { admin: true },
				children: [
					// the panel opens on its sidebar alone, no section is picked yet
					{
						path: '',
						component: { render: () => null },
						name: RouteName.Admin,
					},
					{
						path: 'catalog/points',
						component: AdminCatalogPointsView,
						name: RouteName.AdminCatalogPoints,
					},
					{
						path: 'catalog/shared',
						component: AdminCatalogSharedView,
						name: RouteName.AdminCatalogShared,
					},
					{
						path: 'catalog/items',
						component: AdminCatalogItemsView,
						name: RouteName.AdminCatalogItems,
					},
					{
						path: 'catalog/perks',
						component: AdminCatalogPerksView,
						name: RouteName.AdminCatalogPerks,
					},
					{
						path: 'catalog/effects',
						component: AdminCatalogEffectsView,
						name: RouteName.AdminCatalogEffects,
					},
					{
						path: 'exchanges',
						component: AdminExchangesView,
						name: RouteName.AdminExchanges,
					},
					{
						path: 'wheel',
						component: AdminWheelView,
						name: RouteName.AdminWheel,
					},
					{
						path: 'rewards',
						component: AdminRewardsView,
						name: RouteName.AdminRewards,
					},
					{
						path: 'conditions',
						component: AdminConditionsView,
						name: RouteName.AdminConditions,
					},
					{
						path: 'grants',
						component: AdminConditionalGrantsView,
						name: RouteName.AdminConditionalGrants,
					},
					{
						path: 'members',
						component: AdminMembersView,
						name: RouteName.AdminMembers,
					},
					{
						path: 'parameters',
						component: AdminParametersView,
						name: RouteName.AdminParameters,
					},
				],
			},
		],
	},

	{
		path: '/login',
		component: AuthView,
		name: RouteName.Login,
	},

	{
		path: '/parties',
		component: PartiesView,
		name: RouteName.Parties,
	},
	{
		path: '/feedback',
		component: FeedbackView,
		name: RouteName.Feedback,
	},

	{
		path: '/:pathMatch(.*)*',
		redirect: { name: RouteName.Home },
	},
]

const attachLocations = (records: RouteRecordRaw[]): RouteRecordRaw[] =>
	records.map((record) => {
		const name = record.name
		if (typeof name === 'string' && name in interfacePages)
			record.meta = {
				...record.meta,
				location: interfacePages[name as keyof typeof interfacePages],
			}
		if (record.children) record.children = attachLocations(record.children)
		return record
	})

export const routes = attachLocations(definitions)
