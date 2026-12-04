import chargeSound from '../assets/sounds/charging-up.mp3?no-inline'
import releaseSound from '../assets/sounds/spring-release.mp3?no-inline'
import tickSound from '../assets/sounds/single-tick.mp3?no-inline'
import music from '../assets/sounds/wheel-music.mp3?no-inline'
import type { WheelFileSound } from './persistentStorage'
import { loadBundledAudio } from '../utils/bundledAudio'

const defaultFiles = {
	track: { name: 'wheel-music.mp3', url: music },
	charge: { name: 'charging-up.mp3', url: chargeSound },
	release: { name: 'spring-release.mp3', url: releaseSound },
} satisfies Record<WheelFileSound, { name: string; url: string }>

export const wheelFileSounds = Object.keys(defaultFiles) as WheelFileSound[]
export const defaultWheelSoundName = (kind: WheelFileSound) =>
	defaultFiles[kind].name

let context: AudioContext | undefined
let loading: Promise<void> | undefined
let tick: AudioBuffer | undefined
let chargeSource: AudioBufferSourceNode | undefined

export const decodeWheelAudio = (bytes: ArrayBuffer) =>
	(context ??= new AudioContext()).decodeAudioData(bytes)

const decodeWheelSound = async (url: string) =>
	decodeWheelAudio(await loadBundledAudio(url))

export const loadDefaultWheelAudio = (kind: WheelFileSound) =>
	decodeWheelSound(defaultFiles[kind].url)

export const preloadWheelSound = () => {
	loading ??= decodeWheelSound(tickSound)
		.then((buffer) => {
			tick = buffer
		})
		.catch((error: unknown) => {
			loading = undefined
			console.warn('Wheel tick sound failed to load', error)
		})
}

export const enableWheelSound = async () => {
	try {
		context ??= new AudioContext()
		preloadWheelSound()
		// Resume within the user gesture that starts the wheel.
		if (context.state !== 'running') await context.resume()
	} catch (error) {
		console.warn('Wheel audio could not start', error)
	}
}

const createWheelSource = (audio: AudioContext, buffer: AudioBuffer) => {
	const source = audio.createBufferSource()
	source.buffer = buffer
	source.connect(audio.destination)
	return source
}

export const playWheelAudio = (buffer: AudioBuffer | undefined) => {
	if (!buffer || context?.state !== 'running') return

	const source = createWheelSource(context, buffer)
	source.addEventListener('ended', () => source.disconnect(), { once: true })
	source.start()
	return source
}

export const playWheelTick = () => {
	playWheelAudio(tick)
}

export const stopWheelCharge = () => {
	chargeSource?.stop()
	chargeSource = undefined
}

export const playWheelCharge = (
	charge: AudioBuffer | undefined,
	elapsedMs: number,
) => {
	if (!charge || !context) return

	stopWheelCharge()
	const source = createWheelSource(context, charge)
	chargeSource = source
	source.onended = () => {
		source.disconnect()
		if (chargeSource === source) chargeSource = undefined
	}
	source.start(0, elapsedMs / 1000)
}
