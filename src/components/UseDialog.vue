<script setup lang="ts">
import { useConditionsStore } from '../stores/conditionsStore'
import { resourceNoun, isTransfer } from '../utils/actionKind'
import { useToastStore } from '../stores/toastStore'
import type { PickOption } from './ui/UiPickList.vue'
import ChangeList from './ChangeList.vue'
import { actionTags } from './catalogTable'
import {
	useResourceCard,
	type CardSource,
} from '../composables/useResourceCard'
import { useParametersStore } from '../stores/parametersStore'
import { computed, ref, watch } from 'vue'
import type {
	ApplyMode,
	CostRef,
	ResourceActionRow,
	ItemUse,
	Login,
} from '../api-facade/contracts'
import FormDialog from './FormDialog.vue'
import type { FormField, FormSection, FormValues } from './formDialog'
import { useMembersStore } from '../stores/membersStore'
import { useResourcesStore } from '../stores/resourcesStore'
import { useSessionStore } from '../stores/sessionStore'
import {
	groupActions,
	resolveActions,
	type Picks,
	type ActionOption,
} from '../utils/applyMode'
import { actionBalances } from '../utils/actionBalances'
import ActionChoices from './ActionChoices.vue'
import UiFormSection from './ui/UiFormSection.vue'
import {
	costChange,
	usesCounter,
	entryChange,
	labelledChange,
	wheelChange,
	type Change,
} from '../utils/formatResource'
import type { InterfaceLocation } from '../interface/locations'
import {
	allowedTargets,
	actionRecipients,
	actsOnChosen,
	type UseSlot,
	needsTargets,
	useSlots,
} from '../utils/itemUse'

/** Actions of an item, perk, wheel result, completed effect or exchange. */
export type UseSubject = {
	resource?: CardSource
	title: string
	/** the text of the main button, «Использовать» by default */
	action?: string
	text: string
	entries: ResourceActionRow[]
	applyMode: ApplyMode
	allowActionSkips?: boolean
	skipMissingRemovals?: boolean
	optionalRemovalIds?: number[]
	wheelCost?: CostRef[]

	/** whom `self` entries act on; the current user by default */
	holder?: Login
	/** the copy that is being used can be neither taken away nor copied by its own use */
	excludeCopyId?: number
}

type Props = {
	location: InterfaceLocation
	subject?: UseSubject
	preview?: boolean
	width?: number
	previewStatus?: string
	submitDisabled?: boolean
}

const { subject, preview } = defineProps<Props>()

export type SelectionSummary = {
	entryId?: number
	names: string[]
	owner: Login
	receiver?: Login
}
const emit = defineEmits<{
	close: []
	confirm: [use: ItemUse, selections: SelectionSummary[]]
}>()

const membersStore = useMembersStore()
const { trigger } = useResourceCard()
const conditions = useConditionsStore()
const conditionStatus = ref('')
watch(
	() => subject,
	async (value, _, cleanup) => {
		conditionStatus.value = ''
		const automatic = value?.entries.filter((e) => e.recipients)
		if (!automatic?.length) return
		let active = true
		cleanup(() => {
			active = false
		})
		conditionStatus.value = 'Проверяем условия…'
		try {
			await conditions.load()
			if (!active) return
			const unavailable = automatic.some((e) => {
				const c = conditions.byId.get(e.recipients!.conditionId)
				return !c || (c.kind === 'points' && !c.matchingLogins)
			})
			conditionStatus.value = unavailable
				? 'Не удалось определить получателей по условию'
				: ''
		} catch (e) {
			if (!active) return
			conditionStatus.value = 'Не удалось загрузить условия'
			useToastStore().error(e)
		}
	},
	{ immediate: true },
)
const resourcesStore = useResourcesStore()
const sessionStore = useSessionStore()

/** whom `self` entries act on: the one whose copy completed, not always the current user */
const holder = computed(() => subject?.holder ?? sessionStore.login)

/** what the form holds so far: the sections below are built from it */
const current = ref<FormValues>({})

const listOf = (values: FormValues, key: string) =>
	(values[key] as string[] | undefined) ?? []

