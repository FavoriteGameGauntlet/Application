import { makeLoadingState, LoadingStatus } from '../../../utils/loadingState'
import { useToastStore } from '../../../stores/toastStore'

export function useAdminRows(read: () => Promise<void>) {
	const { status, isLoading, isError } = makeLoadingState()
	let latest = 0
	async function loadRows() {
		const request = ++latest
		status.value = LoadingStatus.LOADING
		try {
			await read()
			if (request === latest) status.value = LoadingStatus.LOADED
		} catch (e) {
			if (request !== latest) return
			status.value = LoadingStatus.ERROR
			useToastStore().error(e)
		}
	}
	return { loadingRows: isLoading, failedRows: isError, loadRows }
}
