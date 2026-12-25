<script setup lang="ts">
import { computed, ref } from 'vue'
import type {
	EffectEndPlan,
	EffectTrigger,
	GameTrigger,
	PerkTrigger,
	RewardEntry,
} from '../api-facade/contracts'
import type { TriggerCatalog } from '../composables/useTriggerCatalog'
import { actionWindows } from '../interface/application'
import { useAdminCatalogStore } from '../stores/adminCatalogStore'
import { useParametersStore } from '../stores/parametersStore'
import { useResourcesStore } from '../stores/resourcesStore'
import { useRewardsStore } from '../stores/rewardsStore'
import { effectLeaves } from '../utils/effectCondition'
import {
	subjectKind,
	triggerIcon,
	triggerKey,
	triggerSubject,
} from '../utils/eventTrigger'
import { formatPointValue, formatSpanExact } from '../utils/format'
import { signedAmount } from '../utils/formatResource'
import { parsedRows, parseRewardRows } from '../utils/formRows'
import { triggerEventText } from '../utils/perkTrigger'
import { overlaps } from '../utils/triggerCancellation'
import {
	previewPlan,
	previewStart,
	previewStatus,
	previewStep,
	type PreviewSettings,
} from '../utils/triggerPreview'
import type { FormRow, FormValues } from './formDialog'
import EffectConditions from './EffectConditions.vue'
import UiBadge from './ui/UiBadge.vue'
import UiButton from './ui/UiButton.vue'
import UiDialog from './ui/UiDialog.vue'
import UiIcon from './ui/UiIcon.vue'
import UiSegmented from './ui/UiSegmented.vue'

const { values, owner, catalog } = defineProps<{
	values: FormValues
	owner: 'effect' | 'perk' | 'reward'
	catalog: TriggerCatalog
	hasChanges?: boolean
}>()
defineEmits<{ close: []; changes: [] }>()

const effect = owner === 'effect'
const title =
	values.name || { reward: 'Награда', perk: 'Перк', effect: 'Эффект' }[owner]
const plan = previewPlan(values.endPlan as EffectEndPlan)
const { targets } = useAdminCatalogStore()
const { pointTypes } = useResourcesStore()
const { list } = useRewardsStore()
const settings: PreviewSettings = {
	plan,
	points: pointTypes,
	itemLimit: useParametersStore().number('ItemMaximumHeld'),
	rewards: list,
	perks: catalog.perks.value,
}
if (owner === 'perk')
	settings.ability = {
		uses: {
			max: Number(values.abilityUsesMax),
			start: Number(values.abilityUsesStart),
		},
		chargesMax: Number(values.abilityCharges),
		triggers: values.abilityTriggers as PerkTrigger[],
	}
if (owner === 'reward')
	settings.reward = {
		trigger: (values.rewardTrigger as GameTrigger[])[0],
		entries: parsedRows(parseRewardRows(values.entries as FormRow[])).map(
			(row) => ({
				...row,
				name:
					targets[row.kind].find((r) => r.id === row.targetId)?.name ??
					'№' + row.targetId,
			}),
		),
	}
const triggers: EffectTrigger[] = effect
	? effectLeaves(plan).flatMap((rule) =>
			'triggers' in rule ? rule.triggers : [],
		)
	: (settings.ability?.triggers ?? (values.rewardTrigger as GameTrigger[]))
const samples = new Map<string, GameTrigger>()
const outcomes = ['completed', 'cancelled', 'rerolled'] as const
const sampleOutcome =
	outcomes.find((state) => !triggers.some((t) => t.gameEndState === state)) ??
	'completed'
