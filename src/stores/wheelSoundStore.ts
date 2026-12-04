import { invoke } from '@tauri-apps/api/core'
import { defineStore } from 'pinia'
import { computed, ref, shallowReactive } from 'vue'
import { usePersistentRef } from '../composables/usePersistentRef'
import { StoreName } from '../enums/storeName'
import {
	StoreKey,
	type WheelFileSound,
	type WheelSoundKind,
} from '../services/persistentStorage'
import {
	decodeWheelAudio,
	enableWheelSound,
	loadDefaultWheelAudio,
	playWheelAudio,
	playWheelCharge,
	wheelFileSounds,
} from '../services/wheelSound'
import { useWheelStore } from './wheelStore'

const DEFAULT_CHARGE_DURATION_MS = 2280
const MAX_AWARD_DURATION_SECONDS = 2
const durationLimits = {
	track: [4, 30],
	charge: [1, 5],
} as const

type WheelSoundFile = { name: string; audio: AudioBuffer }

const soundFileOptions = (kind: WheelFileSound) => ({
	headers: { 'x-fgg-wheel-sound': kind },
})

const rangeError = (kind: WheelFileSound, duration: number) => {
	if (kind === 'award' && duration > MAX_AWARD_DURATION_SECONDS) {
		return `Звук результата должен длиться не более ${MAX_AWARD_DURATION_SECONDS} секунд.`
	}

	if (kind !== 'track' && kind !== 'charge') return

	const [min, max] = durationLimits[kind]
	if (duration < min || duration > max) {
		return `Длительность звука должна быть от ${min} до ${max} секунд.`
	}
}

const readSoundFile = async (
	kind: WheelFileSound,
): Promise<WheelSoundFile | undefined> => {
	const data = await invoke<ArrayBuffer | number[]>(
		'wheel_sound_read',
		undefined,
		soundFileOptions(kind),
	)
	const bytes = Array.isArray(data)
		? Uint8Array.from(data)
		: new Uint8Array(data)
	// The zero byte separates the UTF-8 file name from the audio.
	const separator = bytes.indexOf(0)
	if (separator < 1) return

	const audio = await decodeWheelAudio(bytes.slice(separator + 1).buffer)
	if (rangeError(kind, audio.duration)) return

	return {
		name: new TextDecoder().decode(bytes.subarray(0, separator)),
		audio,
	}
}

