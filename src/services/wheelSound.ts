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

export const decodeWheelAudio = (bytes: ArrayBuffer) =>
	(context ??= new AudioContext()).decodeAudioData(bytes)

const decodeWheelSound = async (url: string) =>
	decodeWheelAudio(await loadBundledAudio(url))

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

const preloadWheelRelease = () => {
	releaseLoading ??= decodeWheelSound(releaseSound)
		.then((buffer) => {
			release = buffer
		})
		.catch((error: unknown) => {
			releaseLoading = undefined
			console.warn('Wheel release sound failed to load', error)
		})
	return releaseLoading
}

export const preloadWheelCharge = () => {
	void preloadWheelRelease()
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

export const playWheelRelease = async () => {
	await preloadWheelRelease()
	playWheelAudio(release)
}

export const stopWheelCharge = () => {
	chargeSource?.stop()
	chargeSource = undefined
}

export const playWheelCharge = (elapsedMs: number) => {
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
