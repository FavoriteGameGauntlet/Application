import { api } from '../../../api-facade/api'
import type {
	CatalogEntry,
	ResourceActionRow,
} from '../../../api-facade/contracts'
import { RouteName } from '../../../router/routeNames'

export type ConditionUse = {
	section: string
	name: string
	route: RouteName
	id: number
	deleted?: boolean
	group?: number
}

export async function conditionUses(perks: CatalogEntry[]) {
	const [items, effects, exchanges, groups] = await Promise.all([
		api.admin.catalog.list('items', true),
		api.admin.catalog.list('effects', true),
		api.admin.exchanges.list(true),
		api.wheel.catalog('changes'),
	])
	const uses: Record<number, ConditionUse[]> = {}
	function collect(source: ConditionUse, entries?: ResourceActionRow[]) {
		const ids = new Set(entries?.map((e) => e.recipients?.conditionId))
		for (const id of ids) if (id !== undefined) (uses[id] ??= []).push(source)
	}
	for (const item of items)
		collect(
			{
				section: 'Предметы',
				route: RouteName.AdminCatalogItems,
				id: item.id,
				name: item.name,
				deleted: item.deleted,
			},
			item.entries,
		)
	for (const perk of perks)
		collect(
			{
				section: 'Способности перков',
				route: RouteName.AdminCatalogPerks,
				id: perk.id,
				name: perk.name,
				deleted: perk.deleted,
			},
			perk.ability?.entries,
		)
	for (const effect of effects)
		collect(
			{
				section: 'Завершения эффектов',
				route: RouteName.AdminCatalogEffects,
				id: effect.id,
				name: effect.name,
				deleted: effect.deleted,
			},
			effect.endChange?.entries,
		)
	for (const exchange of exchanges) {
		const source = {
			route: RouteName.AdminExchanges,
			id: exchange.id,
			name: exchange.name,
			deleted: exchange.deleted,
		}
		collect({ ...source, section: 'Стоимость обмена' }, exchange.sourceEntries)
		collect({ ...source, section: 'Результат обмена' }, exchange.targetEntries)
	}
	for (const group of groups)
		for (const e of group.entries)
			collect(
				{
					route: RouteName.AdminWheel,
					id: e.id,
					name: e.name,
					section: group.name,
					group: group.id,
				},
				e.entries,
			)
	return uses
}
