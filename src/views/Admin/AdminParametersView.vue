<script setup lang="ts">
import { computed, nextTick, onMounted, ref, useTemplateRef, watch } from 'vue'
import { interfacePages as pages } from '../../interface/application'
import type { SystemParameter } from '../../api-facade/contracts'
import UiPageTitle from '../../components/ui/UiPageTitle.vue'
import UiInput from '../../components/ui/UiInput.vue'
import UiInlineEdit from '../../components/ui/UiInlineEdit.vue'
import UiIconButton from '../../components/ui/UiIconButton.vue'
import UiSwitch from '../../components/ui/UiSwitch.vue'
import UiBadge from '../../components/ui/UiBadge.vue'
import UiPicker from '../../components/ui/UiPicker.vue'
import UiScrollArea from '../../components/ui/UiScrollArea.vue'
import UiRowMenu, { type RowMenuItem } from '../../components/ui/UiRowMenu.vue'
import { useParametersStore } from '../../stores/parametersStore'
import { useToastStore } from '../../stores/toastStore'
import { checkParameterValue } from '../../utils/systemParameter'
const page = pages['admin-parameters']
const store = useParametersStore()
const query = ref(''),
	group = ref(''),
	draft = ref(''),
	editing = ref<string>(),
	busy = ref(false)
const scroll = useTemplateRef<InstanceType<typeof UiScrollArea>>('scroll')
const options = computed(() => [
	{ label: 'Все группы', value: '' },
	...Array.from(new Set(store.parameters.map((p) => p.group)), (value) => ({
		value,
		label: value,
	})),
])
const groups = computed(() => {
	const q = query.value.trim().toLocaleLowerCase()
	const result = new Map<string, SystemParameter[]>()
	for (const p of store.parameters) {
		if (group.value && p.group !== group.value) continue
		if (
			q &&
			![p.group, p.name, p.description].some((s) =>
				s.toLocaleLowerCase().includes(q),
			)
		)
			continue
		const rows = result.get(p.group)
		if (rows) rows.push(p)
		else result.set(p.group, [p])
	}
	return Array.from(result, ([name, rows]) => ({
		name,
		rows: rows.map((p) => ({ p, menu: menuOf(p) })),
	}))
})
const count = computed(() =>
	groups.value.reduce((sum, g) => sum + g.rows.length, 0),
)
watch([query, group], () => {
	editing.value = undefined
	scroll.value?.el?.scrollTo(0, 0)
})
function clear() {
	query.value = ''
	group.value = ''
}
const show = (p: SystemParameter, v: string | null) =>
	v === null
		? 'Без ограничения'
		: p.type === 'bool'
			? v === 'true'
				? 'Да'
				: 'Нет'
			: v
