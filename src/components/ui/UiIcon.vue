<script setup lang="ts">
import { computed } from 'vue'
import bellUrl from './bell.svg?url'
import boltUrl from './bolt.svg?url'
import pinUrl from './pin.svg?no-inline'

type Props = {
	name: string
	size?: number
	color?: string
}

const { name, size = 20, color = 'currentColor' } = defineProps<Props>()

const iconUrls = import.meta.glob<string>('../../assets/icons/*.svg', {
	eager: true,
	query: '?url',
	import: 'default',
})

const iconUrl = computed(() => {
	if (name === 'bell') return bellUrl
	if (name === 'bolt') return boltUrl
	if (name === 'pin') return pinUrl
	return iconUrls[`../../assets/icons/${name}.svg`]
})

const iconStyle = computed(() => ({
	width: `${size}px`,
	height: `${size}px`,
	background: color,
	'--ui-icon-url': `url("${iconUrl.value}")`,
}))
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
