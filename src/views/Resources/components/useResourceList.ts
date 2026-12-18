import { computed, type Ref } from 'vue'
import { providePageTab, usePageState } from '../../../composables/usePageState'
import { useSessionStore } from '../../../stores/sessionStore'
import type { InventoryView } from './resourceRows'

type View = InventoryView | 'points' | 'shared'
export type ResourceOrder = { key: string; descending: boolean }

function listKey(login: string, view: View) {
	return view === 'shared' ? view : JSON.stringify([login, view])
}

export function useResourceList(user: Ref<string>, view: () => View) {
	const session = useSessionStore()
	const scope = computed(() => listKey(user.value, view()))
	providePageTab(() => scope.value)
	const orders = usePageState('orders', new Map<string, ResourceOrder>()).value
	const order = computed({
		get: () => orders.get(scope.value) ?? { key: '', descending: false },
		set: (value: ResourceOrder) => orders.set(scope.value, value),
	})

	function reset(defaultView: View = view()) {
		// Changing player or effect state mounts another list with its own saved order.
		orders.delete(scope.value)
		orders.delete(listKey(session.login, defaultView))
		if (defaultView !== 'shared' && user.value !== session.login)
			user.value = session.login
	}
	return { scope, order, reset }
}
