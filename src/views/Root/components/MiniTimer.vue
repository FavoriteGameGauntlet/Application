<script setup lang="ts">
import { onMounted, onUnmounted, ref, useTemplateRef } from 'vue'
import AppLogo from '../../../components/AppLogo.vue'
import TimerButton from '../../../components/TimerButton.vue'
import TimerRing from '../../../components/TimerRing.vue'
import UiIcon from '../../../components/ui/UiIcon.vue'
import UiIconButton from '../../../components/ui/UiIconButton.vue'
import { MINI_SIZE, useMiniModeStore } from '../../../stores/miniModeStore'
import { useTimerSoundStore } from '../../../stores/timerSoundStore'
import { useTimerStore } from '../../../stores/timerStore'

const miniModeStore = useMiniModeStore()
const timerStore = useTimerStore()
const timerSoundStore = useTimerSoundStore()

const root = useTemplateRef('root')

/** how many times the content is bigger than at the size it is designed for */
const zoom = ref(1)

let observer: ResizeObserver | undefined

onMounted(() => {
	observer = new ResizeObserver(([entry]) => {
		const { width, height } = entry.contentRect

		zoom.value = Math.min(width / MINI_SIZE.width, height / MINI_SIZE.height)
	})

	observer.observe(root.value!)
})

onUnmounted(() => observer?.disconnect())
</script>

<template>
	<!-- the window has no frame, so the empty space is what it is dragged by -->
	<div ref="root" class="mini" data-tauri-drag-region>
		<div
			class="mini__body"
			:style="{
				width: `${MINI_SIZE.width}px`,
				height: `${MINI_SIZE.height}px`,
				zoom: String(zoom),
			}"
			data-tauri-drag-region
		>
			<AppLogo class="mini__logo" symbol :height="28" />

			<UiIconButton
				class="mini__expand"
				size="sm"
				icon="maximize-2"
				label="Развернуть"
				@click="miniModeStore.toggle()"
			/>

			<div
				v-if="timerSoundStore.ringing"
				class="mini__clock mini__clock--ringing"
			>
				<UiIcon name="volume-2" :size="56" color="var(--accent)" />
				<span class="mini__done">Время вышло</span>
			</div>

			<div v-else class="mini__clock">
				<TimerRing large />
				<template v-if="timerStore.clock">
					<span class="mini__elapsed">{{ timerStore.clock.remaining }}</span>
					<span class="mini__goal">/ {{ timerStore.clock.goal }}</span>
				</template>
				<template v-else>
					<span
						class="mini__elapsed mini__bar mini__bar--elapsed"
						aria-hidden="true"
					></span>
					<span class="mini__goal" aria-hidden="true">
						/ <span class="mini__bar mini__bar--goal"></span>
					</span>
				</template>
			</div>

			<TimerButton full-width />
		</div>
	</div>
</template>

<style scoped>
.mini {
	display: flex;
	align-items: center;
	justify-content: center;
	width: 100%;
	height: 100%;
	overflow: hidden;
	background: var(--surface-card);
}

.mini__body {
	position: relative;
	display: flex;
	flex: none;
	flex-direction: column;
	align-items: center;
	gap: 8px;
	padding: 12px;
}

/* in the corners of the square around the ring, where the ring itself is not */
.mini__logo {
	position: absolute;
	top: 8px;
	left: 8px;
	pointer-events: none;
}

.mini__expand {
	position: absolute;
	top: 4px;
	right: 4px;
}

/* the clicks pass through to the draggable background */
.mini__clock {
	position: relative;
	width: 176px;
	height: 176px;
	pointer-events: none;
}

.mini__clock--ringing {
	display: flex;
	flex-direction: column;
	align-items: center;
	justify-content: center;
	gap: 16px;
	background: var(--surface-sunken);
	border-radius: 50%;
}

.mini__done {
	font: 800 22px / 1.1 var(--font-display);
	text-align: center;
	letter-spacing: var(--tracking-display);
	text-transform: uppercase;
	color: var(--text-strong);
}

/* the current time sits in the very center, the goal hangs under it */
.mini__elapsed,
.mini__goal {
	position: absolute;
	left: 0;
	right: 0;
	text-align: center;
}

.mini__elapsed {
	top: 50%;
	font: 800 26px / 1 var(--font-display);
	font-variant-numeric: tabular-nums;
	color: var(--text-strong);
	transform: translateY(-50%);
}

.mini__goal {
	top: calc(50% + 22px);
	font: var(--type-mono);
	color: var(--text-muted);
}

/* stand in for the clock while there is no timer */
.mini__bar {
	background: var(--surface-sunken);
	border-radius: var(--radius-xs);
}

/* the fixed width with auto margins centers it */
.mini__bar--elapsed {
	width: 112px;
	height: 26px;
	margin: 0 auto;
}

.mini__bar--goal {
	display: inline-block;
	vertical-align: middle;
	width: 56px;
	height: 14px;
}
</style>
