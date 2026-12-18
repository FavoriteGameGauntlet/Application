<script setup lang="ts">
import { computed, ref, useTemplateRef, watch } from 'vue'
import type { ResourceKind, UserResources } from '../api-facade/contracts'
import type { useResourceCard } from '../composables/useResourceCard'
import { useResourcesStore } from '../stores/resourcesStore'
import { effectThreshold } from '../utils/effectCondition'
import { formatPointValue } from '../utils/format'
import { groupItems } from '../utils/userItems'
import { actionSummary, modifierSummary } from './catalogDetails'
import UiCounter from './ui/UiCounter.vue'
import UiIcon from './ui/UiIcon.vue'
import UiScrollArea from './ui/UiScrollArea.vue'

const {
	resources,
	category,
	query = '',
	trigger,
} = defineProps<{
	resources?: UserResources
	category: 'points' | ResourceKind
	query?: string
	trigger: ReturnType<typeof useResourceCard>['trigger']
}>()

const resourcesStore = useResourcesStore()
defineEmits<{ scroll: [] }>()
const results = useTemplateRef('results')
const expandedItems = ref(new Set<number>())
const owner = computed(() => resources?.user.login)
watch(owner, () => expandedItems.value.clear())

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
				const reusable = copies.flatMap((copy, index) =>
					copy.usesMax > 1 ? [{ copy, number: index + 1 }] : [],
				)
				const disclosure =
					copies.length > 1 && reusable.length > 0
						? {
								expanded: expandedItems.value.has(itemId),
								toggle: () => toggleItem(itemId),
							}
						: undefined
				return {
					id: itemId,
					key: itemId,
					name,
					kind: 'item' as const,
					count: copies.length,
					disclosure,
					meters: disclosure && !disclosure.expanded ? [] : reusable,
					summary: actionSummary(copies[0]),
				}
			}),
		points: () =>
			resourcesStore.personalTypes.map((type) => ({
				id: type.id,
				key: type.id,
				name: type.name,
				kind: 'points' as const,
				balance: resources.points[type.id],
			})),
		perks: () =>
			resources.perks.map((perk) => ({
				id: perk.id,
				key: perk.id,
				name: perk.name,
				kind: 'perk' as const,
				perk,
				summary:
					modifierSummary(perk) ??
					(perk.ability && actionSummary(perk.ability)),
			})),
		effects: () =>
			resources.effects.map((effect) => {
				const condition = effectConditions.value.get(effect.effectId)
				return {
					id: effect.effectId,
					key: effect.id,
					name: effect.name,
					kind: 'effect' as const,
					summary: modifierSummary(effect),
					time: resourcesStore.effectTimeLeft(
						resources.user.login,
						effect,
						'мин',
					),
					endCondition: condition && effectThreshold(condition),
				}
			}),
	}
	return all[category]().filter((r) => !q || r.name.toLowerCase().includes(q))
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
			class="resource-list__rows"
			@scroll="$emit('scroll')"
		>
			<button
				v-for="row in rows"
				:key="row.kind + row.key"
				type="button"
				class="entry"
				v-bind="trigger(row, row.key)"
				:class="{ 'entry--expandable': row.kind === 'item' && row.disclosure }"
			>
				<span class="headline">
					<b>{{ row.name }}</b>
					<span v-if="row.kind === 'perk'" class="perk-type">{{
						row.perk.kind === 'active' ? 'Активный' : 'Пассивный'
					}}</span>
					<span v-if="row.kind === 'item'" class="item-count">
						<strong class="quantity">×{{ row.count }}</strong>
						<UiIcon
							v-if="row.disclosure"
							:name="row.disclosure.expanded ? 'chevron-up' : 'chevron-down'"
							:size="16"
						/>
					</span>
					<strong
						v-if="row.kind === 'points'"
						:class="{ minus: (row.balance ?? 0) < 0 }"
						>{{
							row.balance == null ? '—' : formatPointValue(row.balance)
						}}</strong
					>
				</span>
				<span
					v-if="row.kind !== 'points' && row.summary"
					class="summary"
					:class="row.summary.tone"
				>
					{{ row.summary.text
					}}<span v-if="row.summary.more" class="more"
						>ещё {{ row.summary.more }}</span
					>
				</span>
				<template v-if="row.kind === 'item'">
					<span
						v-for="{ copy, number } in row.meters"
						class="meter"
						:key="copy.id"
						:style="{ '--use-limit': copy.usesMax }"
					>
						<UiCounter
							show-meter
							:title="undefined"
							:max="copy.usesMax"
							:value="copy.usesLeft"
							:label="
								row.count > 1
									? 'Экземпляр ' + number + '. Осталось применений'
									: 'Осталось применений'
							"
						/>
					</span>
				</template>
				<span
					v-if="row.kind === 'perk' && row.perk.kind === 'active'"
					class="meter"
					:style="{ '--use-limit': row.perk.usesMax }"
				>
					<UiCounter
						v-if="row.perk.usesMax"
						show-meter
						:title="undefined"
						:max="row.perk.usesMax"
						:value="row.perk.usesLeft ?? 0"
						label="Осталось применений"
					/>
					<span v-else>Без лимита</span>
				</span>
				<span
					v-if="row.kind === 'effect' && row.time"
					class="clock"
					:aria-label="'Осталось времени: ' + row.time"
				>
					<UiIcon name="clock" :size="15" />{{ row.time }}
				</span>
				<span
					v-if="row.kind === 'effect' && row.endCondition"
					class="clock condition"
					:aria-label="'Условие завершения: ' + row.endCondition"
				>
					<UiIcon name="flag" :size="15" /><span>{{ row.endCondition }}</span>
				</span>
			</button>
			<slot v-if="!rows.length" name="empty" />
		</UiScrollArea>
	</div>
</template>

<style scoped src="../styles/resourceSummary.css"></style>
<style scoped>
.resource-list {
	flex: 1;
	display: flex;
	flex-direction: column;
	min-height: 0;
}
.resource-list__rows {
	flex: 1;
	scrollbar-gutter: stable;
}
.entry {
	position: relative;
	display: flex;
	width: 100%;
	text-align: left;
	flex-direction: column;
	gap: 5px;
	padding: 13px 10px;
	color: var(--text-strong);
	font: var(--type-body-sm);
	cursor: default;
	overflow-wrap: anywhere;
	border-radius: var(--radius-sm);
}
.entry--expandable {
	cursor: pointer;
}
.entry + .entry:before {
	content: '';
	position: absolute;
	inset: 0 10px auto;
	height: 1px;
	background: var(--border-subtle);
}
.entry[data-card-open],
.entry:hover {
	background: var(--surface-page);
}
.entry[data-card-open]:after {
	content: '';
	position: absolute;
	left: 0;
	top: 10px;
	bottom: 10px;
	width: 3px;
	border-radius: 4px;
	background: var(--accent);
}
.entry:focus-visible {
	outline: 2px solid var(--accent);
	outline-offset: -2px;
	box-shadow: none;
}
.item-count {
	display: inline-grid;
	grid-template-columns: max-content var(--space-4);
	align-items: center;
	gap: var(--space-1);
	flex: none;
}
.item-count .ui-icon {
	color: var(--text-muted);
}
.meter {
	display: flex;
	align-items: center;
	gap: 8px;
	color: var(--text-muted);
	font: 500 13px/1.45 var(--font-body);
	--counter-width: min(152px, calc(var(--use-limit) * 39px - 3px));
	justify-content: flex-end;
}
</style>
