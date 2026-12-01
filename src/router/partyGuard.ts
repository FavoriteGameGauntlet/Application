import { type NavigationGuard } from 'vue-router'
import { usePartiesStore } from '../stores/partiesStore'
import { RouteName } from './routeNames'

/** account screens do not require a chosen party */
export const partyGuard: NavigationGuard = async (to) => {
	if (
		to.name === RouteName.Login ||
		to.name === RouteName.Parties ||
		to.name === RouteName.Feedback
	)
		return true

	return (await usePartiesStore().isSelected()) || { name: RouteName.Parties }
}
