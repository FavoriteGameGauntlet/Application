<script setup lang="ts">
import { useEditorFields } from '../composables/useEditorDraft'
import type { CardSource } from '../composables/useResourceCard'
import {
	computed,
	defineAsyncComponent,
	nextTick,
	ref,
	toRef,
	useTemplateRef,
	watch,
} from 'vue'
import ColorPicker from './ColorPicker.vue'
import { actionWindows } from '../interface/application'
import ActionEditor from './ActionEditor.vue'
import { actionDraft, type ActionDraft } from '../utils/actionDraft'
import RowsEditor from './RowsEditor.vue'
import TriggersEditor from './TriggersEditor.vue'
import UiAddLink from './ui/UiAddLink.vue'
import UiButton from './ui/UiButton.vue'
import UiChoiceChips from './ui/UiChoiceChips.vue'
import UiDialog from './ui/UiDialog.vue'
import UiField from './ui/UiField.vue'
import UiFormSection from './ui/UiFormSection.vue'
import UiCounter from './ui/UiCounter.vue'
import UiIconButton from './ui/UiIconButton.vue'
import UiInput from './ui/UiInput.vue'
import UiPickChips from './ui/UiPickChips.vue'
import UiPickList from './ui/UiPickList.vue'
import UiPicker from './ui/UiPicker.vue'
import UiRating from './ui/UiRating.vue'
import UiSegmented from './ui/UiSegmented.vue'
import UiSpanInput from './ui/UiSpanInput.vue'
import UiSwitch from './ui/UiSwitch.vue'
import UiTabs from './ui/UiTabs.vue'
import UiTag from './ui/UiTag.vue'
import { characterCount } from '../utils/textInput'
import UiTextarea from './ui/UiTextarea.vue'
import { useAdminCatalogStore } from '../stores/adminCatalogStore'
import { useToastStore } from '../stores/toastStore'
import { isMemberColor } from '../utils/memberColor'
import type { InterfaceLocation } from '../interface/locations'
import { descriptionField } from './formDialog'
import type {
	FormCheck,
	FormField,
	FormProblem,
	FormRow,
	FormSection,
	FormTab,
	FormValues,
	TriggerFormRow,
} from './formDialog'

const ActionPreviewDialog = defineAsyncComponent(
	() => import('./ActionPreviewDialog.vue'),
)
type Props = {
	closeOnly?: boolean
	responsive?: boolean
	inline?: boolean
	location: InterfaceLocation
	open: boolean
	title?: string
	titleResource?: CardSource
	/** the line under the title, an array for several lines */
	subtitle?: string | string[]
	/** the title is a name that keeps its case, not a heading in capitals */
	plainTitle?: boolean
	sections: FormSection[]
	tabs?: FormTab[]
	/** the rules over several fields */
	checks?: FormCheck[]
	/** values that the form opens with */
	initial: FormValues
	/** Reinitialize dependent fields without remounting the picker in the slot. */
	resetKey?: number | string
	/** the text of the main button */
	submitLabel?: string
	/** the width in px; by default the rows and the columns get more room than a single line */
	width?: number
	busy?: boolean
	submitDisabled?: boolean
	status?: string
	invalidStatus?: boolean
}

const {
	closeOnly,
	responsive,
	inline,
	open,
	sections,
	tabs = [],
	checks = [],
	initial,
	resetKey,
	submitLabel = 'Сохранить',
	width: fixedWidth,
	busy = false,
	submitDisabled = false,
} = defineProps<Props>()

const emit = defineEmits<{
	close: []
	save: [values: FormValues]
	/** the values after any edit, for a form whose sections depend on them */
	change: [values: FormValues]
}>()

const { fields, restoring } = useEditorFields(!!inline, {
	texts: {} as Record<string, string>,
	lists: {} as Record<string, string[]>,
	flags: {} as Record<string, boolean>,
	drafts: {} as Record<string, string>,
	actionLists: {} as Record<string, ActionDraft>,
	rowLists: {} as Record<string, FormRow[]>,
	triggerLists: {} as Record<string, TriggerFormRow[]>,
	unfolded: {} as Record<string, boolean>,
	chosenTab: '',
	position: { top: 0, left: 0 },
})
const {
	texts,
	lists,
	flags,
	drafts,
	actionLists,
	rowLists,
	triggerLists,
	unfolded,
} = fields
/** the elements of the unfolded fields, to put the focus into the one just asked for */
const fieldEls: Record<string, HTMLElement | null> = {}