const targets = computed(() => listOf(current.value, 'targets'))
const picks = ref<Picks>({})
const list = computed(() =>
	groupActions(
		subject?.entries ?? [],
		subject?.applyMode,
		subject?.allowActionSkips,
	),
)
const choosesEntries = computed(() => list.value.groups.length > 0)
const showSummary = computed(() => choosesEntries.value || !!preview)
const selection = computed(() => resolveActions(list.value, picks.value))
const entries = computed(() => selection.value.selected)
function skipsRemoval(row: ResourceActionRow) {
	return (
		row.action === 'remove' &&
		row.selection === 'catalog' &&
		(subject?.skipMissingRemovals === true ||
			(row.entryId != null &&
				!!subject?.optionalRemovalIds?.includes(row.entryId)))
	)
}
function project(rows: ResourceActionRow[]) {
	return actionBalances(
		resourcesStore,
		rows,
		holder.value,
		targets.value,
		membersStore.list,
		subject?.wheelCost,
		skipsRemoval,
		subject?.excludeCopyId,
	)
}
const totals = computed(() => project(entries.value))
const requiredProblem = computed(() => project(list.value.always).problem)
function reason(option: ActionOption) {
	if (requiredProblem.value || entries.value.includes(option.rows[0])) return ''
	const i = list.value.groups.findIndex((g) => g.options.includes(option))
	const group = list.value.groups[i]
	const k = group.options.indexOf(option)
	const next = {
		...picks.value,
		[i]: [...(group.max === 1 ? [] : (picks.value[i] ?? [])), String(k)],
	}
	return project(resolveActions(list.value, next).selected).problem
}
const costs = computed(() =>
	(subject?.wheelCost ?? []).map((c) =>
		costChange(c, resourcesStore.pointTypes),
	),
)
const wheelPreview = computed(() => !!preview && !!subject?.wheelCost)
const namesList = new Intl.ListFormat('ru')
function previewChanges(entry: ResourceActionRow): Change[] {
	if (!wheelPreview.value) return [entryChange(entry)]
	const fallback = [wheelChange(entry)]
	const player = (login: Login) => '«' + membersStore.nameOf(login) + '»'
	if (entry.resourceType === 'points' && isTransfer(entry)) {
		const targetsForAction = actionRecipients(
			entry,
			holder.value,
			targets.value,
			membersStore.list,
		)
		if (!targetsForAction.length) return fallback
		const { resource, text: what } = labelledChange(entry)
		return targetsForAction.map((login) => ({
			resource,
			text:
				what +
				(entry.action === 'give' ? ' игроку ' : ' у игрока ') +
				player(login),
		}))
	}
	if (entry.selection !== 'pick' || entry.entryId == null) return fallback
	const selected = rows.value.filter(
		(row) => row.slot.entryId === entry.entryId,
	)
	if (!selected.length) return fallback
	const result: Change[] = []
	for (const row of selected) {
		const { owner, slot } = row
		if (!owner || row.short) return fallback
		const ids = row.choose
			? listOf(current.value, row.key)
			: row.options.map((o) => o.value)
		if (ids.length !== slot.count) return fallback
		const names: string[] = []
		for (const id of ids) {
			const option = row.options.find((o) => o.value === id)
			if (!option) return fallback
			names.push('«' + option.label + '»')
		}
		const noun = names.length > 1 ? 'предметы' : resourceNoun[slot.kind]
		const what = noun + ' ' + namesList.format(names)
		if (entry.action === 'give' && slot.receiver)
			result.push({
				text: 'Передать ' + what + ' игроку ' + player(slot.receiver),
			})
		else if (entry.action === 'take')
			result.push({ text: 'Забрать ' + what + ' у игрока ' + player(owner) })
		else if (entry.action === 'remove')
			result.push({
				text:
					'Удалить ' +
					what +
					(owner === holder.value ? '' : ' у игрока ' + player(owner)),
			})
		else if (entry.action === 'copy') {
			if (!slot.copyTo?.length) return fallback
			for (const to of slot.copyTo) {
				const source = owner === to ? '' : ' у игрока ' + player(owner)
				const target = to === holder.value ? '' : ' для ' + player(to)
				result.push({ text: 'Скопировать ' + what + source + target })
			}
		}
	}
	return result.length ? result : fallback
}
const summary = computed(() =>
	entries.value
		.filter(
			(r) =>
				r.selection === 'pick' ||
				isTransfer(r) ||
				r.resourceId == null ||
				!totals.value.balances.some(
					(b) => b.kind === r.resourceType && b.id === r.resourceId,
				),
		)
		.flatMap(previewChanges),
)
const transferProblem = () => {
	const limit = useParametersStore().number('ItemMaximumHeld')
	if (limit === undefined) return
	const incoming = new Map<Login, number>()
	for (const s of slots.value) {
		if (s.kind === 'item' && s.receiver)
			incoming.set(s.receiver, (incoming.get(s.receiver) ?? 0) + s.count)
	}
	for (const [login, count] of incoming) {
		const room = resourcesStore.itemSlotsLeft(login)
		if (room !== undefined && count > room)
			return `У игрока ${membersStore.nameOf(login)} не хватит места. Лимит предметов: ${limit}.`
	}
}
const withTargets = computed(() => needsTargets(entries.value))

