<script setup lang="ts">
import { computed, ref } from 'vue'
import type {
	EffectEndPlan,
	EffectEndLeaf,
	GameTrigger,
} from '../api-facade/contracts'
import { step, type Page } from '../composables/useFormPages'
import type { TriggerCatalog } from '../composables/useTriggerCatalog'
import type { FormRow, FormProblem, TriggerFormRow } from './formDialog'
import { parseRewardRows } from '../utils/formRows'
import { useAdminCatalogStore } from '../stores/adminCatalogStore'
import { triggerEventText, triggerActionLabels } from '../utils/perkTrigger'
import { modeTitle, effectLeaves } from '../utils/effectCondition'
import { triggerIcon } from '../utils/eventTrigger'
import { ruleKind, rulesOf } from '../utils/triggerDraft'
import { cancelsReward } from '../utils/triggerCancellation'
import { quantity, quantityUnit } from '../utils/quantity'
import { splitSpan } from '../utils/format'
import { actionWindows } from '../interface/application'
import ConditionAmount from './ConditionAmount.vue'
import TriggerEventFields from './TriggerEventFields.vue'
import FormPageLink from './FormPageLink.vue'
import ConfirmDialog from './ConfirmDialog.vue'
import UiAddLink from './ui/UiAddLink.vue'
import UiFormSection from './ui/UiFormSection.vue'
import UiSegmented from './ui/UiSegmented.vue'
import UiProblemDot from './ui/UiProblemDot.vue'
import UiIcon from './ui/UiIcon.vue'
import UiIconButton from './ui/UiIconButton.vue'

