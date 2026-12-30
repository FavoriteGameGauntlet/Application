<script setup lang="ts">
import { computed } from 'vue'
import { step, type Page } from '../composables/useFormPages'
import { useActionLabels } from '../composables/useActionLabels'
import type { ActionDraft, GroupDraft } from '../utils/actionDraft'
import type { FormProblem, FormRow } from './formDialog'
import { parseActions, parsedRows } from '../utils/formRows'
import { entryChange } from '../utils/formatResource'
import { quantity } from '../utils/quantity'
import { actionPages } from '../interface/application'
import RowsEditor from './RowsEditor.vue'
import ActionOptionLine from './ActionOptionLine.vue'
import FormPageLink from './FormPageLink.vue'
import UiAddLink from './ui/UiAddLink.vue'
import UiFormSection from './ui/UiFormSection.vue'
import UiInput from './ui/UiInput.vue'
import UiSwitch from './ui/UiSwitch.vue'
const draft = defineModel<ActionDraft>({ required: true })
const { field, page, problems } = defineProps<{
	field: string
	page?: Page
	defaultAction?: 'add' | 'remove'
	problems: FormProblem[]
}>()
defineEmits<{ enter: [ReturnType<typeof step>, boolean?] }>()
const canSkipRemoval = computed(() => {
	const eligible = (r: FormRow) =>
		r.action === 'remove' &&
		['item', 'perk', 'effect'].includes(r.kind) &&
		r.targetId !== 'pick' &&
		(!['sourceEntries', 'targetEntries'].includes(field) ||
			r.target !== 'self' ||
			!!r.recipients)
	return (
		draft.value.always.some(eligible) ||
		draft.value.groups.some((g) => g.options.some((o) => o.rows.some(eligible)))
	)
})
const named = useActionLabels()
const changes = (rows: FormRow[]) =>
	rows.map((r) => {
		const action = parsedRows(parseActions([r]))[0]
		return action ? entryChange(named(action)) : { text: 'Заполни действие' }
	})
const group = computed(() =>
	page?.kind === 'group' ? draft.value.groups[page.index!] : undefined,
)
const option = computed(() =>
	page?.kind === 'option'
		? draft.value.groups[page.group!].options[page.index!]
		: undefined,
)
const row = computed(() =>
	page?.kind === 'action' ? draft.value.always[page.index!] : undefined,
)
const requiredProblem = (index: number) =>
	problems.find((p) => p.group == null && p.row === index)
