<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, ref, useId } from 'vue'
import type { ActionPreview, FormProblem, FormRow } from './formDialog'
import type { ResourceActionRow } from '../api-facade/contracts'
import {
	actionInput,
	actionProblem,
	type ActionDraft,
	type GroupDraft,
} from '../utils/actionDraft'
import { parseActions, parsedRows } from '../utils/formRows'
import { choiceRule, groupTitle } from '../utils/applyMode'
import { entryChange, withPointUnit } from '../utils/formatResource'
import { useAdminCatalogStore } from '../stores/adminCatalogStore'
import { useResourcesStore } from '../stores/resourcesStore'
import { actionWindows } from '../interface/application'
import RowsEditor from './RowsEditor.vue'
import ChangeList from './ChangeList.vue'
import ConfirmDialog from './ConfirmDialog.vue'
import UiIcon from './ui/UiIcon.vue'
import UiIconButton from './ui/UiIconButton.vue'
import UiButton from './ui/UiButton.vue'
import UiInput from './ui/UiInput.vue'
import UiSwitch from './ui/UiSwitch.vue'
import UiBadge from './ui/UiBadge.vue'
import UiAddLink from './ui/UiAddLink.vue'

const UseDialog = defineAsyncComponent(() => import('./UseDialog.vue'))
const draft = defineModel<ActionDraft>({ required: true })
const {
	label,
	defaultAction = 'add',
	title,
	settings,
	problem,
} = defineProps<{
	label: string
	defaultAction?: 'add' | 'remove'
	title?: string
	settings?: ActionPreview
	problem?: FormProblem
}>()
const store = useAdminCatalogStore()
const resources = useResourcesStore()
const fixed = ref(!draft.value.always.length)
const open = ref('')
const config = ref('')
const showName = ref(false)
const preview = ref(false)
const drop = ref<{ id: string; desc: string; note?: string }>()
const prefix = useId()
const keys = new WeakMap<object, string>()
let serial = 0
function keyOf(row: object) {
	if (!keys.has(row)) keys.set(row, prefix + '-' + ++serial)
	return keys.get(row)!
}
function named(row: ResourceActionRow) {
	const resourceName = store.targets[row.resourceType].find(
		(t) => t.id === row.resourceId,
	)?.name
	return withPointUnit({ ...row, resourceName }, resources.pointTypes)
}
const changes = (rows: FormRow[]) =>
	rows.map((r) => {
		const action = parsedRows(parseActions([r]))[0]
		return action ? entryChange(named(action)) : { text: 'Заполни действие' }
	})