const candidates = computed(() =>
	allowedTargets(membersStore.list, holder.value, entries.value),
)

/** the targets only receive copies, nothing is taken from them or done to them */
const onlyReceive = computed(() =>
	entries.value.filter(actsOnChosen).every((e) => e.action === 'give'),
)

const slots = computed(() =>
	useSlots(
		entries.value,
		holder.value,
		targets.value,
		membersStore.list,
		skipsRemoval,
	),
)

/** the copies of `login` an entry can take or copy; the copy that is being used is never one of them */
const copiesOf = (
	login: Login,
	{ kind, itemId, receiver, copyTo }: UseSlot,
): PickOption[] => {
	const res = resourcesStore.byUser[login]
	if (!res) return []
	if (kind === 'perk') {
		const recipients = receiver ? [receiver] : (copyTo ?? [])
		return res.perks
			.filter(
				(p) =>
					!p.isConditionGranted &&
					!recipients.some((target) =>
						resourcesStore.byUser[target]?.perks.some(
							(other) => other.id === p.id,
						),
					),
			)
			.map((p) => ({
				value: String(p.userPerkId),
				label: p.name,
				resource: { kind, id: p.id },
				counter:
					p.usesLeft != null && p.usesMax != null
						? usesCounter({ usesLeft: p.usesLeft, usesMax: p.usesMax })
						: undefined,
			}))
	}
	if (kind === 'effect')
		return res.effects
			.filter((e) => e.remainingTime == null || e.remainingTime > 0)
			.map((e) => ({
				value: String(e.id),
				label: e.name,
				resource: { kind, id: e.effectId },
				meta: resourcesStore.effectTimeLeft(login, e) ?? `№${e.id}`,
			}))
	return res.items
		.filter(
			(i) =>
				(itemId === undefined || i.itemId === itemId) &&
				i.id !== subject?.excludeCopyId,
		)
		.map((i) => ({
			value: String(i.id),
			label: i.name,
			resource: { kind: 'item' as const, id: i.itemId },
			counter: usesCounter(i),
		}))
}
/** `login` holds the copy that is being used, and an entry for `itemId` would offer it if it were allowed */
const holdsUsedCopy = (login: Login, itemId?: number) =>
	subject?.excludeCopyId !== undefined &&
	(resourcesStore.byUser[login]?.items ?? []).some(
		(i) =>
			i.id === subject?.excludeCopyId &&
			(itemId === undefined || i.itemId === itemId),
	)

/** the owner is in the key, so the copies picked for one player never carry over to another */
const slotKey = (index: number, slot: UseSlot, owner?: Login) =>
	`slot-${slot.kind}-${index}-${JSON.stringify([slot.entryId, owner, slot.receiver, slot.copyTo])}`

const fromKey = (index: number) => `from-${index}-${slots.value[index].entryId}`

