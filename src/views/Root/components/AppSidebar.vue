<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import AppLogo from '../../../components/AppLogo.vue'
import UiIcon from '../../../components/ui/UiIcon.vue'
import { RouteName } from '../../../router/routeNames'
import { useManualStore } from '../../../stores/manualStore'
import { useSessionStore } from '../../../stores/sessionStore'
import { useSidebarStore } from '../../../stores/sidebarStore'
import {
	interfacePages as pages,
	resourceInterface,
} from '../../../interface/application'
import { locationTitle } from '../../../interface/locations'

type NavItem = {
	icon: string
	name: keyof typeof pages
	alsoActiveOn?: RouteName[]
}

const { compact } = defineProps<{ compact: boolean }>()

const route = useRoute()
const manualStore = useManualStore()
const sessionStore = useSessionStore()
const sidebarStore = useSidebarStore()

// A narrow workspace must not change the saved navigation preference.
const expanded = ref(false)
const collapsed = computed(() =>
	compact ? !expanded.value : sidebarStore.isCollapsed,
)
watch(
	() => compact,
	() => {
		expanded.value = false
	},
)

function toggle() {
	if (compact) expanded.value = !expanded.value
	else sidebarStore.toggle()
}

/** without the label next to it, the icon needs one on hover */
const hint = (label: string) => (collapsed.value ? label : undefined)
const labelOf = (item: NavItem) => locationTitle(pages[item.name])

const items: NavItem[] = [
	{ icon: 'house', name: RouteName.Home },
	{ icon: 'gamepad-2', name: RouteName.Games },
	{ icon: 'refresh-cw', name: RouteName.Wheel },
	{
		icon: 'users',
		name: RouteName.Users,
		alsoActiveOn: [RouteName.UserDetail],
	},
	{ icon: 'coins', name: RouteName.Resources },
	{ icon: 'clock', name: RouteName.History },
	{ icon: 'arrow-left-right', name: RouteName.Exchanges },
	{ icon: 'book-open', name: RouteName.Catalog },
]

const adminCatalogs: NavItem[] = [
	{ icon: resourceInterface.points.icon, name: RouteName.AdminCatalogPoints },
	{ icon: resourceInterface.shared.icon, name: RouteName.AdminCatalogShared },
	{ icon: resourceInterface.items.icon, name: RouteName.AdminCatalogItems },
	{ icon: resourceInterface.perks.icon, name: RouteName.AdminCatalogPerks },
	{ icon: resourceInterface.effects.icon, name: RouteName.AdminCatalogEffects },
	{ icon: 'arrow-left-right', name: RouteName.AdminExchanges },
	{ icon: 'refresh-cw', name: RouteName.AdminWheel },
	{ icon: 'gift', name: RouteName.AdminRewards },
	{
		icon: 'sliders-horizontal',
		name: RouteName.AdminConditions,
	},
	{ icon: 'gift', name: RouteName.AdminConditionalGrants },
]

const adminSystem: NavItem[] = [
	{ icon: 'users', name: RouteName.AdminMembers },
	{
		icon: 'sliders-horizontal',
		name: RouteName.AdminParameters,
	},
]

const isManual = computed(() => route.name === RouteName.Manual)

const isAdminArea = computed(() => route.matched.some((r) => r.meta.admin))

const isActive = (item: NavItem) =>
	route.name === item.name ||
	!!item.alsoActiveOn?.includes(route.name as RouteName)
</script>

