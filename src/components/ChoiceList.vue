<script setup lang="ts" generic="Row extends { id: string | number }">
import { useTemplateRef, watch } from 'vue'
import UiButton from './ui/UiButton.vue'
import UiTableHeader from './ui/UiTableHeader.vue'
import UiScrollArea from './ui/UiScrollArea.vue'

const props = defineProps<{
	title: string
	countLabel?: string
	addable?: boolean
	addDisabledReason?: string
	listLabel?: string
	rows: Row[]
	current?: Row
	total?: number
	empty: string
	failed?: boolean
	filters: string[]
}>()
defineEmits<{ add: []; retry: []; select: [row: Row] }>()
const choices = useTemplateRef<InstanceType<typeof UiScrollArea>>('choices')
watch(
	[() => JSON.stringify(props.filters), () => props.current?.id, choices],
	([filters], [previous]) => {
		const el = choices.value?.el
		if (filters !== previous) el?.scrollTo(0, 0)
		el?.querySelector('[aria-pressed=true]')?.scrollIntoView({
			block: 'nearest',
		})
	},
	{ flush: 'post' },
)
</script>
<template>
	<div class="layout" :class="{ 'with-actions': addable || !!$slots.actions }">
		<section class="card list" :inert="!!$slots.editor">
			<UiTableHeader
				class="list__header"
				:class="{ 'list__header--add': addable }"
				:title
				:count="current ? rows.length : 0"
				:total
				:count-label
				:add-label="addable ? 'Добавить' : undefined"
				:add-disabled-reason
				@add="$emit('add')"
				live-count
			>
				<template v-if="$slots.actions" #actions
					><slot name="actions"
				/></template>
			</UiTableHeader>
			<div v-if="!current" class="empty" role="status">
				{{ empty }}
				<slot name="empty" />
				<UiButton
					v-if="failed"
					size="sm"
					variant="outline"
					@click="$emit('retry')"
					>Повторить загрузку</UiButton
				>
			</div>
			<UiScrollArea
				v-else
				ref="choices"
				remember="choices"
				class="choices"
				role="group"
				:aria-label="listLabel ?? title"
			>
				<template v-for="row in rows" :key="row.id">
					<slot name="row" :row :selected="row.id === current.id">
						<button
							type="button"
							class="row"
							:class="{ 'row--on': row.id === current.id }"
							:aria-pressed="row.id === current.id"
							@click="$emit('select', row)"
						>
							<slot :row />
						</button>
					</slot>
				</template>
			</UiScrollArea>
		</section>
		<slot v-if="$slots.editor" name="editor" />
		<slot v-else-if="current" name="details" :current />
	</div>
</template>
<style scoped>
.card,
:slotted(.card) {
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
	box-shadow: var(--shadow-1);
}

.list {
	display: flex;
	min-width: 0;
	flex: 1;
	flex-direction: column;
	min-height: 0;
	overflow: hidden;
}

.list__header {
	white-space: nowrap;
}

.layout {
	display: grid;
	grid-template-columns: 340px minmax(0, 1fr);
	gap: var(--space-5);
	min-height: 0;
	flex: 1;
}
.choices {
	container-type: inline-size;
	flex: 1;
}

.row {
	position: relative;
	display: grid;
	grid-template-columns: minmax(0, 1fr) auto;
	gap: 12px;
	align-items: center;
	width: 100%;
	padding: 14px 16px 14px 20px;
	font: inherit;
	color: inherit;
	text-align: left;
	background: transparent;
	border: 0;
	border-top: 1px solid var(--border-subtle);
	cursor: pointer;
}

.row:hover,
.row--on {
	background: var(--surface-sunken);
}

.row--on::before {
	content: '';
	position: absolute;
	top: 14px;
	bottom: 14px;
	left: 0;
	width: 3px;
	border-radius: 2px;
	background: var(--accent);
}

.row:focus-visible {
	outline-offset: -3px;
}
@container (max-width:940px) {
	.layout {
		grid-template-columns: minmax(240px, 31%) minmax(0, 1fr);
		gap: 16px;
	}
}
.empty {
	display: flex;
	flex: 1;
	align-items: center;
	justify-content: center;
	flex-direction: column;
	gap: var(--space-3);
	padding: var(--space-4);
	text-align: center;
	color: var(--text-muted);
}
.with-actions .empty {
	overflow: auto;
	justify-content: safe center;
}
.list__header--add {
	--list-action-width: auto;
	white-space: normal;
	padding-inline: var(--space-3);
	gap: 6px;
}
.list__header--add :deep(.table-header__actions) {
	flex-shrink: 0;
}
.list__header--add :deep(.table-header__line) {
	font-size: var(--fs-16);
}
@container (max-width:940px) {
	.layout.with-actions {
		grid-template-columns: minmax(310px, 35%) minmax(0, 1fr);
	}
	.with-actions .list__header {
		padding-inline: var(--space-3);
		gap: 6px;
	}
}
</style>
