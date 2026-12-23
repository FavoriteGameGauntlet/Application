<script setup lang="ts">
import { pointVisibility } from '../../../components/catalogTable'
import { nameMaxLength } from '../../../constants/nameLimits'
import { computed } from 'vue'
import type {
	CatalogEntry,
	CatalogEntryInput,
	CatalogKind,
	PointVisibility,
} from '../../../api-facade/contracts'
import {
	nameField,
	descriptionField,
	type FormCheck,
	type FormField,
	type FormRow,
	type FormSection,
	type FormTab,
	type FormValues,
	type TriggerFormRow,
} from '../../../components/formDialog'
import { manualChangeField } from '../../../components/formDialog'
import FormDialog from '../../../components/FormDialog.vue'
import { grantModifierConflict } from '../../../utils/condition'
import { useConditionsStore } from '../../../stores/conditionsStore'
import { useResourcesStore } from '../../../stores/resourcesStore'
import { useConditionalGrantsStore } from '../../../stores/conditionalGrantsStore'
import { catalogEditors } from '../../../interface/application'
import {
	actionDraft,
	actionsField,
	formActions,
} from '../../../utils/actionDraft'
import { formatSpanExact, parseSpan } from '../../../utils/format'
import { itemConditionLabels } from '../../../utils/itemCondition'
import { actsOnChosen } from '../../../utils/itemUse'
import {
	effectTriggersToForm,
	modifiersToForm,
	parsedRows,
	parseEffectTriggers,
	parseModifiers,
	parseTriggers,
	problemOf,
	triggersToForm,
} from '../../../utils/formRows'
import type { ItemCondition, PerkAbility } from '../../../api-facade/contracts'

type Props = {
	busy: boolean
	open: boolean
	kind: CatalogKind
	/** undefined is a new entry */
	entry?: CatalogEntry
	/** the page decides whether a new point type is shared; it cannot change later */
	shared?: boolean
}

const { open, kind, entry, shared = false } = defineProps<Props>()

const emit = defineEmits<{ close: []; save: [input: CatalogEntryInput] }>()

const conditions = useConditionsStore()
const resources = useResourcesStore()
const grants = useConditionalGrantsStore()

const textOf = (values: FormValues, key: string) =>
	String(values[key] ?? '').trim()

/** the whole number typed into the field, undefined while it is empty, NaN for anything else */
const numberOf = (values: FormValues, key: string) => {
	const text = textOf(values, key)

	if (text === '') return undefined

	const number = Number(text)

	return Number.isInteger(number) ? number : NaN
}

const wholeField = (
	field: Omit<FormField, 'check'>,
	need: string,
	min = -Infinity,
	max = Infinity,
): FormField => ({
	...field,
	numeric: true,
	check: (values) => {
		const number = numberOf(values, field.key)

		return number === undefined || (number >= min && number <= max)
			? undefined
			: { text: need }
	},
})

const rowsOf = (values: FormValues, key: string) =>
	(values[key] as FormRow[] | undefined) ?? []

/** the time of a renewal is at most ten years */
const MAX_RENEWAL = 315_360_000

/** a chip per length that is asked for most; `custom` opens a line for the rest */
const durationPresets = [
	{ value: 'none', label: 'Пока не снимут' },
	{ value: '3600', label: '1 час' },
	{ value: '86400', label: '1 день' },
	{ value: '259200', label: '3 дня' },
	{ value: '604800', label: 'Неделя' },
	{ value: 'custom', label: 'Своё' },
]

// Leave room for the longest unit label and a full 255/255 counter.
const pointColumns = 'repeat(auto-fit, minmax(min(154px, 100%), 1fr))'

const itemRequirements = Object.entries(itemConditionLabels).map(
	([value, text]) => ({ value, ...text }),
)

