<script setup lang="ts">
import {
	locationTitle,
	type InterfaceLocation,
} from '../../interface/locations'

defineProps<{ location: InterfaceLocation }>()
</script>

<template>
	<span class="ui-page-title">
		<slot>{{ locationTitle(location) }}</slot>
		<slot name="after" />
	</span>
</template>

<style scoped>
.ui-page-title {
	font: var(--type-h2);
	letter-spacing: var(--tracking-display);
	text-transform: uppercase;
	color: var(--text-strong);
}
</style>
