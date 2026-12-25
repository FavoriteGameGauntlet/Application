<script setup lang="ts">
import { computed } from 'vue'
import type {
	EffectEndLeaf,
	EffectEndPlan,
	EffectEndProgress,
} from '../api-facade/contracts'
import { useResourceCard } from '../composables/useResourceCard'
import { useTriggerNames } from '../composables/useTriggerNames'
import { useResourcesStore } from '../stores/resourcesStore'
import { effectCountdown, modeTitle } from '../utils/effectCondition'
import { triggerIcon } from '../utils/eventTrigger'
import { formatSpanExact } from '../utils/format'
import { quantity } from '../utils/quantity'
import { skipHint, triggerEventText } from '../utils/perkTrigger'
import { triggerResource } from './catalogTable'
import UiIcon from './ui/UiIcon.vue'

const { plan, progress, user, passive } = defineProps<{
	plan: EffectEndPlan
	progress?: EffectEndProgress[]
	user?: string
	passive?: boolean
}>()
const store = useResourcesStore()
const nameOf = useTriggerNames()
const { trigger } = useResourceCard()
const states = computed(() => new Map(progress?.map((p) => [p.conditionId, p])))

function amount(rule: EffectEndLeaf, state?: EffectEndProgress) {
	if (state && !state.completed && !state.active)
		return { text: 'Не требуется' }
	if ('eventCount' in rule) {
		const max = rule.eventCount
		if (state?.count == null) return { text: quantity(max, 'раз') }
		return {
			text: state.count + ' из ' + max,
			value: Math.min(max, state.count),
			max,
		}
	}
	const max = rule.durationInSeconds
	if (state?.remainingSeconds == null) return { text: formatSpanExact(max) }
	const left = user
		? store.effectSecondsLeft(user, state.remainingSeconds)
		: state.remainingSeconds
	return {
		text: left ? 'Осталось ' + effectCountdown(left) : 'Время истекло',
		value: max - left,
		max,
	}
}

function condition(rule: EffectEndLeaf) {
	const state = rule.id != null ? states.value.get(rule.id) : undefined
	const lines =
		'triggers' in rule
			? rule.triggers.map((t) => ({
					text: triggerEventText(t, nameOf(t)),
					skip: skipHint(t, t.cancel && nameOf(t.cancel)),
					resource: triggerResource(t),
				}))
			: [{ text: 'Время действия', skip: '', resource: undefined }]
	return {
		lines,
		icon:
			'durationInSeconds' in rule
				? 'clock'
				: rule.triggers.length === 1
					? triggerIcon(rule.triggers[0].eventKind)
					: 'condition',
		amount: amount(rule, state),
		completed: state?.completed,
		inactive: state && !state.completed && !state.active,
	}
}

const groups = computed(() =>
	plan.rules.map((rule) => {
		if (!('rules' in rule)) return { rows: [condition(rule)] }
		const rows = rule.rules.map(condition)
		const completed =
			rule.mode === 'all'
				? rows.every((r) => r.completed)
				: rows.some((r) => r.completed)
		return { group: rule, rows, completed }
	}),
)
</script>

<template>
	<div class="conditions">
		<div class="heading">
			<h3>Условия завершения</h3>
			<span v-if="plan.rules.length > 1">{{ modeTitle(plan.mode) }}</span>
		</div>
		<div v-if="!groups.length" class="empty">Пока не снимут</div>
		<div
			v-for="({ group, rows, completed }, i) in groups"
			:key="i"
			class="block"
			:class="{ nested: group }"
		>
			<div v-if="group && (group.name || rows.length > 1)" class="heading">
				<strong v-if="group.name">{{ group.name }}</strong>
				<span v-if="rows.length > 1">
					{{ modeTitle(group.mode) }}
					<UiIcon v-if="completed" name="check-circle-2" :size="16" />
				</span>
			</div>
			<div
				v-for="(row, j) in rows"
				:key="j"
				class="condition"
				:class="{ complete: row.completed, inactive: row.inactive }"
			>
				<UiIcon
					:name="row.completed ? 'check-circle-2' : row.icon"
					:size="17"
				/>
				<template v-for="(line, k) in row.lines" :key="k">
					<small v-if="k">или</small>
					<strong v-bind="passive ? undefined : trigger(line.resource)">{{
						line.text
					}}</strong>
					<small v-if="line.skip">{{ line.skip }}</small>
				</template>
				<div class="amount">
					<span>{{ row.amount.text }}</span>
					<meter
						v-if="row.amount.value != null"
						min="0"
						:value="row.amount.value"
						:max="row.amount.max"
						:aria-label="row.lines.map((l) => l.text).join(' или ')"
					/>
				</div>
			</div>
		</div>
	</div>
</template>

<style scoped>
.conditions {
	display: grid;
	grid-template-columns:
		27px fit-content(14.25rem) minmax(0, max-content)
		minmax(0, 1fr);
	overflow-wrap: anywhere;
	font: var(--type-body-sm);
	color: var(--text-muted);
}
.heading,
.empty,
.block,
.condition {
	grid-column: 1 / -1;
}
.heading {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: 6px var(--space-3);
	flex-wrap: wrap;
	margin-bottom: var(--space-1);
	font-weight: var(--fw-semibold);
}
.heading span {
	display: inline-flex;
	align-items: center;
	gap: var(--space-1);
}
h3,
strong {
	color: var(--text-strong);
	font: var(--form-control-font);
	font-weight: var(--fw-semibold);
}
h3 {
	margin: 0;
	font-weight: var(--fw-bold);
}
.block,
.condition {
	display: grid;
	grid-template-columns: subgrid;
	align-items: start;
}
.nested {
	border-left: 2px solid var(--border-default);
	margin: var(--space-2) 0 0 -10px;
	padding-left: var(--space-2);
}
.condition {
	padding: 10px 0;
	row-gap: var(--space-1);
}
.condition > strong {
	grid-column: 2;
}
.condition > .ui-icon {
	margin-top: 2px;
}
.condition + .condition,
.block:not(.nested) + .block:not(.nested) {
	border-top: 1px solid var(--border-subtle);
}
.block:last-child .condition:last-child {
	padding-bottom: 0;
}
small {
	grid-column: 2/-1;
	font: var(--type-body-sm);
	color: var(--text-muted);
}
.inactive strong {
	color: var(--text-muted);
}
.amount {
	display: grid;
	grid-column: 3;
	grid-row: 1;
	gap: var(--space-1);
	min-width: 0;
	margin-left: var(--space-4);
	font-weight: var(--fw-semibold);
	font-variant-numeric: tabular-nums;
}
meter {
	appearance: none;
	display: block;
	width: 78px;
	max-width: 100%;
	background: var(--border-subtle);
	border: none;
	height: 5px;
	border-radius: var(--radius-xs);
}
meter::-webkit-meter-bar {
	background: var(--border-subtle);
	border: none;
	height: 5px;
}
meter::-webkit-meter-optimum-value {
	background: var(--accent);
	border-radius: var(--radius-xs);
}
.complete meter::-webkit-meter-optimum-value {
	background: var(--success-text);
}
.complete,
.heading .ui-icon {
	color: var(--success-text);
}
@container (max-width: 390px) {
	.amount {
		margin-left: var(--space-2);
	}
	strong {
		font-size: var(--fs-14);
	}
}
</style>
