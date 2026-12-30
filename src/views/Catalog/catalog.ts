import { compareNames } from '../../utils/alphabetical'
import { hasGroups } from '../../utils/applyMode'
import { actionDelta, isTransfer } from '../../utils/actionKind'
import { withAll } from '../../components/filterOptions'
import type {
	ApplyMode,
	CatalogEntry,
	ResourceActionRow,
	ResourceKind,
	WheelCatalogGroup,
	PointType,
} from '../../api-facade/contracts'
import {
	type CatalogView,
	type CatalogCardEntry as Entry,
	type CatalogCardView as Tab,
	type WheelEntry,
	entryKey,
	wheelEntry,
	catalogChanges,
} from '../../components/catalogTable'
import {
	type CatalogLink as Link,
	type TriggerName,
	actionSummary,
	recipientOf,
	catalogSections,
	perkSummary,
} from '../../components/catalogDetails'
import { catalogEditors, catalogInterface } from '../../interface/application'
import {
	changeText,
	normalizeChangeSearch,
	labelledChange,
	recipientLabel,
} from '../../utils/formatResource'
import { formatSpanExact } from '../../utils/format'
import { quantity } from '../../utils/quantity'
import { skipHint, triggerEventText } from '../../utils/perkTrigger'
import { triggerEventLabel } from '../../utils/eventTrigger'
import type { CardSource } from '../../composables/useResourceCard'
import {
	effectLeaves,
	effectSummary,
	hasCancellation,
	modeTitle,
} from '../../utils/effectCondition'

export type WheelKind = WheelCatalogGroup['kind']
export type Index = Map<Entry, Link[]>

export function wheelEntries(groups: WheelCatalogGroup[]) {
	return groups.flatMap((group) =>
		group.entries.map((entry) => wheelEntry(group, entry)),
	)
}

export function summary(entry: Entry) {
	if (entry.entries)
		return actionSummary(
			entry.group && entry.entries.length
				? { ...entry, isManualChange: false }
				: entry,
		)
	return perkSummary(entry)
}

const normalized = (s: string) => normalizeChangeSearch(s).replaceAll('ё', 'е')
export function matches(query: string, values: (string | undefined)[]) {
	const q = normalized(query)
	return !q || values.some((s) => s && normalized(s).includes(q))
}

const resourceKinds = {
	items: 'item',
	perks: 'perk',
	effects: 'effect',
} as const
const modifiersOf = (entry: Entry): ResourceActionRow[] =>
	(entry.modifiers ?? []).map((m) => ({
		resourceType: 'points',
		resourceId: m.pointTypeId,
		selection: 'catalog',
		action: m.amount < 0 ? 'remove' : 'add',
		amount: Math.abs(m.amount),
		target: 'self',
	}))

export function indexCatalog(
	catalog: Record<CatalogView, Entry[]>,
	groups: WheelCatalogGroup[],
) {
	const index: Index = new Map()
	const byId = (entries: Entry[]) => new Map(entries.map((e) => [e.id, e]))
	const targets = {
		points: byId([...catalog.points, ...catalog.shared]),
		item: byId(catalog.items),
		perk: byId(catalog.perks),
		effect: byId(catalog.effects),
	}
	function add(
		view: ResourceKind | 'wheel',
		source: CatalogEntry | WheelCatalogGroup | WheelEntry,
		rows: ResourceActionRow[] | undefined,
		{
			context,
			mode,
			modifier = false,
		}: {
			context?: string
			mode?: ApplyMode
			modifier?: boolean
		},
	) {
		let from: CardSource | undefined
		let iconLabel: string
		if (view !== 'wheel') {
			from = { id: source.id, kind: resourceKinds[view] }
			iconLabel = catalogEditors[view].label
		} else if ('group' in source) {
			from = { kind: 'catalog', view: 'wheel', entry: source }
			iconLabel = source.group.name
		} else {
			if ('cost' in source) from = { kind: 'group', group: source }
			iconLabel = catalogInterface.wheel.label
		}
		const grouped = hasGroups(rows)
		for (const row of rows ?? []) {
			if (row.resourceId === undefined) continue
			const target = targets[row.resourceType].get(row.resourceId)
			if (!target) continue
			const list = index.get(target) ?? []
			list.push({
				view,
				iconLabel,
				from,
				name: source.name,
				context,
				modifier,
				changes: [
					{
						amount: actionDelta(row),
						who:
							isTransfer(row) || row.target === 'chosen'
								? row.action === 'take'
									? 'От ' + recipientLabel(row, true)
									: row.action === 'remove'
										? 'У ' + recipientLabel(row, true)
										: recipientLabel(row)
								: undefined,
					},
				],
				note: grouped
					? row.choice?.groupName || (row.choice ? 'На выбор' : undefined)
					: mode === 'one'
						? 'На выбор'
						: mode === 'any'
							? 'По выбору'
							: undefined,
			})
			index.set(target, list)
		}
	}
	for (const e of catalog.items)
		add('items', e, e.entries, { mode: e.applyMode })
	for (const e of catalog.perks) {
		add('perks', e, modifiersOf(e), { modifier: true })
		if (e.ability)
			add('perks', e, e.ability.entries, {
				context: catalogEditors.perks.children.ability.label,
				mode: e.ability.applyMode,
			})
	}
	for (const e of catalog.effects) {
		add('effects', e, modifiersOf(e), { modifier: true })
		if (e.endChange)
			add('effects', e, e.endChange.entries, {
				context: 'При завершении',
				mode: e.endChange.applyMode,
			})
	}
	for (const group of groups) {
		for (const e of group.entries)
			add('wheel', wheelEntry(group, e), e.entries, {
				mode: e.applyMode,
			})
		add(
			'wheel',
			group,
			group.cost.map((c) => ({
				resourceType: c.kind,
				resourceId: c.id,
				amount: c.amount,
				selection: 'catalog',
				action: 'remove',
				target: 'self',
			})),
			{ context: 'Цена прокрута' },
		)
	}
	return index
}

