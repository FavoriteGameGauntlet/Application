<script setup lang="ts">
import { actionRow } from '../utils/actionDraft'
import { isTransfer } from '../utils/actionKind'
import { fixedAmount } from '../utils/formRows'
import { computed, nextTick, useTemplateRef } from 'vue'
import ResourceChangeRow, {
	allowedType,
	type ResourceAction,
	type ResourceType,
} from './ResourceChangeRow.vue'
import { useAdminCatalogStore } from '../stores/adminCatalogStore'
import type { FormProblem, FormRow, RowsVariant } from './formDialog'
import UiIconButton from './ui/UiIconButton.vue'
import UiFormSection from './ui/UiFormSection.vue'
import type { OptionGroup } from './ui/UiOptionList.vue'
import UiCheckbox from './ui/UiCheckbox.vue'
import { useConditionsStore } from '../stores/conditionsStore'
import UiPicker from './ui/UiPicker.vue'

type Props = {
	variant: RowsVariant
	defaultAction?: 'add' | 'remove'
	label: string
	hint?: string
	/** what the rows are for, shown while there are none */
	empty?: string
	/** the text of the "+" link */
	addLabel?: string
	/** what is wrong: the cell it names turns red, or the title when it names none */
	problem?: FormProblem
	/** A compound option can have several invalid actions. */
	problems?: FormProblem[]
	single?: boolean
}

const {
	variant,
	defaultAction = 'add',
	addLabel = 'Строка',
	problem,
	problems,
} = defineProps<Props>()

const isWrong = (i: number, cell: FormProblem['cell']) =>
	problems?.some((p) => p.row === i && p.cell === cell) ??
	(problem?.row === i && problem.cell === cell)

const rows = defineModel<FormRow[]>({ required: true })

const store = useAdminCatalogStore()

const basic = [
	{ value: 'self', label: 'Владелец' },
	{ value: 'chosen', label: 'Выбрать вручную' },
]
const conditions = useConditionsStore()
const conditionOptions = computed(() =>
	conditions.list.map((c) => ({ value: String(c.id), label: c.name })),
)
function whoGroups(row: FormRow): OptionGroup[] {
	const main = { options: isTransfer(row) ? basic.slice(1) : basic }
	return conditionOptions.value.length
		? [main, { title: 'Условия', options: conditionOptions.value }]
		: [main]
}
const selected = (row: FormRow) =>
	row.recipients
		? String(row.recipients.conditionId)
		: isTransfer(row)
			? 'chosen'
			: row.target
function setWho(row: FormRow, value?: string) {
	row.target = value === 'self' ? 'self' : 'chosen'
	if (!value || value === 'self' || value === 'chosen') {
		delete row.recipients
		return
	}
	row.recipients = {
		conditionId: Number(value),
		includeSelf: !isTransfer(row) && (row.recipients?.includeSelf ?? true),
	}
}
function typeOf(row: FormRow): ResourceType {
	if (
		row.kind === 'points' &&
		store.targets.points.some(
			(p) => p.isShared && String(p.id) === row.targetId,
		)
	)
		return 'shared-points'
	return row.kind
}

const options = computed(() => {
	const { points, item, perk, effect } = store.targets
	const option =
		(kind: 'points' | 'item' | 'perk' | 'effect') =>
		({ id, name }: { id: number; name: string }) => ({
			value: String(id),
			label: name,
			resource: { kind, id },
		})
	return {
		points: points.filter((p) => !p.isShared).map(option('points')),
		'shared-points': points.filter((p) => p.isShared).map(option('points')),
		item: item.map(option('item')),
		perk: perk.map(option('perk')),
		effect: effect.map(option('effect')),
	}
})

const partyGroup = [{ options: [{ value: 'self', label: 'Вся партия' }] }]

const fixedPick = (row: FormRow) =>
	!!row.kind &&
	row.kind !== 'points' &&
	row.kind !== 'shared-points' &&
	(row.action === 'copy' || isTransfer(row))

function optionsFor(row: FormRow): OptionGroup['options'] {
	const type = typeOf(row)
	if (!type) return []
	if (fixedPick(row)) return [{ value: 'pick', label: 'На выбор игрока' }]
	if (
		variant === 'action' &&
		type !== 'points' &&
		type !== 'shared-points' &&
		row.action === 'remove'
	)
		return [
			{ value: 'pick', label: 'Любой на выбор', pinned: true },
			...options.value[type],
		]
	return options.value[type]
}

const collection = useTemplateRef<HTMLDivElement>('collection')
async function addRow() {
	const kind = variant === 'cost' ? 'item' : 'points'
	rows.value.push(
		variant === 'action'
			? actionRow(defaultAction)
			: {
					action: defaultAction,
					kind,
					targetId:
						variant === 'reward' ? '' : (options.value[kind][0]?.value ?? ''),
					amount: '1',
					target: 'self',
				},
	)
	if (variant === 'action') {
		await nextTick()
		collection.value
			?.querySelector<HTMLElement>('.entry:last-child .resource-field')
			?.focus()
	}
}

