import type {
	ApplyMode,
	CatalogEntry,
	ItemEntryRow,
	ResourceKind,
	WheelCatalogGroup,
	PointType,
	ChangeRow,
} from '../../api-facade/contracts'
import {
	type CatalogView,
	type CatalogTone,
	changeTone,
} from '../../components/catalogTable'
import {
	actionSummary,
	catalogSections,
	modifierSummary,
} from '../../components/catalogDetails'
import { resourceInterface } from '../../interface/application'
import { formatSpan, formatPointValue } from '../../utils/format'
import { formatCost } from '../../utils/formatResource'
import { effectThreshold } from '../../utils/effectCondition'

export type Tab = CatalogView | 'wheel'
export type WheelKind = WheelCatalogGroup['kind']
export type Entry = CatalogEntry & { group?: WheelCatalogGroup }
type Resource = Pick<ChangeRow, 'kind'> & { id: number }
type Link = {
	view: Tab
	from?: Resource
	name: string
	value: string
	context: string
	note?: string
	who?: string
	tone: CatalogTone
	modifier: boolean
}
export type Index = Map<Entry, Link[]>
export const iconOf = (view: Tab) =>
	view === 'wheel' ? 'refresh-cw' : resourceInterface[view].icon
export const period = (entry: Entry) =>
	entry.duration ? formatSpan(entry.duration, 'мин') : ''
export const price = (group: WheelCatalogGroup, types: PointType[]) =>
	group.cost.map((c) => formatCost(c, types))
export const entryKey = (entry: Entry) =>
	entry.group ? entry.group.id + '-' + entry.id : String(entry.id)

export function repeatRule(group: WheelCatalogGroup) {
	const entries = group.kind === 'games' ? 'Начатые игры' : 'Применённые пункты'
	return group.noRepeat
		? entries + ' больше не выпадут'
		: entries + ' могут выпасть снова'
}

export function wheelEntries(groups: WheelCatalogGroup[]): Entry[] {
	return groups.flatMap((group) =>
		group.entries.map((entry) => ({
			...entry,
			group,
			description: entry.description ?? '',
			deleted: false,
		})),
	)
}

export function summary(
	entry: Entry,
): { text: string; tone?: CatalogTone; more?: number } | undefined {
	if (entry.entries)
		return actionSummary(
			entry.group && entry.entries.length
				? { ...entry, isManualChange: false }
				: entry,
		)
	const modifiers = modifierSummary(entry)
	if (!modifiers) return entry.ability && actionSummary(entry.ability)
	const count = entry.ability
		? entry.ability.entries.length + Number(entry.ability.isManualChange)
		: 0
	return { ...modifiers, more: modifiers.more + count }
}

const normalized = (s: string) =>
	s.toLowerCase().replaceAll('ё', 'е').replaceAll('−', '-').trim()
export function matches(query: string, values: (string | undefined)[]) {
	const q = normalized(query)
	return !q || values.some((s) => s && normalized(s).includes(q))
}