for (const t of triggers) {
	const kind = subjectKind(t.eventKind)
	const first =
		kind === 'point'
			? pointTypes.find((p) => !p.isShared || t.role === 'actor')
			: kind === 'reward'
				? list[0]
				: kind === 'item'
					? targets.item[0]
					: undefined
	const event: GameTrigger = {
		eventKind: t.eventKind,
		subjectId: triggerSubject(t) ?? first?.id,
		wheelGroupId: t.wheelGroupId,
		gameEndState:
			t.gameEndState ??
			(t.eventKind === 'game_ended' ? sampleOutcome : undefined),
	}
	samples.set(triggerKey(event), event)
}
const events = [...samples.values()]
const state = ref(previewStart())
const status = computed(() => previewStatus(plan, state.value))
const enabled = ref(true)
const selected = ref(0)
const current = computed(() => events[selected.value])
const report = computed(() =>
	effect || !current.value
		? state.value
		: previewStep(settings, state.value, current.value),
)
const last = ref('')
const initialDelta = current.value?.eventKind === 'point_decreased' ? -2 : 2
const delta = ref(initialDelta)
const deadlines = computed(() => {
	const pending = status.value.progress.flatMap((p) =>
		p.active && p.remainingSeconds ? [p.remainingSeconds] : [],
	)
	const next = Math.min(...pending)
	return enabled.value && pending.length
		? [...new Set([Math.min(86400, next), next])]
		: []
})
const controls = computed(() => {
	if (owner === 'perk') return []
	const controls: {
		key: string
		label: string
		value: number
		choices: number[]
	}[] = []
	const kind = events.length === 1 && current.value.eventKind
	if (effect && kind && subjectKind(kind) === 'point') {
		const choices =
			kind === 'point_changed'
				? [-2, 0, 2]
				: kind === 'point_decreased'
					? [-1, -2, -5]
					: [1, 2, 5]
		controls.push({
			key: 'delta',
			label: 'Изменение очков',
			value: delta.value,
			choices,
		})
	}
	const entries =
		settings.reward?.entries ??
		list
			.filter((r) =>
				events.some((e) =>
					e.eventKind === 'reward_granted'
						? e.subjectId === r.id
						: overlaps(r.trigger, e),
				),
			)
			.flatMap((r) => r.entries)
	const ids = new Set(
		entries.filter((row) => row.kind === 'points').map((row) => row.targetId),
	)
	if (effect)
		for (const e of events) {
			if (e.subjectId && subjectKind(e.eventKind) === 'point')
				ids.add(e.subjectId)
		}
	for (const { id, name, minimum, maximum, startValue } of pointTypes) {
		if (!ids.has(id)) continue
		const key = 'points' + id
		const value = state.value.balances[key] ?? startValue
		const options = [
			minimum,
			startValue,
			value,
			maximum != null ? maximum - 1 : minimum != null ? minimum + 1 : null,
			maximum,
		]
		const allowed = options.filter(
			(n): n is number => n != null && n >= (minimum ?? -Infinity),
		)
		const choices = [...new Set(allowed)].sort((a, b) => a - b)
		if (choices.length > 1)
			controls.push({ key, label: name + ' до события', value, choices })
	}
	return controls
})

function setControl(key: string, n: number) {
	if (key === 'delta') delta.value = n
	else state.value.balances[key] = n
}
function action(e: GameTrigger) {
	if (effect && e.eventKind === 'timer_ended') return 'Завершить таймер'
	if (effect && e.gameEndState === 'completed') return 'Пройти игру'
	return label(e)
}

function label(e: GameTrigger) {
	return triggerEventText(e, catalog.nameOf(e))
}
function run(index: number) {
	selected.value = index
	if (!effect) return
	const event = events[index]
	let change: RewardEntry | undefined
	if (event.subjectId) {
		const kind = subjectKind(event.eventKind)
		const name = catalog.nameOf(event) ?? '№' + event.subjectId
		if (kind === 'point') {
			const amount =
				event.eventKind === 'point_changed'
					? delta.value
					: event.eventKind === 'point_increased'
						? Math.abs(delta.value)
						: -Math.abs(delta.value)
			change = { kind: 'points', targetId: event.subjectId, name, amount }
		} else if (
			event.eventKind === 'item_added' ||
			event.eventKind === 'item_removed'
		) {
			change = {
				kind: 'item',
				targetId: event.subjectId,
				name,
				amount: event.eventKind === 'item_added' ? 1 : -1,
			}
		}
	}
	state.value = previewStep(
		enabled.value ? settings : { ...settings, plan: previewPlan() },
		state.value,
		event,
		change,
	)
	last.value = label(event)
}
function advance(seconds: number) {
	const { step, elapsed, balances, counts } = state.value
	state.value = {
		...previewStart(),
		step: step + 1,
		elapsed: elapsed + seconds,
		balances,
		counts,
	}
	last.value = 'Прошло ' + formatSpanExact(seconds)
}
function reset(withEffect = true) {
	enabled.value = withEffect
	last.value = ''
	selected.value = 0
	delta.value = initialDelta
	state.value = previewStart()
}
</script>

