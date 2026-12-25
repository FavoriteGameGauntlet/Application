import { computed, nextTick, type Ref } from 'vue'
import type { EffectEndPlan } from '../api-facade/contracts'
import { rulesOf } from '../utils/triggerDraft'
import {
	actionPages,
	perkPages,
	conditionPages,
	rewardEntryPage,
} from '../interface/application'
import type {
	FormField,
	FormProblem,
	FormRow,
	FormSection,
	TriggerFormRow,
} from '../components/formDialog'
import { actionRow, type ActionDraft } from '../utils/actionDraft'

const locations = {
	...actionPages,
	option: actionPages.group.children.option,
	...perkPages,
	modifier: perkPages.modifiers.children.modifier,
	...conditionPages,
	rewardEntry: rewardEntryPage,
}
export type PageKind = Exclude<keyof typeof locations, 'removeChoice'>
export type Step = {
	kind: PageKind
	field: string
	index?: number
	group?: number
}
export type Page = Step & {
	scroll: number
	focus: number
	pristine?: string
	existing?: FormRow[]
}
export type FormIssue = FormProblem & {
	key: string
	tab?: string
	steps: Step[]
}
type Draft = {
	pages: Page[]
	chosenTab: string
	actionLists: Record<string, ActionDraft>
	rowLists: Record<string, FormRow[]>
	triggerLists: Record<string, TriggerFormRow[]>
	endPlans: Record<string, EffectEndPlan>
}
export const step = (
	kind: PageKind,
	field = '',
	index?: number,
	group?: number,
): Step => ({ kind, field, index, group })
export function route(
	section: FormSection,
	field: FormField,
	problem: FormProblem,
) {
	const key = field.key
	const { group, option, row } = problem
	if (field.type === 'actions') {
		if (group == null) return row == null ? [] : [step('action', key, row)]
		const path = [step('group', key, group)]
		if (option != null) path.push(step('option', key, option, group))
		return path
	}
	if (field.detail === 'reward' && row != null)
		return [step('rewardEntry', key, row)]
	if (field.detail === 'modifiers') {
		const path = [step('modifiers', key)]
		if (row != null) path.push(step('modifier', key, row))
		return path
	}
	const path: Step[] = []
	if (section.page) path.push(step('limit'))
	if (field.type === 'endPlan' && problem.condition) {
		if (group != null) path.push(step('conditionGroup', key, group))
		path.push(step(problem.condition, key, row, group))
	}
	if (field.type === 'triggers' && row != null)
		path.push(step('trigger', key, row))
	return path
}
function same(a: Step, b: Step) {
	return (
		a.kind === b.kind &&
		a.field === b.field &&
		a.index === b.index &&
		a.group === b.group
	)
}
export function useFormPages(
	draft: Draft,
	root: Ref<HTMLElement | null>,
	currentTab: Ref<string | undefined>,
	defaultAction: (key: string) => FormField['defaultAction'],
) {
	const page = computed(() => draft.pages.at(-1))
	const body = () => root.value?.closest<HTMLElement>('.ui-dialog__body')
	const buttons = () => Array.from(root.value?.querySelectorAll('button') ?? [])
	function listOf(s: Step) {
		switch (s.kind) {
			case 'action':
				return draft.actionLists[s.field].always
			case 'group':
				return draft.actionLists[s.field].groups
			case 'option':
				return draft.actionLists[s.field].groups[s.group!].options
			case 'rewardEntry':
			case 'modifier':
				return draft.rowLists[s.field]
			case 'trigger':
				return draft.triggerLists[s.field]
			case 'conditionGroup':
			case 'condition':
			case 'time':
				return rulesOf(draft.endPlans[s.field], s.group)
		}
	}
	function named(s: Step) {
		const obj = listOf(s)?.[s.index!]
		return obj && ('name' in obj || 'rules' in obj) ? obj : undefined
	}
	const editable = computed(() => page.value && named(page.value))
	function title(s: Step) {
		const label = locations[s.kind].label
		return (
			named(s)?.name?.trim() ||
			(s.kind === 'group' || s.kind === 'option'
				? label + ' ' + (s.index! + 1)
				: label)
		)
	}
	function enter(s: Step, create = false) {
		const add = defaultAction(s.field) ?? 'add'
		const previous =
			page.value?.kind === 'add' || page.value?.kind === 'addCondition'
				? draft.pages.pop()
				: undefined
		const frame: Page = {
			...s,
			scroll: previous?.scroll ?? body()?.scrollTop ?? 0,
			focus:
				previous?.focus ??
				buttons().findIndex((b) => b === document.activeElement),
		}
		if (create) {
			const list = listOf(s)!
			frame.index = list.length
			switch (s.kind) {
				case 'action':
					draft.actionLists[s.field].always.push(actionRow(add))
					break
				case 'group':
					draft.actionLists[s.field].groups.push({
						name: '',
						min: '1',
						max: '1',
						options: [],
					})
					break
				case 'option':
					draft.actionLists[s.field].groups[s.group!].options.push({
						name: '',
						rows: [actionRow(add)],
					})
					break
				case 'rewardEntry':
				case 'modifier':
					draft.rowLists[s.field].push({ ...actionRow(), kind: 'points' })
					break
				case 'trigger':
					draft.triggerLists[s.field].push(
						s.field === 'rewardTrigger'
							? { eventKind: '' }
							: { action: 'add_charge', eventKind: '' },
					)
					break
				case 'conditionGroup':
					draft.endPlans[s.field].rules.push({ mode: 'all', rules: [] })
					break
				case 'time':
					rulesOf(draft.endPlans[s.field], s.group).push({
						durationInSeconds: 0,
					})
					break
				case 'condition':
					rulesOf(draft.endPlans[s.field], s.group).push({
						eventCount: 1,
						triggers: [{ eventKind: '' }],
					})
					break
			}
			frame.pristine = JSON.stringify(list[frame.index])
		} else if (s.kind === 'option') {
			frame.existing = [
				...draft.actionLists[s.field].groups[s.group!].options[s.index!].rows,
			]
		}
		draft.pages.push(frame)
		void nextTick(() => {
			body()?.scrollTo(0, 0)
			root.value?.focus({ preventScroll: true })
		})
	}
	function leave(depth: number, remove = false) {
		let last: Page | undefined
		while (draft.pages.length > depth) {
			const frame = draft.pages.pop()!
			last = frame
			const list = listOf(frame)
			if (!list) continue
			const item = list[frame.index!]
			if (!remove && frame.kind === 'option' && 'rows' in item) {
				// A previously edited incomplete row belongs to the draft even if its values return to defaults.
				for (
					let i = item.rows.length - 1;
					i >= 0 && item.rows.length > 1;
					i--
				) {
					const row = item.rows[i]
					if (
						!frame.existing?.includes(row) &&
						!row.targetId &&
						row.kind === 'item' &&
						row.amount === '1' &&
						row.target === 'self' &&
						row.action === (defaultAction(frame.field) ?? 'add')
					)
						item.rows.splice(i, 1)
				}
			}
			if (remove || frame.pristine === JSON.stringify(item))
				list.splice(frame.index!, 1)
		}
		if (!last) return
		const { scroll, focus } = last
		void nextTick(() => {
			const list = buttons()
			;(list[Math.min(focus, list.length - 1)] ?? root.value)?.focus({
				preventScroll: true,
			})
			body()?.scrollTo(0, scroll)
		})
	}
	const shared = (issue: FormIssue) => {
		if (issue.tab !== currentTab.value) return -1
		let depth = 0
		while (
			depth < draft.pages.length &&
			depth < issue.steps.length &&
			same(draft.pages[depth], issue.steps[depth])
		)
			depth++
		return depth
	}
	async function follow(issue: FormIssue) {
		const depth = Math.max(0, shared(issue))
		leave(depth)
		draft.chosenTab = issue.tab ?? ''
		await nextTick()
		for (const s of issue.steps.slice(depth)) {
			enter(s)
			await nextTick()
		}
	}
	return { page, editable, title, enter, leave, shared, follow }
}
