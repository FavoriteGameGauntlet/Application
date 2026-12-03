import { BundleType, getBundleType } from '@tauri-apps/api/app'
import { check } from '@tauri-apps/plugin-updater'
import { relaunch } from '@tauri-apps/plugin-process'

export async function checkForUpdates(): Promise<void> {
	if ((await getBundleType()) === BundleType.Rpm) return

	const update = await check()
	if (!update) return

	await update.downloadAndInstall()
	await relaunch()
}
