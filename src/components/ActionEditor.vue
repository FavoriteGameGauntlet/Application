<script setup lang="ts">
import { computed, nextTick, ref, useId, useTemplateRef } from 'vue'
import type { FormProblem, FormRow } from './formDialog'
import type { ActionDraft, GroupDraft, OptionDraft } from '../utils/actionDraft'
import { parseActions, parsedRows } from '../utils/formRows'
import { nameMaxLength } from '../constants/nameLimits'
import { groupTitle } from '../utils/applyMode'
import { entryChange } from '../utils/formatResource'
import { quantity } from '../utils/quantity'
import { useActionLabels } from '../composables/useActionLabels'
import { actionWindows } from '../interface/application'
import RowsEditor from './RowsEditor.vue'
import ActionOptionLine from './ActionOptionLine.vue'
import ConfirmDialog from './ConfirmDialog.vue'
import UiIcon from './ui/UiIcon.vue'
import UiIconButton from './ui/UiIconButton.vue'
import UiInput from './ui/UiInput.vue'
import UiSwitch from './ui/UiSwitch.vue'
import UiSegmented from './ui/UiSegmented.vue'
import UiAddLink from './ui/UiAddLink.vue'
import UiFormSection from './ui/UiFormSection.vue'

const draft = defineModel<ActionDraft>({ required: true })
const { defaultAction = 'add', problem } = defineProps<{
	defaultAction?: 'add' | 'remove'
	problem?: FormProblem
}>()
const warning = computed(() => (problem?.missing ? undefined : problem))
const named = useActionLabels()
const changes = (rows: FormRow[]) =>
	rows.map((r) => {
		const action = parsedRows(parseActions([r]))[0]
		return action ? entryChange(named(action)) : { text: 'Заполни действие' }
	})