const {
	page,
	plan,
	field,
	rows = [],
	catalog,
	problems,
	entries = [],
	compositionInvalid,
	rewardId,
} = defineProps<{
	page?: Page
	field: string
	rows?: TriggerFormRow[]
	plan?: EffectEndPlan
	catalog: TriggerCatalog
	problems: FormProblem[]
	entries?: FormRow[]
	compositionInvalid?: boolean
	rewardId?: number
}>()
const emit = defineEmits<{
	enter: [ReturnType<typeof step>, boolean?]
	composition: []
	updateRow: [index: number, value: TriggerFormRow]
}>()
const reward = field === 'rewardTrigger'
const admin = useAdminCatalogStore()
const modes = [
	{ value: 'all', label: 'Все' },
	{ value: 'any', label: 'Любое' },
]
const group = computed(() =>
	page?.kind === 'conditionGroup' ? page.index : page?.group,
)
const parent = computed(() => {
	if (!plan || group.value == null) return plan
	const g = plan.rules[group.value]
	return 'rules' in g ? g : undefined
})
const selected = computed(() => {
	if (!page || page.index == null || !plan || page.kind === 'conditionGroup')
		return
	return rulesOf(plan, page.group)[page.index]
})
const removing = ref<number>()
const triggerName = (t: GameTrigger) => triggerEventText(t, catalog.nameOf(t))
const related = computed(() => {
	if (!reward || !rows[0]?.eventKind) return []
	const parsed = parseRewardRows(entries)
	if ('problem' in parsed) return []
	const draft = {
		id: rewardId ?? 0,
		trigger: rows[0],
		entries: parsed.value.map((entry) => ({
			...entry,
			name:
				admin.targets[entry.kind].find((r) => r.id === entry.targetId)?.name ??
				'',
		})),
	}
	return catalog.effects.value.flatMap((e) =>
		effectLeaves(e.endPlan).flatMap((rule) =>
			'triggers' in rule
				? rule.triggers
						.filter((t) => cancelsReward(t, draft, admin.targets.points))
						.map((t) => ({ name: e.name, hint: catalog.hint(t) }))
				: [],
		),
	)
})
function problemAt(index: number, alternative?: number) {
	return problems.find(
		(p) =>
			p.group === group.value &&
			p.row === index &&
			(alternative == null ||
				p.alternative == null ||
				p.alternative === alternative),
	)
}
function eventLines(leaf: EffectEndLeaf) {
	if ('durationInSeconds' in leaf)
		return [{ text: 'Время действия', icon: 'clock', hint: '' }]
	return leaf.triggers.map((t) => ({
		text: triggerName(t),
		icon: triggerIcon(t.eventKind),
		hint: t.cancel ? catalog.hint(t) : '',
	}))
}
function threshold(rule: EffectEndLeaf) {
	if ('eventCount' in rule)
		return [rule.eventCount || '…', quantityUnit(rule.eventCount, 'раз')]
	const value = rule.durationInSeconds
	if (!value) return ['…', 'ч']
	const { amount, unit } =
		value % 3600 === 0 ? { amount: value / 3600, unit: 3600 } : splitSpan(value)
	return [amount, unit === 3600 ? 'ч' : unit === 60 ? 'мин' : 'с']
}
function removeAlternative() {
	const current = selected.value
	if (current && 'triggers' in current && removing.value != null)
		current.triggers.splice(removing.value, 1)
	removing.value = undefined
}
</script>
<template>
	<template v-if="page?.kind === 'addCondition'">
		<div>
			<FormPageLink
				@click="emit('enter', step('time', field, undefined, group), true)"
				><span class="event-label"
					><UiIcon name="clock" :size="18" />Время действия</span
				></FormPageLink
			>
			<FormPageLink
				@click="emit('enter', step('condition', field, undefined, group), true)"
				><span class="event-label"
					><UiIcon name="trigger-event" :size="18" />Событие</span
				></FormPageLink
			>
			<FormPageLink
				v-if="group == null"
				@click="emit('enter', step('conditionGroup', field), true)"
				><span class="event-label"
					><UiIcon name="trigger-group" :size="18" />Группа условий</span
				></FormPageLink
			>
		</div>
	</template>
	<template v-else-if="page && selected">
		<ConditionAmount
			v-if="'durationInSeconds' in selected"
			v-model="selected.durationInSeconds"
			time
			:invalid="!!problemAt(page.index!)"
		/>
		<template v-else-if="'triggers' in selected">
			<div
				v-for="(_, i) in selected.triggers"
				:key="i"
				:data-alternative="i"
				class="event-fields"
			>
				<div v-if="selected.triggers.length > 1" class="alternative">
					{{ i ? 'Или' : 'Любое из событий'
					}}<UiIconButton
						icon="trash-2"
						label="Удалить событие"
						size="sm"
						type="button"
						@click="removing = i"
					/>
				</div>
				<TriggerEventFields
					v-model="selected.triggers[i]"
					:catalog
					effect
					:problem="problemAt(page.index!, i)"
				/>
			</div>
			<ConditionAmount
				v-if="selected.triggers.some((t) => t.eventKind)"
				v-model="selected.eventCount"
				:invalid="problemAt(page.index!)?.control === 'count'"
			/>
			<ConfirmDialog
				v-if="removing != null"
				open
				focus-dialog
				:location="actionWindows.removeChoice"
				title="Удалить событие?"
				text="Остальные события останутся в этом счётчике."
				@close="removing = undefined"
				@confirm="removeAlternative"
			/>
		</template>
	</template>
	<UiFormSection
		v-else-if="parent"
		class="rule-list"
		:title="parent.rules.length ? 'Условия' : undefined"
	>
		<template v-if="parent.rules.length > 1" #aside>
			<UiSegmented
				label="Для завершения выполнить"
				:model-value="parent.mode"
				:options="modes"
				@update:model-value="parent.mode = $event === 'all' ? 'all' : 'any'"
			/>
		</template>
		<div v-if="parent.rules.length" class="conditions">
			<button
				v-for="(rule, i) in parent.rules"
				:key="i"
				type="button"
				class="condition"
				@click="emit('enter', step(ruleKind(rule), field, i, group))"
			>
				<UiIcon
					v-if="'rules' in rule"
					name="trigger-group"
					:size="18"
					first-line
				/>
				<span class="details">
					<template v-if="'rules' in rule">
						<strong>{{ rule.name || modeTitle(rule.mode) }}</strong>
						<small v-if="rule.name">{{ modeTitle(rule.mode) }}</small>
						<small v-if="!rule.rules.length">Нет условий</small>
					</template>
					<span class="leaves" :class="{ group: 'rules' in rule }">
						<span
							v-for="(leaf, index) in 'rules' in rule ? rule.rules : [rule]"
							:key="index"
							class="leaf"
						>
							<template v-for="(line, j) in eventLines(leaf)" :key="j">
								<small v-if="j">или</small>
								<span class="event-name">
									<UiIcon
										:name="line.icon"
										:size="'rules' in rule ? 16 : 18"
										first-line
									/>
									{{ line.text }}
								</span>
								<span v-if="!j" class="threshold">
									<strong>{{ threshold(leaf)[0] }}</strong>
									<span>{{ threshold(leaf)[1] }}</span>
								</span>
								<small v-if="line.hint">{{ line.hint }}</small>
							</template>
						</span>
					</span>
				</span>
				<UiProblemDot
					v-if="
						problemAt(i) ||
						('rules' in rule && problems.some((p) => p.group === i))
					"
				/>
				<UiIcon name="chevron-right" :size="16" />
			</button>
		</div>
		<p v-else-if="group == null" class="empty">
			Эффект действует, пока его не снимут.
		</p>
		<UiAddLink
			@click="emit('enter', step('addCondition', field, undefined, group))"
			>{{ parent.rules.length ? 'Добавить' : 'Добавить условие' }}</UiAddLink
		>
	</UiFormSection>
	<TriggerEventFields
		v-else-if="page"
		:model-value="rows[page.index!]"
		@update:model-value="emit('updateRow', page!.index!, $event)"
		:catalog
		:problem="problemAt(page.index!)"
	/>
	<template v-else>
		<UiFormSection :title="reward ? 'Когда выдать награду' : 'События'">
			<div>
				<FormPageLink
					v-for="(t, i) in rows"
					:key="i"
					:invalid="!!problemAt(i)"
					@click="emit('enter', step('trigger', field, i))"
				>
					<span class="event-label"
						><UiIcon :name="triggerIcon(t.eventKind)" :size="18" first-line />{{
							triggerName(t)
						}}</span
					>
					<template v-if="t.action" #value>{{
						triggerActionLabels[t.action]
					}}</template>
				</FormPageLink>
				<UiAddLink
					v-if="!reward"
					@click="emit('enter', step('trigger', field), true)"
					>Добавить событие</UiAddLink
				>
			</div>
		</UiFormSection>
		<template v-if="reward">
			<FormPageLink :invalid="compositionInvalid" @click="emit('composition')"
				>Состав награды<template #value>{{
					quantity(entries.length, 'изменение')
				}}</template></FormPageLink
			>
			<UiFormSection v-if="related.length" title="Что пропускают эффекты">
				<span v-for="(item, i) in related" :key="i" class="fact"
					><UiIcon name="trigger-skip" :size="18" />{{ item.name
					}}<small>{{ item.hint }}</small></span
				>
			</UiFormSection>
		</template>
	</template>
