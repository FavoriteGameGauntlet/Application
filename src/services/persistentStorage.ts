import { load, type Store } from '@tauri-apps/plugin-store'
import type { NotificationHistory } from '../stores/toastStore'

export enum StoreKey {
	Login = 'login',
	Notifications = 'notifications',
	RememberPassword = 'rememberPassword',
	DisplayName = 'displayName',
	PartyId = 'partyId',
	Theme = 'theme',
	Scale = 'scale',
	MiniWidth = 'miniWidth',
	SidebarCollapsed = 'sidebarCollapsed',
	TimerSound = 'timerSound',
	TimerSoundName = 'timerSoundName',
	TimerSoundRepeat = 'timerSoundRepeat',
	TimerSoundStop = 'timerSoundStop',
	WheelSounds = 'wheelSounds',
	WheelFormat = 'wheelFormat',
	WheelAnimation = 'wheelAnimation',
	WheelCharge = 'wheelCharge',
}

export type WheelSoundKind = 'track' | 'tick' | 'charge' | 'release' | 'award'
export type WheelFileSound = Exclude<WheelSoundKind, 'tick'>

export type StoredData = Partial<{
	[StoreKey.Login]: string
	[StoreKey.Notifications]: Record<string, NotificationHistory>
	[StoreKey.RememberPassword]: boolean
	[StoreKey.DisplayName]: string
	/** the party the user works in; every backend address except /auth/* and /parties lives under it */
	[StoreKey.PartyId]: number
	[StoreKey.Theme]: string
	/** interface scale in percent */
	[StoreKey.Scale]: number
	/** width of the mini window in px at the interface scale of 100%, the height follows the ratio */
	[StoreKey.MiniWidth]: number
	[StoreKey.SidebarCollapsed]: boolean
	/** whether the end of the timer plays a sound on this computer */
	[StoreKey.TimerSound]: boolean
	/** the file name of the user's own timer sound; none means the app's sound */
	[StoreKey.TimerSoundName]: string
	/** whether the end sound repeats until the user is back */
	[StoreKey.TimerSoundRepeat]: boolean
	/** `TimerSoundStop` of the timer sound store */
	[StoreKey.TimerSoundStop]: string
	[StoreKey.WheelSounds]: Partial<Record<WheelSoundKind, boolean>>
	[StoreKey.WheelFormat]: string
	[StoreKey.WheelAnimation]: string
	[StoreKey.WheelCharge]: boolean
}>

const defaults: StoredData = {
	[StoreKey.Login]: undefined,
	[StoreKey.Notifications]: undefined,
	[StoreKey.RememberPassword]: undefined,
	[StoreKey.DisplayName]: undefined,
	[StoreKey.PartyId]: undefined,
	[StoreKey.Theme]: undefined,
	[StoreKey.Scale]: undefined,
	[StoreKey.MiniWidth]: undefined,
	[StoreKey.SidebarCollapsed]: undefined,
	[StoreKey.TimerSound]: undefined,
	[StoreKey.TimerSoundName]: undefined,
	[StoreKey.TimerSoundRepeat]: undefined,
	[StoreKey.TimerSoundStop]: undefined,
	[StoreKey.WheelSounds]: undefined,
	[StoreKey.WheelFormat]: undefined,
	[StoreKey.WheelAnimation]: undefined,
	[StoreKey.WheelCharge]: undefined,
} as const

let store: Store | null = null
const storeLoader = load('store.json', { autoSave: true, defaults })

const getStore = async () => {
	store ??= await storeLoader
	return store
}

export const persistentStorage = {
	async get<K extends keyof StoredData = keyof StoredData>(
		key: K,
	): Promise<StoredData[K]> {
		const s = await getStore()
		return s.get<StoredData[K]>(key)
	},

	async delete<K extends keyof StoredData>(key: K) {
		const s = await getStore()
		return s.delete(key)
	},

	async set<K extends keyof StoredData>(
		key: K,
		value: StoredData[K],
	): Promise<void> {
		const s = await getStore()
		return s.set(key, value)
	},

	async has<K extends keyof StoredData>(key: K): Promise<boolean> {
		const s = await getStore()
		return s.has(key)
	},

	// async getAll(): Promise<StoredData> {
	// 	const s = await getStore()
	// 	return (await s.entries<StoredData[keyof StoredData]>()).reduce<StoredData>(
	// 		(acc, [k, v]) => {
	// 			acc[k as keyof StoredData] = v
	// 			return acc
	// 		},
	// 		{},
	// 	)
	// },

	async clear(): Promise<void> {
		return await (await getStore()).clear()
	},
}
