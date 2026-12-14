import { persistentStorage, StoreKey } from '../../services/persistentStorage'
import type { Api } from '../contracts'
import { http, type HttpErrorResponse } from '../http'
import { isSessionExpired } from '../sessionExpired'

export const auth: Api['auth'] = {
	signUp: async ({ login, email, password }) => {
		await http.post('/auth/signup', { body: { login, email, password } })
	},

	logIn: async ({ login, password }) => {
		const signIn = () => http.post('/auth/login', { body: { login, password } })
		try {
			await signIn()
		} catch (error) {
			const response = error as Partial<HttpErrorResponse> | null
			if (
				response?.status !== 409 ||
				response.body?.code !== 'SESSION_ALREADY_EXISTS'
			) {
				throw error
			}

			await auth.logOut()
			await signIn()
		}
		// a new session starts without a party, the user picks one on the parties screen
		await persistentStorage.delete(StoreKey.PartyId)
	},

	logOut: async () => {
		try {
			await http.post('/auth/logout')
		} catch (error) {
			if (!isSessionExpired(error)) throw error
		}
	},
}
