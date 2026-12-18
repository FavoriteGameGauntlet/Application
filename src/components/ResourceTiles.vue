<script setup lang="ts">
import { computed, watch } from 'vue'
import type { RouteLocationRaw } from 'vue-router'
import type { UserResources } from '../api-facade/contracts'
import { RouteName } from '../router/routeNames'
import { useResourceCard } from '../composables/useResourceCard'
import { useJournalStore } from '../stores/journalStore'
import CatalogHoverCard from './CatalogHoverCard.vue'
import ResourceList from './ResourceList.vue'
import { interfacePages as pages } from '../interface/application'

type Props = {
	resources?: UserResources
	/** links to the current user's resources omit the user query */
	mine?: boolean
}

const { resources, mine } = defineProps<Props>()

const categories = ['points', 'items', 'perks', 'effects'] as const
const locations = computed(() =>
	mine ? pages.home.children : pages['user-detail'].children,
)

const linkTo = (tab: string): RouteLocationRaw => ({
	name: RouteName.Resources,
	params: { tab },
	query: mine || tab === 'points' ? undefined : { user: resources?.user.login },
})
const journal = useJournalStore()
const { trigger, card, close, scrollList } = useResourceCard()
watch([() => resources?.user.login, () => journal.revision], close)
</script>

<template>
	<div class="tiles">
		<section v-for="category in categories" :key="category" class="tile">
			<div class="tile__head">
				<h2 class="tile__title">{{ locations[category].label }}</h2>
				<RouterLink class="tile__link" :to="linkTo(category)">Все</RouterLink>
			</div>
			<ResourceList
				class="tile__list"
				:resources
				:category
				:trigger
				@scroll="scrollList"
			>
				<template #empty>
					<span class="tile__empty" role="status">Пусто</span>
				</template>
			</ResourceList>
		</section>
		<CatalogHoverCard v-if="card" v-bind="card" side="right" />
	</div>
</template>

<style scoped>
/* the tiles take the height the grid gives them and never stretch the page: their lists scroll */
.tiles {
	display: grid;
	grid-template-columns: repeat(2, minmax(0, 1fr));
	grid-template-rows: repeat(2, minmax(0, 1fr));
	gap: 16px;
	min-height: 320px;
	contain: size;
}

.tile {
	display: flex;
	flex-direction: column;
	gap: 8px;
	min-height: 0;
	padding: 16px 16px 6px;
	overflow: hidden;
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
	box-shadow: var(--shadow-1);
}

.tile__head {
	display: flex;
	flex: none;
	align-items: baseline;
	justify-content: space-between;
}

.tile__title {
	margin: 0;
	font: var(--type-h4);
	letter-spacing: var(--tracking-display);
	text-transform: uppercase;
	color: var(--text-strong);
}

.tile__link {
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
}

.tile__empty {
	font: var(--type-body-sm);
	color: var(--text-muted);
}

.tile__list {
	margin: 0 -12px 0 -10px;
}
.tile__list :deep(.resource-list__rows) {
	/* WebKitGTK can ignore a stable gutter for the custom scrollbar. */
	overflow-y: scroll;
}
.tile__empty {
	display: block;
	padding-inline: 10px;
}
</style>
