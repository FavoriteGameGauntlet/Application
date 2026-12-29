<script setup lang="ts">
import { compareLabels } from '../utils/alphabetical'
import { useEditorFields } from '../composables/useEditorDraft'
import type { CardSource } from '../composables/useResourceCard'
import {
	onMounted,
	onBeforeUnmount,
	computed,
	defineAsyncComponent,
	nextTick,
	ref,
	toRef,
	useTemplateRef,
	watch,
} from 'vue'
import ColorPicker from './ColorPicker.vue'
import { actionWindows, discardEditor } from '../interface/application'
import {
	useFormPages,
	step,
	route,
	type Page,
	type FormIssue,
} from '../composables/useFormPages'
import { useTriggerCatalog } from '../composables/useTriggerCatalog'
import { eventProblems, planProblems } from '../utils/triggerDraft'
import type { EffectEndPlan } from '../api-facade/contracts'
import { quantity } from '../utils/quantity'
import { effectLeaves } from '../utils/effectCondition'
import { rowProblems } from '../utils/formRows'
import FormPageHeader from './FormPageHeader.vue'
import FormPageLink from './FormPageLink.vue'
import ChangeRows from './ChangeRows.vue'
import ConfirmDialog from './ConfirmDialog.vue'
import ActionEditor from './ActionEditor.vue'
import {
	actionDraft,
	actionProblems,
	type ActionDraft,
} from '../utils/actionDraft'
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

const TriggerPreview = defineAsyncComponent(
	() => import('./TriggerPreview.vue'),
)
const ActionPreviewDialog = defineAsyncComponent(
	() => import('./ActionPreviewDialog.vue'),
)
type Props = {
	closeOnly?: boolean
	/** Keep required fields enforced, but wait for an edit or navigation to flag omissions. */
	deferMissing?: boolean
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
	deferMissing = false,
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
	endPlans: {} as Record<string, EffectEndPlan>,
	unfolded: {} as Record<string, boolean>,
	original: '',
	showMissing: true,
	chosenTab: '',
	pages: [] as Page[],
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
	endPlans,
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
const owner = computed(() =>
	allFields.value.some((f) => f.type === 'endPlan')
		? 'effect'
		: allFields.value.some((f) => f.type === 'triggers')
			? allFields.value.some((f) => f.key === 'rewardTrigger')
				? 'reward'
				: 'perk'
			: undefined,
)
const catalog = useTriggerCatalog()
const wheelNeeded = computed(() => {
	if (!owner.value || !open) return false
	const rows =
		owner.value === 'effect'
			? effectLeaves(endPlans.endPlan).flatMap((rule) =>
					'triggers' in rule ? rule.triggers : [],
				)
			: (triggerLists[
					owner.value === 'reward' ? 'rewardTrigger' : 'abilityTriggers'
				] ?? [])
	return rows.some((t) => t.eventKind === 'wheel_row_applied')
})
watch(
	wheelNeeded,
	(active) => {
		if (active) void catalog.loadWheels()
	},
	{ immediate: true },
)
const nested = computed(() => !!owner.value || editorFields.value.length > 0)
const changesPreview = ref(false)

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

const initField = (field: FormField, source = initial) => {
	const value = source[field.key]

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
	} else if (field.type === 'endPlan') {
		endPlans[field.key] = value
			? JSON.parse(JSON.stringify(value))
			: { mode: 'any', rules: [] }
	} else if (field.type === 'triggers') {
		triggerLists[field.key] = Array.isArray(value)
			? JSON.parse(JSON.stringify(value))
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
						: field.type === 'endPlan'
							? field.key in endPlans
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
			(f) =>
				f.type === 'actions' ||
				f.type === 'rows' ||
				f.type === 'triggers' ||
				f.type === 'endPlan',
		)
	)
		return

	hasReadTargets = true
	if (owner.value) {
		void catalog.load(owner.value)
		return
	}
	useAdminCatalogStore()
		.loadTargets()
		.catch((e) => useToastStore().error(e))
}

const chosenTab = toRef(fields, 'chosenTab')
const preview = ref(false)
const dialog = useTemplateRef<InstanceType<typeof UiDialog>>('dialog')
const eye = useTemplateRef<InstanceType<typeof UiButton>>('eye')
const root = useTemplateRef<HTMLElement>('root')
const heading = useTemplateRef<InstanceType<typeof FormPageHeader>>('heading')
const deleting = ref(false)
const discarding = ref(false)
const cancelButton =
	useTemplateRef<InstanceType<typeof UiButton>>('cancelButton')