const actionError = computed(() => {
	const problem = requiredProblem(page?.index ?? -1)
	return problem ? { ...problem, row: 0 } : undefined
})
const boundProblem = computed(() =>
	problems.find((p) => p.group === page?.index && p.bound),
)
function rule(g: GroupDraft) {
	if (!g.options.length) return 'Нет вариантов'
	const lo = Number(g.min),
		hi = Number(g.max)
	if (!g.min || !hi || lo > hi || hi > g.options.length)
		return 'Проверь границы'
	if (!lo)
		return hi === 1 ? 'Один или ни одного' : 'До ' + hi + ', можно пропустить'
	if (lo === hi)
		return hi === 1
			? g.options.length === 1
				? 'Один вариант'
				: 'Один из ' + g.options.length
			: 'Ровно ' + quantity(hi, 'вариант')
	return 'От ' + lo + ' до ' + hi
}
</script>
<template>
	<div class="editor">
		<template v-if="!page">
			<UiFormSection v-if="draft.always.length" title="Всегда">
				<div>
					<FormPageLink
						v-for="(r, i) in draft.always"
						:key="i"
						:invalid="!!requiredProblem(i)"
						@click="$emit('enter', step('action', field, i))"
					>
						<ActionOptionLine name="" :changes="changes([r])" control />
					</FormPageLink>
				</div>
			</UiFormSection>
			<UiFormSection
				:title="
					draft.groups.length
						? 'На выбор'
						: !draft.always.length
							? 'При использовании'
							: undefined
				"
			>
				<div v-if="draft.groups.length">
					<FormPageLink
						v-for="(g, i) in draft.groups"
						:key="i"
						:invalid="problems.some((p) => p.group === i)"
						@click="$emit('enter', step('group', field, i))"
					>
						<span class="editor__summary"
							><span>{{ g.name.trim() || rule(g) }}</span
							><small v-if="g.name.trim()">{{ rule(g) }}</small></span
						>
						<span class="editor__choices">
							<span v-for="(o, k) in g.options" :key="k" class="editor__choice">
								<span v-if="o.name.trim()">{{ o.name.trim() }}</span>
								<ActionOptionLine
									v-else
									name=""
									:changes="changes(o.rows)"
									control
								/>
							</span>
						</span>
					</FormPageLink>
				</div>
				<UiAddLink @click="$emit('enter', step('add', field))"
					>Добавить</UiAddLink
				>
			</UiFormSection>
			<UiSwitch v-if="canSkipRemoval" v-model="draft.skipMissing"
				>Пропускать снятие, если ресурса не хватает</UiSwitch
			>
		</template>
		<div v-else-if="page.kind === 'add'">
			<FormPageLink @click="$emit('enter', step('action', field), true)"
				>{{ actionPages.action.label
				}}<small>Применяется каждый раз</small></FormPageLink
			>
			<FormPageLink @click="$emit('enter', step('group', field), true)"
				>Выбор игрока<small>Один или несколько вариантов</small></FormPageLink
			>
		</div>
		<template v-else-if="group">
			<UiFormSection title="Сколько вариантов можно выбрать">
				<div class="editor__range">
					<UiInput
						v-model="group.min"
						sub
						numeric
						compact
						label="Минимум"
						data-bound="min"
						:invalid="boundProblem?.bound === 'min'"
					/>
					<UiInput
						v-model="group.max"
						sub
						numeric
						compact
						label="Максимум"
						data-bound="max"
						:invalid="boundProblem?.bound === 'max'"
					/>
				</div>
			</UiFormSection>
			<UiFormSection title="Варианты">
				<div v-if="group.options.length">
					<FormPageLink
						v-for="(o, i) in group.options"
						:key="i"
						:invalid="
							problems.some((p) => p.group === page.index && p.option === i)
						"
						@click="$emit('enter', step('option', field, i, page.index))"
					>
						<ActionOptionLine
							:name="o.name.trim()"
							:changes="changes(o.rows)"
							control
						/>
					</FormPageLink>
				</div>
				<UiAddLink
					@click="
						$emit('enter', step('option', field, undefined, page.index), true)
					"
					>Добавить вариант</UiAddLink
				>
			</UiFormSection>
		</template>
		<RowsEditor
			v-else-if="option"
			v-model="option.rows"
			variant="action"
			:default-action
			label=""
			add-label="Добавить действие"
			:problems="
				problems.filter(
					(p) => p.group === page.group && p.option === page.index,
				)
			"
		/>
		<RowsEditor
			v-else-if="row"
			:model-value="[row]"
			variant="action"
			single
			label=""
			:problem="actionError"
		/>
	</div>
</template>
<style scoped>
.editor {
	display: flex;
	flex-direction: column;
	gap: var(--space-5);
}
.editor__range {
	display: grid;
	grid-template-columns: repeat(2, minmax(0, 1fr));
	gap: var(--space-4);
}
.editor__choices,
.editor__summary {
	display: flex;
	flex-wrap: wrap;
	gap: var(--space-2);
	align-items: center;
}
.editor__summary {
	justify-content: space-between;
}
.editor__choice {
	display: block;
	max-width: 100%;
	margin-top: var(--space-1);
	font: var(--type-body-sm);
	padding: 2px var(--space-2);
	background: var(--surface-sunken);
	border-radius: var(--radius-sm);
}
.editor__choice :deep(.option-line) {
	font: inherit;
	gap: var(--space-1);
}
small {
	display: block;
	font: var(--type-body-sm);
	color: var(--text-muted);
}
</style>
