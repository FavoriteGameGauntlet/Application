import { Temporal } from '@js-temporal/polyfill'
import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { errorBody, errorMessage } from '../api-facade/errors'
import { isSessionExpired } from '../api-facade/sessionExpired'
import { persistentStorage, StoreKey } from '../services/persistentStorage'
import { useAuthStore } from './authStore'
import { useParametersStore } from './parametersStore'
import { useResourcesStore } from './resourcesStore'
import { useSessionStore } from './sessionStore'
import { StoreName } from '../enums/storeName'

export type ToastTone = 'success' | 'info' | 'danger'

type Toast = { title: string; text?: string | string[]; tone: ToastTone }
export type NotificationHistory = {
	items: (Toast & { at: string })[]
	unread: boolean
	/** Only read receipts are local. The current effects come from the party. */
	effects?: Record<number, { ids: number[]; dismissed?: boolean }>
}

const TOAST_DURATION_MS = 3000
const HISTORY_LIMIT = 100

export const useToastStore = defineStore(StoreName.Toast, () => {
	const toast = ref<Toast | null>(null)
	const histories = shallowRef<Record<string, NotificationHistory>>({})
	const login = computed(() => useAuthStore().login)
	const historyOpen = ref(false)
	const historyOf = (owner: string) =>
		Object.hasOwn(histories.value, owner) ? histories.value[owner] : undefined
	const history = computed(() =>
		login.value ? historyOf(login.value) : undefined,
	)

	let writable = false
	const loadHistory = async () => {
		try {
			histories.value =
				(await persistentStorage.get(StoreKey.Notifications)) ?? {}
			writable = true
		} catch (error) {
			// Keep in-memory notifications without overwriting unreadable history.
			console.error(error)
		}
	}

	let saving = Promise.resolve()
	const save = (owner: string, value: NotificationHistory) => {
		const snapshot = { ...histories.value, [owner]: value }
		histories.value = snapshot
		if (!writable) return
		// A burst of messages followed by a clear must reach disk in that order.
		saving = saving
			.then(() => persistentStorage.set(StoreKey.Notifications, snapshot))
			.catch(console.error)
	}

	const setHistoryOpen = (open: boolean) => {
		historyOpen.value = open
		if (open && login.value && history.value?.unread)
			save(login.value, { ...history.value, unread: false })
	}

	const markEffectsRead = (party: number, ids: number[]) => {
		if (!login.value) return
		const previous = history.value ?? { items: [], unread: false }
		save(login.value, {
			...previous,
			effects: { ...previous.effects, [party]: { ids } },
		})
	}

	const clearHistory = (party?: number) => {
		if (!login.value) return
		const effects = { ...history.value?.effects }
		if (party !== undefined && effects[party])
			effects[party] = { ...effects[party], dismissed: true }
		save(login.value, { items: [], unread: false, effects })
	}

	let timeout: ReturnType<typeof setTimeout> | undefined

	const close = () => {
		clearTimeout(timeout)
		toast.value = null
	}

	const show = (
		title: string,
		text?: Toast['text'],
		tone: ToastTone = 'success',
		owner = login.value,
	) => {
		clearTimeout(timeout)
		toast.value = { title, text, tone }
		timeout = setTimeout(close, TOAST_DURATION_MS)
		if (!owner) return
		const item = {
			title,
			text: Array.isArray(text) ? [...text] : text,
			tone,
			at: Temporal.Now.instant().toString(),
		}
		const previous = historyOf(owner)?.items ?? []
		save(owner, {
			...historyOf(owner),
			items: [item, ...previous.slice(0, HISTORY_LIMIT - 1)],
			unread: !historyOpen.value || owner !== login.value,
		})
	}

	const error = (e: unknown, owner = login.value) => {
		// Session recovery handles these errors before callers show them.
		if (isSessionExpired(e)) return
		const code = errorBody(e)?.code
		const message = errorMessage(e, {
			points:
				code === 'NOT_ENOUGH_POINTS'
					? useResourcesStore().pointTypes
					: undefined,
			parameters:
				code === 'SYSTEM_PARAMETER_INVALID_VALUE'
					? useParametersStore().parameters
					: undefined,
		})
		if (code === 'PARTY_PAUSED') {
			useSessionStore().invalidateAccess()
			show('Партия окончена', message, 'info', owner)
			return
		}
		if (
			code === 'PARTY_READ_BEFORE_START_DISABLED' ||
			code === 'PARTY_WRITE_BEFORE_START_DISABLED'
		) {
			useSessionStore().invalidateAccess()
			show('Партия ещё не началась', message, 'info', owner)
			return
		}
		if (code === 'NOT_ADMIN' || code === 'NOT_PARTY_CREATOR')
			useSessionStore().invalidateAccess()
		show('Ошибка', message, 'danger', owner)
	}

	return {
		toast,
		show,
		error,
		close,
		history,
		historyOpen,
		loadHistory,
		setHistoryOpen,
		markEffectsRead,
		clearHistory,
	}
})