/** the fields of a section with the segments at the ends of its title lines */
const fieldsOf = (section: FormSection) => [
	...(section.aside ? [section.aside] : []),
	...section.fields.flatMap((f) => (f.aside ? [f, f.aside] : [f])),
]

const allFields = computed(() => sections.flatMap(fieldsOf))

/** the rows and the columns need more room than a single line */
const dialogWidth = computed(
	() =>
		fixedWidth ??
		(allFields.value.some((f) => f.type === 'actions' || f.type === 'rows') ||
		sections.some((s) => s.columns)
			? 620
			: 440),
)

const isListType = (field: FormField) =>
	field.type === 'tags' || field.type === 'chips' || field.type === 'pick'

const initField = (field: FormField) => {
	const value = initial[field.key]

	if (isListType(field)) {
		lists[field.key] = Array.isArray(value) ? [...(value as string[])] : []
		drafts[field.key] = ''
	} else if (field.type === 'check') {
		flags[field.key] = value === true
	} else if (field.type === 'actions') {
		actionLists[field.key] = value
			? JSON.parse(JSON.stringify(value))
			: actionDraft()
	} else if (field.type === 'rows') {
		rowLists[field.key] = Array.isArray(value)
			? (value as FormRow[]).map((row) => ({ ...row }))
			: []
	} else if (field.type === 'triggers') {
		triggerLists[field.key] = Array.isArray(value)
			? (value as TriggerFormRow[]).map((row) => ({ ...row }))
			: []
	} else {
		texts[field.key] = typeof value === 'string' ? value : ''
		unfolded[field.key] = !field.optional || texts[field.key] !== ''
	}
}

const isStarted = (field: FormField) =>
	isListType(field)
		? field.key in lists
		: field.type === 'check'
			? field.key in flags
			: field.type === 'actions'
				? field.key in actionLists
				: field.type === 'rows'
					? field.key in rowLists
					: field.type === 'triggers'
						? field.key in triggerLists
						: field.key in texts

/** what of a `pick` list the user can still see: a pick of an option that is gone does not count */
const pickedOf = (field: FormField) =>
	(lists[field.key] ?? []).filter((v) =>
		field.options?.some((o) => o.value === v && !o.disabled),
	)

/** the catalogue the rows and the triggers pick from is read once per opening */
let hasReadTargets = false

const readTargetsIfNeeded = () => {
	if (
		hasReadTargets ||
		!allFields.value.some(
			(f) => f.type === 'actions' || f.type === 'rows' || f.type === 'triggers',
		)
	)
		return

	hasReadTargets = true
	useAdminCatalogStore()
		.loadTargets()
		.catch((e) => useToastStore().error(e))
}

const chosenTab = toRef(fields, 'chosenTab')
const preview = ref(false)
const dialog = useTemplateRef<InstanceType<typeof UiDialog>>('dialog')
const eye = useTemplateRef<InstanceType<typeof UiIconButton>>('eye')
const editors = useTemplateRef<InstanceType<typeof ActionEditor>[]>('editors')
const editorFields = computed(() =>
	sections
		.filter(inShownTab)
		.flatMap(fieldsOf)
		.filter((f) => f.type === 'actions' && isShown(f)),
)
const canPreview = computed(
	() =>
		!isBlocked.value &&
		editorFields.value.some((f) => {
			const draft = actionLists[f.key]
			return draft && (draft.groups.length || draft.always.length)
		}),
)
async function closePreview() {
	preview.value = false
	await nextTick()
	eye.value?.$el.focus()
}

let lastTold = ''

watch(
	[() => open, () => resetKey],
	([isOpen, key], [, previousKey]) => {
		preview.value = false
		if (!isOpen) return

		if (key !== previousKey) {
			// A field hidden now can reappear when the next choice is made.
			for (const values of [
				texts,
				lists,
				flags,
				drafts,
				actionLists,
				rowLists,
				triggerLists,
				unfolded,
			]) {
				for (const name of Object.keys(values)) delete values[name]
			}
			lastTold = ''
		}
		if (!restoring) chosenTab.value = ''
		hasReadTargets = false

		for (const field of allFields.value)
			if (!restoring || !isStarted(field)) initField(field)
		readTargetsIfNeeded()
	},
	{ immediate: true },
)