const sections = computed<FormSection[]>(() => {
	const common: FormField[] = [nameField, descriptionField]

	switch (kind) {
		case 'point-types':
			return [
				{ fields: common },
				{
					title: 'Формы единиц',
					columns: pointColumns,
					fields: [
						{
							key: 'unit1',
							maxLength: nameMaxLength,
							label: 'Для 1',
							required: 'формы единиц',
						},
						{
							key: 'unit2',
							maxLength: nameMaxLength,
							label: 'Для 2–4',
							required: 'формы единиц',
						},
						{
							key: 'unit5',
							maxLength: nameMaxLength,
							label: 'Для 5 и больше',
							required: 'формы единиц',
						},
					],
				},
				{
					title: 'Правила',
					columns: 'repeat(2, minmax(0, 1fr))',
					fields: [
						{
							key: 'visibility',
							label: 'Кто видит',
							type: 'select',
							options: Object.entries(pointVisibility).map(
								([value, label]) => ({ value, label }),
							),
						},
					],
				},
				{
					columns: pointColumns,
					fields: [
						wholeField(
							{
								key: 'startValue',
								label: 'Начальное значение',
							},
							'Начальное значение должно быть целым',
						),
						wholeField(
							{ key: 'minimum', label: 'Минимум', placeholder: 'Без лимита' },
							'Минимум должен быть целым',
						),
						wholeField(
							{ key: 'maximum', label: 'Максимум', placeholder: 'Без лимита' },
							'Максимум должен быть целым',
						),
					],
				},
			]
		case 'items':
			return [
				{
					fields: [
						...common,
						wholeField(
							{
								key: 'usesMax',
								label: 'Количество использований',
								width: 120,
								required: 'количество использований',
							},
							'Количество использований должно быть целым и больше нуля',
							1,
						),
						{
							key: 'conditions',
							label: 'Условия',
							type: 'chips',
							options: itemRequirements,
							addLabel: 'Условие',
							check: (values) => {
								const conditions = values.conditions as ItemCondition[]

								return conditions.includes('target_online') &&
									conditions.includes('target_offline')
									? {
											text: 'Условие должно быть одно: «Цель в сети» или «Цель не в сети»',
										}
									: undefined
							},
						},
					],
				},
				{
					tab: 'actions',
					fields: [
						{
							...actionsField('entries'),
							actionPreview: (values) => ({
								conditions: values.conditions as ItemCondition[],
							}),
						},
						manualChangeField('isManualChange'),
					],
				},
			]
		case 'effects':
			return [
				{
					tab: 'effect',
					fields: [
						...common,
						{
							key: 'modifiers',
							label: 'Пока действует',
							type: 'rows',
							variant: 'modifier',
							empty:
								'Очки, которые меняются сами, пока эффект активен. Можно оставить пустым.',
							addLabel: 'Изменение очков',
							check: (values) =>
								problemOf(parseModifiers(rowsOf(values, 'modifiers'))),
						},
						{
							key: 'durationPreset',
							label: 'Сколько действует',
							type: 'choice',
							options: durationPresets,
						},
						{
							key: 'duration',
							label: 'Длительность',
							placeholder: '2 ч 30 м',
							required: 'длительность',
							when: { key: 'durationPreset', is: 'custom' },
							check: (values) =>
								parseSpan(textOf(values, 'duration')) === undefined
									? {
											text: 'Длительность должна быть вида «2 ч» или «1 д»',
										}
									: undefined,
						},
					],
				},
				{
					tab: 'counter',
					fields: [
						{ key: 'endCountOn', type: 'check', label: 'Счётчик событий' },
						wholeField(
							{
								key: 'endEventCount',
								label: 'Событий до завершения',
								width: 120,
								required: 'число событий до завершения',
							},
							'Число событий до завершения должно быть целым числом от 1 до 2 147 483 647',
							1,
							2147483647,
						),
						{
							key: 'endTriggers',
							label: 'Триггеры счётчика',
							type: 'triggers',
							addLabel: 'Триггер',
							hideTriggerActions: true,
						},
					],
				},
				{
					tab: 'end',
					fields: [
						{
							key: 'endChangeOn',
							type: 'check',
							label: 'Изменения при завершении',
						},
						actionsField('endEntries'),
						manualChangeField('endIsManualChange'),
					],
				},
			]
		default: {
			const modifiers: FormField = {
				key: 'modifiers',
				label: 'Пока перк у игрока',
				type: 'rows',
				variant: 'modifier',
				detail: 'modifiers',
				addLabel: 'Изменение очков',
				check: (values) =>
					problemOf(parseModifiers(rowsOf(values, 'modifiers'))),
			}

			const perkFields = [
				{
					...nameField,
					placeholder: 'Название перка',
				},
				{ ...descriptionField, optional: false, placeholder: 'Необязательно' },
				modifiers,
			]

			const limited = { key: 'abilityLimit', is: 'limited' }

			return [
				{
					tab: 'perk',
					fields: [...perkFields],
				},
				{
					tab: 'ability',
					fields: [
						{
							key: 'abilityOn',
							type: 'check',
							label: 'Активируемая способность',
						},
						{
							...actionsField('abilityEntries'),
							previewWhenEmpty: true,
							actionPreview: (values) => ({
								description: textOf(values, 'description'),
								modifiers: rowsOf(values, 'modifiers'),
								manual: values.abilityIsManualChange === true,
							}),
						},
						manualChangeField('abilityIsManualChange'),
					],
				},
				{
					tab: 'ability',
					page: 'limit',
					aside: {
						key: 'abilityLimit',
						type: 'segment',
						label: 'Сколько раз',
						options: [
							{ value: 'unlimited', label: 'Сколько угодно' },
							{ value: 'limited', label: 'С лимитом' },
						],
					},
					fields: [
						wholeField(
							{
								key: 'abilityUsesMax',
								label: 'Максимум',
								required: 'максимум использований',
								when: limited,
							},
							'Максимум использований должен быть целым, от 1',
							1,
						),
						wholeField(
							{
								key: 'abilityUsesStart',
								label: 'У нового владельца',
								required: 'использования у нового владельца',
								when: limited,
							},
							'Использования у нового владельца должны быть целым числом от 0',
							0,
						),
						{
							key: 'abilityRenews',
							label: 'Полное восстановление',
							type: 'check',
							when: limited,
						},
						{
							key: 'abilityRenewal',
							label: 'Период',
							type: 'span',
							required: 'период восстановления',
							when: { key: 'abilityRenews', is: true },
							check: (values) => {
								const seconds = numberOf(values, 'abilityRenewal')

								return seconds !== undefined &&
									!(seconds >= 1 && seconds <= MAX_RENEWAL)
									? {
											text: 'Восстановление должно быть целым сроком до 10 лет',
										}
									: undefined
							},
						},
					],
				},
				{
					tab: 'ability',
					page: 'charges',
					fields: [
						wholeField(
							{
								key: 'abilityCharges',
								label: 'Зарядов на одно использование',
								when: limited,
							},
							'Заряды должны быть целым числом от 0',
							0,
						),
					],
				},
				{
					tab: 'ability',
					page: 'charges',
					title: 'Триггеры',
					fields: [
						{
							key: 'abilityTriggers',
							detail: 'triggers',
							label: 'Триггеры',
							type: 'triggers',
							addLabel: 'Триггер',
							when: limited,
						},
					],
				},
			]
		}
	}
})

