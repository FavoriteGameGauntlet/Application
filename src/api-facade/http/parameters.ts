import type { Api, SystemParameter } from '../contracts'
import { http } from '../http'
import { partyPath } from './context'

const preStartLabels: Record<
	string,
	Pick<SystemParameter, 'name' | 'description'>
> = {
	PlayerReadBeforeStartAllowed: {
		name: 'Просмотр до старта',
		description:
			'Разрешает игрокам смотреть игровые данные до старта. Карточка партии и участники доступны всегда.',
	},
	PlayerWriteBeforeStartAllowed: {
		name: 'Изменения до старта',
		description:
			'Разрешает игрокам вносить изменения до старта, если также разрешён просмотр.',
	},
}

export const parameters: Api['parameters'] = {
	list: async () =>
		(
			await http.get<{ response: SystemParameter[] }>(
				`${await partyPath()}/system-parameters`,
			)
		).body.map((parameter) => ({
			...parameter,
			...preStartLabels[parameter.code],
		})),

	save: async (code, value) => {
		await http.post(`${await partyPath()}/system-parameters/${code}`, {
			body: { value },
		})
	},

	reset: async (code) => {
		await http.delete(`${await partyPath()}/system-parameters/${code}`)
	},
}