const root = useTemplateRef<HTMLElement>('root')
const open = ref('')
const config = ref('')
const prefix = useId()
const keys = new WeakMap<object, string>()
let serial = 0
function keyOf(row: object) {
	if (!keys.has(row)) keys.set(row, prefix + '-' + ++serial)
	return keys.get(row)!
}
const modes = [
	{ value: 'one', label: 'Один' },
	{ value: 'multi', label: 'Несколько' },
]
function setMode(g: GroupDraft, multi: boolean) {
	if (g.multiple === multi) return
	if (!multi) {
		if (+g.min > 0) g.previousMin = g.min
		if (+g.max > 1) g.previousMax = g.max
	}
	g.multiple = multi
	if (g.min !== '0') g.min = multi ? (g.previousMin ?? '1') : '1'
	g.max = multi ? (g.previousMax ?? String(Math.max(2, g.options.length))) : '1'
}
function skip(g: GroupDraft, value: boolean) {
	if (value && g.multiple && +g.min > 0) g.previousMin = g.min
	g.min = value ? '0' : g.multiple ? (g.previousMin ?? '1') : '1'
}
function rule(g: GroupDraft) {
	if (!g.options.length) return 'Нет вариантов'
	if (!g.min || !+g.max || +g.min > +g.max || +g.max > g.options.length)
		return 'Проверь границы'
	if (!+g.min) return +g.max === 1 ? 'Один или ни одного' : 'До ' + g.max
	if (g.min === g.max)
		return +g.max === 1
			? 'Один вариант'
			: 'Ровно ' + quantity(+g.max, 'вариант')
	return 'От ' + g.min + ' до ' + g.max
}
async function locate(id: string, selector?: string) {
	await nextTick()
	const section = id ? document.getElementById(id) : root.value
	section?.scrollIntoView({ block: 'nearest' })
	if (selector) section?.querySelector<HTMLElement>(selector)?.focus()
}
function toggle(o: OptionDraft) {
	open.value = open.value === keyOf(o) ? '' : keyOf(o)
	if (open.value) void locate(open.value)
}
function configure(g: GroupDraft) {
	config.value = config.value === keyOf(g) ? '' : keyOf(g)
	if (config.value) void locate('rules-' + config.value)
}
function addOption(g: GroupDraft) {
	g.options.push({
		name: '',
		rows: [
			{
				kind: 'item',
				targetId: '',
				action: defaultAction,
				amount: '1',
				target: 'self',
			},
		],
	})
	open.value = keyOf(g.options[g.options.length - 1])
	if (+g.max <= g.options.length && +g.min <= +g.max) config.value = ''
	void locate(open.value, '.resource-field')
}
function addGroup() {
	const groups = draft.value.groups
	groups.push({ name: '', min: '1', max: '1', multiple: false, options: [] })
	addOption(groups[groups.length - 1])
}
function focusProblem() {
	const g =
		problem?.group != null ? draft.value.groups[problem.group] : undefined
	const option =
		g && problem?.option != null ? g.options[problem.option] : undefined
	if (g && !option) {
		if (!g.options.length) return locate(keyOf(g), '.add-option')
		config.value = keyOf(g)
		return locate('rules-' + config.value, '.range .ui-input--error input')
	}
	if (option) open.value = keyOf(option)
	const rows = option?.rows ?? draft.value.always
	const i = problem?.row
	const field =
		i == null
			? '.ui-add-link'
			: '.entry:nth-child(' +
				(i + 1) +
				') ' +
				(problem?.cell === 'amount'
					? 'input'
					: rows[i]?.kind
						? '.resource-field'
						: '.type-field')
	return locate(option ? keyOf(option) : prefix + '-always', field)
}
defineExpose({ focusProblem })
const drop = ref<{ group: GroupDraft; option?: OptionDraft; desc: string }>()
function confirm(group: GroupDraft, i: number, option?: OptionDraft) {
	const name = (option ?? group).name.trim()
	drop.value = {
		group,
		option,
		desc:
			(option ? 'вариант' : 'группу') +
			(name ? ' «' + name + '»' : ' ' + (i + 1)),
	}
}
function remove() {
	if (!drop.value) return
	const { group, option } = drop.value
	const list = option ? group.options : draft.value.groups
	const index = list.findIndex((v) => v === (option ?? group))
	drop.value = undefined
	if (index < 0) return
	list.splice(index, 1)
	const next = list[index] ?? list[index - 1]
	if (next) void locate(keyOf(next), option ? '.option-toggle' : '.configure')
	else
		void locate(
			option ? keyOf(group) : '',
			option ? '.add-option' : '.add-list',
		)
}
</script>
<template>
	<div class="editor" ref="root">
		<div :id="prefix + '-always'">
			<RowsEditor
				v-model="draft.always"
				variant="action"
				:default-action
				label="Всегда"
				add-label="Действие"
				:problem="warning?.group == null ? warning : undefined"
			/>
		</div>
		<UiFormSection
			v-for="(g, i) in draft.groups"
			:key="keyOf(g)"
			:id="keyOf(g)"
			class="group"
			:title="groupTitle(draft.groups, i) || 'Группа выбора'"
			:invalid="warning?.group === i"
		>
			<template #aside>
				<div class="rule-actions">
					<span v-if="config !== keyOf(g)">{{ rule(g) }}</span>
					<UiIconButton
						type="button"
						class="configure"
						:aria-expanded="config === keyOf(g)"
						:label="'Настроить группу ' + (g.name.trim() || i + 1)"
						size="sm"
						:icon="config === keyOf(g) ? 'chevron-up' : 'sliders-horizontal'"
						@click="configure(g)"
					/>
					<UiIconButton
						type="button"
						size="sm"
						icon="trash-2"
						:label="'Удалить группу ' + (g.name.trim() || i + 1)"
						@click="confirm(g, i)"
					/>
				</div>
			</template>
			<div v-if="config === keyOf(g)" class="setup" :id="'rules-' + keyOf(g)">
				<UiInput
					v-model="g.name"
					sub
					label="Название группы"
					placeholder="Необязательно"
					:max-length="nameMaxLength"
				/>
				<div class="settings">
					<UiSegmented
						label="Сколько вариантов выбрать"
						:options="modes"
						:model-value="g.multiple ? 'multi' : 'one'"
						@update:model-value="setMode(g, $event === 'multi')"
					/>
					<UiSwitch
						:model-value="g.min === '0'"
						@update:model-value="skip(g, $event)"
						label="Можно пропустить"
						control-label="Можно пропустить"
					/>
				</div>
				<div v-if="g.multiple" class="range">
					<UiInput
						v-if="g.min !== '0'"
						:model-value="g.min"
						@update:model-value="
							g.min = $event.replace(/\D/g, '').replace(/^0+/, '')
						"
						numeric
						sub
						label="Минимум"
						:invalid="!+g.min || (+g.max > 0 && +g.min > +g.max)"
					/>
					<UiInput
						:model-value="g.max"
						@update:model-value="
							g.max = $event.replace(/\D/g, '').replace(/^0+(?=\d)/, '')
						"
						numeric
						sub
						label="Максимум"
						:invalid="!+g.max || +g.max > g.options.length"
					/>
				</div>
			</div>
			<div>
				<section
					v-for="(o, k) in g.options"
					:key="keyOf(o)"
					:id="keyOf(o)"
					class="option"
					:class="{ warn: warning?.group === i && warning.option === k }"
				>
					<div class="option-top">
						<button
							class="option-toggle"
							type="button"
							@click="toggle(o)"
							:aria-expanded="open === keyOf(o)"
						>
							<UiIcon
								:name="open === keyOf(o) ? 'chevron-down' : 'chevron-right'"
								:size="16"
							/>
							<span v-if="open === keyOf(o)">{{
								o.name.trim() || 'Вариант ' + (k + 1)
							}}</span>
							<ActionOptionLine
								v-else
								:name="o.name.trim()"
								:changes="changes(o.rows)"
								control
							/>
							<UiIcon
								v-if="
									warning?.group === i &&
									warning.option === k &&
									open !== keyOf(o)
								"
								name="alert-triangle"
								:size="16"
							/>
						</button>
						<UiIconButton
							type="button"
							size="sm"
							icon="trash-2"
							:label="'Удалить вариант ' + (o.name.trim() || k + 1)"
							@click="confirm(g, k, o)"
						/>
					</div>
					<div v-if="open === keyOf(o)" class="option-body">
						<UiInput
							v-model="o.name"
							sub
							label="Название варианта"
							placeholder="Необязательно"
							:max-length="nameMaxLength"
						/>
						<RowsEditor
							v-model="o.rows"
							variant="action"
							keep-last
							:default-action
							label=""
							add-label="Действие"
							:problem="
								warning?.group === i && warning.option === k
									? warning
									: undefined
							"
						/>
					</div>
				</section>
			</div>
			<UiAddLink class="add-option" @click="addOption(g)">Вариант</UiAddLink>
		</UiFormSection>
		<UiAddLink class="add-list" @click="addGroup">Группа выбора</UiAddLink>
		<UiSwitch
			v-if="
				!draft.groups.length &&
				(draft.skipMissing ||
					draft.always.some(
						(r) =>
							r.action === 'remove' &&
							(r.kind === 'effect' || r.kind === 'perk') &&
							r.targetId !== 'pick',
					))
			"
			v-model="draft.skipMissing"
			>Пропускать снятие отсутствующего перка или эффекта</UiSwitch
		>
	</div>
	<ConfirmDialog
		v-if="drop"
		open
		:location="actionWindows.removeChoice"
		:title="'Удалить ' + drop.desc + '?'"
		:text="
			drop.option
				? 'Все действия варианта будут удалены.'
				: 'Вместе с группой удалятся все её варианты.'
		"
		@close="drop = undefined"
		@confirm="remove"
	/>
