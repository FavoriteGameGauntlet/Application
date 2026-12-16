import type { RouteRecordRaw } from 'vue-router'
import AuthView from '../views/Auth/AuthView.vue'
import HomeView from '../views/Home/HomeView.vue'
import PartiesView from '../views/Parties/PartiesView.vue'
import RootView from '../views/Root/RootView.vue'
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
				component: () => import('../views/Games/GamesView.vue'),
				name: RouteName.Games,
			},

			{
				path: 'wheel',
				component: () => import('../views/Wheel/WheelView.vue'),
				name: RouteName.Wheel,
			},

			{
				path: 'users',
				component: () => import('../views/Users/UsersView.vue'),
				name: RouteName.Users,
			},

			{
				path: 'users/:login',
				component: () => import('../views/Users/UserProfileView.vue'),
				name: RouteName.UserDetail,
			},

			{
				path: 'resources/:tab?',
				component: () => import('../views/Resources/ResourcesView.vue'),
				name: RouteName.Resources,
			},

			{
				path: 'history',
				component: () => import('../views/History/HistoryView.vue'),
				name: RouteName.History,
			},
			{
				path: 'exchanges',
				component: () => import('../views/Exchanges/ExchangesView.vue'),
				name: RouteName.Exchanges,
			},

			{
				path: 'catalog',
				component: () => import('../views/Catalog/CatalogView.vue'),
				name: RouteName.Catalog,
			},

			{
				path: 'manual',
				component: () => import('../views/Manual/ManualView.vue'),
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
						component: () =>
							import('../views/Admin/AdminCatalogPointsView.vue'),
						name: RouteName.AdminCatalogPoints,
					},
					{
						path: 'catalog/shared',
						component: () =>
							import('../views/Admin/AdminCatalogSharedView.vue'),
						name: RouteName.AdminCatalogShared,
					},
					{
						path: 'catalog/items',
						component: () => import('../views/Admin/AdminCatalogItemsView.vue'),
						name: RouteName.AdminCatalogItems,
					},
					{
						path: 'catalog/perks',
						component: () => import('../views/Admin/AdminCatalogPerksView.vue'),
						name: RouteName.AdminCatalogPerks,
					},
					{
						path: 'catalog/effects',
						component: () =>
							import('../views/Admin/AdminCatalogEffectsView.vue'),
						name: RouteName.AdminCatalogEffects,
					},
					{
						path: 'exchanges',
						component: () => import('../views/Admin/AdminExchangesView.vue'),
						name: RouteName.AdminExchanges,
					},
					{
						path: 'wheel',
						component: () => import('../views/Admin/AdminWheelView.vue'),
						name: RouteName.AdminWheel,
					},
					{
						path: 'rewards',
						component: () => import('../views/Admin/AdminRewardsView.vue'),
						name: RouteName.AdminRewards,
					},
					{
						path: 'conditions',
						component: () => import('../views/Admin/AdminConditionsView.vue'),
						name: RouteName.AdminConditions,
					},
					{
						path: 'grants',
						component: () =>
							import('../views/Admin/AdminConditionalGrantsView.vue'),
						name: RouteName.AdminConditionalGrants,
					},
					{
						path: 'members',
						component: () => import('../views/Admin/AdminMembersView.vue'),
						name: RouteName.AdminMembers,
					},
					{
						path: 'parameters',
						component: () => import('../views/Admin/AdminParametersView.vue'),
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
		component: () => import('../views/Feedback/FeedbackView.vue'),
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