// Include unfinished and hidden inputs, but not navigation, scroll or expansion state.
function draftContent() {
	return JSON.stringify([
		texts,
		lists,
		flags,
		drafts,
		actionLists,
		rowLists,
		triggerLists,
		endPlans,
	])
}
function requestClose() {
	if (busy) return
	if (inline && !closeOnly && draftContent() !== fields.original) {
		discarding.value = true
		return
	}
	emit('close')
}
async function keepEditing() {
	discarding.value = false
	await nextTick()
	cancelButton.value?.$el.focus({ preventScroll: true })
}

const editorFields = computed(() =>
	allFields.value.filter((f) => f.type === 'actions' && isShown(f)),
)
const canPreviewChanges = computed(
	() =>
		!isBlocked.value &&
		editorFields.value.some((f) => {
			const draft = actionLists[f.key]
			return (
				f.previewWhenEmpty ||
				(draft && (draft.groups.length || draft.always.length))
			)
		}),
)
const withEvents = computed(() =>
	owner.value === 'effect'
		? !!endPlans.endPlan?.rules.length
		: owner.value === 'reward' ||
			(flags.abilityOn &&
				texts.abilityLimit === 'limited' &&
				!!triggerLists.abilityTriggers?.length),
)
const canPreview = computed(
	() => canPreviewChanges.value || (!isBlocked.value && withEvents.value),
)
async function closePreview() {
	changesPreview.value = false
	preview.value = false
	await nextTick()
	eye.value?.$el.focus({ preventScroll: true })
}

let lastTold = ''

watch(
	[() => open, () => resetKey],
	([isOpen, key], [, previousKey]) => {
		preview.value = false
		changesPreview.value = false
		discarding.value = false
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
				endPlans,
				unfolded,
			]) {
				for (const name of Object.keys(values)) delete values[name]
			}
			lastTold = ''
		}
		if (!restoring || key !== previousKey) {
			fields.showMissing = !deferMissing
			chosenTab.value = tabs.find((t) => t.initial)?.key ?? ''
			fields.pages = []
		}
		deleting.value = false
		hasReadTargets = false

		for (const field of allFields.value)
			if (!restoring || !isStarted(field)) initField(field)
		if (inline && (!restoring || key !== previousKey))
			fields.original = draftContent()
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

const isShown = (field: FormField) => {
	if (field.key === 'abilityRenewal' && texts.abilityLimit !== 'limited')
		return false
	return !field.when || holds(field.when)
}

const activeTab = computed(
	() => tabs.find((t) => t.key === chosenTab.value) ?? tabs[0],
)
const currentTab = computed(() => activeTab.value?.key)
const optional = computed(() => activeTab.value?.optional)

watch(
	currentTab,
	(tab, old) => {
		if (tab && old && nested.value) dialog.value?.scrollToStart()
	},
	{ flush: 'post' },
)
const tabOf = (section: FormSection) => section.tab ?? tabs[0]?.key

// Validate every configured tab, including those outside the current view.
const available = (section: FormSection) => {
	if (!tabs.length) return true
	const tab = tabs.find((t) => t.key === tabOf(section))
	return !!tab && (!tab.optional || flags[tab.optional.key])
}

