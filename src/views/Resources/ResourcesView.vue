<script setup lang="ts">
import { computed } from 'vue'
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

const tab = computed(() => {
	const value = route.params.tab as string | undefined

	return tabs.some((t) => t.value === value) ? value! : 'points'
})

const resourceKind = computed(() => tab.value as ResourceKind)

const session = useSessionStore()
const user = computed({
	get: () =>
		(typeof route.query.user === 'string' && route.query.user) || session.login,
	set: (login: string) => {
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
		query: route.query,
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
