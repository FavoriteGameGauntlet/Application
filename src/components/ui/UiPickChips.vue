<script setup lang="ts">
import { computed } from 'vue'
import UiIcon from './UiIcon.vue'
import UiPicker from './UiPicker.vue'

type Props = {
	options: { value: string; label: string; hint?: string }[]
	addLabel: string
	label?: string
}

const { options } = defineProps<Props>()

const model = defineModel<string[]>({ default: () => [] })

const chosen = computed(() =>
	model.value.map(
		(v) => options.find((o) => o.value === v) ?? { value: v, label: v },
	),
)

const remaining = computed(() =>
	options.filter((o) => !model.value.includes(o.value)),
)
</script>

<template>
	<div class="ui-pick-chips" role="group" :aria-label="label">
		<span v-for="c in chosen" :key="c.value" class="ui-pick-chips__chip">
			{{ c.label }}
			<button
				class="ui-pick-chips__x"
				type="button"
				aria-label="Убрать"
				@click="model = model.filter((v) => v !== c.value)"
			>
				<UiIcon name="x" :size="15" />
			</button>
		</span>

		<UiPicker
			v-if="remaining.length"
			:options="remaining"
			:placeholder="addLabel"
			:aria-label="addLabel"
			:panel-width="260"
			model-value=""
			@update:model-value="model = [...model, $event]"
		/>
	</div>
</template>

<style scoped>
.ui-pick-chips {
	display: flex;
	flex-wrap: wrap;
	align-items: center;
	gap: 6px;
}

.ui-pick-chips__chip {
	display: inline-flex;
	align-items: center;
	gap: 6px;
	height: 30px;
	padding: 0 6px 0 12px;
	font: 500 14px / 1 var(--font-body);
	color: var(--text-strong);
	background: var(--surface-sunken);
	border-radius: var(--radius-pill);
}

.ui-pick-chips__x {
	display: inline-flex;
	align-items: center;
	justify-content: center;
	width: 20px;
	height: 20px;
	color: var(--text-muted);
	border-radius: 50%;
	cursor: pointer;
}

.ui-pick-chips__x:hover {
	color: var(--text-strong);
}
</style>
