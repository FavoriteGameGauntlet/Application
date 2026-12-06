import { useAuthStore } from '../../stores/authStore'
import { isSessionExpired } from '../sessionExpired'

export const withSessionRecovery = async <T>(send: () => Promise<T>) => {
	const auth = useAuthStore()
	const session = auth.session
	const revision = session?.revision

	try {
		return await send()
	} catch (error) {
		if (
			!session ||
			revision === undefined ||
			!isSessionExpired(error) ||
			!(await auth.restoreSession(session, revision)) ||
			auth.session !== session
		) {
			throw error
		}
	}

	const retriedRevision = session.revision
	try {
		return await send()
	} catch (error) {
		if (isSessionExpired(error) && session.revision === retriedRevision) {
			await auth.expireSession(session, true)
		}
		throw error
	}
}