// the sections can change while the form is open (the parent builds them from the values),
// so a field that appears is started and a pick whose option is gone is dropped for good
watch(allFields, (fields) => {
	for (const field of fields) {
		if (!isStarted(field)) initField(field)
		else if (field.type === 'pick') lists[field.key] = pickedOf(field)
	}

	if (open) readTargetsIfNeeded()
})

const unfold = async (field: FormField) => {
	unfolded[field.key] = true
	await nextTick()
	fieldEls[field.key]?.querySelector<HTMLElement>('input, textarea')?.focus()
}

const addTag = (key: string) => {
	const tag = drafts[key]?.trim()

	if (!tag) return

	lists[key].push(tag)
	drafts[key] = ''
}

/** a `check` field holds a flag, any other field holds a string */
const holds = (when: NonNullable<FormField['when']>) =>
	(when.key in flags ? flags[when.key] : texts[when.key]) === when.is

const isShown = (field: FormField) => !field.when || holds(field.when)

const visibleTabs = computed(() => tabs.filter((t) => !t.when || holds(t.when)))

/** the tab that is open; the first one when the chosen one is gone */
const currentTab = computed(() =>
	visibleTabs.value.some((t) => t.key === chosenTab.value)
		? chosenTab.value
		: visibleTabs.value[0]?.key,
)

watch(
	currentTab,
	(tab, old) => {
		if (tab && old && editorFields.value.length) dialog.value?.scrollToStart()
	},
	{ flush: 'post' },
)
const tabOf = (section: FormSection) => section.tab ?? tabs[0]?.key

/** the sections of a tab that is not shown count as absent */
const inShownTab = (section: FormSection) =>
	!tabs.length || visibleTabs.value.some((t) => t.key === tabOf(section))

const isSectionShown = (section: FormSection) =>
	(!tabs.length || tabOf(section) === currentTab.value) &&
	(!!section.aside || section.fields.some(isShown))

const isFilled = (field: FormField) => {
	if (field.type === 'rows') return !!rowLists[field.key]?.length
	if (field.type === 'triggers') return !!triggerLists[field.key]?.length
	if (field.type === 'pick') {
		const picked = pickedOf(field).length

		return field.limit === undefined ? picked > 0 : picked === field.limit
	}
	if (isListType(field)) return !!lists[field.key]?.length

	return !!texts[field.key]?.trim()
}

/** «название», «название и действие», «название, цель и действие» */
const joinNouns = (nouns: string[]) =>
	nouns.length > 1
		? `${nouns.slice(0, -1).join(', ')} и ${nouns[nouns.length - 1]}`
		: nouns[0]

const missingIn = (inSections: FormSection[]) => [
	...new Set(
		inSections
			.filter(inShownTab)
			.flatMap(fieldsOf)
			.filter(
				(f) =>
					f.required &&
					isShown(f) &&
					!isFilled(f) &&
					!(f.requiredUnless && holds(f.requiredUnless)),
			)
			.map((f) => f.required as string),
	),
]

const missing = computed(() => missingIn(sections))

/** an empty required field is named as missing, not as wrong */
const ownProblem = (
	field: FormField,
	values: FormValues,
): FormProblem | undefined => {
	if (field.required && !isFilled(field)) return undefined
	if (
		field.maxLength !== undefined &&
		characterCount(String(values[field.key] ?? '')) > field.maxLength
	)
		return {
			text: `Сократите текст в поле «${field.label}» до ${field.maxLength} символов`,
		}
	if (field.type === 'color' && !isMemberColor(texts[field.key] ?? ''))
		return { text: 'Цвет должен быть в формате #rrggbb' }

	return field.check?.(values)
}

/** the problems of the shown fields by key, in the order of the fields; a field has one */
const problems = computed(() => {
	const values = valuesNow()
	const shown = sections
		.filter(inShownTab)
		.flatMap(fieldsOf)
		.filter((f) => isShown(f) && isStarted(f))
	const found = new Map<string, FormProblem>()

	for (const field of shown) {
		const problem = ownProblem(field, values)

		if (problem) found.set(field.key, problem)
	}

	for (const rule of checks) {
		const keys = rule.fields.filter((key) => shown.some((f) => f.key === key))
		const text = keys.length ? rule.check(values) : undefined

		if (!text) continue

		// one problem for all its fields, so they turn red together
		const problem = { text }

		for (const key of keys) if (!found.has(key)) found.set(key, problem)
	}

	return found
})