function counterValues(condition?: CatalogEntry['endCondition']): FormValues {
	return {
		endCountOn: condition != null,
		endEventCount: condition ? String(condition.eventCount) : '',
		endTriggers: effectTriggersToForm(condition?.triggers ?? []),
	}
}

function completionValues(change?: CatalogEntry['endChange']): FormValues {
	return {
		endChangeOn: change != null,
		endEntries: actionDraft(change),
		endIsManualChange: change?.isManualChange ?? false,
	}
}

function abilityValues(ability?: PerkAbility | null): FormValues {
	return {
		abilityEntries: actionDraft(ability ?? undefined),
		abilityIsManualChange: ability?.isManualChange ?? false,
		abilityUsesMax: ability?.uses ? String(ability.uses.max) : '3',
		abilityUsesStart: ability?.uses ? String(ability.uses.start) : '1',
		abilityCharges: String(ability?.chargesMax ?? 0),
		abilityTriggers: triggersToForm(ability?.triggers ?? []),
		abilityRenews: !!ability?.renewalPeriod,
		abilityRenewal: ability?.renewalPeriod ? String(ability.renewalPeriod) : '',
		abilityOn: !!ability,
		abilityLimit: ability?.uses ? 'limited' : 'unlimited',
	}
}

const tabs = computed<FormTab[] | undefined>(() => {
	if (kind === 'items')
		return [
			{ key: 'item', label: catalogEditors.items.children.basic.label },
			{ key: 'actions', label: catalogEditors.items.children.actions.label },
		]
	if (kind === 'effects')
		return [
			{ key: 'effect', label: catalogEditors.effects.children.basic.label },
			{
				key: 'counter',
				label: catalogEditors.effects.children.counter.label,
				optional: {
					key: 'endCountOn',
					addLabel: 'Добавить счётчик событий',
					removeLabel: 'Удалить счётчик',
					removeText: 'Количество событий и триггеры счётчика будут удалены.',
					defaults: counterValues(),
				},
			},
			{
				key: 'end',
				label: catalogEditors.effects.children.end.label,
				optional: {
					key: 'endChangeOn',
					addLabel: 'Добавить изменения при завершении',
					removeLabel: 'Удалить изменения при завершении',
					removeText:
						'Все действия, группы выбора и настройка ручного изменения будут удалены.',
					defaults: completionValues(),
				},
			},
		]

	if (kind !== 'perks') return undefined

	const { basic, ability } = catalogEditors.perks.children
	return [
		{ key: 'perk', label: basic.label },
		{
			key: 'ability',
			label: ability.label,
			initial: !!entry,
			optional: {
				key: 'abilityOn',
				addLabel: 'Добавить способность',
				removeLabel: 'Удалить способность',
				removeText:
					'Все действия, группы выбора и настройки использования этой способности будут удалены.',
				defaults: abilityValues(),
			},
		},
	]
})

