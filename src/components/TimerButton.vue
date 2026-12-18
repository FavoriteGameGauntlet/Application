<script setup lang="ts">
import { useTimerStore } from '../stores/timerStore'
import { useTimerSoundStore } from '../stores/timerSoundStore'
import UiButton from './ui/UiButton.vue'

const timer = useTimerStore()
const sound = useTimerSoundStore()
</script>
<template>
	<UiButton
		:icon="sound.ringing ? 'square' : timer.isRunning ? 'pause' : 'play'"
		:disabled="!sound.ringing && !!timer.toggleReason"
		:title="sound.ringing ? undefined : timer.toggleReason"
		@click="sound.ringing ? sound.stop() : timer.toggle()"
		>{{
			sound.ringing ? 'Стоп' : timer.isRunning ? 'Пауза' : 'Старт'
		}}</UiButton
	>
</template>
