import type { GameTrigger } from '../api-facade/contracts'
import { useResourcesStore } from '../stores/resourcesStore'
import { useRewardsStore } from '../stores/rewardsStore'
import { subjectKind, triggerSubject } from '../utils/eventTrigger'
import { triggerEventText } from '../utils/perkTrigger'

export function useTriggerNames() {
	const resources = useResourcesStore()
	const rewards = useRewardsStore()
	return (trigger: GameTrigger) => {
		const id = triggerSubject(trigger)
		if (id == null) return
		const kind = subjectKind(trigger.eventKind)
		if (kind === 'point')
			return resources.visiblePointTypes.find((t) => t.id === id)?.name
		if (kind === 'reward') {
			const reward = rewards.list.find((t) => t.id === id)
			if (reward) return triggerEventText(reward.trigger)
		}
		if (kind === 'item' || kind === 'perk' || kind === 'effect') {
			const list =
				kind === 'item' ? 'items' : kind === 'perk' ? 'perks' : 'effects'
			return (resources.catalogEntries[list] ?? resources.catalogs[list])?.find(
				(item) => item.id === id,
			)?.name
		}
	}
}