const {
	page,
	editable,
	title: pageTitle,
	enter: openPage,
	leave,
	shared,
	follow,
} = useFormPages(
	fields,
	root,
	currentTab,
	(key) => allFields.value.find((f) => f.key === key)?.defaultAction,
)
watch([page, currentTab], () => {
	fields.showMissing = true
})
const pageField = computed(() =>
	allFields.value.find((f) => f.key === page.value?.field),
)
const trail = computed(() => [
	activeTab.value?.label ?? '',
	...fields.pages.slice(0, -1).map(pageTitle),
])
function enter(...args: Parameters<typeof openPage>) {
	heading.value?.finish(true, false)
	openPage(...args)
}
function back(depth: number) {
	heading.value?.finish(true, false)
	leave(depth)
}
onMounted(() => {
	if (inline && nested.value) window.addEventListener('keydown', onEscape)
})
onBeforeUnmount(() => window.removeEventListener('keydown', onEscape))
function onEscape(event: KeyboardEvent) {
	if (
		event.key !== 'Escape' ||
		!open ||
		document.querySelector('[aria-modal=true]')
	)
		return
	if (
		!page.value ||
		deleting.value ||
		preview.value ||
		event.defaultPrevented ||
		event.isComposing
	)
		return
	event.preventDefault()
	if (heading.value?.editing) heading.value.finish(false)
	else back(fields.pages.length - 1)
}
function dismissDelete() {
	deleting.value = false
	void nextTick(() =>
		root.value
			?.closest('form')
			?.querySelector<HTMLElement>(
				'.page-head__top .ui-icon-button,.form__optional button',
			)
			?.focus({ preventScroll: true }),
	)
}
const removal = computed(
	() =>
		(
			({
				group: [
					'Удалить группу?',
					'Вместе с группой удалятся все её варианты и действия.',
				],
				option: ['Удалить вариант?', 'Все действия варианта будут удалены.'],
				action: [
					'Удалить действие?',
					'Действие будет удалено из списка обязательных.',
				],
				rewardEntry: [
					'Удалить изменение?',
					'Изменение будет удалено из состава награды.',
				],
				modifier: [
					'Удалить изменение очков?',
					'Перк больше не будет применять это изменение.',
				],
				trigger: [
					'Удалить событие?',
					'Событие будет удалено из настроек зарядов.',
				],
				condition: [
					'Удалить условие?',
					'Условие и выбранное действие будут удалены из черновика.',
				],
				conditionGroup: [
					'Удалить группу?',
					'Все условия группы будут удалены из черновика.',
				],
				time: [
					'Удалить условие?',
					'Ограничение по времени будет удалено из черновика.',
				],
			}) as Record<string, string[]>
		)[page.value?.kind ?? ''] ??
		(optional.value && [
			optional.value.removeLabel + '?',
			optional.value.removeText,
		]),
)
function deleteCurrent() {
	deleting.value = false
	if (page.value) {
		leave(fields.pages.length - 1, true)
		return
	}
	const defaults = optional.value?.defaults
	if (!defaults) return
	for (const field of allFields.value)
		if (field.key in defaults) initField(field, defaults)
	void nextTick(() => root.value?.querySelector('button')?.focus())
}
const isSectionShown = (section: FormSection) =>
	section.page === page.value?.kind &&
	available(section) &&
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
			.filter(available)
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