const subject = computed(() => {
	const input = actionInput(draft.value)
	return {
		...input,
		entries: input.entries.map((row, i) => ({ ...named(row), entryId: i + 1 })),
		title: title || label || 'Как у игрока',
		text: label,
		action: 'Готово',
		conditions: settings?.conditions ?? [],
		wheelCost: settings?.wheelCost,
	}
})
const rule = (g: GroupDraft) => choiceRule({ min: +g.min, max: +g.max })
async function locate(id: string, focus = false) {
	await nextTick()
	const el = document.getElementById(id)
	el?.scrollIntoView({ block: 'nearest' })
	if (focus) el?.querySelector('input')?.focus({ preventScroll: true })
}
function show(id: string, focus = false) {
	open.value = open.value === id ? '' : id
	if (open.value) void locate(id, focus)
}
function configure(g: GroupDraft, focus = false) {
	const id = keyOf(g)
	config.value = config.value === id ? '' : id
	showName.value = !!g.name.trim()
	if (config.value) void locate(id, focus)
}
function addGroup() {
	const groups = draft.value.groups
	groups.push({ name: '', min: '1', max: '1', options: [] })
	open.value = ''
	configure(groups[groups.length - 1], true)
}
function addOption(g: GroupDraft) {
	const item = store.targets.item[0]
	const target = item ?? store.targets.points.find((p) => !p.isShared)
	g.options.push({
		name: '',
		rows: [
			{
				kind: item ? 'item' : 'points',
				targetId: String(target?.id ?? ''),
				action: defaultAction,
				amount: '1',
				target: 'self',
			},
		],
	})
	if (+g.max <= g.options.length && +g.min <= +g.max) config.value = ''
	show(keyOf(g.options[g.options.length - 1]), true)
}
function remove() {
	const groups = draft.value.groups
	for (const list of [groups, ...groups.map((g) => g.options)]) {
		const index = list.findIndex((row) => keyOf(row) === drop.value?.id)
		if (index !== -1) {
			list.splice(index, 1)
			break
		}
	}
	drop.value = undefined
}
</script>
<template>
	<div class="editor-parts">
		<h3 v-if="label" class="kicker">{{ label }}</h3>

		<div class="always">
			<button
				class="fixed-line"
				type="button"
				aria-label="Изменить обязательные действия"
				:aria-expanded="fixed"
				@click="fixed = !fixed"
			>
				<UiIcon :name="fixed ? 'chevron-down' : 'chevron-right'" :size="17" />
				<span class="kicker">Выполняется всегда</span>
				<ChangeList
					control
					v-if="!fixed && draft.always.length"
					:changes="changes(draft.always)"
				/>
				<span v-else-if="!fixed" class="meta">Нет действий</span>
				<UiIcon v-if="!fixed" class="edit-fixed" name="pencil" :size="16" />
			</button>
			<RowsEditor
				v-if="fixed"
				v-model="draft.always"
				variant="action"
				:default-action
				label=""
				add-label="Действие"
				:problem="problem?.group == null ? problem : undefined"
			/>
		</div>
		<section
			v-for="(g, i) in draft.groups"
			:key="keyOf(g)"
			:id="keyOf(g)"
			class="group"
			:class="{ warn: problem?.group === i && problem.option == null }"
		>
			<div class="group-title">
				<button
					type="button"
					class="group-label"
					:aria-expanded="config === keyOf(g)"
					@click="configure(g)"
				>
					<span v-if="g.name.trim()" class="kicker"
						>Группа выбора {{ i + 1 }}</span
					>
					<strong>{{ groupTitle(draft.groups, i) || 'Группа выбора' }}</strong>
				</button>
				<div class="actions">
					<button
						type="button"
						v-if="config !== keyOf(g)"
						class="edit-rule"
						@click="configure(g)"
						:aria-label="'Изменить правило группы ' + (g.name.trim() || i + 1)"
					>
						<UiBadge
							:tone="
								problem?.group === i && problem.option == null
									? 'danger'
									: 'accent'
							"
							>{{ rule(g) }}</UiBadge
						>
					</button>
					<UiIconButton
						type="button"
						:label="'Настроить группу ' + (g.name.trim() || i + 1)"
						size="sm"
						:icon="config === keyOf(g) ? 'chevron-up' : 'settings'"
						@click="configure(g, true)"
					/>
					<UiIconButton
						type="button"
						size="sm"
						icon="trash-2"
						:label="'Удалить группу ' + (g.name.trim() || i + 1)"
						@click="
							drop = {
								id: keyOf(g),
								desc: g.name.trim()
									? 'группу «' + g.name.trim() + '»'
									: 'группу ' + (i + 1),
								note: 'Вместе с ней удалятся все варианты этой группы.',
							}
						"
					/>
				</div>
			</div>
			<div v-if="config === keyOf(g)" class="group-setup">
				<UiAddLink v-if="!showName" class="add-name" @click="showName = true"
					>Название группы</UiAddLink
				>
				<UiInput
					v-else
					v-model="g.name"
					:auto-focus="!g.name.trim()"
					sub
					label="Название группы"
					:max-length="128"
					placeholder="Например, Снаряжение"
				/>
				<UiInput
					v-model="g.min"
					sub
					numeric
					label="Мин."
					:max-length="10"
					:invalid="!/^\d+$/.test(g.min) || +g.min > +g.max"
				/>
				<UiInput
					v-model="g.max"
					sub
					numeric
					label="Макс."
					:max-length="10"
					:invalid="
						!/^\d+$/.test(g.max) || +g.max < 1 || +g.max > g.options.length
					"
				/>
				<div class="span statusline">
					<UiSwitch
						:model-value="g.min !== '' && +g.min === 0"
						@update:model-value="g.min = $event ? '0' : '1'"
						>Можно пропустить</UiSwitch
					>
					<span>{{ rule(g) }}</span>
				</div>
			</div>
			<div class="option-box">
				<section
					v-for="(o, k) in g.options"
					:key="keyOf(o)"
					class="option"
					:class="{
						expanded: open === keyOf(o),
						warn: problem?.group === i && problem.option === k,
					}"
					:id="keyOf(o)"
				>
					<div class="option-top">
						<button
							type="button"
							class="option-title"
							@click="show(keyOf(o))"
							:aria-expanded="open === keyOf(o)"
							:aria-label="'Изменить вариант ' + (o.name || k + 1)"
						>
							<UiIcon
								:name="open === keyOf(o) ? 'chevron-down' : 'chevron-right'"
								:size="17"
							/>
							<span
								v-if="o.name || open === keyOf(o) || o.rows.length !== 1"
								class="option-name"
								>{{ o.name || 'Вариант ' + (k + 1) }}</span
							>
							<ChangeList
								control
								v-if="open !== keyOf(o)"
								:changes="changes(o.rows)"
							/>
						</button>
						<UiIconButton
							type="button"
							size="sm"
							icon="x"
							:label="'Удалить вариант ' + (o.name || k + 1)"
							@click="
								drop = {
									id: keyOf(o),
									desc: o.name
										? 'вариант «' + o.name + '»'
										: 'вариант ' + (k + 1),
								}
							"
						/>
					</div>
					<div v-if="open === keyOf(o)" class="option-body">
						<UiInput
							v-model="o.name"
							sub
							label="Название варианта"
							placeholder="Необязательно для одного действия"
							:invalid="o.rows.length > 1 && !o.name.trim()"
							:max-length="128"
						/>
						<RowsEditor
							v-model="o.rows"
							variant="action"
							:default-action
							label=""
							add-label="Действие"
							:problem="
								problem?.group === i && problem.option === k
									? problem
									: undefined
							"
						/>
					</div>
				</section>
			</div>
			<UiAddLink @click="addOption(g)">Вариант</UiAddLink>
		</section>
		<div class="add-group">
			<UiButton
				type="button"
				icon="plus"
				variant="outline"
				size="sm"
				@click="addGroup"
				>Группа выбора</UiButton
			>

			<UiButton
				v-if="draft.groups.length || draft.always.length"
				type="button"
				variant="ghost"
				size="sm"
				icon="eye"
				:disabled="!!actionProblem(draft)"
				@click="preview = true"
				>Как у игрока</UiButton
			>
		</div>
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
		:text="drop.note ?? 'Все действия варианта будут удалены.'"
		@close="drop = undefined"
		@confirm="remove"
	/>
	<UseDialog
		v-if="preview"
		preview
		:location="actionWindows.preview"
		:subject
		@confirm="preview = false"
		@close="preview = false"
	/>
