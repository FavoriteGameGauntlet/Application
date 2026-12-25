<script setup lang="ts">
import { computed } from 'vue'
import bellUrl from './bell.svg?url'
import pinUrl from './pin.svg?no-inline'

type Props = {
	name: string
	size?: number
	color?: string
	/** Align with the first line of a flex or grid label, even when it wraps. */
	firstLine?: boolean
}

const {
	name,
	size = 20,
	color = 'currentColor',
	firstLine,
} = defineProps<Props>()

const iconUrls = import.meta.glob<string>('../../assets/icons/**/*.svg', {
	eager: true,
	query: '?url',
	import: 'default',
})

const gameIconUrl = computed(
	() => iconUrls[`../../assets/icons/game/${name}.svg`],
)

const iconUrl = computed(() => {
	if (name === 'bell') return bellUrl
	if (name === 'pin') return pinUrl
	return gameIconUrl.value ?? iconUrls[`../../assets/icons/${name}.svg`]
})

const iconStyle = computed(() => {
	// Give game artwork one extra pixel on each side without moving the label.
	const enlarge = size === 18 && gameIconUrl.value
	const drawnSize = enlarge ? '20px' : `${size}px`
	return {
		width: drawnSize,
		height: drawnSize,
		alignSelf: firstLine ? 'start' : undefined,
		margin: firstLine
			? `calc((1lh - ${drawnSize}) / 2) ${enlarge ? '-1px' : '0'}`
			: enlarge
				? '-1px'
				: undefined,
		background: color,
		'--ui-icon-url': `url("${iconUrl.value}")`,
	}
})
</script>

<template>
	<span class="ui-icon" aria-hidden="true" :style="iconStyle"></span>
</template>

<style scoped>
.ui-icon {
	display: inline-block;
	flex: none;
	-webkit-mask: var(--ui-icon-url) center / contain no-repeat;
	mask: var(--ui-icon-url) center / contain no-repeat;
}
</style>