const details = computed(() => {
	const map = new Map<string, FormProblem[]>()
	for (const f of allFields.value) {
		if (f.type === 'actions' && actionLists[f.key])
			map.set(f.key, actionProblems(actionLists[f.key]))
		if (f.detail === 'reward')
			map.set(f.key, rowProblems(rowLists[f.key] ?? [], 'reward'))
		if (f.detail === 'modifiers')
			map.set(f.key, rowProblems(rowLists[f.key] ?? [], 'modifier'))
		if (f.type === 'triggers' && triggerLists[f.key])
			map.set(f.key, eventProblems(triggerLists[f.key], catalog))
		if (f.type === 'endPlan' && endPlans[f.key])
			map.set(f.key, planProblems(endPlans[f.key], catalog))
	}
	return map
})
/** the problems of the shown fields by key, in the order of the fields; a field has one */
const problems = computed(() => {
	const values = valuesNow()
	const shown = sections
		.filter(available)
		.flatMap(fieldsOf)
		.filter((f) => isShown(f) && isStarted(f))
	const found = new Map<string, FormProblem>()

	for (const field of shown) {
		const problem =
			details.value.get(field.key)?.[0] ?? ownProblem(field, values)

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
		catalog.loading.value ||
		catalog.failed.value ||
		(wheelNeeded.value && catalog.wheelsLoading.value) ||
		missing.value.length > 0 ||
		problems.value.size > 0,
)

/** the tabs with something still to fill or to fix, as the bar shows them */
const tabItems = computed(() =>
	tabs.map((t) => {
		const inTab = sections.filter((s) => tabOf(s) === t.key)

		return {
			value: t.key,
			label: t.label,
			mark:
				(fields.showMissing && missingIn(inTab).length > 0) ||
				inTab.flatMap(fieldsOf).some((f) => problems.value.has(f.key))
					? 'Нужно заполнить'
					: undefined,
		}
	}),
)

/** A simple form reports one wrong value before any empty fields. */
const firstProblem = computed(() => problems.value.values().next().value)

/** Nested forms mark all unfinished fields even though the footer links to just one. */
const problemOf = (field: FormField) => {
	const problem = problems.value.get(field.key)

	return nested.value || problem === firstProblem.value ? problem : undefined
}

const issues = computed(() => {
	const result: FormIssue[] = []
	if (!nested.value) return result
	const seen = new Set<FormProblem>()
	for (const section of sections.filter(available)) {
		for (const f of fieldsOf(section).filter(isShown)) {
			const first = problems.value.get(f.key)
			const list = details.value.get(f.key)
			const errors: FormProblem[] = list?.length
				? list
				: first
					? [first]
					: fields.showMissing &&
						  f.required &&
						  !isFilled(f) &&
						  !(f.requiredUnless && holds(f.requiredUnless))
						? [{ missing: true, text: 'Заполни ' + f.required }]
						: []
			for (const error of errors) {
				if (seen.has(error)) continue
				seen.add(error)
				result.push({
					...error,
					key: f.key,
					tab: tabOf(section),
					steps: route(section, f, error),
				})
			}
		}
	}
	return result
})
// Prefer the current page, then its nearest ancestor. Keep field order on ties.
const currentIssue = computed(() =>
	issues.value.reduce<FormIssue | undefined>(
		(closest, issue) =>
			!closest || shared(issue) > shared(closest) ? issue : closest,
		undefined,
	),
)
const pageIssues = (key: string) => issues.value.filter((p) => p.key === key)
const pageMarked = (kind: 'limit') =>
	issues.value.some((p) => p.steps.some((s) => s.kind === kind))
async function focusIssue(issue: FormIssue) {
	heading.value?.finish(true, false)
	await follow(issue)
	const container = page.value?.field ? root.value : fieldEls[issue.key]
	if (!container) return
	let selector = 'input,textarea,button:not(:disabled)'
	if (issue.control) {
		const element =
			container.querySelector<HTMLElement>(
				'[data-alternative="' +
					(issue.alternative ?? 0) +
					'"] [data-control="' +
					issue.control +
					'"]',
			) ??
			container.querySelector<HTMLElement>(
				'[data-control="' + issue.control + '"]',
			)
		if (element) {
			focus(element)
			return
		}
	}
	if (issue.bound) selector = '[data-bound="' + issue.bound + '"]'
	else if (issue.cell) {
		const index =
			page.value?.kind === 'rewardEntry' ||
			page.value?.kind === 'modifier' ||
			page.value?.kind === 'action'
				? 0
				: (issue.row ?? 0)
		const entry = container.querySelectorAll('.entry')[index]
		const target = entry?.querySelector<HTMLElement>(
			issue.cell === 'amount'
				? 'input'
				: issue.cell === 'who'
					? '.who:not(:disabled)'
					: '.resource-field:not(:disabled)',
		)
		if (target) {
			focus(target)
			return
		}
		const type = entry?.querySelector<HTMLElement>('.type-field')
		if (type) {
			focus(type)
			return
		}
	} else if (page.value?.kind === 'trigger') selector = '.event-field'
	else if (
		issue.group != null ||
		triggerLists[issue.key] ||
		endPlans[issue.key] ||
		actionLists[issue.key]
	)
		selector = '.ui-add-link'
	const target =
		container.querySelector<HTMLElement>(selector) ??
		container.querySelector<HTMLElement>('button:not(:disabled),input')
	if (target) focus(target)
}
function focus(el: HTMLElement) {
	el.focus({ preventScroll: true })
	el.scrollIntoView({ block: 'center', inline: 'nearest' })
}
const why = computed(() =>
	firstProblem.value
		? firstProblem.value.text
		: fields.showMissing && missing.value.length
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
		} else if (field.type === 'endPlan') {
			values[field.key] = endPlans[field.key]
		} else if (field.type === 'triggers') {
			values[field.key] = triggerLists[field.key].map((row) => ({ ...row }))
		} else {
			values[field.key] = field.forced ?? texts[field.key]
		}
	}

	return values
}