const resourceKinds = {
	items: 'item',
	perks: 'perk',
	effects: 'effect',
} as const
const modifiersOf = (entry: Entry): ItemEntryRow[] =>
	(entry.modifiers ?? []).map((m) => ({
		kind: 'points',
		targetId: m.pointTypeId,
		amount: m.amount,
		who: 'self',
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
		source: { id: number; name: string },
		rows: ItemEntryRow[] | undefined,
		context: string,
		mode?: ApplyMode,
		modifier = false,
	) {
		const from =
			view === 'wheel'
				? undefined
				: { id: source.id, kind: resourceKinds[view] }
		for (const row of rows ?? []) {
			if (
				row.targetId === undefined ||
				row.kind === 'user-item' ||
				row.kind === 'user-item-transfer'
			)
				continue
			const target = targets[row.kind].get(row.targetId)
			if (!target) continue
			const list = index.get(target) ?? []
			list.push({
				view,
				from,
				name: source.name,
				context,
				modifier,
				value: (row.amount > 0 ? '+' : '') + formatPointValue(row.amount),
				tone: changeTone(row.amount),
				note:
					mode === 'one'
						? 'На выбор'
						: mode === 'any'
							? 'По выбору'
							: undefined,
				who:
					row.who === 'chosen'
						? row.amount < 0
							? 'У выбранного игрока'
							: 'Выбранному игроку'
						: undefined,
			})
			index.set(target, list)
		}
	}
	for (const e of catalog.items)
		add('items', e, e.entries, 'Предмет', e.applyMode)
	for (const e of catalog.perks) {
		add('perks', e, modifiersOf(e), 'Перк', undefined, true)
		if (e.ability)
			add('perks', e, e.ability.entries, 'Способность', e.ability.applyMode)
	}
	for (const e of catalog.effects) {
		add('effects', e, modifiersOf(e), 'Эффект', undefined, true)
		if (e.endChange)
			add(
				'effects',
				e,
				e.endChange.entries,
				'При завершении',
				e.endChange.applyMode,
			)
	}
	for (const group of groups) {
		for (const e of group.entries)
			add('wheel', e, e.entries, group.name, e.applyMode)
		add(
			'wheel',
			group,
			group.cost.map((c) => ({
				kind: c.kind,
				targetId: c.id,
				amount: -c.amount,
				who: 'self',
			})),
			'Цена прокрута',
		)
	}
	return index
}

export function related(
	entry: Entry,
	links: Link[],
	source: string | undefined,
	query: string,
) {
	const rank = (link: Link) =>
		Number(source === link.view) * 2 +
		Number(query.trim() !== '' && matches(query, [link.name, link.context]))
	return [
		{
			title: entry.unitForms ? 'Как получить' : 'Где получить',
			rows: links.filter((r) => !r.modifier && r.tone === 'plus'),
		},
		{
			title: 'За что списывают',
			rows: links.filter((r) => !r.modifier && r.tone === 'minus'),
		},
		{ title: 'Модификаторы', rows: links.filter((r) => r.modifier) },
	]
		.filter((s) => s.rows.length)
		.map((s) => ({ ...s, rows: s.rows.sort((a, b) => rank(b) - rank(a)) }))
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

export function searchTerms(
	view: Tab,
	entry: Entry,
	index: Index,
	types: PointType[],
) {
	const terms = [
		entry.name,
		entry.description,
		...(entry.changes ?? []),
		...changes(entry).map((row) =>
			row.kind === 'points'
				? types.find((p) => p.id === row.targetId)?.name
				: row.text,
		),
	]
	if (view === 'wheel')
		return [
			...terms,
			entry.group?.name,
			entry.isManualChange ? 'Ручное изменение' : undefined,
			entry.applyMode !== 'all' ? 'На выбор' : undefined,
		]
	return [
		...terms,
		...catalogSections(view, entry).flatMap((s) =>
			s.lines.flatMap((l) => [l.label, l.text]),
		),
		entry.endCondition ? effectThreshold(entry.endCondition) : undefined,
		period(entry),
		...(index.get(entry) ?? []).flatMap((l) => [l.name, l.context]),
		...Object.values(entry.unitForms ?? {}),
	]
}

function picker(
	label: string,
	options: Record<string, string>,
	test: (entry: Entry, value: string) => boolean,
	all = 'Все',
) {
	return {
		label,
		options: [
			{ label: all, value: '' },
			...Object.entries(options).map(([value, label]) => ({ value, label })),
		],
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
		changes(e).some((a) => a.kind === 'points' && String(a.targetId) === id)
	const points = () =>
		picker(
			'Какие очки меняет',
			options(
				types.filter((p) => entries.some((e) => usesPoint(e, String(p.id)))),
			),
			usesPoint,
			'Любые',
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
						!!e.entries?.some((a) =>
							a.kind === 'user-item-transfer' ? a.who !== v : a.who === v,
						),
				),
			]
		case 'perks':
			return [
				picker(
					'Тип перка',
					{ active: 'Активные', passive: 'Пассивные' },
					(e, v) => e.perkKind === v,
				),
				points(),
			]
		case 'effects':
			return [
				picker(
					'Завершение',
					{ time: 'По времени', event: 'По событию', manual: 'Только вручную' },
					(e, v) =>
						v === 'time'
							? !!e.duration
							: v === 'event'
								? !!e.endCondition
								: !e.duration && !e.endCondition,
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
				),
			]
	}
}