const takesFromTargets = computed(() =>
	entries.value
		.filter(actsOnChosen)
		.filter(
			(e) =>
				(e.action === 'take' && e.resourceType !== 'points') ||
				(e.action === 'remove' &&
					e.target === 'chosen' &&
					(e.selection === 'pick' || e.resourceType === 'item')),
		),
)
const lacksCopies = (login: Login, entries: ResourceActionRow[]) =>
	!!resourcesStore.byUser[login] &&
	useSlots(
		entries,
		holder.value,
		[login],
		membersStore.list,
		skipsRemoval,
	).some((slot) => !slot.optional && copiesOf(login, slot).length < slot.count)

/**
 * The backend refuses a copy named twice, so a copy that another slot takes
 * (whole, or by a pick) is not offered to this one: stealing the only item of
 * a player leaves nothing to duplicate.
 */
const rows = computed(() => {
	const takenWhole = new Set<string>()
	/** the slots that name a player go first: the one that copies from the whole party takes what is left */
	const order = slots.value
		.map((slot, index) => ({ slot, index }))
		.sort((a, b) => Number(!a.slot.owner) - Number(!b.slot.owner))

	const byIndex = order.map(({ slot, index }) => {
		const isParty = !slot.owner
		/** a slot that copies from the party asks whose copy first */
		const source = isParty
			? listOf(current.value, fromKey(index))[0]
			: undefined
		const owner = isParty ? source : slot.owner
		const key = slotKey(index, slot, owner)
		const pickedElsewhere = new Set(
			Object.entries(current.value)
				.filter(([k]) => k.startsWith(`slot-${slot.kind}-`) && k !== key)
				.flatMap(([, ids]) => ids as string[]),
		)
		const all = owner ? copiesOf(owner, slot) : []
		const options = all.filter(
			(o) =>
				!takenWhole.has(slot.kind + o.value) && !pickedElsewhere.has(o.value),
		)
		/** more copies than the entry takes, so the user picks which ones */
		const choose = options.length > slot.count
		if (slot.optional && owner && resourcesStore.byUser[owner]) {
			const payment =
				owner === holder.value
					? (subject?.wheelCost ?? []).reduce(
							(count, cost) =>
								cost.kind === 'item' && cost.id === slot.itemId
									? count + cost.amount
									: count,
							0,
						)
					: 0
			if (options.length - payment < slot.count) return undefined
		}

		if (owner && !choose)
			options.forEach((o) => takenWhole.add(slot.kind + o.value))

		return {
			index,
			row: {
				key,
				index,
				slot,
				isParty,
				/** the player the copy is taken from, once picked */
				owner,
				/** nobody is picked to copy from yet, so there are no copies to show */
				pending: !owner,
				options,
				choose,
				/** fewer copies than the entry takes */
				short: !!owner && options.length < slot.count,
				/** the copies would be enough, but other slots take them */
				taken:
					!!owner && all.length >= slot.count && options.length < slot.count,
				usedCopy:
					slot.kind === 'item' && !!owner && holdsUsedCopy(owner, slot.itemId),
			},
		}
	})

	return byIndex
		.filter((r) => r !== undefined)
		.sort((a, b) => a.index - b.index)
		.map(({ row }) => row)
})

function heading(owner: Login, slot: UseSlot) {
	const source = wheelPreview.value
		? 'игрока «' + membersStore.nameOf(owner) + '»'
		: membersStore.nameOf(owner)
	const what =
		wheelPreview.value && slot.kind === 'item' && slot.count > 1
			? 'Какие предметы'
			: 'Какой ' + resourceNoun[slot.kind]
	if (!slot.owner) return `${what} скопировать у ${source}`
	if (slot.receiver)
		return owner === holder.value
			? `${what} передать игроку ${wheelPreview.value ? '«' + membersStore.nameOf(slot.receiver) + '»' : membersStore.nameOf(slot.receiver)}`
			: `${what} забрать у ${source}`
	return owner === holder.value
		? `${what} удалить`
		: `${what} удалить у ${source}`
}

