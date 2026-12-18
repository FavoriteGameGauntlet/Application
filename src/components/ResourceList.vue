<script setup lang="ts">
import { usePageState } from '../composables/usePageState'
import { computed, useTemplateRef, watch, useId } from 'vue'
import type { ResourceKind, UserResources } from '../api-facade/contracts'
import { useResourceCard } from '../composables/useResourceCard'
import { useResourcesStore } from '../stores/resourcesStore'
import { effectThreshold } from '../utils/effectCondition'
import { groupItems } from '../utils/userItems'
import { actionSummary, modifierSummary, perkSummary } from './catalogDetails'
import ResourceRow, { type ResourceRowContent } from './ResourceRow.vue'
import UiScrollArea from './ui/UiScrollArea.vue'

const {
	resources,
	category,
	query = '',
} = defineProps<{
	resources?: UserResources
	category: 'points' | ResourceKind
	query?: string
}>()

const listId = useId()
const { trigger, scrollList } = useResourceCard()
const resourcesStore = useResourcesStore()

const results = useTemplateRef('results')
const expandedItems = usePageState('expanded:' + category, new Set<number>())
const owner = computed(() => resources?.user.login)
watch(owner, (_, previous) => {
	if (previous) expandedItems.value.clear()
})

// The effect catalogue carries the event threshold, which is absent from the inventory.
watch(
	() => (category === 'effects' ? resources?.effects : undefined),
	(effects) => {
		const effect = effects?.find(
			({ effectId }) => !resourcesStore.catalogEntryOf('effects', effectId),
		)
		if (effect) resourcesStore.ensureCatalogEntry('effects', effect.effectId)
	},
	{ immediate: true },
)

function toggleItem(itemId: number) {
	const expanded = expandedItems.value
	if (!expanded.delete(itemId)) expanded.add(itemId)
}

const effectConditions = computed(
	() =>
		new Map(
			resourcesStore.catalogEntries.effects?.map((entry) => [
				entry.id,
				entry.endCondition,
			]),
		),
)
const rows = computed(() => {
	const q = query.trim().toLowerCase()

	if (!resources) return []

	const all = {
		items: () =>
			groupItems(resources.items).map(({ itemId, name, copies }) => {
				const meters = copies.flatMap((copy, index) =>
					copy.usesMax > 1
						? [
								{
									id: copy.id,
									max: copy.usesMax,
									value: copy.usesLeft,
									label:
										copies.length > 1
											? 'Экземпляр ' + (index + 1) + '. Осталось применений'
											: 'Осталось применений',
								},
							]
						: [],
				)
				const disclosure =
					copies.length > 1 && meters.length > 0
						? {
								expanded: expandedItems.value.has(itemId),
								toggle: () => toggleItem(itemId),
							}
						: undefined
				return {
					id: itemId,
					key: itemId,
					kind: 'item' as const,
					disclosure,
					content: {
						name,
						count: { value: copies.length },
						expanded: disclosure?.expanded,
						meters: disclosure && !disclosure.expanded ? [] : meters,
						brief: actionSummary(copies[0]),
					},
				}
			}),
		points: () =>
			resourcesStore.personalTypes.map((type) => ({
				id: type.id,
				key: type.id,
				kind: 'points' as const,
				content: {
					name: type.name,
					balance: resources.points[type.id] ?? null,
				},
			})),
		perks: () =>
			resources.perks.map((perk) => ({
				id: perk.id,
				key: perk.id,
				kind: 'perk' as const,
				content: {
					name: perk.name,
					perkKind: perk.kind,
					brief: perkSummary(perk),
					meters:
						perk.kind === 'active' && perk.usesMax
							? [
									{
										id: perk.id,
										value: perk.usesLeft ?? 0,
										max: perk.usesMax,
										label: 'Осталось применений',
									},
								]
							: undefined,
					unlimited: perk.kind === 'active' && !perk.usesMax,
				},
			})),
		effects: () =>
			resources.effects.map((effect) => {
				const condition = effectConditions.value.get(effect.effectId)
				const threshold = condition && effectThreshold(condition)
				const time = resourcesStore.effectTimeLeft(
					resources.user.login,
					effect,
					'мин',
				)
				const facts: NonNullable<ResourceRowContent['facts']> = []
				if (time)
					facts.push({
						text: time,
						icon: 'clock',
						label: 'Осталось времени: ' + time,
					})
				if (threshold)
					facts.push({
						text: threshold,
						icon: 'flag',
						label: 'Условие завершения: ' + threshold,
					})
				return {
					id: effect.effectId,
					key: effect.id,
					kind: 'effect' as const,
					content: { name: effect.name, brief: modifierSummary(effect), facts },
				}
			}),
	}
	return all[category]().filter(
		(r) => !q || r.content.name.toLowerCase().includes(q),
	)
})

watch([owner, () => category, () => query], () => {
	results.value?.el?.scrollTo(0, 0)
})
</script>

<template>
	<div class="resource-list">
		<slot name="header" :count="rows.length" />
		<UiScrollArea
			ref="results"
			:remember="category"
			class="resource-list__rows"
			@scroll="scrollList"
		>
			<ResourceRow
				v-for="row in rows"
				:key="row.kind + row.key"
				:content="row.content"
				:card="trigger(row, listId + '-' + row.key)"
			/>
			<slot v-if="!rows.length" name="empty" />
		</UiScrollArea>
	</div>
</template>

<style scoped>
.resource-list {
	flex: 1;
	display: flex;
	flex-direction: column;
	min-height: 0;
}
.resource-list__rows {
	--resource-row-padding: 13px 10px;
	flex: 1;
	scrollbar-gutter: stable;
	container-type: inline-size;
}
</style>