<template>
	<nav class="sidebar" :class="{ 'sidebar--collapsed': collapsed }">
		<AppLogo class="sidebar__logo" :height="32" :symbol="collapsed" />

		<template v-if="isAdminArea">
			<RouterLink
				class="back"
				:to="{ name: RouteName.Home }"
				:title="hint('К пати')"
			>
				<UiIcon name="arrow-left" :size="16" />
				<span class="label">К пати</span>
			</RouterLink>

			<RouterLink
				v-for="item in adminCatalogs"
				:key="item.name"
				class="nav-item"
				:class="{ 'nav-item--active': isActive(item) }"
				:to="{ name: item.name }"
				:title="hint(labelOf(item))"
			>
				<UiIcon :name="item.icon" :size="18" />
				<span class="label">{{ labelOf(item) }}</span>
			</RouterLink>

			<span class="divider"></span>

			<RouterLink
				v-for="item in adminSystem"
				:key="item.name"
				class="nav-item"
				:class="{ 'nav-item--active': isActive(item) }"
				:to="{ name: item.name }"
				:title="hint(labelOf(item))"
			>
				<UiIcon :name="item.icon" :size="18" />
				<span class="label">{{ labelOf(item) }}</span>
			</RouterLink>
		</template>

		<template v-else>
			<RouterLink
				v-for="item in items"
				:key="item.name"
				class="nav-item"
				:class="{ 'nav-item--active': isActive(item) }"
				:to="{ name: item.name }"
				:title="hint(labelOf(item))"
			>
				<UiIcon :name="item.icon" :size="18" />
				<span class="label">{{ labelOf(item) }}</span>
			</RouterLink>

			<span v-if="manualStore.canAccess" class="divider"></span>

			<button
				v-if="manualStore.canAccess"
				class="nav-item"
				:class="{ 'nav-item--active': isManual }"
				type="button"
				:title="hint(pages.manual.label)"
				@click="manualStore.startFree()"
			>
				<UiIcon name="pencil" :size="18" />
				<span class="label">{{ pages.manual.label }}</span>
			</button>

			<template v-if="sessionStore.isAdmin">
				<span class="divider"></span>

				<RouterLink
					class="nav-item"
					:to="{ name: RouteName.Admin }"
					:title="hint(pages.admin.label)"
				>
					<UiIcon name="shield" :size="18" />
					<span class="label">{{ pages.admin.label }}</span>
				</RouterLink>
			</template>
		</template>

		<button
			class="nav-item nav-item--bottom"
			type="button"
			:title="hint('Развернуть меню')"
			@click="toggle"
		>
			<UiIcon name="panel-left" :size="18" />
			<span class="label">Свернуть меню</span>
		</button>
	</nav>
</template>

<style scoped>
.sidebar {
	display: flex;
	flex-direction: column;
	gap: 4px;
	flex: none;
	width: var(--sidebar-w);
	padding: 20px 16px 16px;
	background: var(--surface-card);
	border-right: 1px solid var(--border-subtle);
}

.sidebar--collapsed {
	width: 72px;
}

.sidebar__logo {
	align-self: flex-start;
	margin: 0 8px 24px;
}

.sidebar--collapsed .sidebar__logo {
	align-self: center;
	margin-inline: 0;
}

.sidebar--collapsed .label {
	display: none;
}

.sidebar--collapsed .nav-item,
.sidebar--collapsed .back {
	justify-content: center;
	padding: 0;
}

.nav-item {
	position: relative;
	display: flex;
	flex: none;
	align-items: center;
	gap: 12px;
	height: 40px;
	padding: 0 12px;
	font: 700 13px / 1 var(--font-display);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	text-decoration: none;
	color: var(--text-muted);
	border-radius: var(--radius-sm);
	cursor: pointer;
	transition: background var(--dur-fast) var(--ease-out);
}

.nav-item:hover,
.nav-item--active {
	color: var(--text-strong);
	background: var(--surface-sunken);
}

.nav-item--bottom {
	margin-top: auto;
}

.nav-item--active::before {
	content: '';
	position: absolute;
	left: 0;
	top: 10px;
	bottom: 10px;
	width: 3px;
	border-radius: 2px;
	background: var(--accent);
}

.back {
	display: flex;
	flex: none;
	align-items: center;
	gap: 8px;
	height: 36px;
	padding: 0 12px;
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	text-decoration: none;
	color: var(--text-muted);
	border-radius: var(--radius-sm);
	cursor: pointer;
}

.back:hover {
	color: var(--text-strong);
	background: var(--surface-sunken);
}

.divider {
	flex: none;
	height: 1px;
	margin: 6px 0;
	background: var(--border-subtle);
}
</style>