function edit(p: SystemParameter) {
	editing.value = p.code
	draft.value = p.value ?? ''
}
function menuOf(p: SystemParameter): RowMenuItem[] {
	const items: RowMenuItem[] = []
	if (p.type === 'int')
		items.push({ label: 'Изменить', icon: 'pencil', select: () => edit(p) })
	items.push({
		label: 'Вернуть по умолчанию',
		icon: 'rotate-ccw',
		disabledReason: p.isDefault
			? 'Уже используется значение по умолчанию'
			: undefined,
		select: () => change(p, null, true),
	})
	return items
}
async function close(code: string) {
	editing.value = undefined
	await nextTick()
	document
		.getElementById('parameter-' + code)
		?.querySelector<HTMLButtonElement>('button[aria-haspopup="menu"]')
		?.focus({ preventScroll: true })
}
const problem = computed(() => {
	const p = store.parameters.find((p) => p.code === editing.value)
	return p ? checkParameterValue(p, draft.value.trim()) : undefined
})
async function change(p: SystemParameter, value: string | null, reset = false) {
	if (busy.value) return
	busy.value = true
	let saved: boolean
	try {
		saved = reset ? await store.reset(p) : await store.save(p, value)
	} finally {
		busy.value = false
	}
	if (saved && editing.value === p.code) await close(p.code)
}
function submit(p: SystemParameter) {
	if (!problem.value)
		void change(
			p,
			draft.value.trim() ? BigInt(draft.value.trim()).toString() : null,
		)
}
onMounted(() => store.load().catch((e) => useToastStore().error(e)))
</script>
<template>
	<div class="parameters">
		<h1><UiPageTitle :location="page" /></h1>
		<section class="filters" :aria-label="page.children.filters.label">
			<UiInput
				v-model="query"
				label="Поиск"
				placeholder="Найти…"
				icon="search"
				compact
			/>
			<UiPicker v-model="group" label="Группа" :options />
			<UiIconButton
				icon="rotate-ccw"
				label="Сбросить фильтры"
				:disabled="!query && !group"
				@click="clear"
			/>
		</section>
		<section class="feed">
			<div class="feed__title">
				<h2>{{ page.children.list.label }}</h2>
				<UiBadge>Количество: {{ count }}</UiBadge>
			</div>
			<div class="table" role="table" :aria-label="page.children.list.label">
				<div class="row heading" role="row">
					<span role="columnheader">{{ page.children.entry.title }}</span
					><span role="columnheader">Значение</span>
				</div>
				<UiScrollArea
					ref="scroll"
					class="rows"
					role="rowgroup"
					tabindex="0"
					aria-label="Строки параметров"
				>
					<template v-for="g in groups" :key="g.name">
						<div class="group" role="row">
							<span role="rowheader" aria-colspan="2">{{ g.name }}</span>
						</div>
						<component
							:is="editing !== p.code ? UiRowMenu : 'div'"
							v-for="{ p, menu } in g.rows"
							:id="'parameter-' + p.code"
							:key="p.code"
							class="row"
							:class="{ editing: editing === p.code }"
							role="row"
							v-bind="
								editing !== p.code
									? {
											label: 'Действия с параметром: ' + p.name,
											disabled: busy,
											items: menu,
										}
									: {}
							"
						>
							<div role="cell">
								<div class="name">
									{{ p.name }}
									<UiBadge v-if="!p.isDefault" tone="accent">изменено</UiBadge>
								</div>
								<div class="description">{{ p.description }}</div>
							</div>
							<div class="value" role="cell">
								<UiSwitch
									v-if="p.type === 'bool'"
									:model-value="p.value === 'true'"
									:label="show(p, p.value)"
									:control-label="p.name"
									:disabled="busy"
									@update:model-value="(v) => change(p, String(v))"
								/>
								<UiInlineEdit
									v-else-if="editing === p.code"
									v-model="draft"
									:label="p.name"
									:placeholder="p.allowsNull ? 'Без ограничения' : undefined"
									numeric
									:invalid="!!problem"
									:problem
									:busy
									@save="submit(p)"
									@cancel="close(p.code)"
								/>
								<span v-else>{{ show(p, p.value) }}</span>
								<small v-if="!p.isDefault && editing !== p.code"
									>По умолчанию: {{ show(p, p.defaultValue) }}</small
								>
							</div></component
						></template
					>
					<div v-if="!count" class="empty" role="row">
						<span role="cell">{{
							store.parameters.length ? 'Ничего не нашлось.' : 'Параметров нет.'
						}}</span>
					</div>
				</UiScrollArea>
			</div>
		</section>
	</div>
</template>
<style scoped>
.parameters,
.feed,
.table {
	display: flex;
	flex-direction: column;
	min-height: 0;
	min-width: 0;
	flex: 1;
}
.parameters {
	gap: var(--space-4);
	container-type: inline-size;
}
h1,
h2 {
	margin: 0;
}
h2 {
	font: var(--type-h4);
}
.filters,
.feed {
	background: var(--surface-card);
	border: 1px solid var(--border-subtle);
	border-radius: var(--radius-lg);
}
.filters {
	display: grid;
	grid-template-columns: minmax(0, 1fr) minmax(0, 1.35fr) auto;
	align-items: end;
	gap: 12px;
	padding: 16px;
}
.feed {
	overflow: hidden;
}
.feed__title {
	display: flex;
	align-items: center;
	justify-content: space-between;
	padding: 20px;
}
.rows {
	flex: 1;
	scrollbar-gutter: stable;
}
.row {
	display: grid;
	grid-template-columns: minmax(0, 1fr) clamp(170px, 32%, 304px);
	gap: 12px;
	align-items: center;
	padding: 12px 60px 12px 16px;
	border-bottom: 1px solid var(--border-subtle);
	min-height: 62px;
}
.heading,
.group {
	font: var(--type-label);
	text-transform: uppercase;
	letter-spacing: var(--tracking-label);
	color: var(--text-muted);
	background: var(--surface-sunken);
}
.heading {
	padding-right: 70px;
	min-height: 36px;
}
.group {
	padding: 8px 16px;
}
.name {
	display: flex;
	align-items: center;
	gap: 8px;
	font: 600 15px/1.45 var(--font-body);
	flex-wrap: wrap;
}
.description,
.empty {
	font: var(--type-body-sm);
	color: var(--text-muted);
}
.description {
	margin-top: 2px;
}
.empty {
	padding: 20px;
	text-align: center;
}
.value {
	min-width: 0;
	font: var(--type-body-sm);
}
small {
	display: block;
	color: var(--text-muted);
	font: var(--type-caption);
}
.editing .value {
	margin-right: -44px;
}
@container (max-width:650px) {
	.editing .value {
		grid-column: 1/-1;
		margin-right: 0;
	}
	.row {
		grid-template-columns: minmax(0, 1fr) minmax(110px, 29%);
	}
}
</style>
