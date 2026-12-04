import chargeSound from '../assets/sounds/charging-up.mp3?no-inline'
import releaseSound from '../assets/sounds/spring-release.mp3?no-inline'
import tickSound from '../assets/sounds/single-tick.mp3?no-inline'
import { loadBundledAudio } from '../utils/bundledAudio'

const CHARGE_DURATION_MS = 2280

let context: AudioContext | undefined
let loading: Promise<void> | undefined
let tick: AudioBuffer | undefined
let chargeLoading: Promise<number> | undefined
let charge: AudioBuffer | undefined
let chargeSource: AudioBufferSourceNode | undefined
let releaseLoading: Promise<void> | undefined
let release: AudioBuffer | undefined

const decodeWheelSound = async (url: string) => {
	const audio = (context ??= new AudioContext())
	return audio.decodeAudioData(await loadBundledAudio(url))
}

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

export const preloadWheelCharge = () => {
	releaseLoading ??= decodeWheelSound(releaseSound)
		.then((buffer) => {
			release = buffer
		})
		.catch((error: unknown) => {
			releaseLoading = undefined
			console.warn('Wheel release sound failed to load', error)
		})
	chargeLoading ??= decodeWheelSound(chargeSound)
		.then((buffer) => {
			charge = buffer
			return buffer.duration * 1000
		})
		.catch((error: unknown) => {
			chargeLoading = undefined
			console.warn('Wheel charge sound failed to load', error)
			return CHARGE_DURATION_MS
		})
	return chargeLoading
}

export const enableWheelSound = () => {
	preloadWheelSound()
	// Resume within the user gesture that starts the charge or reroll.
	if (context && context.state !== 'running') {
		void context.resume().catch(() => {})
	}
}

const createWheelSource = (audio: AudioContext, buffer: AudioBuffer) => {
	const source = audio.createBufferSource()
	source.buffer = buffer
	source.connect(audio.destination)
	return source
}

const playOneShot = (buffer: AudioBuffer | undefined) => {
	if (!buffer || context?.state !== 'running') return

	const source = createWheelSource(context, buffer)
	source.onended = () => source.disconnect()
	source.start()
}

export const playWheelTick = () => playOneShot(tick)

export const playWheelRelease = () => playOneShot(release)

export const stopWheelCharge = () => {
	chargeSource?.stop()
	chargeSource = undefined
}

export const playWheelCharge = (elapsedMs: number) => {
	enableWheelSound()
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