/** the preset that holds the length of the effect, or `custom` for a length without a chip */
const durationPresetOf = (duration: number | null | undefined) => {
	if (duration == null) return 'none'

	return durationPresets.some((p) => p.value === String(duration))
		? String(duration)
		: 'custom'
}

const initial = computed<FormValues>(() => ({
	name: entry?.name ?? '',
	description: entry?.description ?? '',
	unit1: entry?.unitForms?.one ?? '',
	unit2: entry?.unitForms?.several ?? '',
	unit5: entry?.unitForms?.many ?? '',
	entries: actionDraft(entry),
	isManualChange: entry?.isManualChange ?? false,
	conditions: entry?.conditions ?? [],
	modifiers: modifiersToForm(entry?.modifiers ?? []),
	...counterValues(entry?.endCondition),
	...completionValues(entry?.endChange),
	...abilityValues(entry?.ability),
	durationPreset: durationPresetOf(entry?.duration),
	duration: entry?.duration ? formatSpanExact(entry.duration) : '',
	usesMax: entry?.usesMax != null ? String(entry.usesMax) : entry ? '' : '1',
	startValue: entry?.startValue != null ? String(entry.startValue) : '',
	minimum: entry?.minimum != null ? String(entry.minimum) : '',
	maximum: entry?.maximum != null ? String(entry.maximum) : '',
	visibility: entry?.visibility ?? 'all',
}))

const title = computed(() => (entry ? `Изменить «${entry.name}»` : undefined))

const submitLabel = computed(() => (entry ? 'Сохранить' : 'Создать'))

/** the rules that compare fields; each speaks only once its fields hold whole numbers */
const checks = computed<FormCheck[]>(() => {
	switch (kind) {
		case 'point-types':
			return [
				{
					fields: ['minimum', 'maximum'],
					check: (values) => {
						const min = numberOf(values, 'minimum')
						const max = numberOf(values, 'maximum')

						return min !== undefined && max !== undefined && min > max
							? 'Минимум должен быть не больше максимума'
							: undefined
					},
				},
				{
					fields: ['startValue'],
					check: (values) => {
						const start = numberOf(values, 'startValue') ?? 0
						const min = numberOf(values, 'minimum')
						const max = numberOf(values, 'maximum')

						return (min !== undefined && start < min) ||
							(max !== undefined && start > max)
							? 'Начальное значение должно быть между минимумом и максимумом'
							: undefined
					},
				},
			]
		case 'items':
			return [
				{
					fields: ['conditions', 'entries'],
					check: (values) =>
						(values.conditions as ItemCondition[]).some((c) =>
							c.startsWith('target_'),
						) && !formActions(values, 'entries').entries.some(actsOnChosen)
							? 'Для условий про цели должна быть строка с выбранным игроком'
							: undefined,
				},
			]
		case 'perks':
			return [
				{
					fields: ['modifiers'],
					check: (values) =>
						entry && grants.grantForPerk(entry.id)
							? grantModifierConflict(
									parsedRows(parseModifiers(rowsOf(values, 'modifiers'))),
									conditions.list,
									resources.pointTypes,
								)
							: undefined,
				},
				{
					fields: ['abilityUsesStart'],
					check: (values) =>
						Number(values.abilityUsesStart) > Number(values.abilityUsesMax) &&
						textOf(values, 'abilityUsesMax')
							? 'Начальное количество не может быть больше максимума'
							: undefined,
				},
				{
					fields: ['abilityCharges', 'abilityTriggers'],
					check: (values) =>
						!numberOf(values, 'abilityCharges') && triggersOf(values).length > 0
							? 'Зарядов на одно использование должно быть больше нуля: их меняют триггеры'
							: undefined,
				},
				{
					fields: ['abilityTriggers'],
					check: (values) =>
						(numberOf(values, 'abilityCharges') ?? 0) > 0 &&
						!triggersOf(values).some((t) => t.action === 'add_charge')
							? 'Должен быть триггер «Добавляет заряд»: без него заряды не копятся'
							: undefined,
				},
			]
		case 'effects':
			return [
				{
					fields: ['endTriggers'],
					check: (values) =>
						values.endCountOn === true && endTriggersOf(values).length === 0
							? 'Должен быть хотя бы один триггер счётчика'
							: undefined,
				},
				{
					fields: ['endEntries', 'endIsManualChange'],
					check: (values) =>
						values.endChangeOn === true &&
						formActions(values, 'endEntries').entries.length === 0 &&
						values.endIsManualChange !== true
							? 'При завершении должно быть изменение или ручное изменение'
							: undefined,
				},
			]
		default:
			return []
	}
})