</template>
<style scoped>
.event-label,
.alternative,
.fact {
	display: flex;
	align-items: center;
	gap: var(--space-3);
	min-width: 0;
	overflow-wrap: anywhere;
}
.event-label .ui-icon,
.fact .ui-icon {
	color: var(--text-muted);
}
.alternative,
.fact {
	justify-content: space-between;
	font: var(--type-body-sm);
}
.fact small {
	margin-left: auto;
	text-align: right;
}
.event-fields {
	display: grid;
	grid-template-columns: minmax(0, 1fr);
	gap: var(--space-5);
}
.conditions {
	--icon-column: 30px;
	display: grid;
	min-width: 0;
	grid-template-columns:
		var(--icon-column) fit-content(15.75rem)
		max-content max-content minmax(0, 1fr) 18px 22px;
}
.condition,
.details,
.leaves,
.leaf,
.threshold {
	display: grid;
	grid-template-columns: subgrid;
	min-width: 0;
	column-gap: 0;
}
.condition,
.leaves,
.leaf,
.details > strong,
.details small {
	grid-column: 1/-1;
}
.condition {
	font: 600 16px/1.45 var(--font-body);
	align-items: center;
	padding: 15px 0;
	text-align: left;
	cursor: pointer;
	color: var(--text-muted);
}
.condition + .condition {
	border-top: 1px solid var(--border-subtle);
}
.condition:hover {
	background: var(--surface-page);
	border-radius: var(--radius-sm);
}
.condition > .ui-icon:last-child {
	grid-column: -2;
	justify-self: center;
}
.condition > .attention-dot {
	position: static;
	grid-column: -3;
}
.details {
	grid-column: 2/-3;
	row-gap: 3px;
}
.leaves.group {
	position: relative;
	margin-top: var(--space-2);
	row-gap: 10px;
}
.leaves.group::before {
	content: '';
	position: absolute;
	inset: 1px auto 1px -22px;
	width: 2px;
	border-radius: 1px;
	background: var(--border-default);
}
.leaf {
	align-items: baseline;
	row-gap: 3px;
}
.event-name,
.details > strong {
	font: 600 16px/1.45 var(--font-body);
	color: var(--text-strong);
	overflow-wrap: anywhere;
	min-width: 0;
}
.event-name {
	display: flex;
	align-items: baseline;
	grid-column: 1;
	margin-inline-start: calc(-1 * var(--icon-column));
	gap: calc(var(--icon-column) - 18px);
}
.group .event-name {
	margin-inline-start: 0;
	gap: var(--space-2);
	font: 500 15px/1.45 var(--font-body);
	color: var(--text-body);
}
.event-name .ui-icon {
	color: var(--text-muted);
}
.group .leaf small {
	padding-inline-start: calc(16px + var(--space-2));
}
.details small,
.empty {
	font: var(--type-body-sm);
	color: var(--text-muted);
	overflow-wrap: anywhere;
}
.threshold {
	grid-column: 2/4;
	align-items: baseline;
	margin-inline-start: var(--space-4);
	white-space: nowrap;
	font: 500 15px/1.45 var(--font-body);
	font-variant-numeric: tabular-nums;
}
.threshold strong {
	justify-self: end;
	font-weight: 600;
	color: var(--text-strong);
}
.threshold > span {
	padding-inline-start: 5px;
}
@container (width<400px) {
	.conditions {
		--icon-column: 26px;
		grid-template-columns:
			var(--icon-column) fit-content(12rem)
			max-content max-content minmax(0, 1fr) 12px 18px;
	}
	.threshold {
		margin-inline-start: 10px;
	}
	.leaves.group::before {
		left: -18px;
	}
	.condition,
	.details > strong,
	.event-name,
	.group .event-name,
	.threshold {
		font-size: 14px;
	}
}
</style>