function issueText(problem: FormIssue) {
	if (problem.condition || triggerLists[problem.key]) return problem.text
	const tab = tabs.find(
		(t) => t.key === problem.tab && t.key !== currentTab.value,
	)
	const parts = [tab?.label]
	if (problem.group != null) parts.push('Группа ' + (problem.group + 1))
	if (problem.option != null) parts.push('вариант ' + (problem.option + 1))
	const onlyAction =
		problem.group != null &&
		problem.option != null &&
		actionLists[problem.key].groups[problem.group].options[problem.option].rows
			.length === 1
	if (problem.row != null && !onlyAction)
		parts.push(
			(problem.key === 'modifiers'
				? 'Изменение очков '
				: problem.key === 'entries' && owner.value === 'reward'
					? 'Изменение '
					: problem.group == null
						? 'Действие '
						: 'действие ') +
				(problem.row + 1),
		)
	const prefix = parts.filter(Boolean).join(', ')
	return prefix
		? prefix +
				' — ' +
				problem.text.charAt(0).toLowerCase() +
				problem.text.slice(1)
		: problem.text
}
const onSubmit = () => {
	if (
		closeOnly ||
		preview.value ||
		page.value ||
		deleting.value ||
		discarding.value
	)
		return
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

		fields.showMissing = true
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
		:suspended="deleting || preview || discarding"
		:responsive="responsive || nested"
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
		@close="requestClose"
		@submit="onSubmit"
	>
		<template v-if="page" #header>
			<FormPageHeader
				ref="heading"
				:trail
				:title="pageTitle(page)"
				:named="editable"
				:removable="page.index != null && page.field !== 'rewardTrigger'"
				@back="back"
				@remove="deleting = true"
				@rename="editable && (editable.name = $event)"
			/>
		</template>
		<template v-if="!page && (editorFields.length || owner)" #actions>
			<UiButton
				type="button"
				ref="eye"
				class="form__preview"
				size="sm"
				icon="eye"
				variant="ghost"
				:disabled="!canPreview"
				@click="preview = true"
				>Предпросмотр</UiButton
			>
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

		<template v-if="!page && tabs.length > 1" #tabs>
			<UiTabs
				:model-value="currentTab"
				:items="tabItems"
				:arrow-navigation="nested"
				compact
				@update:model-value="chosenTab = $event ?? ''"
			/>
		</template>

		<fieldset
			ref="root"
			tabindex="-1"
			class="form__sections"
			:class="{ 'form__sections--responsive': responsive }"
			:disabled="busy"
			:aria-busy="busy"
		>
			<slot />
			<div v-if="catalog.failed.value" class="form__why--error">
				Не удалось загрузить события.
				<UiAddLink @click="owner && catalog.load(owner)">Повторить</UiAddLink>
			</div>
			<ActionEditor
				v-if="page && pageField?.type === 'actions'"
				:page
				:field="page.field"
				v-model="actionLists[page.field]"
				:default-action="pageField.defaultAction"
				:problems="pageIssues(page.field)"
				@enter="enter"
			/>
			<TriggersEditor
				v-else-if="
					page &&
					(pageField?.type === 'triggers' || pageField?.type === 'endPlan')
				"
				:page
				:field="page.field"
				:rows="triggerLists[page.field]"
				@update-row="(i, row) => (triggerLists[page!.field][i] = row)"
				:plan="endPlans[page.field]"
				:catalog
				:problems="pageIssues(page.field)"
				@enter="enter"
			/>
			<ChangeRows
				v-else-if="page && pageField?.detail"
				:reward="pageField.detail === 'reward'"
				:page
				:field="page.field"
				:rows="rowLists[page.field]"
				:problems="pageIssues(page.field)"
				@enter="enter"
			/>
			<UiAddLink
				v-else-if="optional && !flags[optional.key]"
				@click="flags[optional.key] = true"
				>{{ optional.addLabel }}</UiAddLink
			>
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
						:class="{
							'form__fields--columns': section.columns,
							'form__fields--limit': section.page === 'limit',
						}"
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
									v-if="optional && field.key === optional.key"
									class="form__optional"
								>
									{{ field.label
									}}<UiIconButton
										type="button"
										size="sm"
										:label="optional.removeLabel"
										icon="trash-2"
										@click="deleting = true"
									/>
								</div>
								<ChangeRows
									v-else-if="field.detail"
									:reward="field.detail === 'reward'"
									:field="field.key"
									:page
									:rows="rowLists[field.key]"
									:problems="pageIssues(field.key)"
									@enter="enter"
								/>
								<div
									v-else-if="field.type === 'check'"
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

								<template v-else-if="field.type === 'actions'">
									<FormPageLink
										v-if="field.key === 'abilityEntries'"
										class="form__limit"
										:invalid="pageMarked('limit')"
										@click="enter(step('limit'))"
										>Применения и заряды<template #value
											><span class="form__limit-summary">{{
												texts.abilityLimit === 'limited'
													? Number(texts.abilityCharges) > 0
														? quantity(Number(texts.abilityCharges), 'заряд') +
															' на применение'
														: 'До ' + (texts.abilityUsesMax || '…')
													: 'Сколько угодно'
											}}</span></template
										></FormPageLink
									>
									<ActionEditor
										v-model="actionLists[field.key]"
										:field="field.key"
										:default-action="field.defaultAction"
										:problems="pageIssues(field.key)"
										@enter="enter"
									/>
								</template>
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
									v-else-if="
										field.type === 'triggers' || field.type === 'endPlan'
									"
									:field="field.key"
									:reward-id="field.rewardId"
									:entries="rowLists.entries"
									:composition-invalid="problems.has('entries')"
									:rows="triggerLists[field.key]"
									:plan="endPlans[field.key]"
									:catalog
									:problems="pageIssues(field.key)"
									@enter="enter"
									@composition="chosenTab = 'entries'"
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
										:options="[...(field.options ?? [])].sort(compareLabels)"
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

		<template v-if="!page || currentIssue" #footer>
			<button
				v-if="currentIssue && !status"
				type="button"
				class="form__why"
				:class="{ 'form__why--error': !currentIssue.missing }"
				aria-live="polite"
				title="Перейти к полю"
				@click="focusIssue(currentIssue)"
			>
				{{ issueText(currentIssue) }}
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
			<template v-if="!page">
				<UiButton
					type="button"
					variant="ghost"
					:disabled="busy"
					ref="cancelButton"
					@click="requestClose"
					>{{ closeOnly ? 'Закрыть' : 'Отмена' }}</UiButton
				>
				<UiButton v-if="!closeOnly" type="submit" :disabled="isBlocked">{{
					submitLabel
				}}</UiButton>
			</template>
		</template>
	</UiDialog>
	<ConfirmDialog
		v-if="discarding"
		open
		focus-dialog
		:location="discardEditor"
		:text="
			tabs.length > 1
				? 'Все изменения на вкладках этой формы будут потеряны.'
				: undefined
		"
		ok-label="Закрыть"
		cancel-label="Остаться"
		:busy
		@close="keepEditing"
		@confirm="emit('close')"
	/>
	<ConfirmDialog
		v-if="deleting && removal"
		focus-dialog
		open
		:location="actionWindows.removeChoice"
		:title="removal[0]"
		:text="removal[1]"
		@close="dismissDelete"
		@confirm="deleteCurrent"
	/>
	<TriggerPreview
		v-if="open && preview && owner && withEvents && !changesPreview"
		:values="valuesNow()"
		:owner
		:catalog
		:has-changes="canPreviewChanges"
		@close="closePreview"
		@changes="changesPreview = true"
	/>
	<slot
		v-else-if="open && preview && editorFields.length"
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

.form__fields--limit {
	display: grid;
	grid-template-columns: repeat(2, minmax(0, 1fr));
	gap: var(--space-4);
}
.form__fields--limit :deep(.ui-field__label) {
	line-height: 1.3;
}
.form__fields--limit .form__cell:nth-child(n + 3) {
	display: block;
	grid-column: 1/-1;
}
@container (width<440px) {
	.form__fields--limit {
		grid-template-columns: minmax(0, 1fr);
	}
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
/* Keep preview reachable while a long title scrolls. A single line stays 24px tall. */
.form__preview {
	flex: none;
	position: sticky;
	inset-block: 0;
	margin-block: calc(-1 * var(--space-1));
}

.form__optional {
	display: flex;
	align-items: center;
	justify-content: space-between;
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-strong);
}
.form__limit-summary {
	max-width: 46%;
	text-align: right;
}
.form__limit {
	margin-bottom: var(--space-4);
	border-top: 1px solid var(--border-subtle);
}
.form__sections:focus {
	outline: none;
	box-shadow: none;
}
button.form__why {
	cursor: pointer;
	text-align: left;
	padding: var(--space-1);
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
