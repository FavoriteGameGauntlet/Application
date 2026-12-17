<script setup lang="ts">
import UiButton from './UiButton.vue'

const {
	as = 'header',
	heading = 'h2',
	countLabel = 'Количество записей',
} = defineProps<{
	title: string
	count: number
	total?: number
	countLabel?: string
	titleId?: string
	liveCount?: boolean
	addLabel?: string
	addDisabledReason?: string
	as?: 'header' | 'button'
	heading?: 'h1' | 'h2' | 'span'
	flush?: boolean
}>()

const emit = defineEmits<{ add: [] }>()
</script>

<template>
	<component
		:is="as"
		:type="as === 'button' ? 'button' : undefined"
		class="table-header"
		:class="{
			'table-header--flush': flush,
			'table-header--with-subtitle': $slots.subtitle,
		}"
	>
		<component
			:is="as === 'button' ? 'span' : heading"
			class="table-header__title"
		>
			<span class="table-header__line">
				<span :id="titleId">{{ title }}</span>
				<span
					class="table-header__count"
					:role="liveCount ? 'status' : undefined"
				>
					<span class="table-header__count-label">{{ countLabel }}: </span>
					<span
						>{{ count.toLocaleString('ru-RU')
						}}<template v-if="total != null && count < total">
							из {{ total.toLocaleString('ru-RU') }}</template
						></span
					>
				</span>
			</span>
			<slot name="subtitle" />
		</component>
		<component
			:is="as === 'button' ? 'span' : 'div'"
			v-if="addLabel || $slots.actions"
			class="table-header__actions"
		>
			<UiButton
				v-if="addLabel"
				page-action
				icon="plus"
				:disabled="!!addDisabledReason"
				:title="addDisabledReason"
				@click="emit('add')"
			>
				{{ addLabel }}
			</UiButton>
			<slot name="actions" />
		</component>
	</component>
</template>

<style scoped>
.table-header {
	display: flex;
	flex-shrink: 0;
	align-items: center;
	gap: var(--space-3);
	block-size: var(--space-16);
	min-block-size: var(--space-16);
	max-block-size: var(--space-16);
	padding: var(--space-3) var(--list-panel-inset);
}

.table-header--flush {
	padding: 0;
}

.table-header--with-subtitle {
	align-items: flex-end;
}

.table-header__title {
	display: flex;
	flex-direction: column;
	gap: 6px;
	min-width: 0;
	margin: 0;
}

.table-header__line {
	font: var(--type-h4);
	color: var(--text-strong);
}

h1 > .table-header__line {
	font: var(--type-h2);
	letter-spacing: var(--tracking-display);
	text-transform: uppercase;
}

span > .table-header__line {
	font: var(--type-label);
	letter-spacing: var(--tracking-label);
	text-transform: uppercase;
	color: var(--text-muted);
}

.table-header__count {
	position: relative;
	display: inline-block;
	margin-inline-start: var(--space-2);
	padding-inline-start: var(--space-2);
	border-inline-start: 1px solid var(--border-default);
	color: var(--text-muted);
	font-variant-numeric: tabular-nums;
	vertical-align: baseline;
	white-space: nowrap;
}

.table-header__count-label {
	position: absolute;
	width: 1px;
	height: 1px;
	overflow: hidden;
	clip-path: inset(50%);
}

.table-header__actions {
	display: flex;
	align-items: center;
	gap: var(--space-3);
	min-width: 0;
	margin-inline-start: auto;
}
</style>
