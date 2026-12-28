import { check } from '@tauri-apps/plugin-updater'
import { relaunch } from '@tauri-apps/plugin-process'

export async function checkForUpdates(onInstall: () => void): Promise<boolean> {
	const update = await check({ timeout: 10000 })
	if (!update) return false

	onInstall()
	await update.downloadAndInstall()
	await relaunch()
	return true
}
