import { onMounted, watch } from 'vue'
import { playWheelAudio, preloadWheelSound } from '../../services/wheelSound'
import { useWheelSoundStore } from '../../stores/wheelSoundStore'

export type WheelDisplayProps = {
	entries: string[]
	target?: number
	winner?: number
	busy?: boolean
	loading?: boolean
	emptyText: string
}

export const useWheelSpinTrack = (
	target: () => number | undefined,
	start: (index: number, trackDurationMs?: number) => void,
	stop: () => void,
) => {
	const sound = useWheelSoundStore()

	onMounted(preloadWheelSound)

	watch(
		target,
		async (index, _, onCleanup) => {
			if (index === undefined) return

			let cancelled = false
			onCleanup(() => {
				cancelled = true
			})

			const audio = await sound.playback('track')
			if (cancelled) return

			const source = playWheelAudio(audio)
			onCleanup(() => {
				source?.stop()
				stop()
			})
			start(index, source && audio ? audio.duration * 1000 : undefined)
		},
		{ immediate: true },
	)
}
