<script setup lang="ts">
import { providePageTab, usePageState } from '../../composables/usePageState'
import { useMembersStore } from '../../stores/membersStore'
import { computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import type { ResourceKind } from '../../api-facade/contracts'
import UiPageHeader from '../../components/ui/UiPageHeader.vue'
import UiTabs from '../../components/ui/UiTabs.vue'
import { useSessionStore } from '../../stores/sessionStore'
import { RouteName } from '../../router/routeNames'
import UserResourcesTab from './components/UserResourcesTab.vue'
import PointsTab from './components/PointsTab.vue'
import SharedPointsTab from './components/SharedPointsTab.vue'
import resourcesHeaderUrl from './resources-header.svg?no-inline'
import {
	interfacePages as pages,
	resourceInterface,
} from '../../interface/application'

const tabs = Object.entries(resourceInterface).map(([value, { label }]) => ({
	value,
	label,
}))

const route = useRoute()
const router = useRouter()

const session = useSessionStore()
const members = useMembersStore()
const tab = usePageState('tab', 'points')
const player = usePageState('player', session.login)
providePageTab(() => tab.value)
watch(
	[() => route.params.tab, () => route.query.user],
	([target, login]) => {
		if (route.name !== RouteName.Resources) return
		if (target) {
			tab.value = tabs.some((t) => t.value === target)
				? String(target)
				: 'points'
		}
		if (typeof login === 'string' && login) player.value = login
		else if (target && target !== 'points' && target !== 'shared')
			player.value = session.login
	},
	{ immediate: true },
)
const resourceKind = computed(() => tab.value as ResourceKind)
watch(
	[() => members.userOptions, player],
	([options, login]) => {
		if (!options.some((o) => o.value === login)) player.value = session.login
	},
	{ immediate: true },
)
const user = computed({
	get: () => player.value,
	set: (login: string) => {
		player.value = login
		void router.replace({
			query: {
				...route.query,
				user: login === session.login ? undefined : login,
			},
		})
	},
})

const setTab = (value: string | undefined) =>
	router.push({
		name: RouteName.Resources,
		params: { tab: value },
		query: { user: user.value === session.login ? undefined : user.value },
	})
</script>

<template>
	<div class="resources">
		<UiPageHeader
			:location="pages.resources"
			:motif="`${resourcesHeaderUrl}#resources-header`"
		/>

		<UiTabs :model-value="tab" :items="tabs" @update:model-value="setTab" />

		<PointsTab v-if="tab === 'points'" />
		<SharedPointsTab v-else-if="tab === 'shared'" />
		<UserResourcesTab
			v-else
			:key="tab"
			:kind="resourceKind"
			v-model:user="user"
		/>
	</div>
</template>

<style scoped>
.resources {
	display: flex;
	flex-direction: column;
	flex: 1;
	gap: var(--space-4);
	min-height: 0;
}
</style>