export const useWheelSoundStore = defineStore(StoreName.WheelSound, () => {
	const { state: preferences, isReady } = usePersistentRef(StoreKey.WheelSounds)
	const available = (kind: WheelSoundKind) =>
		!(kind === 'charge' || kind === 'release') || useWheelStore().chargeEnabled
	const enabled = (kind: WheelSoundKind) =>
		available(kind) && preferences.value?.[kind] !== false
	const setEnabled = (kind: WheelSoundKind, value: boolean) => {
		preferences.value = { ...preferences.value, [kind]: value }
	}

	const custom = shallowReactive<
		Partial<Record<WheelFileSound, WheelSoundFile>>
	>({})
	const builtIn = shallowReactive<Partial<Record<WheelFileSound, AudioBuffer>>>(
		{},
	)
	const loading = ref(true)
	const working = ref(false)
	const errors = shallowReactive<Partial<Record<WheelFileSound, string>>>({})
	const previewing = ref<WheelFileSound>()
	let previewSource: AudioBufferSourceNode | undefined
	let previewRequest = 0

	const audioFor = (kind: WheelFileSound) =>
		custom[kind]?.audio ?? builtIn[kind]

	const load = async (kind: WheelFileSound) => {
		const [standard, saved] = await Promise.allSettled([
			loadDefaultWheelAudio(kind),
			readSoundFile(kind),
		])

		if (standard.status === 'fulfilled') builtIn[kind] = standard.value
		else
			console.warn('Built-in wheel sound failed to load', kind, standard.reason)

		if (saved.status === 'fulfilled') custom[kind] = saved.value
		else console.warn('Saved wheel sound failed to load', kind, saved.reason)
	}

	const loaded = Promise.all(wheelFileSounds.map(load)).then(() => {
		const music = audioFor('track')
		const cue = custom.release?.audio
		if (music && cue && cue.duration >= music.duration) delete custom.release
		loading.value = false
	})

	const playback = async (kind: WheelFileSound) => {
		await loaded
		if (enabled(kind)) return audioFor(kind)
	}

	const chargeDurationMs = computed(() => {
		if (loading.value) return

		const audio = audioFor('charge')
		return audio ? audio.duration * 1000 : DEFAULT_CHARGE_DURATION_MS
	})

	const playCharge = (elapsedMs: number) => {
		if (enabled('charge')) playWheelCharge(audioFor('charge'), elapsedMs)
	}

	const stopPreview = () => {
		previewRequest++
		previewSource?.stop()
		previewSource = undefined
		previewing.value = undefined
	}

	const preview = async (kind: WheelFileSound) => {
		const sameSound = previewing.value === kind
		stopPreview()
		if (sameSound) return

		const audio = audioFor(kind)
		if (!audio) return

		const request = ++previewRequest
		previewing.value = kind
		await enableWheelSound()
		if (request !== previewRequest) return

		const source = playWheelAudio(audio)
		previewSource = source
		if (!source) previewing.value = undefined
		source?.addEventListener(
			'ended',
			() => {
				if (previewSource === source) {
					previewSource = undefined
					previewing.value = undefined
				}
			},
			{ once: true },
		)
	}

	const durationError = (kind: WheelFileSound, duration: number) => {
		const error = rangeError(kind, duration)
		if (error) return error

		if (kind === 'release') {
			const music = audioFor('track')
			if (!music)
				return 'Не получилось определить длительность музыки прокрута.'
			if (duration >= music.duration) {
				return 'Звук запуска должен быть короче музыки прокрута.'
			}
		}

		const cue = audioFor('release')
		if (kind === 'track' && cue && duration <= cue.duration) {
			return 'Музыка прокрута должна быть длиннее звука запуска.'
		}
	}

	const choose = async (kind: WheelFileSound, file: File) => {
		if (working.value || loading.value) return
		working.value = true
		errors[kind] = undefined

		try {
			const bytes = await file.arrayBuffer()
			// Decoding detaches its input. Save the original, validated bytes.
			const audio = await decodeWheelAudio(bytes.slice(0))
			const error = durationError(kind, audio.duration)
			if (error) {
				errors[kind] = error
				return
			}

			const name = new TextEncoder().encode(file.name)
			const packed = new Uint8Array(name.length + 1 + bytes.byteLength)
			packed.set(name)
			packed.set(new Uint8Array(bytes), name.length + 1)

			try {
				await invoke('wheel_sound_save', packed, soundFileOptions(kind))
			} catch {
				errors[kind] = 'Не получилось сохранить аудиофайл.'
				return
			}

			if (previewing.value === kind) stopPreview()
			custom[kind] = { name: file.name, audio }
		} catch {
			errors[kind] = 'Не получилось прочитать аудиофайл.'
		} finally {
			working.value = false
		}
	}

	const reset = async (kind: WheelFileSound) => {
		if (working.value || loading.value) return
		const audio = builtIn[kind]
		const error = audio
			? durationError(kind, audio.duration)
			: 'Не получилось прочитать стандартный звук.'
		errors[kind] = error
		if (error) return

		working.value = true

		try {
			await invoke('wheel_sound_clear', undefined, soundFileOptions(kind))
			if (previewing.value === kind) stopPreview()
			delete custom[kind]
		} catch {
			errors[kind] = 'Не получилось удалить аудиофайл.'
		} finally {
			working.value = false
		}
	}

	return {
		available,
		enabled,
		setEnabled,
		isReady,
		playback,
		chargeDurationMs,
		playCharge,
		preview,
		previewing,
		stopPreview,
		choose,
		errors,
		reset,
		fileBusy: computed(() => loading.value || working.value),
		customName: (kind: WheelFileSound) => custom[kind]?.name,
		canPreview: (kind: WheelFileSound) => !!audioFor(kind),
	}
})