const isBlocked = computed(
	() =>
		busy ||
		submitDisabled ||
		missing.value.length > 0 ||
		problems.value.size > 0,
)

/** the tabs with something still to fill or to fix, as the bar shows them */
const tabItems = computed(() =>
	visibleTabs.value.map((t) => {
		const inTab = sections.filter((s) => tabOf(s) === t.key)

		return {
			value: t.key,
			label: t.label,
			mark:
				missingIn(inTab).length > 0 ||
				inTab
					.flatMap(fieldsOf)
					.some(
						(f) =>
							problems.value.has(f.key) && !problems.value.get(f.key)?.missing,
					)
					? 'Нужно заполнить'
					: undefined,
		}
	}),
)

/** a wrong value comes before an empty field, and only it is red */
const firstProblem = computed(() => problems.value.values().next().value)

/** only the fields of the problem the footer names turn red */
const problemOf = (field: FormField) => {
	const problem = problems.value.get(field.key)

	return problem && problem === firstProblem.value ? problem : undefined
}

const issueSection = computed(() => {
	const key = problems.value.keys().next().value
	if (!editorFields.value.length) return
	return sections.find(
		(s) =>
			inShownTab(s) &&
			(key ? fieldsOf(s).some((f) => f.key === key) : missingIn([s]).length),
	)
})
const issueKey = computed(
	() =>
		fieldsOf(issueSection.value ?? { fields: [] }).find(
			(f) =>
				isShown(f) &&
				(firstProblem.value
					? problemOf(f)
					: f.required &&
						!isFilled(f) &&
						!(f.requiredUnless && holds(f.requiredUnless))),
		)?.key,
)
async function focusIssue() {
	const section = issueSection.value
	if (!section) return
	chosenTab.value = tabOf(section) ?? ''
	await nextTick()
	if (editorFields.value.some((f) => f.key === issueKey.value)) {
		await editors.value?.[0]?.focusProblem()
		return
	}
	if (issueKey.value)
		fieldEls[issueKey.value]
			?.querySelector<HTMLElement>('input,textarea,button:not(:disabled)')
			?.focus()
}
const why = computed(() =>
	firstProblem.value
		? firstProblem.value.text
		: missing.value.length
			? `Заполните ${joinNouns(missing.value)}`
			: '',
)

/** a field that is not started yet (its section has just appeared) holds nothing */
const valuesNow = () => {
	const values: FormValues = {}

	for (const field of allFields.value) {
		if (!isStarted(field)) continue

		if (field.type === 'pick') {
			values[field.key] = pickedOf(field)
		} else if (isListType(field)) {
			values[field.key] = [...lists[field.key]]
		} else if (field.type === 'check') {
			values[field.key] = flags[field.key]
		} else if (field.type === 'actions') {
			values[field.key] = actionLists[field.key]
		} else if (field.type === 'rows') {
			values[field.key] = rowLists[field.key].map((row) => ({ ...row }))
		} else if (field.type === 'triggers') {
			values[field.key] = triggerLists[field.key].map((row) => ({ ...row }))
		} else {
			values[field.key] = field.forced ?? texts[field.key]
		}
	}

	return values
}

const issueText = computed(() => {
	const problem = firstProblem.value
	if (!issueSection.value || !problem) return why.value
	const key = tabOf(issueSection.value)
	const tab = visibleTabs.value.find(
		(t) => t.key === key && key !== currentTab.value,
	)
	const parts = [tab?.label]
	if (problem.group != null) parts.push('Группа ' + (problem.group + 1))
	if (problem.option != null) parts.push('вариант ' + (problem.option + 1))
	const prefix = parts.filter(Boolean).join(', ')
	return prefix
		? prefix +
				' — ' +
				problem.text.charAt(0).toLowerCase() +
				problem.text.slice(1)
		: problem.text
})
const onSubmit = () => {
	if (closeOnly || preview.value) return
	// Enter submits the dialog as well, whatever the state of the button
	if (isBlocked.value) return

	for (const field of allFields.value) {
		if (field.type === 'tags') addTag(field.key)
	}

	emit('save', valuesNow())
}