<template>
	<UiDialog
		:location="actionWindows.preview"
		:title="effect ? 'Как у игрока' : 'Предпросмотр'"
		:width="effect ? 1010 : 552"
		focus-dialog
		responsive
		@close="$emit('close')"
	>
		<div class="preview" :class="{ effect }">
			<section>
				<div class="heading">
					<h2>{{ title }}</h2>
					<UiBadge
						v-if="effect"
						:tone="!enabled ? 'neutral' : status.done ? 'success' : 'accent'"
						>{{
							!enabled
								? 'Без эффекта'
								: status.done
									? 'Эффект завершён'
									: 'Действует'
						}}</UiBadge
					>
					<UiBadge v-else>Событие {{ state.step + 1 }}</UiBadge>
				</div>
				<p v-if="effect && values.description" class="description">
					{{ values.description }}
				</p>
				<EffectConditions
					v-if="effect"
					:plan
					:progress="status.progress"
					passive
				/>
			</section>
			<section class="trial">
				<div v-if="effect" class="heading">
					<h3>Проверить события</h3>
					<UiSegmented
						v-if="events.length"
						:options="[
							{ value: 'yes', label: 'С эффектом' },
							{ value: 'no', label: 'Без эффекта' },
						]"
						label="Действие эффекта"
						:model-value="enabled ? 'yes' : 'no'"
						@update:model-value="reset($event === 'yes')"
					/>
				</div>
				<div v-if="!effect && events.length === 1" class="label">
					<UiIcon :name="triggerIcon(current.eventKind)" :size="20" />{{
						label(current)
					}}
				</div>
				<div v-else class="buttons">
					<UiButton
						v-for="(sample, i) in events"
						:key="i"
						size="sm"
						:icon="triggerIcon(sample.eventKind)"
						:variant="!effect && i === selected ? 'secondary' : 'outline'"
						:aria-pressed="effect ? undefined : i === selected"
						@click="run(i)"
					>
						{{ action(sample) }}</UiButton
					>
					<UiButton
						v-for="time in deadlines"
						:key="'time' + time"
						icon="clock"
						variant="outline"
						size="sm"
						@click="advance(time)"
						>+{{ formatSpanExact(time) }}</UiButton
					>
				</div>
				<div v-for="control in controls" :key="control.key" class="heading">
					<span>{{ control.label }}</span>
					<div class="buttons">
						<UiButton
							v-for="n in control.choices"
							:key="n"
							size="sm"
							:aria-pressed="n === control.value"
							:variant="n === control.value ? 'secondary' : 'outline'"
							@click="setControl(control.key, n)"
							>{{
								control.key === 'delta' ? signedAmount(n) : formatPointValue(n)
							}}</UiButton
						>
					</div>
				</div>
				<div aria-live="polite" class="report">
					<strong v-if="last">{{ last }}</strong>
					<table v-if="report.rows.length">
						<thead>
							<tr>
								<th>Ресурс</th>
								<th>Было</th>
								<th>Изменение</th>
								<th>Стало</th>
							</tr>
						</thead>
						<tbody>
							<tr v-for="(row, i) in report.rows" :key="i">
								<th scope="row">
									<span class="label"
										><UiIcon :name="row.icon" :size="17" />{{ row.name }}</span
									>
								</th>
								<td>{{ formatPointValue(row.before) }}</td>
								<td
									:class="{
										gain: row.after > row.before,
										loss: row.after < row.before,
									}"
								>
									<template v-if="row.skipped"
										><s>{{ signedAmount(row.amount) }}</s
										><small>Отменено</small></template
									>
									<template v-else
										>{{ signedAmount(row.after - row.before)
										}}<small v-if="row.after - row.before !== row.amount"
											>Лимит</small
										></template
									>
								</td>
								<td>{{ formatPointValue(row.after) }}</td>
							</tr>
						</tbody>
					</table>
					<p v-if="report.note">{{ report.note }}</p>
					<p v-if="catalog.failed.value">
						Часть справочников недоступна. Результат может быть неполным.
					</p>
					<p v-if="report.partial">
						Часть условий нельзя проверить без данных игрока или истории
						событий.
					</p>
				</div>
				<UiButton
					v-if="hasChanges"
					icon="eye"
					variant="outline"
					@click="$emit('changes')"
					>{{ effect ? 'При завершении' : 'При использовании' }}</UiButton
				>
			</section>
		</div>
		<template #footer>
			<UiButton variant="ghost" icon="rotate-ccw" class="reset" @click="reset()"
				>Сначала</UiButton
			>
			<UiButton
				v-if="effect || !current"
				variant="outline"
				@click="$emit('close')"
				>Закрыть</UiButton
			>
			<UiButton v-else @click="state = report">{{
				current.eventKind === 'timer_ended'
					? 'Следующий таймер'
					: 'Повторить событие'
			}}</UiButton>
		</template>
	</UiDialog>
