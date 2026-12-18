<script setup lang="ts">
import { useResourceCard } from '../../composables/useResourceCard'
import UiChange from './UiChange.vue'
import type { Change } from '../../utils/formatResource'
import UiAddLink from './UiAddLink.vue'

type Props = {
	title?: string
	titleChange?: Change
	/** what the section is for, shown while `isEmpty` */
	empty?: string
	isEmpty?: boolean
	/** the text of the quiet "+" link under the content */
	addLabel?: string
	hint?: string
	/** something in the section is wrong: the title turns red */
	invalid?: boolean
}

defineProps<Props>()

const { trigger } = useResourceCard()
const emit = defineEmits<{ add: [] }>()
</script>

<template>
	<section class="ui-form-section">
		<div v-if="title || $slots.aside" class="ui-form-section__head">
			<h3
				v-if="title"
				v-bind="trigger(titleChange?.resource)"
				class="ui-form-section__title"
				:class="{ 'ui-form-section__title--invalid': invalid }"
			>
				{{ title }}
				<UiChange v-if="titleChange" preview="passive" :change="titleChange" />
			</h3>
			<div v-if="$slots.aside" class="ui-form-section__aside">
				<slot name="aside" />
			</div>
		</div>

		<p v-if="empty && isEmpty" class="ui-form-section__note">{{ empty }}</p>

		<slot />

		<UiAddLink v-if="addLabel" @click="emit('add')">{{ addLabel }}</UiAddLink>

		<p v-if="hint" class="ui-form-section__note">{{ hint }}</p>
	</section>
</template>

<style scoped>
.ui-form-section {
	display: flex;
	flex-direction: column;
	gap: 10px;
	min-width: 0;
}

.ui-form-section__head {
	display: flex;
	align-items: center;
	gap: 10px;
	min-height: 24px;
}

.ui-form-section__title:has(.ui-change) {
	display: flex;
	flex-wrap: wrap;
	gap: var(--space-2);
	align-items: center;
	min-width: 0;
}
.ui-form-section__aside {
	margin-left: auto;
}

.ui-form-section__title {
	margin: 0;
	font: 700 12px / 1 var(--font-display);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
}

.ui-form-section__title--invalid {
	color: var(--danger-text);
}

.ui-form-section__note {
	margin: 0;
	font: var(--type-body-sm);
	color: var(--text-muted);
	text-wrap: pretty;
}
</style>