const triggersOf = (values: FormValues) =>
	(values.abilityTriggers as TriggerFormRow[] | undefined) ?? []

const endTriggersOf = (values: FormValues) =>
	(values.endTriggers as TriggerFormRow[] | undefined) ?? []

/** the ability the form describes, null for a perk without one */
const abilityOf = (values: FormValues): PerkAbility | null => {
	if (values.abilityOn !== true) return null

	const { applyMode, allowActionSkips, entries } = formActions(
		values,
		'abilityEntries',
	)
	const isManualChange = values.abilityIsManualChange === true
	// without a limit there are no charges and no renewal
	if (textOf(values, 'abilityLimit') !== 'limited') {
		return {
			applyMode,
			allowActionSkips,
			isManualChange,
			entries,
			chargesMax: 0,
			triggers: [],
		}
	}

	const renewalPeriod = values.abilityRenews
		? numberOf(values, 'abilityRenewal')
		: undefined

	return {
		applyMode,
		allowActionSkips,
		isManualChange,
		entries,
		uses: {
			max: Number(textOf(values, 'abilityUsesMax')),
			start: Number(textOf(values, 'abilityUsesStart')),
		},
		chargesMax: numberOf(values, 'abilityCharges') ?? 0,
		...(renewalPeriod !== undefined && { renewalPeriod }),
		triggers: parseTriggers(triggersOf(values)),
	}
}

const onSave = (values: FormValues) => {
	const input: CatalogEntryInput = {
		name: textOf(values, 'name'),
		description: textOf(values, 'description'),
	}

	if (kind === 'point-types') {
		input.unitForms = {
			one: textOf(values, 'unit1'),
			several: textOf(values, 'unit2'),
			many: textOf(values, 'unit5'),
		}
		input.startValue = numberOf(values, 'startValue') ?? 0
		input.minimum = numberOf(values, 'minimum') ?? null
		input.maximum = numberOf(values, 'maximum') ?? null
		input.visibility = textOf(values, 'visibility') as PointVisibility

		if (!entry) input.isShared = shared
	}

	if (kind === 'items') {
		Object.assign(input, formActions(values, 'entries'))
		input.isManualChange = values.isManualChange === true
		input.usesMax = Number(textOf(values, 'usesMax'))
		input.conditions = values.conditions as ItemCondition[]
	}

	if (kind === 'effects' || kind === 'perks') {
		input.modifiers = parsedRows(parseModifiers(rowsOf(values, 'modifiers')))
	}

	if (kind === 'effects') {
		const preset = textOf(values, 'durationPreset')
		if (values.endChangeOn === true)
			input.endChange = {
				...formActions(values, 'endEntries'),
				isManualChange: values.endIsManualChange === true,
			}

		input.duration =
			preset === 'none'
				? null
				: preset === 'custom'
					? (parseSpan(textOf(values, 'duration')) ?? null)
					: Number(preset)

		input.endCondition =
			values.endCountOn === true
				? {
						eventCount: Number(textOf(values, 'endEventCount')),
						triggers: parseEffectTriggers(endTriggersOf(values)),
					}
				: null
	}

	if (kind === 'perks') {
		const ability = abilityOf(values)

		// a saved ability resets the uses and charges of every holder, so an
		// existing perk sends it only when the admin changed it
		if (
			!entry ||
			JSON.stringify(ability) !== JSON.stringify(abilityOf(initial.value))
		)
			input.ability = ability
	}

	emit('save', input)
}
</script>

<template>
	<FormDialog
		inline
		:location="catalogEditors[kind]"
		:defer-missing="!entry"
		:title-resource="
			entry && {
				kind: 'catalog',
				entry,
				view:
					kind === 'point-types'
						? entry.isShared
							? 'shared'
							: 'points'
						: kind,
			}
		"
		:open
		:busy
		:title
		:sections
		:tabs
		:checks
		:initial
		:submit-label
		@close="emit('close')"
		@save="onSave"
	/>
</template>
