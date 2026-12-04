import { invoke } from '@tauri-apps/api/core'
import { defineStore } from 'pinia'
import { computed, ref, shallowRef } from 'vue'
import { usePersistentRef } from '../composables/usePersistentRef'
import { StoreName } from '../enums/storeName'
import { StoreKey, type WheelSoundKind } from '../services/persistentStorage'
import {
	decodeWheelAudio,
	enableWheelSound,
	playWheelAudio,
} from '../services/wheelSound'

const MIN_DURATION_SECONDS = 4
const MAX_DURATION_SECONDS = 30

const isAllowedDuration = (duration: number) =>
	duration >= MIN_DURATION_SECONDS && duration <= MAX_DURATION_SECONDS

export const useWheelSoundStore = defineStore(StoreName.WheelSound, () => {
	const { state: preferences, isReady } = usePersistentRef(StoreKey.WheelSounds)
	const enabled = (kind: WheelSoundKind) => preferences.value?.[kind] !== false
	const setEnabled = (kind: WheelSoundKind, value: boolean) => {
		preferences.value = { ...preferences.value, [kind]: value }
	}

	const track = shallowRef<{ name: string; audio: AudioBuffer }>()
	const loadingTrack = ref(true)
	const working = ref(false)
	const chooseError = ref<string>()
	const previewing = ref(false)
	let previewSource: AudioBufferSourceNode | undefined
	let previewRequest = 0

	const load = async () => {
		const data = await invoke<ArrayBuffer | number[]>('wheel_sound_read')
		const bytes = Array.isArray(data)
			? Uint8Array.from(data)
			: new Uint8Array(data)
		// The zero byte separates the UTF-8 file name from the audio.
		const separator = bytes.indexOf(0)
		if (separator < 1) return

		const audio = await decodeWheelAudio(bytes.slice(separator + 1).buffer)
		if (isAllowedDuration(audio.duration)) {
			track.value = {
				name: new TextDecoder().decode(bytes.subarray(0, separator)),
				audio,
			}
		}
	}

	const loaded = load()
		.catch((error: unknown) =>
			console.warn('Wheel sound failed to load', error),
		)
		.finally(() => {
			loadingTrack.value = false
		})

	const spinTrack = async () => {
		await loaded
		if (enabled('track')) return track.value?.audio
	}

	const stopPreview = () => {
		previewRequest++
		previewSource?.stop()
		previewSource = undefined
		previewing.value = false
	}

	const preview = async () => {
		if (previewing.value) {
			stopPreview()
			return
		}

		const audio = track.value?.audio
		if (!audio) return

		const request = ++previewRequest
		previewing.value = true
		await enableWheelSound()
		if (request !== previewRequest) return

		const source = playWheelAudio(audio)
		previewSource = source
		previewing.value = !!source
		source?.addEventListener(
			'ended',
			() => {
				if (previewSource === source) {
					previewSource = undefined
					previewing.value = false
				}
			},
			{ once: true },
		)
	}

	const choose = async (file: File) => {
		if (working.value || loadingTrack.value) return
		working.value = true
		chooseError.value = undefined

		try {
			const bytes = await file.arrayBuffer()
			// Decoding detaches its input. Save the original, validated bytes.
			const audio = await decodeWheelAudio(bytes.slice(0))
			if (!isAllowedDuration(audio.duration)) {
				chooseError.value = `Длительность звука должна быть от ${MIN_DURATION_SECONDS} до ${MAX_DURATION_SECONDS} секунд.`
				return
			}

			const name = new TextEncoder().encode(file.name)
			const packed = new Uint8Array(name.length + 1 + bytes.byteLength)
			packed.set(name)
			packed.set(new Uint8Array(bytes), name.length + 1)

			try {
				await invoke('wheel_sound_save', packed)
			} catch {
				chooseError.value = 'Не получилось сохранить аудиофайл.'
				return
			}

			stopPreview()
			track.value = { name: file.name, audio }
		} catch {
			chooseError.value = 'Не получилось прочитать аудиофайл.'
		} finally {
			working.value = false
		}
	}

	const reset = async () => {
		if (working.value || loadingTrack.value) return
		working.value = true
		chooseError.value = undefined

		try {
			await invoke('wheel_sound_clear')
			stopPreview()
			track.value = undefined
		} catch {
			chooseError.value = 'Не получилось удалить аудиофайл.'
		} finally {
			working.value = false
		}
	}

	return {
		enabled,
		setEnabled,
		isReady,
		spinTrack,
		preview,
		previewing,
		stopPreview,
		choose,
		chooseError,
		reset,
		fileBusy: computed(() => loadingTrack.value || working.value),
		customName: computed(() => track.value?.name),
	}
})
