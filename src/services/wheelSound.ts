import chargeSound from '../assets/sounds/charging-up.mp3?no-inline'
import releaseSound from '../assets/sounds/spring-release.mp3?no-inline'
import tickSound from '../assets/sounds/single-tick.mp3?no-inline'
import laserSound from '../assets/sounds/laser.wav?no-inline'
import awardSound from '../assets/sounds/wheel-award.mp3?no-inline'
import music from '../assets/sounds/wheel-music.mp3?no-inline'
import type { WheelFileSound } from './persistentStorage'
import { loadBundledAudio } from '../utils/bundledAudio'

const defaultFiles = {
	track: music,
	charge: chargeSound,
	release: releaseSound,
	award: awardSound,
} satisfies Record<WheelFileSound, string>

export const wheelFileSounds = Object.keys(defaultFiles) as WheelFileSound[]

let context: AudioContext | undefined
let resuming: Promise<void> | undefined
let loading: Promise<void> | undefined
let tick: AudioBuffer | undefined
let laserLoading: Promise<AudioBuffer | undefined> | undefined
let chargeSource: AudioBufferSourceNode | undefined

export const decodeWheelAudio = (bytes: ArrayBuffer) =>
	(context ??= new AudioContext()).decodeAudioData(bytes)

const decodeWheelSound = async (url: string) =>
	decodeWheelAudio(await loadBundledAudio(url))

export const loadDefaultWheelAudio = (kind: WheelFileSound) =>
	decodeWheelSound(defaultFiles[kind])

export const loadWheelLaser = () => {
	laserLoading ??= decodeWheelSound(laserSound).catch((error: unknown) => {
		laserLoading = undefined
		console.warn('Wheel laser sound failed to load', error)
		return undefined
	})
	return laserLoading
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

export const enableWheelSound = async () => {
	try {
		context ??= new AudioContext()
		preloadWheelSound()
		// Resume within the user gesture that starts the wheel.
		if (context.state !== 'running') {
			const activation = (resuming ??= context.resume())
			try {
				await activation
			} finally {
				if (resuming === activation) resuming = undefined
			}
		}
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

export const playWheelAudio = (
	buffer: AudioBuffer | undefined,
	{ loop = false, offset = 0, queueWhileResuming = false } = {},
) => {
	if (!buffer || !context) return
	if (context.state !== 'running' && !(queueWhileResuming && resuming)) return

	const source = createWheelSource(context, buffer)
	source.loop = loop
	source.addEventListener('ended', () => source.disconnect(), { once: true })
	source.start(0, offset)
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
