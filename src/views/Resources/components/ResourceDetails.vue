<script setup lang="ts">
import { groupActions, hasGroups } from '../../../utils/applyMode'
import ActionChoices from '../../../components/ActionChoices.vue'
import { computed, ref } from 'vue'
import UiIconButton from '../../../components/ui/UiIconButton.vue'
import UiChange from '../../../components/ui/UiChange.vue'
import { useResourceCard } from '../../../composables/useResourceCard'
import UiScrollArea from '../../../components/ui/UiScrollArea.vue'
import CatalogEntryCard from '../../../components/CatalogEntryCard.vue'
import JournalSourceLabel from '../../../components/JournalSourceLabel.vue'
import UiButton from '../../../components/ui/UiButton.vue'
import UiCounter from '../../../components/ui/UiCounter.vue'
import type { RowMenuItems } from '../../../components/ui/UiRowMenu.vue'
import { useResourcesStore } from '../../../stores/resourcesStore'
import { formatMoment } from '../../../utils/format'
import ItemSelection from './ItemSelection.vue'
import type { ResourceRow } from './resourceRows'

const { trigger, scrollList } = useResourceCard()

const { row, user, commands } = defineProps<{
	user: string
	row: ResourceRow
	commands?: RowMenuItems
}>()
const primary = computed(() => commands?.find((action) => !action.danger))
const destructive = computed(() => commands?.find((action) => action.danger))
const itemId = defineModel<number>()
const useHovered = ref(false)
const useKeyboardFocus = ref(false)
const store = useResourcesStore()
const remaining = computed(() => {
	if (row.kind !== 'effects') return undefined
	// A single running timer already shows the same countdown in its condition.
	const timers = row.effect.progress?.filter(
		(p) => p.active && p.remainingSeconds != null,
	)
	return timers?.length === 1
		? undefined
		: store.effectTimeLeft(user, row.effect)
})
</script>
<template>
	<CatalogEntryCard
		v-if="row.entry"
		class="resource-body"
		:class="{ 'item-details': row.kind === 'items' }"
		:inventory-id="row.id"
		:user
		:progress="row.kind === 'effects' ? row.effect.progress : undefined"
		:view="row.kind === 'pending' ? 'effects' : row.kind"
		:entry="row.entry"
	>
		<template #default>
			<UiIconButton
				v-if="destructive"
				type="button"
				:icon="destructive.icon"
				:label="destructive.label"
				:title="destructive.disabledReason ?? destructive.label"
				:disabled="!!destructive.disabledReason"
				@click="destructive.select()"
			/>
		</template>
		<template #inventory>
			<div class="detail">
				<template v-if="row.kind === 'items'">
					<span class="caption">Осталось применений</span>
					<ItemSelection
						v-model="itemId"
						:copies="row.copies"
						compact
						:preview-use="
							!!primary &&
							!primary.disabledReason &&
							(row.copies.length > 1 || useHovered || useKeyboardFocus)
						"
					/>
				</template>
				<template
					v-else-if="row.kind === 'perks' && row.perk.usesMax !== undefined"
				>
					<div class="fact">
						<span>Осталось применений</span>
						<UiCounter
							label="Осталось применений"
							show-meter
							:max="row.perk.usesMax"
							:value="row.perk.usesLeft ?? 0"
						/>
					</div>
					<div
						v-if="row.perk.ability?.chargesMax && row.perk.charges != null"
						class="fact"
					>
						<span>Заряды</span>
						<UiCounter
							label="Заряды"
							show-meter
							:max="row.perk.ability.chargesMax"
							:value="row.perk.charges"
						/>
					</div>
				</template>
				<template v-else-if="row.kind === 'effects'">
					<div class="fact">
						<span>Источник</span>
						<JournalSourceLabel
							v-if="row.effect.source"
							:source="row.effect.source"
						/><span v-else>{{
							row.effect.sourceUnavailable ? 'Скрыт' : '—'
						}}</span>
					</div>
					<div v-if="remaining" class="fact">
						<span>Осталось времени</span><b>{{ remaining }}</b>
					</div>
				</template>
				<div v-else-if="row.kind === 'pending'" class="fact">
					<span>Завершён</span
					><b>{{ formatMoment(row.change.completedDate) }}</b>
				</div>
			</div>
		</template>
	</CatalogEntryCard>
	<UiScrollArea
		v-else
		:remember="'details:' + row.id"
		class="resource-body"
		tabindex="0"
		@scroll="scrollList"
	>
		<div class="fallback">
			<strong>{{ row.name }}</strong>
			<span v-if="row.description">{{ row.description }}</span>
			<template v-if="row.kind === 'pending'">
				<ActionChoices
					v-if="hasGroups(row.change.entries)"
					:list="groupActions(row.change.entries)"
				/>
				<template v-else>
					<div
						class="fact"
						v-bind="trigger(line.resource)"
						v-for="(line, i) in row.lines"
						:key="i"
					>
						<span>{{ line.recipient }}</span>
						<UiChange preview="passive" :change="line" />
					</div> </template
				><span v-if="row.change.isManualChange">Ручное изменение</span>
				<div class="fact">
					<span>Завершён</span
					><b>{{ formatMoment(row.change.completedDate) }}</b>
				</div>
			</template>
		</div>
	</UiScrollArea>
	<footer v-if="primary">
		<UiButton
			:title="primary.disabledReason"
			:disabled="!!primary.disabledReason"
			@mouseenter="useHovered = true"
			@mouseleave="useHovered = false"
			@focus="
				useKeyboardFocus = ($event.target as HTMLElement).matches(
					':focus-visible',
				)
			"
			@blur="useKeyboardFocus = false"
			@click="primary.select()"
			>{{ primary.label }}</UiButton
		>
	</footer>
</template>
<style scoped>
.resource-body {
	flex: 1;
}

.item-details :deep(.ui-scroll-area) {
	scrollbar-gutter: stable;
}

.detail,
.fallback {
	font: var(--type-body-sm);
	overflow-wrap: anywhere;
}

.detail:empty {
	display: none;
}
.detail {
	padding-top: var(--space-4);
	border-top: 1px solid var(--border-subtle);
}
.fallback,
.detail {
	display: grid;
	gap: var(--space-2);
}
.fallback {
	padding: var(--space-5);
}
.fallback strong {
	font: var(--type-h3);
}
.fact,
footer {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: var(--space-3);
}
.fact > span:first-child {
	color: var(--text-muted);
}
.caption {
	font: var(--type-label);
	text-transform: uppercase;
	letter-spacing: var(--tracking-label);
	color: var(--text-muted);
}
footer {
	justify-content: flex-end;
	padding: var(--space-4) var(--space-5);
	border-top: 1px solid var(--border-subtle);
	flex-wrap: wrap;
}
</style>
