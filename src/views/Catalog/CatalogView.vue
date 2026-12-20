<script setup lang="ts">
import { providePageTab, usePageState } from '../../composables/usePageState'
import { computed } from 'vue'
import { interfacePages, catalogInterface } from '../../interface/application'
import UiPageHeader from '../../components/ui/UiPageHeader.vue'
import UiTabs from '../../components/ui/UiTabs.vue'
import UiField from '../../components/ui/UiField.vue'
import CatalogBrowser from './CatalogBrowser.vue'
import motif from './catalog-header.svg?no-inline'
import {
	catalogViews,
	type CatalogCardView as Tab,
	type CatalogCardEntry as Entry,
} from '../../components/catalogTable'
import { wheelEntries, type WheelKind } from './catalog'
import { useCatalogData } from './useCatalogData'
const tabs = [
	...catalogViews,
	{ value: 'wheel', label: catalogInterface.wheel.label },
]
const kinds = [
	{ value: 'changes', label: catalogInterface.wheel.children.changes.label },
	{ value: 'games', label: catalogInterface.wheel.children.games.label },
]
const view = usePageState<Tab>('view', 'points')
const kind = usePageState<WheelKind>('kind', 'changes')
const wheel = computed(() => view.value === 'wheel')
const key = computed(() => (view.value === 'wheel' ? kind.value : view.value))
providePageTab(() => key.value)
const { catalog, index, state, linksLoading, incomplete, retry, wheelGroups } =
	useCatalogData(key)
const groups = computed(() => wheelGroups.value[kind.value] ?? [])
const entries = computed<Entry[]>(() =>
	view.value === 'wheel'
		? wheelEntries(groups.value)
		: catalog.value[view.value],
)
</script>
<template>
	<div class="choice-list">
		<UiPageHeader
			:location="interfacePages.catalog"
			:motif="motif + '#catalog-header'"
		/>
		<UiTabs
			:items="tabs"
			:model-value="view"
			@update:model-value="view = $event as Tab"
		/>
		<CatalogBrowser
			:key="key"
			:view
			:kind
			:entries
			:groups
			:index
			:state
			:incomplete
			:links-loading
			@retry="retry"
		>
			<template #filters
				><UiField v-if="wheel" group label="Содержимое">
					<UiTabs
						variant="pill"
						compact
						arrow-navigation
						:model-value="kind"
						@update:model-value="kind = $event as WheelKind"
						aria-label="Содержимое"
						:items="kinds"
					/>
				</UiField> </template
		></CatalogBrowser>
	</div>
</template>
<style scoped src="../../styles/choiceList.css"></style>