/** the parent that builds the sections from the values may answer a change with new sections, so only a real change is told */
watch(
	() => JSON.stringify(valuesNow()),
	(json) => {
		if (!open || json === lastTold) return

		lastTold = json
		emit('change', valuesNow())
	},
)

// Inline forms mount already open, including when a draft is resumed.
if (inline && open) emit('change', valuesNow())

const groupsOf = (field: FormField) =>
	field.groups ?? [{ options: field.options ?? [] }]

const setSelection = (field: FormField, value: string) => {
	if (field.clearOnSelect && texts[field.key] !== value)
		texts[field.clearOnSelect] = ''
	texts[field.key] = value
}

const countOf = (section: FormSection) => {
	const field = section.fields.find(
		(f) => f.type === 'pick' && f.limit !== undefined && isShown(f),
	)

	if (field?.limit !== undefined)
		return { value: pickedOf(field).length, max: field.limit }
}

const ratingOf = (key: string) => Number(texts[key]) || 0
</script>

<template>
	<UiDialog
		ref="dialog"
		:focus-dialog="closeOnly"
		:responsive="responsive || !!editorFields.length"
		:inline
		:position="inline ? fields.position : undefined"
		:location
		:open
		:title
		:title-resource
		:subtitle
		:plain-title
		:width="dialogWidth"
		as-form
		@close="!busy && emit('close')"
		@submit="onSubmit"
	>
		<template v-if="editorFields.length" #actions>
			<UiIconButton
				type="button"
				ref="eye"
				icon="eye"
				:label="actionWindows.preview.label"
				:disabled="!canPreview"
				@click="preview = true"
			/>
		</template>
		<template v-if="$slots.subtitle" #subtitle
			><slot name="subtitle"
		/></template>
		<template v-if="$slots.lead" #lead>
			<slot name="lead" />
		</template>

		<template v-if="$slots['title-after']" #title-after>
			<slot name="title-after" />
		</template>

		<template v-if="visibleTabs.length > 1" #tabs>
			<UiTabs
				:model-value="currentTab"
				:items="tabItems"
				:arrow-navigation="!!editorFields.length"
				compact
				@update:model-value="chosenTab = $event ?? ''"
			/>
		</template>

		<fieldset
			class="form__sections"
			:class="{ 'form__sections--responsive': responsive }"
			:disabled="busy"
			:aria-busy="busy"
		>
			<slot />
			<template v-for="(section, i) in sections" :key="i">
				<UiFormSection
					v-if="isSectionShown(section)"
					:title="section.title"
					:title-change="section.titleChange"
				>
					<template v-if="section.aside || countOf(section)" #aside>
						<UiSegmented
							v-if="section.aside"
							:model-value="section.aside.forced ?? texts[section.aside.key]"
							@update:model-value="texts[section.aside.key] = $event"
							:options="section.aside.options ?? []"
							:label="section.aside.label"
							:disabled="
								section.aside.disabled || section.aside.forced !== undefined
							"
						/>
						<UiCounter
							v-else
							class="form__count"
							label="Выбрано"
							v-bind="countOf(section)!"
						/>
					</template>

					<div
						class="form__fields"
						:class="{ 'form__fields--columns': section.columns }"
						:style="{ gridTemplateColumns: section.columns }"
					>
						<template v-for="field in section.fields" :key="field.key">
							<div
								v-if="isShown(field)"
								class="form__cell"
								:ref="(el) => (fieldEls[field.key] = el as HTMLElement | null)"
								:class="{ 'form__cell--placed': field.column }"
								:style="{ gridColumn: field.column }"
							>
								<div
									v-if="field.type === 'check'"
									class="form__check"
									:style="{ width: field.width && `${field.width}px` }"
									:title="field.disabledReason"
								>
									<UiSwitch
										v-model="flags[field.key]"
										:label="field.label"
										:disabled="!!field.disabledReason"
									/>
									<span v-if="field.hint" class="form__note form__check-hint">{{
										field.hint
									}}</span>
								</div>

								<UiField
									v-else-if="field.type === 'span'"
									group
									:label="field.label"
									:sub="!!section.columns"
									:hint="field.hint"
									:invalid="!!problemOf(field)"
								>
									<UiSpanInput
										v-model="texts[field.key]"
										:label="field.label"
										:invalid="!!problemOf(field)"
									/>
								</UiField>

								<ColorPicker
									v-else-if="field.type === 'color'"
									v-model="texts[field.key]"
									:label="field.label"
									:hint="field.hint"
									:name="field.name"
									:avatar-url="field.avatarUrl"
									:invalid="!!problemOf(field)"
								/>

								<ActionEditor
									v-else-if="field.type === 'actions'"
									ref="editors"
									v-model="actionLists[field.key]"
									:default-action="field.defaultAction"
									:problem="problemOf(field)"
								/>
								<RowsEditor
									v-else-if="field.type === 'rows'"
									v-model="rowLists[field.key]"
									:variant="field.variant ?? 'change'"
									:default-action="field.defaultAction"
									:label="field.label"
									:hint="field.hint"
									:empty="field.empty"
									:add-label="field.addLabel"
									:problem="problemOf(field)"
								>
									<template v-if="field.aside" #aside>
										<UiSegmented
											:model-value="
												field.aside.forced ?? texts[field.aside.key]
											"
											@update:model-value="texts[field.aside.key] = $event"
											:options="field.aside.options ?? []"
											:label="field.aside.label"
											:disabled="
												field.aside.disabled || field.aside.forced !== undefined
											"
										/>
									</template>
								</RowsEditor>

								<TriggersEditor
									v-else-if="field.type === 'triggers'"
									v-model="triggerLists[field.key]"
									:label="field.label"
									:add-label="field.addLabel"
									:invalid="!!problemOf(field)"
									:hide-action="field.hideTriggerActions"
								/>

								<UiField
									v-else-if="field.type === 'chips'"
									group
									:label="field.label"
									:hint="field.hint"
									:invalid="!!problemOf(field)"
								>
									<UiPickChips
										v-model="lists[field.key]"
										:options="field.options ?? []"
										:add-label="field.addLabel ?? 'Добавить'"
										:label="field.label"
									/>
								</UiField>

								<div v-else-if="field.type === 'pick'" class="form__tags">
									<UiPickList
										v-model="lists[field.key]"
										:options="field.options ?? []"
										:limit="field.limit"
										:label="field.label"
									/>
									<span
										v-if="field.hint"
										class="form__note"
										:class="{ 'form__note--danger': field.invalid }"
										>{{ field.hint }}</span
									>
								</div>

								<UiRating
									v-else-if="field.type === 'rating'"
									:model-value="ratingOf(field.key)"
									:label="field.label"
									@update:model-value="texts[field.key] = String($event)"
								/>

								<UiField
									v-else-if="field.type === 'choice'"
									group
									:label="field.label"
									:hint="field.hint"
									:invalid="!!problemOf(field)"
								>
									<UiChoiceChips
										v-model="texts[field.key]"
										:options="field.options ?? []"
										:label="field.label"
									/>
								</UiField>

								<div v-else-if="field.type === 'tags'" class="form__tags">
									<span class="form__label">{{ field.label }}</span>
									<div v-if="lists[field.key]?.length" class="form__chips">
										<UiTag
											v-for="(tag, j) in lists[field.key]"
											:key="j"
											removable
											@remove="lists[field.key].splice(j, 1)"
										>
											{{ tag }}
										</UiTag>
									</div>
									<div class="form__draft">
										<UiInput
											v-model="drafts[field.key]"
											:placeholder="field.placeholder"
											@keydown.enter.prevent="addTag(field.key)"
										/>
										<UiIconButton
											type="button"
											icon="plus"
											variant="outline"
											size="lg"
											label="Добавить изменение"
											style="--ui-icon-button-d: var(--form-control-height)"
											@click="addTag(field.key)"
										/>
									</div>
									<span class="form__note">{{ field.hint }}</span>
								</div>

								<UiAddLink
									v-else-if="!unfolded[field.key]"
									class="form__fold"
									@click="unfold(field)"
									>{{ field.label }}</UiAddLink
								>

								<div
									v-else
									class="form__field"
									:style="{ width: field.width && `${field.width}px` }"
								>
									<UiTextarea
										v-if="field.type === 'area'"
										v-model="texts[field.key]"
										:allow-overflow="field.allowOverflow"
										:resize-handle="field.key === descriptionField.key"
										:label="field.label"
										:placeholder="field.placeholder"
										:hint="field.hint"
										:max-length="field.maxLength"
										:invalid="!!problemOf(field)"
									/>

									<UiPicker
										v-else-if="field.type === 'select'"
										:model-value="texts[field.key]"
										:label="field.label"
										:sub="!!section.columns"
										:groups="groupsOf(field)"
										:hint="field.hint"
										:placeholder="field.placeholder"
										:disabled="field.disabled"
										:invalid="!!problemOf(field)"
										@update:model-value="setSelection(field, $event)"
									/>

									<UiInput
										v-else
										:max-length="field.maxLength"
										v-model="texts[field.key]"
										:label="field.label"
										:sub="!!section.columns"
										:numeric="field.numeric"
										:placeholder="field.placeholder"
										:hint="field.hint"
										:error="field.error"
										:invalid="!!problemOf(field)"
									/>
								</div>
							</div>
						</template>
					</div>
				</UiFormSection>
			</template>
			<slot name="after" />
		</fieldset>

		<template #footer>
			<button
				type="button"
				v-if="issueKey && why && !status"
				class="form__why"
				:class="{
					'form__why--responsive': responsive || editorFields.length,
					'form__why--error': firstProblem && !firstProblem.missing,
				}"
				title="Перейти к полю"
				@click="focusIssue"
			>
				{{ issueText }}
			</button>
			<span
				v-else
				class="form__why"
				:class="{
					'form__why--responsive': responsive || editorFields.length,
					'form__why--error': firstProblem || invalidStatus,
				}"
				>{{ status || why }}</span
			>
			<UiButton
				type="button"
				variant="ghost"
				:disabled="busy"
				@click="emit('close')"
				>{{ closeOnly ? 'Закрыть' : 'Отмена' }}</UiButton
			>
			<UiButton v-if="!closeOnly" type="submit" :disabled="isBlocked">{{
				submitLabel
			}}</UiButton>
		</template>
	</UiDialog>
	<slot
		v-if="open && preview && editorFields.length"
		name="preview"
		:values="valuesNow()"
		:close="closePreview"
	>
		<ActionPreviewDialog
			:field="editorFields[0]"
			:values="valuesNow()"
			@close="closePreview"
		/>
	</slot>
