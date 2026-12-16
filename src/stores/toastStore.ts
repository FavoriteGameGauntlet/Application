import { Temporal } from '@js-temporal/polyfill'
import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import type { HttpErrorResponse } from '../api-facade/http'
import { isSessionExpired } from '../api-facade/sessionExpired'
import { persistentStorage, StoreKey } from '../services/persistentStorage'
import { useAuthStore } from './authStore'
import { useSessionStore } from './sessionStore'
import { StoreName } from '../enums/storeName'

export type ToastTone = 'success' | 'info' | 'danger'

type Toast = { title: string; text?: string | string[]; tone: ToastTone }
export type NotificationHistory = {
	items: (Toast & { at: string })[]
	unread: boolean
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

	const clearHistory = () => {
		if (login.value) save(login.value, { items: [], unread: false })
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
			items: [item, ...previous.slice(0, HISTORY_LIMIT - 1)],
			unread: !historyOpen.value || owner !== login.value,
		})
	}

	const error = (e: unknown, owner = login.value) => {
		// Session recovery handles these errors before callers show them.
		if (isSessionExpired(e)) return
		const code = (e as Partial<HttpErrorResponse>).body?.code
		if (code === 'PARTY_PAUSED') {
			useSessionStore().invalidateAccess()
			show('Партия окончена', 'Только просмотр', 'info', owner)
			return
		}
		if (code === 'PARTY_READ_BEFORE_START_DISABLED') {
			show(
				'Партия ещё не началась',
				'Просмотр станет доступен после старта.',
				'info',
				owner,
			)
			return
		}
		if (code === 'PARTY_WRITE_BEFORE_START_DISABLED') {
			show(
				'Партия ещё не началась',
				'Изменения станут доступны после старта.',
				'info',
				owner,
			)
			return
		}

		show(
			'Ошибка',
			(e as Partial<HttpErrorResponse>).body?.message ??
				'Что-то пошло не так. Попробуй ещё раз.',
			'danger',
			owner,
		)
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
		clearHistory,
	}
})