</template>

<style scoped>
.preview,
section,
.report {
	display: grid;
	align-content: start;
	gap: var(--space-4);
	min-width: 0;
	font: var(--type-body-sm);
	color: var(--text-muted);
	overflow-wrap: anywhere;
}
.effect {
	grid-template-columns: minmax(0, 1fr) minmax(0, 1.08fr);
	gap: var(--space-6);
	min-height: 360px;
}
.effect .trial {
	border-left: 1px solid var(--border-subtle);
	padding-left: var(--space-6);
}
.heading,
.buttons,
.label {
	display: flex;
	flex-wrap: wrap;
	gap: var(--space-2);
	align-items: center;
}
.heading {
	justify-content: space-between;
}
.buttons button {
	white-space: normal;
	height: auto;
	min-height: 32px;
	min-width: 0;
	padding-block: 6px;
	text-transform: none;
	font: var(--type-body-sm);
	font-weight: var(--fw-semibold);
	letter-spacing: normal;
}
.label,
h2,
h3,
strong {
	color: var(--text-strong);
	font: var(--form-control-font);
	font-weight: var(--fw-semibold);
}
.label {
	flex-wrap: nowrap;
}
h2,
h3,
p {
	margin: 0;
}
h2 {
	font-size: 20px;
	font-weight: var(--fw-bold);
}
.description {
	white-space: pre-wrap;
}
table {
	border-collapse: collapse;
	width: 100%;
	text-align: right;
	font-variant-numeric: tabular-nums;
}
th,
td {
	padding: var(--space-2) var(--space-1);
	font-weight: var(--fw-semibold);
}
th:first-child {
	text-align: left;
	padding-left: 0;
}
tbody tr {
	border-top: 1px solid var(--border-subtle);
	color: var(--text-strong);
}
.gain {
	color: var(--success-text);
}
.loss {
	color: var(--danger-text);
}
small,
s {
	color: var(--text-muted);
}
small {
	display: block;
}
.reset {
	margin-right: auto;
}
@media (max-width: 920px) {
	.effect {
		grid-template-columns: 1fr;
	}
	.effect .trial {
		border: none;
		border-top: 1px solid var(--border-subtle);
		padding: var(--space-4) 0 0;
	}
}
</style>