const sections = computed<FormSection[]>(() => {
	const result: FormSection[] = []

	if (withTargets.value) {
		const chosen = entries.value.filter(actsOnChosen)
		const label = onlyReceive.value
			? 'Кому передать'
			: !wheelPreview.value
				? 'На кого'
				: chosen.every((e) => e.action === 'take')
					? 'У кого забрать'
					: chosen.every((e) => e.action === 'remove')
						? 'У кого удалить'
						: chosen.every((e) => e.action === 'copy')
							? 'Кому скопировать'
							: 'На кого'

		result.push({
			title: label,
			fields: [
				{
					key: 'targets',
					label,
					type: 'pick',
					required: 'цель',
					options: candidates.value.map((m) => ({
						value: m.user.login,
						resource: { kind: 'player', login: m.user.login },
						label: membersStore.nameOf(m.user.login),
						color: m.user.color,
						avatarUrl: m.user.avatarUrl,
						...(lacksCopies(m.user.login, takesFromTargets.value) && {
							disabled: true,
							meta: 'нечего забрать',
						}),
					})),
					...(!candidates.value.length && {
						hint: 'Сейчас подходящих игроков нет.',
					}),
				},
			],
		})
	}

	// not in the order of the entries: what is taken from the chosen players follows «На кого», copying comes last
	const ordered = [
		...rows.value.filter((r) => !r.isParty),
		...rows.value.filter((r) => r.isParty),
	]

	for (const row of ordered) {
		if (row.isParty) {
			result.push({
				title: 'У кого скопировать',
				fields: [
					{
						key: fromKey(row.index),
						label: 'У кого скопировать',
						type: 'pick',
						limit: 1,
						required: 'игрока',
						options: membersStore.list.map((m) => {
							const login = m.user.login
							const blocked =
								!!resourcesStore.byUser[login] &&
								copiesOf(login, row.slot).length < row.slot.count

							return {
								value: login,
								resource: { kind: 'player' as const, login },
								label: membersStore.nameOf(login),
								color: m.user.color,
								avatarUrl: m.user.avatarUrl,
								...(blocked && {
									disabled: true,
									meta:
										row.slot.kind === 'item' &&
										holdsUsedCopy(login, row.slot.itemId)
											? 'используется'
											: 'нечего копировать',
								}),
							}
						}),
					},
				],
			})
		}

		if (!row.owner) continue

		const field: FormField = {
			key: row.key,
			label: heading(row.owner, row.slot),
			type: 'pick',
			limit: row.slot.count,
			required: resourceNoun[row.slot.kind],
			options: row.options,
			...(row.short && {
				invalid: true,
				hint: row.usedCopy
					? 'Нельзя выбрать предмет, который используете. Предметов для выбора нет.'
					: row.taken
						? 'Подходящие экземпляры уже выбраны для других действий.'
						: `У ${membersStore.nameOf(row.owner)} нет подходящих ресурсов.`,
			}),
		}

		result.push({ title: field.label, fields: [field] })
	}

	return result
})

/** a slot with exactly as many copies as it takes has nothing to choose, so they are picked from the start */
const initial = computed<FormValues>(() =>
	Object.fromEntries(
		rows.value
			.filter((r) => !r.pending && !r.choose && !r.short)
			.map((r) => [r.key, r.options.map((o) => o.value)]),
	),
)

const onChange = (values: FormValues) => {
	current.value = values
}

const onSave = (values: FormValues) => {
	if (preview) return
	if (showSummary.value && (selection.value.problem || totals.value.problem))
		return
	const use: ItemUse = {
		...(choosesEntries.value && { entryIds: selection.value.ids }),
		...(withTargets.value && { targetLogins: listOf(values, 'targets') }),
	}
	const keys = {
		item: 'userItemIds',
		perk: 'userPerkIds',
		effect: 'userEffectIds',
	} as const
	const selections: SelectionSummary[] = []
	for (const row of rows.value) {
		const picked = listOf(values, row.key)
		if (!row.owner || picked.length !== row.slot.count) return
		const key = keys[row.slot.kind]
		;(use[key] ??= []).push(...picked.map(Number))
		selections.push({
			entryId: row.slot.entryId,
			owner: row.owner,
			receiver: row.slot.receiver,
			names: picked.map((id) => row.options.find((o) => o.value === id)!.label),
		})
	}
	emit('confirm', use, selections)
}

