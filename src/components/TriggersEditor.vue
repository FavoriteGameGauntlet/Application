<script setup lang="ts">
import { computed } from 'vue'
import type {
	HistoryEventKind,
	PerkTriggerAction,
} from '../api-facade/contracts'
import { useAdminCatalogStore } from '../stores/adminCatalogStore'
import {
	gameEndStateLabels,
	triggerEventGroups,
	triggerFilterOf,
} from '../utils/eventTrigger'
import { triggerActionLabels } from '../utils/perkTrigger'
import type { TriggerFormRow } from './formDialog'
import UiFormSection from './ui/UiFormSection.vue'
import UiIconButton from './ui/UiIconButton.vue'
import type { OptionGroup } from './ui/UiOptionList.vue'
import UiPicker from './ui/UiPicker.vue'

type Props = {
	label: string
	/** the text of the "+" link */
	addLabel?: string
	/** the triggers break a rule of the form: the title turns red */
	invalid?: boolean
	/** the trigger has no action: it only counts the event (the end condition of an effect) */
	hideAction?: boolean
	single?: boolean
}

const { addLabel = 'Строка', hideAction } = defineProps<Props>()

const rows = defineModel<TriggerFormRow[]>({ required: true })

const store = useAdminCatalogStore()

/** the picker keeps a value for «any», the row keeps it empty */
const ANY = 'any'

// Keep the event choices for perks and effect counters independent of rewards.
const excludedEvents = new Set([
	'perk_uses_changed',
	'perk_charges_changed',
	'game_time_changed',
])
const eventGroups = triggerEventGroups.map((group) => ({
	...group,
	options: group.options.filter(({ value }) => !excludedEvents.has(value)),
}))

const actionGroups: OptionGroup[] = [
	{
		options: (Object.keys(triggerActionLabels) as PerkTriggerAction[]).map(
			(value) => ({ value, label: triggerActionLabels[value] }),
		),
	},
]

const pointTypeGroups = computed<OptionGroup[]>(() => [
	{ options: [{ value: ANY, label: 'Любые очки' }] },
	{
		options: store.targets.points.map(({ id, name }) => ({
			resource: { kind: 'points' as const, id },
			value: String(id),
			label: name,
		})),
	},
])

const exchangeGroups = computed<OptionGroup[]>(() => [
	{ options: [{ value: ANY, label: 'Любой обмен' }] },
	{
		options: store.exchangeOptions.map(({ id, name }) => ({
			value: String(id),
			label: name,
		})),
	},
])

const itemGroups = computed<OptionGroup[]>(() => [
	{ options: [{ value: ANY, label: 'Любой предмет' }] },
	{
		options: store.targets.item.map(({ id, name }) => ({
			resource: { kind: 'item' as const, id },
			value: String(id),
			label: name,
		})),
	},
])

const endStateGroups: OptionGroup[] = [
	{ options: [{ value: ANY, label: 'Любой исход' }] },
	{
		options: Object.entries(gameEndStateLabels).map(([value, label]) => ({
			value,
			label,
		})),
	},
]

const filterOf = (eventKind: HistoryEventKind) =>
	triggerFilterOf(eventKind, !hideAction)

const filterGroups = (eventKind: HistoryEventKind): OptionGroup[] => {
	switch (filterOf(eventKind)) {
		case 'point-type':
			return pointTypeGroups.value
		case 'exchange':
			return exchangeGroups.value
		case 'item':
			return itemGroups.value
		default:
			return endStateGroups
	}
}

const addRow = () => {
	rows.value.push({
		action: 'add_charge',
		eventKind: 'game_ended',
		filter: '',
	})
}

const setEvent = (row: TriggerFormRow, eventKind: string) => {
	row.eventKind = eventKind
	// a narrowing belongs to its event
	row.filter = ''
}
</script>

<template>
	<div v-if="single" class="trigger-detail">
		<template v-for="(row, i) in rows" :key="i">
			<UiPicker
				label="Когда"
				class="event-field"
				:invalid="invalid"
				:groups="eventGroups"
				placeholder="Выбери событие"
				:model-value="row.eventKind"
				@update:model-value="setEvent(row, $event)"
			/>
			<UiPicker
				v-if="filterOf(row.eventKind)"
				label="Уточнение"
				:groups="filterGroups(row.eventKind)"
				:model-value="row.filter || ANY"
				@update:model-value="row.filter = $event === ANY ? '' : $event"
			/>
			<UiPicker label="Действие" :groups="actionGroups" v-model="row.action" />
		</template>
	</div>
	<UiFormSection v-else :title="label" :add-label :invalid @add="addRow">
		<div
			v-if="rows.length"
			class="triggers"
			:class="{ 'triggers--counting': hideAction }"
		>
			<span v-if="!hideAction" class="triggers__sub">Действие</span>
			<span class="triggers__sub">Событие</span>
			<span class="triggers__sub">Уточнение</span>
			<span></span>

			<template v-for="(row, i) in rows" :key="i">
				<UiPicker
					v-if="!hideAction"
					:groups="actionGroups"
					:model-value="row.action"
					aria-label="Действие"
					@update:model-value="row.action = $event as PerkTriggerAction"
				/>
				<UiPicker
					:panel-width="240"
					:groups="eventGroups"
					:model-value="row.eventKind"
					aria-label="Событие"
					@update:model-value="setEvent(row, $event)"
				/>
				<UiPicker
					v-if="filterOf(row.eventKind)"
					:panel-width="240"
					:groups="filterGroups(row.eventKind)"
					:placeholder="
						filterOf(row.eventKind) === 'item'
							? 'Предмет недоступен'
							: undefined
					"
					:model-value="row.filter || ANY"
					aria-label="Уточнение"
					@update:model-value="row.filter = $event === ANY ? '' : $event"
				/>
				<span v-else></span>
				<UiIconButton
					type="button"
					icon="x"
					size="sm"
					label="Убрать"
					@click="rows.splice(i, 1)"
				/>
			</template>
		</div>
	</UiFormSection>
</template>

<style scoped>
.trigger-detail {
	display: grid;
	grid-template-columns: minmax(0, 1fr);
	gap: var(--space-4);
}
.triggers {
	display: grid;
	grid-template-columns: 172px minmax(0, 1.25fr) minmax(0, 1fr) 32px;
	align-items: center;
	gap: 8px;
}

.triggers--counting {
	grid-template-columns: minmax(0, 1.25fr) minmax(0, 1fr) 32px;
}

.triggers__sub {
	font: 600 13px / 1 var(--font-body);
	color: var(--text-muted);
	white-space: nowrap;
}
</style>
