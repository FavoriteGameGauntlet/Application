<script setup lang="ts">
import type { Change } from '../utils/formatResource'
import UiChange from './ui/UiChange.vue'
defineProps<{ changes: Change[] }>()
</script>
<template>
	<span class="change-list">
		<slot />
		<UiChange v-for="(change, i) in changes" :key="i" :change="change" />
	</span>
</template>
<style scoped>
.change-list {
	display: flex;
	align-items: center;
	flex-wrap: wrap;
	gap: var(--space-1) var(--space-2);
}
</style>
