<script setup lang="ts">
import { onBeforeUnmount, ref, useId, useTemplateRef, watch } from 'vue'
import { accountInterface } from '../interface/application'
import { locationTitle } from '../interface/locations'
import { applicationInfo } from '../services/applicationInfo'
import type { WheelFileSound } from '../services/persistentStorage'
import { wheelFileSounds } from '../services/wheelSound'
import { SCALES, useScaleStore } from '../stores/scaleStore'
import { Theme, useThemeStore } from '../stores/themeStore'
import { TimerSoundStop, useTimerSoundStore } from '../stores/timerSoundStore'
import { useWheelSoundStore } from '../stores/wheelSoundStore'
import {
	WheelAnimationMode,
	WheelFormat,
	useWheelStore,
} from '../stores/wheelStore'
import SoundFileSettings from './SoundFileSettings.vue'
import UiDialog from './ui/UiDialog.vue'
import UiSegmented from './ui/UiSegmented.vue'
import UiSelect from './ui/UiSelect.vue'
import UiSwitch from './ui/UiSwitch.vue'
import UiTabs from './ui/UiTabs.vue'

const { open } = defineProps<{ open: boolean }>()

const emit = defineEmits<{ close: [] }>()

const scaleStore = useScaleStore()
const themeStore = useThemeStore()
const sound = useTimerSoundStore()
const wheel = useWheelStore()
const wheelSound = useWheelSoundStore()
const wheelSoundInput = useTemplateRef<HTMLInputElement>('wheel-sound-input')
let pickingSound: WheelFileSound = 'track'

const location = accountInterface.children.settings
const wheelSoundLocation = location.children.wheelSound
const tab = ref('appearance')
const dialogId = useId()
const panelId = (value: string) => `${dialogId}-${value}`
const icons: Record<string, string> = {
	appearance: 'sliders-horizontal',
	timerSound: 'volume-2',
	wheelSound: 'rotate-ccw',
	about: 'info',
}
const tabs = Object.entries(location.children).map(([value, section]) => ({
	value,
	label: locationTitle(section),
	icon: icons[value],
	panel: panelId(value),
}))

watch(
	() => open,
	(isOpen) => {
		if (isOpen) tab.value = 'appearance'
		else wheelSound.stopPreview()
	},
)

watch(tab, (section) => {
	if (section !== 'wheelSound') wheelSound.stopPreview()
})
onBeforeUnmount(wheelSound.stopPreview)

const themeOptions = [
	{ value: Theme.Light, label: 'Светлая' },
	{ value: Theme.Dark, label: 'Тёмная' },
]

const stopOptions = [
	{ value: TimerSoundStop.Focus, label: 'При возврате в FGG' },
	{ value: TimerSoundStop.Button, label: 'Кнопкой в таймере' },
]

const scaleOptions = SCALES.map((s) => ({ value: String(s), label: `${s}%` }))

const formatLabel = wheelSoundLocation.children.format.label
const formatOptions = [
	{ value: WheelFormat.Tape, label: 'Лента' },
	{ value: WheelFormat.Mosaic, label: 'Мозаика' },
]

const animationOptions = [
	{ value: WheelAnimationMode.Skip, label: 'Всегда пропускать' },
	{ value: WheelAnimationMode.Button, label: 'Кнопка «Пропустить»' },
	{ value: WheelAnimationMode.Play, label: 'Всегда проигрывать' },
]

const openSoundPicker = (kind: WheelFileSound) => {
	pickingSound = kind
	wheelSoundInput.value?.click()
}

const chooseWheelSound = (event: Event) => {
	const input = event.currentTarget as HTMLInputElement
	const file = input.files?.[0]
	input.value = ''
	if (file) void wheelSound.choose(pickingSound, file)
}

const onClose = () => {
	// a sound left playing has nobody to stop it once the window is gone
	sound.stop()
	wheelSound.stopPreview()
	emit('close')
}
</script>

