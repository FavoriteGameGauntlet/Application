import { invoke } from '@tauri-apps/api/core'
import { defineStore } from 'pinia'
import { computed, shallowRef } from 'vue'
import { api } from '../api-facade/api'
import type { Credentials, SignUpData } from '../api-facade/contracts'
import { StoreName } from '../enums/storeName'
import { RouteName } from '../router/routeNames'
import { router } from '../router/router'
import { persistentStorage, StoreKey } from '../services/persistentStorage'
import { LoadingStatus, withLoading } from '../utils/loadingState'
import { useToastStore } from './toastStore'

type Session = {
	login: string
	rememberPassword: boolean
	revision: number
	recovery?: Promise<boolean>
}

export const useAuthStore = defineStore(StoreName.Auth, () => {
	const session = shallowRef<Session>()
	const login = computed(() => session.value?.login)
	const isLoggedIn = computed(() => session.value !== undefined)
	const toast = useToastStore()
	const ready = Promise.all([
		persistentStorage.get(StoreKey.Login),
		persistentStorage.get(StoreKey.RememberPassword),
		toast.loadHistory(),
	]).then(([login, rememberPassword]) => {
		if (login !== undefined) {
			session.value = {
				login,
				rememberPassword: rememberPassword === true,
				revision: 0,
			}
		}
	})

	const getIsLoggedIn = async () => {
		await ready
		return isLoggedIn.value
	}

	const setRememberedCredentials = async (
		owner: string | undefined,
		credentials?: Credentials,
	) => {
		await persistentStorage.delete(StoreKey.RememberPassword)
		try {
			if (credentials) {
				await invoke('save_credentials', credentials)
				await persistentStorage.set(StoreKey.RememberPassword, true)
				return true
			}
			await invoke('forget_credentials')
		} catch {
			toast.show(
				credentials
					? 'Пароль не сохранён'
					: 'Не удалось удалить сохранённый пароль',
				undefined,
				'danger',
				owner,
			)
		}
		return false
	}

	const [authenticate, loginState] = withLoading(
		async (
			status,
			data: Credentials | SignUpData,
			rememberPassword: boolean,
		) => {
			if (status.value === LoadingStatus.LOADING) return
			status.value = LoadingStatus.LOADING
			try {
				await ready
				if ('email' in data) await api.auth.signUp(data)
				await api.auth.logIn(data)
				const remembered = await setRememberedCredentials(
					data.login,
					rememberPassword ? data : undefined,
				)
				await persistentStorage.set(StoreKey.Login, data.login)
				session.value = {
					login: data.login,
					rememberPassword: remembered,
					revision: 0,
				}
				status.value = LoadingStatus.LOADED
			} catch (error) {
				status.value = LoadingStatus.ERROR
				throw error
			}
		},
	)

	const logIn = (data: Credentials, rememberPassword: boolean) =>
		authenticate(data, rememberPassword)
	const signUp = (data: SignUpData) => authenticate(data, false)

	const expireSession = async (
		current: Session,
		rememberForRestart: boolean,
	) => {
		if (session.value !== current) return
		toast.close()
		session.value = undefined
		if (!rememberForRestart) {
			await persistentStorage.delete(StoreKey.Login)
			if (current.rememberPassword)
				await setRememberedCredentials(current.login)
		}
		await router.push({ name: RouteName.Login })
	}

	const restoreSession = async (current: Session, revision: number) => {
		if (session.value !== current) return false
		if (current.revision !== revision) return true
		if (!current.rememberPassword) {
			await expireSession(current, false)
			return false
		}

		current.recovery ??= invoke<boolean>('restore_session', {
			login: current.login,
		})
			.then(
				async (restored) => {
					if (session.value !== current) return false
					if (!restored) {
						await expireSession(current, false)
						return false
					}
					current.revision += 1
					return true
				},
				async () => {
					await expireSession(current, true)
					return false
				},
			)
			.finally(() => {
				current.recovery = undefined
			})
		return current.recovery
	}

	const [logOut, logOutState] = withLoading(async (status) => {
		if (status.value === LoadingStatus.LOADING) return
		status.value = LoadingStatus.LOADING
		const current = session.value
		toast.close()
		session.value = undefined
		try {
			await persistentStorage.delete(StoreKey.Login)
			await setRememberedCredentials(current?.login)
			// A sign-in already in flight can set a new cookie. End that session too.
			await current?.recovery
			await api.auth.logOut()
			status.value = LoadingStatus.LOADED
		} catch (error) {
			status.value = LoadingStatus.ERROR
			toast.error(error, current?.login)
		} finally {
			await router.push({ name: RouteName.Login })
		}
	})

	return {
		session,
		login,
		getIsLoggedIn,
		isLoggedIn,
		signUp,
		logIn,
		loginState,
		expireSession,
		restoreSession,
		logOut,
		logOutState,
	}
})