</template>
<style scoped>
.editor {
	display: flex;
	flex-direction: column;
	container-type: inline-size;
	gap: var(--space-4);
	min-width: 0;
}
.group {
	padding-top: 10px;
	border-top: 1px solid var(--border-subtle);
	gap: 6px;
}
.group :deep(.ui-form-section__head) {
	flex-wrap: wrap;
}
.group :deep(.ui-form-section__title) {
	line-height: 1.35;
	overflow-wrap: anywhere;
}
.add-option {
	margin-left: 20px;
}
.add-list {
	margin-top: -4px;
}
.option,
.group,
.setup {
	scroll-margin: 12px;
}
.rule-actions,
.settings,
.range,
.option-top,
.option-toggle {
	display: flex;
	align-items: center;
}
.rule-actions {
	gap: 4px;
	font: var(--type-body-sm);
	color: var(--text-muted);
}
.rule-actions span {
	margin-right: 6px;
}
.settings {
	gap: 10px 24px;
	flex-wrap: wrap;
}
.settings .ui-switch {
	font: var(--form-control-font);
}
.range {
	gap: 12px;
}
.range > * {
	width: 120px;
	min-width: 0;
}
.setup {
	display: grid;
	gap: 12px;
	padding: 4px 0 12px;
	border-bottom: 1px solid var(--border-subtle);
}
.option + .option {
	border-top: 1px solid var(--border-subtle);
}
.option-top:hover {
	background: var(--surface-sunken);
	border-radius: var(--radius-sm);
}
.option-toggle {
	flex: 1;
	min-width: 0;
	min-height: 44px;
	text-align: left;
	padding: 8px 0 8px 2px;
	gap: 10px;
	border-radius: var(--radius-sm);
	cursor: pointer;
	font: var(--form-control-font);
	color: var(--text-strong);
	overflow-wrap: anywhere;
}
.option-toggle > .ui-icon {
	flex: none;
	color: var(--text-muted);
}
.option-toggle .option-line {
	justify-content: flex-start;
	gap: 6px 9px;
}
.option-top > .ui-icon-button {
	flex: none;
}
.option-body {
	margin: 4px 0 14px 10px;
	padding-left: 17px;
	border-left: 1px solid var(--border-default);
	display: flex;
	flex-direction: column;
	gap: 12px;
}
.warn .option-toggle,
.warn .option-toggle > .ui-icon {
	color: var(--danger-text);
}
@container (width < 535px) {
	.option-body {
		margin-left: 0;
		padding-left: 0;
		border-left: none;
	}
	.settings {
		gap: 12px;
	}
}
@container (width < 330px) {
	.group :deep(.ui-form-section__head) {
		gap: 4px;
	}
	.group :deep(.ui-form-section__aside) {
		width: 100%;
	}
	.rule-actions span {
		margin-right: auto;
	}
	.rule-actions {
		justify-content: flex-end;
	}
}
</style>
