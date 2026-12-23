<script setup lang="ts">
import UiCounter from './UiCounter.vue'
import { characterCount } from '../../utils/textInput'

defineProps<{ text: string; limit: number }>()
</script>

<template>
	<UiCounter
		class="ui-character-count"
		label="Символов"
		:value="characterCount(text)"
		:max="limit"
	/>
</template>

<style scoped>
.ui-character-count {
	margin-left: auto;
	--counter-font: var(--fw-medium) var(--fs-12) / 1 var(--font-body);
}
</style>
