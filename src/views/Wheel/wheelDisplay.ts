import type { CardSource } from '../../composables/useResourceCard'
import { onMounted, watch } from 'vue'
import { playWheelAudio, preloadWheelSound } from '../../services/wheelSound'
import { useWheelSoundStore } from '../../stores/wheelSoundStore'

export type WheelDisplayProps = {
	entries: string[]
	cardsByName?: Map<string, CardSource>
	animating: boolean
	target?: number
	winner?: number
	busy?: boolean
	loading?: boolean
	emptyText: string
}

export const useWheelSpinTrack = (
	animating: () => boolean,
	start: (trackDurationMs?: number) => void,
	stop: () => void,
) => {
	const sound = useWheelSoundStore()

	onMounted(preloadWheelSound)

	watch(
		animating,
		async (active, _, onCleanup) => {
			if (!active) return

			let cancelled = false
			onCleanup(() => {
				cancelled = true
			})

			const audio = await sound.playback('track')
			if (cancelled) return

			const source = playWheelAudio(audio, { queueWhileResuming: true })
			onCleanup(() => {
				source?.stop()
				stop()
			})
			start(source && audio ? audio.duration * 1000 : undefined)
		},
		{ immediate: true },
	)
}
