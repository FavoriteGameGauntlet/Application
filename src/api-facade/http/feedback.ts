import type { Api, Feedback } from '../contracts'
import { http } from '../http'

export const feedback: Api['feedback'] = {
	list: async () =>
		(await http.get<{ response: Feedback[] }>('/feedback')).body,
	create: async (input) =>
		(await http.post<{ response: Feedback }>('/feedback', { body: input }))
			.body,
}
