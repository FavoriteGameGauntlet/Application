import tickSound from '../assets/sounds/single-tick.mp3?no-inline'
import { loadBundledAudio } from '../utils/bundledAudio'

let context: AudioContext | undefined
let loading: Promise<void> | undefined
let tick: AudioBuffer | undefined

export const preloadWheelSound = () => {
	try {
		const audio = (context ??= new AudioContext())
		loading ??= loadBundledAudio(tickSound)
			.then((bytes) => audio.decodeAudioData(bytes))
			.then((buffer) => {
				tick = buffer
			})
			.catch((error: unknown) => {
				loading = undefined
				console.warn('Wheel tick sound failed to load', error)
			})
	} catch (error) {
		console.warn('Wheel audio could not be initialized', error)
	}
}

export const enableWheelSound = () => {
	preloadWheelSound()
	// Resume within the click that starts the spin or reroll.
	if (context && context.state !== 'running') {
		void context.resume().catch(() => {})
	}
}

export const playWheelTick = () => {
	if (!tick || context?.state !== 'running') return

	const source = context.createBufferSource()
	source.buffer = tick
	source.connect(context.destination)
	source.onended = () => source.disconnect()
	source.start()
}