const linkTerms = (link: Link) => [
	link.name,
	link.iconLabel,
	link.context,
	link.view === 'wheel' ? catalogInterface.wheel.label : undefined,
]

// Group within a section: a single wheel entry can both grant and spend a resource.
function groupWheelLinks(rows: Link[]) {
	const byEntry = new Map<string, Link>()
	const byName = new Map<string, Link>()
	const result: Link[] = []
	for (const row of rows) {
		if (row.from?.kind !== 'catalog' || row.from.view !== 'wheel') {
			result.push(row)
			continue
		}
		const key = entryKey(row.from.entry)
		const existing = byEntry.get(key)
		if (existing) {
			existing.changes.push(...row.changes)
			continue
		}
		const link = { ...row, changes: [...row.changes] }
		const other = byName.get(row.name)
		if (other) {
			other.context = other.iconLabel
			link.context = link.iconLabel
		}
		byName.set(row.name, link)
		byEntry.set(key, link)
		result.push(link)
	}
	for (const link of byEntry.values()) {
		if (link.changes.length < 2 || !link.changes.some((change) => change.who))
			continue
		const self = link.changes[0].amount < 0 ? 'У тебя' : 'Тебе'
		link.changes = link.changes.map((change) =>
			change.who ? change : { ...change, who: self },
		)
	}
	return result
}

export function related(
	entry: Entry,
	links: Link[],
	source: string | undefined,
	query: string,
) {
	const rank = (link: Link) =>
		Number(source === link.view) * 2 +
		Number(query.trim() !== '' && matches(query, linkTerms(link)))
	return [
		{
			title: entry.unitForms ? 'Как получить' : 'Где получить',
			rows: links.filter((r) => !r.modifier && r.changes[0].amount > 0),
		},
		{
			title: 'За что списывают',
			rows: links.filter((r) => !r.modifier && r.changes[0].amount < 0),
		},
		{ title: 'Модификаторы', rows: links.filter((r) => r.modifier) },
	]
		.filter((s) => s.rows.length)
		.map((s) => ({
			...s,
			rows: groupWheelLinks(s.rows).sort(
				(a, b) => rank(b) - rank(a) || compareNames(a, b),
			),
		}))
		.sort((a, b) => rank(b.rows[0]) - rank(a.rows[0]))
}

function changes(e: Entry) {
	return [
		...(e.entries ?? []),
		...modifiersOf(e),
		...(e.ability?.entries ?? []),
		...(e.endChange?.entries ?? []),
	]
}

function effectTerms({ endPlan }: Entry, nameOf: TriggerName) {
	const { text, skip } = effectSummary(endPlan)
	if (!endPlan) return [text]
	return [
		text,
		skip ? 'С пропуском действия' : undefined,
		...endPlan.rules.flatMap((rule) =>
			'rules' in rule ? [rule.name, modeTitle(rule.mode)] : [],
		),
		...effectLeaves(endPlan).flatMap((rule) =>
			'durationInSeconds' in rule
				? [formatSpanExact(rule.durationInSeconds)]
				: [
						quantity(rule.eventCount, 'раз'),
						...rule.triggers.flatMap((t) => [
							triggerEventText(t, nameOf(t)),
							triggerEventLabel(t.eventKind),
							skipHint(t, t.cancel && nameOf(t.cancel)),
						]),
					],
		),
	]
}