/** an inventory that is in the store may be old (it is read again only when someone looks at the player), so each one is read once per opening */
const refreshed = new Set<Login>()

watch(
	() => subject,
	() => {
		current.value = {}
		picks.value = {}
		refreshed.clear()
	},
)

/** whose inventory the form reads: the owners of the slots, everyone to copy from, the players to take from */
const inventoriesNeeded = computed(() => [
	...new Set([
		...(subject && showSummary.value
			? [
					holder.value,
					...entries.value.flatMap((e) =>
						actionRecipients(e, holder.value, targets.value, membersStore.list),
					),
				]
			: []),
		...slots.value.flatMap((s) => (s.receiver ? [s.receiver] : [])),
		...slots.value.flatMap((s) =>
			!s.owner ? membersStore.list.map((m) => m.user.login) : [s.owner],
		),
		...(takesFromTargets.value.length
			? candidates.value.map((m) => m.user.login)
			: []),
	]),
])

watch(
	inventoriesNeeded,
	(logins) => {
		logins.forEach((login) => {
			if (refreshed.has(login)) return

			refreshed.add(login)
			resourcesStore.loadUser(login).catch((e) => useToastStore().error(e))
		})
	},
	{ immediate: true },
)
</script>

<template>
	<FormDialog
		:location
		:open="!!subject"
		:reset-key="subject?.excludeCopyId"
		:title-resource="subject?.resource"
		:title="subject?.title ?? ''"
		:subtitle="subject?.text"
		:checks="[{ fields: ['targets'], check: transferProblem }]"
		:sections
		:initial
		:submit-label="subject?.action ?? 'Использовать'"
		:close-only="preview"
		:responsive="showSummary"
		:width="width ?? (list.groups.length > 1 ? 560 : 480)"
		@close="emit('close')"
		@save="onSave"
		:submit-disabled="
			submitDisabled ||
			!!conditionStatus ||
			!!(showSummary && (selection.problem || totals.problem))
		"
		:status="
			conditionStatus ||
			(showSummary
				? totals.problem || selection.problem || previewStatus
				: undefined)
		"
		:invalid-status="showSummary && !!totals.problem"
		@change="onChange"
	>
		<template
			v-if="
				subject?.resource?.kind === 'item' &&
				subject.entries.length &&
				!choosesEntries
			"
			#subtitle
			><ChangeList :changes="actionTags(subject.entries)"
		/></template>
		<slot />
		<slot v-if="showSummary" name="choices">
			<UiFormSection v-if="costs.length" title="Стоимость прокрута"
				><ChangeList :changes="costs"
			/></UiFormSection>
			<ActionChoices
				:list
				v-model="picks"
				:reason
				:format-change="wheelPreview ? wheelChange : undefined"
			/>
		</slot>
		<template #after>
			<slot name="summary">
				<UiFormSection
					v-if="showSummary && (summary.length || totals.balances.length)"
					:title="totals.problem ? 'Сейчас в наличии' : 'Итог'"
					class="total"
					aria-live="polite"
				>
					<ChangeList
						v-if="summary.length && !totals.problem"
						:changes="summary"
					/>
					<div v-for="b in totals.balances" :key="b.key" class="balance">
						<span
							>{{ b.name
							}}<span v-if="b.owner">
								·
								<span v-bind="trigger({ kind: 'player', login: b.owner })">{{
									membersStore.nameOf(b.owner)
								}}</span></span
							></span
						>
						<b
							>{{ b.before
							}}<template v-if="!totals.problem"> → {{ b.after }}</template></b
						>
					</div>
				</UiFormSection>
			</slot>
		</template>
	</FormDialog>
</template>
<style scoped>
.balance {
	display: flex;
	align-items: center;
	justify-content: space-between;
	gap: var(--space-2);
	flex-wrap: wrap;
	font: var(--type-body-sm);
	color: var(--text-muted);
	overflow-wrap: anywhere;
}
.balance b {
	font: var(--type-mono);
	color: var(--text-strong);
}
.total {
	border-top: 1px solid var(--border-subtle);
	padding-top: var(--space-4);
}
</style>