</template>

<style scoped>
.form__sections {
	display: flex;
	flex-direction: column;
	gap: 22px;
	min-width: 0;
	margin: 0;
	padding: 0;
	border: 0;
}

.form__fields {
	display: flex;
	flex-direction: column;
	gap: 22px;
}

.form__fields--columns {
	display: grid;
	align-items: start;
	gap: 16px;
}

/* a cell is no box of its own, unless the field asks for a column */
.form__cell {
	display: contents;
}

.form__cell--placed {
	display: block;
	min-width: 0;
}

/* the link takes the place of a field: the gap above it is for fields */
.form__fold {
	margin-top: -14px;
}

.form__field {
	min-width: 0;
}

.form__sections--responsive :deep(.ui-pick-list) {
	margin-inline: 0;
}
.form__why {
	overflow-wrap: anywhere;
	flex: 1;
	min-width: 0;
	font: var(--type-body-sm);
	color: var(--text-muted);
}

.form__why--responsive:not(:empty) {
	flex: 1 1 124px;
}
@media (max-width: 540px) {
	.form__why--responsive:not(:empty) {
		flex-basis: 100%;
	}
}
@container (width < 490px) {
	.form__why--responsive:not(:empty) {
		flex-basis: 100%;
	}
}
button.form__why {
	cursor: pointer;
	text-align: left;
	overflow-wrap: anywhere;
}
button.form__why:hover {
	text-decoration: underline;
	text-underline-offset: 3px;
}
.form__why--error {
	color: var(--danger-text);
}

.form__check {
	display: flex;
	flex-direction: column;
	gap: 6px;
}

.form__check-hint {
	padding-left: 50px;
}

.form__tags {
	display: flex;
	flex-direction: column;
	gap: 6px;
}

.form__label {
	font: 700 12px / 1 var(--font-display);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
}

.form__chips {
	display: flex;
	flex-wrap: wrap;
	gap: 6px;
}

.form__draft {
	display: flex;
	gap: 8px;
	align-items: center;
}

.form__draft > :first-child {
	flex: 1;
	min-width: 0;
}

.form__note {
	font: var(--type-caption);
	color: var(--text-muted);
}

.form__note--danger {
	color: var(--danger-text);
}

.form__count {
	--counter-font: 500 13px / 1 var(--font-mono);
	color: var(--text-muted);
}
</style>