<template>
	<UiDialog :location :open :width="912" layout="split" @close="onClose">
		<div class="settings">
			<div class="settings__layout">
				<div class="settings__sidebar">
					<UiTabs
						v-model="tab"
						:items="tabs"
						variant="vertical"
						aria-label="Разделы настроек"
					/>
				</div>
				<div class="settings__picker">
					<label :for="`${dialogId}-section`">Раздел</label>
					<UiSelect :id="`${dialogId}-section`" v-model="tab" :options="tabs" />
				</div>

				<section
					v-show="tab === 'appearance'"
					:id="panelId('appearance')"
					class="settings__panel"
					role="tabpanel"
					:aria-label="location.children.appearance.label"
					tabindex="0"
				>
					<h2 class="settings__title">
						{{ location.children.appearance.label }}
					</h2>
					<div class="settings__group">
						<div class="settings__row">
							Тема
							<UiSegmented
								label="Тема"
								:options="themeOptions"
								:model-value="themeStore.isDark ? Theme.Dark : Theme.Light"
								@update:model-value="themeStore.set($event as Theme)"
							/>
						</div>

						<div class="settings__row">
							Масштаб интерфейса
							<div class="settings__control">
								<UiSelect
									compact
									aria-label="Масштаб интерфейса"
									:options="scaleOptions"
									:model-value="String(scaleStore.scale)"
									@update:model-value="scaleStore.set(Number($event))"
								/>
							</div>
						</div>
					</div>
				</section>

				<section
					v-show="tab === 'timerSound'"
					:id="panelId('timerSound')"
					class="settings__panel"
					role="tabpanel"
					:aria-label="locationTitle(location.children.timerSound)"
					tabindex="0"
				>
					<h2 class="settings__title">
						{{ locationTitle(location.children.timerSound) }}
					</h2>
					<div class="settings__group">
						<div class="settings__row">
							Повторять звук
							<UiSwitch
								aria-label="Повторять звук"
								:disabled="!sound.enabled"
								:model-value="sound.repeat"
								@update:model-value="sound.setRepeat($event)"
							/>
						</div>

						<div class="settings__row">
							Остановка звука
							<div class="settings__control settings__control--wide">
								<UiSelect
									compact
									aria-label="Остановка звука"
									:disabled="!sound.enabled"
									:options="stopOptions"
									:model-value="sound.stopMode"
									@update:model-value="
										sound.setStopMode($event as TimerSoundStop)
									"
								/>
							</div>
						</div>
					</div>

					<section
						class="settings__sound settings__group"
						:aria-labelledby="panelId('timer-sound-file')"
					>
						<div class="settings__row">
							<h3
								:id="panelId('timer-sound-file')"
								class="settings__sound-title"
							>
								Звук по окончании таймера
							</h3>
							<UiSwitch
								aria-label="Звук по окончании таймера"
								:model-value="sound.enabled"
								@update:model-value="sound.setEnabled($event)"
							/>
						</div>
						<SoundFileSettings
							:name="sound.customName"
							reset-label="Вернуть стандартный звук"
							:playing="sound.isPlaying"
							:error="sound.chooseError"
							can-preview
							@reset="sound.reset()"
							@preview="sound.preview()"
							@choose="sound.choose()"
						/>
					</section>
				</section>

				<section
					v-show="tab === 'wheelSound'"
					:id="panelId('wheelSound')"
					class="settings__panel"
					role="tabpanel"
					:aria-label="locationTitle(wheelSoundLocation)"
					tabindex="0"
				>
					<h2 class="settings__title">
						{{ locationTitle(wheelSoundLocation) }}
					</h2>
					<div class="settings__group">
						<div class="settings__row">
							{{ formatLabel }}
							<div class="settings__control settings__control--wide">
								<UiSelect
									compact
									:aria-label="formatLabel"
									:disabled="!wheel.formatReady"
									:options="formatOptions"
									:model-value="wheel.format"
									@update:model-value="wheel.setFormat($event as WheelFormat)"
								/>
							</div>
						</div>
						<div class="settings__row">
							Анимация прокрута
							<div class="settings__control settings__control--wide">
								<UiSelect
									compact
									aria-label="Анимация прокрута"
									:disabled="!wheel.animationModeReady"
									:options="animationOptions"
									:model-value="wheel.animationMode"
									@update:model-value="
										wheel.setAnimationMode($event as WheelAnimationMode)
									"
								/>
							</div>
						</div>
						<div class="settings__row">
							Зарядка колеса
							<UiSwitch
								aria-label="Зарядка колеса"
								:disabled="!wheel.chargeSettingReady"
								:model-value="wheel.chargeEnabled"
								@update:model-value="wheel.setChargeEnabled($event)"
							/>
						</div>
					</div>

					<section
						v-for="kind in wheelFileSounds"
						:key="kind"
						class="settings__sound settings__group"
						:aria-labelledby="panelId(kind)"
					>
						<div class="settings__row">
							<h3 :id="panelId(kind)" class="settings__sound-title">
								{{ locationTitle(wheelSoundLocation.children[kind]) }}
							</h3>
							<UiSwitch
								:aria-label="locationTitle(wheelSoundLocation.children[kind])"
								:disabled="!wheelSound.isReady || !wheelSound.available(kind)"
								:model-value="wheelSound.enabled(kind)"
								@update:model-value="wheelSound.setEnabled(kind, $event)"
							/>
						</div>
						<SoundFileSettings
							:name="wheelSound.customName(kind)"
							reset-label="Вернуть стандартный звук"
							:playing="wheelSound.previewing === kind"
							:can-preview="wheelSound.canPreview(kind)"
							:busy="wheelSound.fileBusy"
							:error="wheelSound.errors[kind]"
							@reset="wheelSound.reset(kind)"
							@preview="wheelSound.preview(kind)"
							@choose="openSoundPicker(kind)"
						/>
					</section>

					<section
						class="settings__sound settings__group settings__row"
						:aria-labelledby="panelId('tick')"
					>
						<h3 :id="panelId('tick')" class="settings__sound-title">
							{{ locationTitle(wheelSoundLocation.children.tick) }}
						</h3>
						<UiSwitch
							:aria-label="locationTitle(wheelSoundLocation.children.tick)"
							:disabled="!wheelSound.isReady"
							:model-value="wheelSound.enabled('tick')"
							@update:model-value="wheelSound.setEnabled('tick', $event)"
						/>
					</section>

					<input
						ref="wheel-sound-input"
						type="file"
						accept=".mp3,.ogg,.wav"
						hidden
						@change="chooseWheelSound"
					/>
				</section>

				<section
					v-show="tab === 'about'"
					:id="panelId('about')"
					class="settings__panel"
					role="tabpanel"
					:aria-label="location.children.about.label"
					tabindex="0"
				>
					<h2 class="settings__title">{{ location.children.about.label }}</h2>
					<div class="settings__group">
						<div class="settings__row">
							<span>Версия приложения</span>
							<span class="settings__version">{{
								applicationInfo.version
							}}</span>
						</div>
					</div>
				</section>
			</div>
		</div>
	</UiDialog>