export function searchTerms(
	view: Tab,
	entry: Entry,
	index: Index,
	types: PointType[],
	nameOf: TriggerName,
) {
	const terms = [
		entry.name,
		entry.description,
		...catalogChanges(entry).map(changeText),
		...changes(entry).flatMap((r) =>
			r.choice ? [r.choice.groupName, r.choice.optionName] : [],
		),
		...changes(entry).map((row) =>
			row.resourceType === 'points'
				? types.find((p) => p.id === row.resourceId)?.name
				: row.resourceName,
		),
	]
	if (view === 'wheel')
		return [
			...terms,
			...changes(entry).flatMap((row) => [
				recipientOf(row),
				changeText(labelledChange(row)),
			]),
			entry.group?.name,
			entry.isManualChange ? 'Ручное изменение' : undefined,
			entry.applyMode !== 'all' ? 'На выбор' : undefined,
		]
	return [
		...terms,
		...catalogSections(view, entry, nameOf).flatMap((s) =>
			s.lines.flatMap((l) => [l.label, l.text]),
		),
		...(view === 'effects' ? effectTerms(entry, nameOf) : []),
		...(index.get(entry) ?? []).flatMap(linkTerms),
		...Object.values(entry.unitForms ?? {}),
	]
}

function picker(
	label: string,
	options: Record<string, string>,
	test: (entry: Entry, value: string) => boolean,
	all = 'Все',
	resource?: (id: number) => CardSource | undefined,
) {
	return {
		label,
		options: withAll(
			all,
			Object.entries(options).map(([value, label]) => ({
				value,
				label,
				resource: resource?.(Number(value)),
			})),
		),
		test,
	}
}

export function filters(
	view: Tab,
	entries: Entry[],
	types: PointType[],
	groups: WheelCatalogGroup[],
	index: Index,
) {
	const options = (rows: { id: number; name: string }[]) =>
		Object.fromEntries(rows.map((row) => [row.id, row.name]))
	const usesPoint = (e: Entry, id: string) =>
		changes(e).some(
			(a) => a.resourceType === 'points' && String(a.resourceId) === id,
		)
	const points = () =>
		picker(
			'Какие очки меняет',
			options(
				types.filter((p) => entries.some((e) => usesPoint(e, String(p.id)))),
			),
			usesPoint,
			'Любые',
			(id) => ({ kind: 'points', id }),
		)
	switch (view) {
		case 'points':
		case 'shared': {
			const sources = {
				items: 'Предметы',
				perks: 'Перки',
				effects: 'Эффекты',
				wheel: 'Колесо',
			}
			const hasSource = (e: Entry, value: string) =>
				!!index.get(e)?.some((link) => link.view === value)
			return [
				picker(
					'Где встречаются',
					Object.fromEntries(
						Object.entries(sources).filter(([v]) =>
							entries.some((e) => hasSource(e, v)),
						),
					),
					hasSource,
					'Все разделы',
				),
				picker(
					'Верхняя граница',
					{ max: 'С лимитом', free: 'Без лимита' },
					(e, v) => (v === 'max' ? e.maximum != null : e.maximum == null),
				),
			]
		}
		case 'items':
			return [
				picker(
					'Применения',
					{ single: 'Одноразовые', many: 'Многоразовые' },
					(e, v) => (v === 'single' ? e.usesMax === 1 : (e.usesMax ?? 0) > 1),
				),
				picker(
					'На кого действует',
					{ self: 'На владельца', chosen: 'На другого игрока' },
					(e, v) =>
						!!e.entries?.some(
							(a) =>
								(a.action === 'give' ? 'chosen' : (a.target ?? 'self')) === v,
						),
				),
			]
		case 'perks':
			return [
				picker(
					'Перки',
					{
						active: 'Активные',
						passive: 'Пассивные',
						add_charge: 'Добавляют заряд',
						reset_charges: 'Сбрасывают заряды',
					},
					(e, v) =>
						e.perkKind === v ||
						!!e.ability?.triggers.some((t) => t.action === v),
				),
				points(),
			]
		case 'effects':
			return [
				picker(
					'Завершение',
					{
						cancel: 'С пропуском действия',
						group: 'С группами',
						time: 'По времени',
						event: 'По событиям',
						manual: 'Без условий',
					},
					(e, v) => {
						if (v === 'cancel') return hasCancellation(e.endPlan)
						if (v === 'group')
							return !!e.endPlan?.rules.some((r) => 'rules' in r)
						const rules = effectLeaves(e.endPlan)
						if (v === 'manual') return !rules.length
						return rules.some((rule) =>
							v === 'time' ? 'durationInSeconds' in rule : 'eventCount' in rule,
						)
					},
				),
				points(),
			]
		case 'wheel':
			return [
				picker(
					'Группа',
					options(groups),
					(e, v) => String(e.group?.id) === v,
					'Все группы',
					(id) => {
						const group = groups.find((g) => g.id === id)
						return group && { kind: 'group', group }
					},
				),
			]
	}
}
