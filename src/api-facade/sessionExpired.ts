import type { HttpErrorResponse } from './http'

const SESSION_EXPIRED_CODES = ['COOKIE_NOT_FOUND', 'ACTIVE_SESSION_NOT_FOUND']

export const isSessionExpired = (e: unknown) => {
	if (typeof e !== 'object' || e === null) return false
	const response = e as Partial<HttpErrorResponse>

	return (
		response.status === 401 &&
		SESSION_EXPIRED_CODES.includes(response.body?.code ?? '')
	)
}