</template>

<style scoped>
.settings {
	display: grid;
	flex: 1;
	min-width: 0;
	container-type: inline-size;
}

.settings__layout {
	display: grid;
	min-height: 0;
	grid-template-columns: 232px minmax(0, 1fr);
	grid-template-rows: minmax(0, 1fr);
}

.settings__sidebar {
	padding: var(--space-3);
	overflow-y: auto;
	background: var(--surface-page);
	border-right: 1px solid var(--border-subtle);
}

.settings__picker {
	display: none;
}

.settings__panel {
	min-width: 0;
	overflow-y: auto;
	padding: var(--space-6) var(--space-8);
}

.settings__panel:focus-visible {
	outline: 2px solid var(--border-strong);
	outline-offset: -2px;
	box-shadow: none;
}

.settings__title {
	margin: 0 0 var(--space-4);
	font: 800 var(--fs-20) / var(--lh-snug) var(--font-display);
	letter-spacing: var(--tracking-display);
	text-transform: uppercase;
	color: var(--text-strong);
}

.settings__group {
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-md);
}

.settings__row {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	justify-content: space-between;
	gap: var(--space-2) var(--space-4);
	min-height: 54px;
	padding: var(--space-1) var(--space-4);
	font: var(--type-body-sm);
	color: var(--text-strong);
}

.settings__row + .settings__row {
	border-top: 1px solid var(--border-subtle);
}

.settings__control {
	width: 120px;
	max-width: 100%;
}

.settings__control--wide {
	width: 220px;
}

.settings__sound {
	margin-top: var(--space-5);
}

.settings__sound-title {
	margin: 0;
	font: inherit;
}

.settings__version {
	font: var(--type-mono);
}

@container (max-width: 600px) {
	.settings__layout {
		grid-template-columns: minmax(0, 1fr);
		grid-template-rows: auto minmax(0, 1fr);
	}

	.settings__sidebar {
		display: none;
	}

	.settings__picker {
		display: grid;
		grid-template-columns: auto minmax(0, 1fr);
		align-items: center;
		gap: var(--space-3);
		padding: var(--space-2) var(--space-4);
		border-bottom: 1px solid var(--border-subtle);
		background: var(--surface-page);
		font: var(--type-body-sm);
	}

	.settings__panel {
		padding: var(--space-4);
	}
}
</style>