function reconcile(row: FormRow) {
	const type = typeOf(row)
	if (!allowedType(type, row.action)) row.kind = ''
	if (type === 'shared-points') setWho(row, 'self')
	else if (isTransfer(row)) setWho(row, selected(row))
	const options = optionsFor(row)
	if (!options.some((o) => o.value === row.targetId))
		row.targetId =
			options.length === 1 && (variant !== 'action' || fixedPick(row))
				? options[0].value
				: ''
	if (fixedAmount(row, variant)) row.amount = '1'
}

function setType(row: FormRow, type: ResourceType) {
	if (type === typeOf(row)) return
	row.kind = type
	row.targetId = ''
	reconcile(row)
}

function setTarget(row: FormRow, id: string) {
	row.targetId = id
	if (fixedAmount(row, variant)) row.amount = '1'
}

function setAction(row: FormRow, action: ResourceAction) {
	row.action = action
	reconcile(row)
}
</script>

<template>
	<UiFormSection
		:title="label"
		:empty
		:is-empty="!rows.length"
		:add-label="single ? undefined : addLabel"
		:hint
		:invalid="!!problem && problem.row === undefined"
		@add="addRow"
	>
		<template v-if="$slots.aside" #aside>
			<slot name="aside" />
		</template>
		<div v-if="rows.length" class="collection" ref="collection">
			<div v-for="(row, i) in rows" :key="i" class="entry">
				<div v-if="variant === 'action' && rows.length > 1" class="entry__head">
					Действие {{ i + 1 }}
					<UiIconButton
						type="button"
						size="sm"
						icon="x"
						:label="'Убрать действие ' + (i + 1)"
						@click="rows.splice(i, 1)"
					/>
				</div>
				<ResourceChangeRow
					v-model:rows="rows"
					:index="i"
					:variant
					:type="typeOf(row)"
					:resources="optionsFor(row)"
					:resource="row.targetId"
					:keep="single || variant === 'action'"
					:fixed-resource="fixedPick(row)"
					:fixed="fixedAmount(row, variant)"
					:action="variant === 'cost' ? undefined : row.action"
					:amount="row.amount"
					:invalid-amount="isWrong(i, 'amount')"
					:invalid-resource="isWrong(i, 'target')"
					@kind="setType(row, $event)"
					@target="setTarget(row, $event)"
					@act="setAction(row, $event)"
					@quantity="row.amount = $event"
				>
					<template v-if="variant === 'action'" #who>
						<UiPicker
							class="who"
							:label="
								['take', 'remove'].includes(row.action) ? 'У кого' : 'Кому'
							"
							sub
							:panel-width="300"
							:groups="
								typeOf(row) === 'shared-points' ? partyGroup : whoGroups(row)
							"
							:disabled="typeOf(row) === 'shared-points'"
							:model-value="selected(row)"
							:invalid="isWrong(i, 'who')"
							:title="
								conditionOptions.find((o) => o.value === selected(row))?.label
							"
							placeholder="Выбери условие"
							@update:model-value="setWho(row, $event)"
						>
							<template #counter>
								<UiCheckbox
									v-if="row.recipients && !isTransfer(row)"
									v-model="row.recipients.includeSelf"
									class="include"
									title="Применить к себе"
								>
									<span class="full">Применить к себе</span
									><span class="short">И себя</span>
								</UiCheckbox>
							</template>
						</UiPicker>
					</template>
				</ResourceChangeRow>
			</div>
		</div>
	</UiFormSection>
</template>
<style scoped>
.collection :deep(.ui-picker-field:has(.who)) {
	container-type: inline-size;
}
.collection :deep(.ui-picker-field:has(.who) .ui-field__heading) {
	align-items: center;
	justify-content: space-between;
	flex-wrap: nowrap;
}
.include {
	font: var(--type-caption);
	gap: 6px;
	white-space: nowrap;
	margin-block: -4px;
	min-height: 21px;
}
.include :deep(.ui-checkbox__box) {
	width: 16px;
	height: 16px;
}

.short {
	display: none;
}
@container (width < 195px) {
	.short {
		display: inline;
	}
	.full {
		display: none;
	}
}
.collection {
	container-type: inline-size;
}

.entry__head {
	display: flex;
	align-items: center;
	justify-content: space-between;
	font: var(--type-label);
	text-transform: uppercase;
	letter-spacing: var(--tracking-label);
	color: var(--text-muted);
	margin-bottom: var(--space-2);
}
.entry + .entry {
	padding-top: var(--space-3);
	margin-top: var(--space-3);
	border-top: 1px solid var(--border-subtle);
}
</style>
