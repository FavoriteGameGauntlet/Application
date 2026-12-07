import type {
	Api,
	RewardRule,
	RewardRuleInput,
	RewardTrigger,
} from '../contracts'
import { http } from '../http'
import { entryName, type NamedChangeEntryDto } from './changeEntry'
import { partyPath } from './context'
import { fromChangeRow, toChangeRow } from './rows'

type RewardDto = {
	id: number
	trigger: RewardTrigger
	entries: NamedChangeEntryDto[]
}

const toReward = ({ id, trigger, entries }: RewardDto): RewardRule => ({
	id,
	trigger,
	entries: entries.map((entry) => ({
		...toChangeRow(entry),
		name: entryName(entry),
	})),
})

const fromReward = ({ trigger, entries }: RewardRuleInput) => ({
	trigger,
	entries: entries.map(fromChangeRow),
})

const rewardsPath = async () => `${await partyPath()}/rewards`

export const rewards: Api['rewards'] = {
	list: async () =>
		(await http.get<{ response: RewardDto[] }>(await rewardsPath())).body.map(
			toReward,
		),
	get: async (id) =>
		toReward(
			(await http.get<{ response: RewardDto }>(`${await rewardsPath()}/${id}`))
				.body,
		),
	create: async (input) =>
		toReward(
			(
				await http.post<{ response: RewardDto }>(await rewardsPath(), {
					body: fromReward(input),
				})
			).body,
		),
	update: async (id, input) =>
		toReward(
			(
				await http.put<{ response: RewardDto }>(
					`${await rewardsPath()}/${id}`,
					{
						body: fromReward(input),
					},
				)
			).body,
		),
	remove: async (id) => {
		await http.delete(`${await rewardsPath()}/${id}`)
	},
}
