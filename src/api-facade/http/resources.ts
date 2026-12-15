import type {
	ApplyMode,
	Api,
	Effect,
	ISODate,
	JournalSource,
	Login,
	PendingEffectEndChange,
	Perk,
	PointType,
	UserItem,
} from '../contracts'
import { http } from '../http'
import {
	type NamedItemEntryDto,
	toChangeText,
	toItemEntryText,
} from './changeEntry'
import { type CatalogDto, toCatalogEntry } from './catalogEntries'
import {
	getMembers,
	getPointTypes,
	partyPath,
	toSeconds,
	userRefOf,
} from './context'
import { toUseEntries } from './rows'

type PointValueDto = { pointType: PointType; value: number }

type UserItemDto = CatalogDto['items'] & { itemId: number; usesLeft: number }

type UserPerkDto = Omit<CatalogDto['perks'], 'id' | 'ability'> & {
	perkId: number
	ability?: NonNullable<CatalogDto['perks']['ability']> & { usesLeft?: number }
}

type UserEffectDto = Omit<CatalogDto['effects'], 'endCondition'> & {
	effectId: number
	remainingTime?: string
	source?: JournalSource
	sourceUnavailable?: boolean
}

type PendingEffectEndChangeDto = {
	id: number
	completedDate: string
	effectId: number
	effectName: string
	applyMode: ApplyMode
	isManualChange: boolean
	entries: NamedItemEntryDto[]
}

const toUserItem = (dto: UserItemDto, pointTypes: PointType[]): UserItem => {
	const entries = toUseEntries(dto.entries, pointTypes)
	return {
		id: dto.id,
		itemId: dto.itemId,
		name: dto.name,
		description: dto.description,
		useText: entries.map((e) => e.text).join(', ') || dto.description,
		usesLeft: dto.usesLeft,
		usesMax: dto.usesMax,
		applyMode: dto.applyMode,
		isManualChange: dto.isManualChange,
		entries,
		conditions: dto.conditions,
	}
}

const toUserPerk = (dto: UserPerkDto, pointTypes: PointType[]): Perk => {
	const { id, name, description, modifiers, changes, ability } = toCatalogEntry(
		'perks',
		{ ...dto, id: dto.perkId },
		pointTypes,
	)
	return {
		id,
		name,
		description,
		modifiers,
		changes,
		ability,
		kind: ability ? 'active' : 'passive',
		usesMax: ability?.uses?.max,
		usesLeft: dto.ability?.usesLeft,
	}
}

const toUserEffect = (dto: UserEffectDto, pointTypes: PointType[]): Effect => {
	const { name, description, modifiers, changes, duration, endChange } =
		toCatalogEntry('effects', dto, pointTypes)
	return {
		id: dto.id,
		effectId: dto.effectId,
		name,
		description,
		modifiers,
		changes,
		duration,
		endChange,
		source: dto.source,
		sourceUnavailable: dto.sourceUnavailable,
		remainingTime:
			dto.remainingTime === undefined ? null : toSeconds(dto.remainingTime),
	}
}

export const resources: Api['resources'] = {
	pointTypes: getPointTypes,

	sharedPoints: async () => {
		const points = (
			await http.get<{ response: PointValueDto[] }>(
				`${await partyPath()}/points/party`,
			)
		).body

		return Object.fromEntries(points.map((p) => [p.pointType.id, p.value]))
	},

	standings: async () => {
		const path = await partyPath()
		const [members, { body: users }] = await Promise.all([
			getMembers(),
			http.get<{ response: { login: Login; points: PointValueDto[] }[] }>(
				`${path}/points/users`,
			),
		])

		return users.map(({ login, points }) => ({
			user: userRefOf(members, login),
			points: Object.fromEntries(points.map((p) => [p.pointType.id, p.value])),
		}))
	},

	user: async (login) => {
		const path = await partyPath()
		const [members, pointTypes, points, items, perks, effects] =
			await Promise.all([
				getMembers(),
				getPointTypes(),
				http.get<{ response: PointValueDto[] }>(
					`${path}/points/users/${login}`,
				),
				http.get<{ response: UserItemDto[] }>(`${path}/items/${login}`),
				http.get<{ response: UserPerkDto[] }>(`${path}/perks/${login}`),
				http.get<{ response: UserEffectDto[] }>(`${path}/effects/${login}`),
			])

		return {
			user: userRefOf(members, login),
			points: Object.fromEntries(
				points.body.map((p) => [p.pointType.id, p.value]),
			),
			items: items.body.map((i) => toUserItem(i, pointTypes)),
			perks: perks.body.map((p) => toUserPerk(p, pointTypes)),
			effects: effects.body.map((e) => toUserEffect(e, pointTypes)),
		}
	},

	catalog: async (kind) =>
		(
			await http.get<{ response: { id: number; name: string }[] }>(
				`${await partyPath()}/${kind}/catalog`,
			)
		).body.map(({ id, name }) => ({ id, name })),

	catalogEntries: async (kind) => {
		const [{ body }, pointTypes] = await Promise.all([
			partyPath().then((path) =>
				http.get<{ response: CatalogDto[typeof kind][] }>(
					`${path}/${kind}/catalog`,
				),
			),
			getPointTypes(),
		])

		return body.map((dto) => toCatalogEntry(kind, dto, pointTypes))
	},

	discardItem: async (login, id) => {
		await http.delete(`${await partyPath()}/items/${login}/${id}`)
	},
	useItem: async (login, userItemId, use) => {
		await http.post(`${await partyPath()}/items/${login}/${userItemId}/use`, {
			body: use,
		})
	},

	usePerk: async (login, perkId, use) => {
		await http.post(`${await partyPath()}/perks/${login}/${perkId}/use`, {
			body: use,
		})
	},

	endEffect: async (login, userEffectId) => {
		await http.delete(`${await partyPath()}/effects/${login}/${userEffectId}`)
	},

	effectEndChanges: async (login) => {
		const [{ body }, pointTypes] = await Promise.all([
			partyPath().then((path) =>
				http.get<{ response: PendingEffectEndChangeDto[] }>(
					`${path}/effects/${login}/end-changes`,
				),
			),
			getPointTypes(),
		])

		return body.map(
			(dto): PendingEffectEndChange => ({
				id: dto.id,
				completedDate: dto.completedDate as ISODate,
				effectId: dto.effectId,
				effectName: dto.effectName,
				applyMode: dto.applyMode,
				isManualChange: dto.isManualChange,
				entries: toUseEntries(dto.entries, pointTypes),
				// The table and drawer state the recipient separately. The picker needs the full text.
				changes: dto.entries.map((e) =>
					e.kind === 'catalog'
						? toChangeText(e, pointTypes)
						: toItemEntryText(e, pointTypes),
				),
			}),
		)
	},

	applyEffectEndChange: async (login, id, use) => {
		await http.post(
			`${await partyPath()}/effects/${login}/end-changes/${id}/apply`,
			{ body: use ?? {} },
		)
	},
}
