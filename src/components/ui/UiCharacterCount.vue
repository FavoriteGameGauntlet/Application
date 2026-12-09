<script setup lang="ts">
import { characterCount } from '../../utils/textInput'

defineProps<{ text: string; limit: number }>()
</script>

<template>
	<span class="ui-character-count"
		>{{ characterCount(text) }} из {{ limit }}</span
	>
</template>

<style scoped>
.ui-character-count {
	align-self: flex-end;
	font: var(--type-caption);
	color: var(--text-muted);
}
</style>
