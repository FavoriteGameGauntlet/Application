<script setup lang="ts">
import { computed, ref } from 'vue'
import type { EffectTrigger, PerkTriggerAction } from '../api-facade/contracts'
import type { TriggerCatalog } from '../composables/useTriggerCatalog'
import {
	subjectKind,
	triggerEventGroups,
	triggerKey,
	triggerSubject,
} from '../utils/eventTrigger'
import { changeEvent, changeSubject } from '../utils/triggerDraft'
import { conditionComparisons } from '../utils/condition'
import { triggerEventText, triggerActionLabels } from '../utils/perkTrigger'
import { actionWindows } from '../interface/application'
import type { FormProblem } from './formDialog'
import ConfirmDialog from './ConfirmDialog.vue'
import UiPicker from './ui/UiPicker.vue'
import UiAddLink from './ui/UiAddLink.vue'

type EventRow = EffectTrigger & { action?: PerkTriggerAction }
const { catalog, effect, problem } = defineProps<{
	catalog: TriggerCatalog
	effect?: boolean
	problem?: FormProblem
}>()
const row = defineModel<EventRow>({ required: true })
const pending = ref<EventRow>()
const filter = computed(() => catalog.filter(row.value))
const skip = computed(() =>
	effect && row.value.eventKind && !catalog.loading.value
		? catalog.picker(row.value)
		: undefined,
)
const wheel = computed(() => subjectKind(row.value.eventKind) === 'wheel')
// Some existing rules have extra restrictions. Show them without turning
// the common event picker into another editor for the event history.
const details = computed(() => {
	const t = row.value
	const labels: string[] = []
	if (t.role === 'receiver') labels.push('Для получателя')
	if (
		t.role === 'actor' &&
		!(
			subjectKind(t.eventKind) === 'point' &&
			catalog.shared(triggerSubject(t) ?? 0)
		)
	)
		labels.push('Для того, кто выполняет действие')
	if (t.actorLogin) labels.push('Действие игрока ' + t.actorLogin)
	if (t.affectedLogin) labels.push('У игрока ' + t.affectedLogin)
	if (t.receiverLogin) labels.push('Получатель ' + t.receiverLogin)
	if (t.eventKind.startsWith('game_') && t.subjectId)
		labels.push('Игра №' + t.subjectId)
	if (t.wheelGroupId) labels.push('Группа колеса №' + t.wheelGroupId)
	for (const [label, comparison] of [
		['Запрошено', t.desiredChangeValue],
		['Изменение', t.actualChangeValue],
		['Остаток', t.finalValue],
	] as const)
		if (comparison)
			labels.push(
				label +
					' ' +
					conditionComparisons[comparison.operator].symbol +
					' ' +
					comparison.value,
			)
	for (const source of [t.source, t.ancestor])
		if (source)
			labels.push(
				'После события «' +
					triggerEventText(source, catalog.nameOf(source)) +
					'»',
			)
	return labels
})
const actions = Object.entries(triggerActionLabels).map(([value, label]) => ({
	value,
	label,
}))
function setKind(kind: string) {
	const current = row.value
	if (kind === current.eventKind) return
	const next: EventRow = changeEvent(current, kind)
	if (current.action) next.action = current.action
	if (
		triggerKey({ ...next, eventKind: current.eventKind }) !==
		triggerKey(current)
	)
		pending.value = next
	else row.value = next
}
function setSubject(value: string) {
	const current = row.value
	if (filter.value?.value === value) return
	const point = subjectKind(current.eventKind) === 'point'
	const next: EventRow = changeSubject(
		current,
		value,
		point && catalog.shared(Number(value)),
	)
	if (
		point &&
		catalog.shared(triggerSubject(current) ?? 0) &&
		!catalog.shared(Number(value)) &&
		current.role === 'actor'
	)
		delete next.role
	if (current.cancel) {
		const after = catalog.picker(next)
		if (
			after.invalid ||
			after.value === 'custom' ||
			next.role !== current.role
		) {
			delete next.cancel
			pending.value = next
			return
		}
	}
	row.value = next
}
function confirm() {
	if (pending.value) row.value = pending.value
	pending.value = undefined
}
</script>
<template>
	<UiPicker
		wrap
		data-control="event"
		label="Когда"
		:groups="triggerEventGroups"
		:panel-width="330"
		:model-value="row.eventKind"
		placeholder="Выбери событие"
		:invalid="problem?.control === 'event'"
		@update:model-value="setKind"
	/>
	<template v-if="row.eventKind">
		<UiPicker
			v-if="filter"
			wrap
			data-control="subject"
			:label="filter.label"
			:groups="filter.groups"
			:model-value="filter.value"
			:invalid="problem?.control === 'subject'"
			:placeholder="
				wheel && catalog.wheelsLoading.value
					? 'Загрузка…'
					: 'Уточнение недоступно'
			"
			:show-selected-hint="wheel"
			@update:model-value="setSubject"
		/>
		<div v-if="details.length" class="details">
			<span v-for="(label, i) in details" :key="i">{{ label }}</span>
		</div>
		<UiAddLink
			v-if="wheel && catalog.wheelsFailed.value"
			@click="catalog.loadWheels"
			>Загрузить пункты колеса ещё раз</UiAddLink
		>
		<UiPicker
			v-if="skip && (skip.groups.length > 1 || row.cancel)"
			wrap
			data-control="skip"
			label="Что пропустить"
			:groups="skip.groups"
			show-selected-hint
			:invalid="skip.invalid"
			:model-value="skip.value"
			@update:model-value="row.cancel = skip.select($event)"
		/>
		<UiPicker
			v-if="row.action"
			label="Что сделать"
			:options="actions"
			:model-value="row.action"
			@update:model-value="row.action = $event as PerkTriggerAction"
		/>
	</template>
	<ConfirmDialog
		v-if="pending"
		open
		focus-dialog
		:location="actionWindows.removeChoice"
		title="Сменить событие?"
		text="Настройки предыдущего события, которые больше не подходят, будут удалены из черновика."
		ok-label="Сменить"
		@close="pending = undefined"
		@confirm="confirm"
	/>
</template>
<style scoped>
.details {
	display: grid;
	gap: var(--space-1);
	font: var(--type-body-sm);
	color: var(--text-muted);
	overflow-wrap: anywhere;
}
</style>