</template>
<style scoped>
.editor-parts {
	container-type: inline-size;
	min-width: 0;
}
button:not(.ui-button, .ui-icon-button, .ui-add-link) {
	cursor: pointer;
	background: none;
	border: 0;
	color: inherit;
	padding: 0;
}
.kicker {
	font: 700 var(--fs-12)/1.2 var(--font-display);
	letter-spacing: var(--tracking-label);
	color: var(--text-muted);
	text-transform: uppercase;
}
.actions,
.statusline,
.option-title,
.option-top,
.group-title,
.add-group {
	display: flex;
	align-items: center;
	gap: 8px;
}
.statusline,
.group-title,
.add-group {
	justify-content: space-between;
	flex-wrap: wrap;
}
.meta,
.statusline {
	font: var(--type-body-sm);
	color: var(--text-muted);
}
.warn > .option-top .option-name,
.warn > .group-title strong {
	color: var(--danger-text);
}
.fixed-line > .change-list {
	max-width: 100%;
}
.group,
.add-group {
	border-top: 1px solid var(--border-subtle);
	margin-top: 14px;
	padding-top: 16px;
}
.add-group {
	padding-bottom: 6px;
}
.group-title {
	flex-wrap: wrap;
	margin-bottom: 10px;
}
.group-label {
	display: flex;
	flex-direction: column;
	align-items: flex-start;
	gap: 4px;
	text-align: left;
	overflow-wrap: anywhere;
	min-width: 0;
	flex: 1 1 155px;
}
.group-label:hover strong {
	text-decoration: underline;
	text-underline-offset: 4px;
	text-decoration-color: var(--accent);
}
.group-label strong {
	font: 600 var(--fs-18)/1.3 var(--font-body);
}
.actions {
	gap: 3px;
	flex-wrap: wrap;
}
.actions .ui-badge {
	margin-right: 5px;
}
.add-name {
	align-self: center;
	justify-self: start;
}
.group-setup {
	display: grid;
	grid-template-columns: minmax(0, 1fr) 80px 80px;
	gap: 12px;
	padding: 6px 0 16px;
}
.span {
	grid-column: 1/-1;
}
.statusline {
	flex-wrap: wrap;
}
.statusline .ui-switch {
	color: var(--text-body);
	font: 500 14px/24px var(--font-body);
}
.option-box {
	border-block: 1px solid var(--border-subtle);
	margin-bottom: 4px;
}
.option-box:empty {
	border: 0;
}
.option + .option {
	border-top: 1px solid var(--border-subtle);
}
.option-top {
	min-height: 44px;
}
.option-top:hover {
	background: var(--surface-sunken);
}
button.option-title {
	flex: 1;
	min-width: 0;
	min-height: 44px;
	text-align: left;
	position: relative;
	padding: 8px 0 8px 28px;
	gap: 6px 14px;
	flex-wrap: wrap;
}
.option-name {
	overflow-wrap: anywhere;
	color: var(--text-strong);
	font: var(--form-control-font);
}
.option-title > .ui-icon {
	position: absolute;
	left: 2px;
	top: 14px;
	color: var(--text-muted);
}
.option-title .change-list {
	min-width: 0;
	max-width: 100%;
}
.option-top > .ui-icon-button {
	flex: none;
}
.option-body {
	padding: 6px 0 8px 28px;
	display: flex;
	flex-direction: column;
	gap: 12px;
}
.expanded .option-title > .ui-icon,
.expanded .option-name {
	color: var(--amber-700);
}
[data-theme='dark'] .expanded .option-title > .ui-icon,
[data-theme='dark'] .expanded .option-name {
	color: var(--accent);
}
.editor-parts section[id],
.always {
	scroll-margin: 12px;
}
.always > .ui-form-section {
	gap: 9px;
	margin-top: 8px;
}
.fixed-line {
	display: flex;
	align-items: center;
	width: 100%;
	text-align: left;
	gap: 6px 12px;
	flex-wrap: wrap;
	min-height: 32px;
}
.fixed-line .kicker {
	color: var(--text-body);
}
.fixed-line .ui-icon {
	color: var(--text-muted);
}
.fixed-line .edit-fixed {
	margin-left: auto;
	margin-right: 8px;
}
.fixed-line:hover .kicker {
	color: var(--text-strong);
}
@container (max-width:440px) {
	.option-body {
		padding-left: 0;
	}
	.group-setup {
		grid-template-columns: 1fr 1fr;
	}
	.group-setup > :first-child {
		grid-column: 1/-1;
	}
}
</style>
