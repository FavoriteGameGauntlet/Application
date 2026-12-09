import { defineStore } from 'pinia'
import { ref } from 'vue'
import type { HttpErrorResponse } from '../api-facade/http'
import { isSessionExpired } from '../api-facade/sessionExpired'
import { useSessionStore } from './sessionStore'
import { StoreName } from '../enums/storeName'

export type ToastTone = 'success' | 'info' | 'danger'

type Toast = { title: string; text?: string | string[]; tone: ToastTone }

const TOAST_DURATION_MS = 3000

export const useToastStore = defineStore(StoreName.Toast, () => {
	const toast = ref<Toast | null>(null)

	let timeout: ReturnType<typeof setTimeout> | undefined

	const close = () => {
		clearTimeout(timeout)
		toast.value = null
	}

	const show = (
		title: string,
		text?: Toast['text'],
		tone: ToastTone = 'success',
	) => {
		clearTimeout(timeout)
		toast.value = { title, text, tone }
		timeout = setTimeout(close, TOAST_DURATION_MS)
	}

	const error = (e: unknown) => {
		// Session recovery handles these errors before callers show them.
		if (isSessionExpired(e)) return
		const code = (e as Partial<HttpErrorResponse>).body?.code
		if (code === 'PARTY_PAUSED') {
			useSessionStore().invalidateAccess()
			show('Партия окончена', 'Только просмотр', 'info')
			return
		}
		if (code === 'PARTY_READ_BEFORE_START_DISABLED') {
			show(
				'Партия ещё не началась',
				'Просмотр станет доступен после старта.',
				'info',
			)
			return
		}
		if (code === 'PARTY_WRITE_BEFORE_START_DISABLED') {
			show(
				'Партия ещё не началась',
				'Изменения станут доступны после старта.',
				'info',
			)
			return
		}

		show(
			'Ошибка',
			(e as Partial<HttpErrorResponse>).body?.message ??
				'Что-то пошло не так. Попробуй ещё раз.',
			'danger',
		)
	}

	return { toast, show, error, close }
})
