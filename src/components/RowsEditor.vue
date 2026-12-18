<script setup lang="ts">
import { computed } from 'vue'
import ResourceFields, {
	type ResourceAction,
	type ResourceType,
} from './ResourceFields.vue'
import { useAdminCatalogStore } from '../stores/adminCatalogStore'
import type { FormProblem, FormRow, RowsVariant } from './formDialog'
import UiFormSection from './ui/UiFormSection.vue'
import UiIconButton from './ui/UiIconButton.vue'
import type { OptionGroup } from './ui/UiOptionList.vue'
import UiPicker from './ui/UiPicker.vue'

type Props = {
	variant: RowsVariant
	label: string
	hint?: string
	/** what the rows are for, shown while there are none */
	empty?: string
	/** the text of the "+" link */
	addLabel?: string
	/** what is wrong: the cell it names turns red, or the title when it names none */
	problem?: FormProblem
}

const { variant, addLabel = 'Строка', problem } = defineProps<Props>()

const isWrong = (i: number, cell: FormProblem['cell']) =>
	problem?.row === i && problem.cell === cell

const rows = defineModel<FormRow[]>({ required: true })

const store = useAdminCatalogStore()

const whoGroups: OptionGroup[] = [
	{
		options: [
			{ value: 'self', label: 'Владелец' },
			{ value: 'chosen', label: 'Выбранный игрок' },
		],
	},
]

/** in a transfer `who` is the side that gives the copies away */
const transferWhoGroups: OptionGroup[] = [
	{
		options: [
			{ value: 'self', label: 'Владелец → выбранному' },
			{ value: 'chosen', label: 'Выбранный → владельцу' },
		],
	},
]

const isTransfer = (row: FormRow) => row.kind === 'user-item-transfer'
const isLose = (row: FormRow) => /^[-−]/.test(row.amount.trim())
const absolute = (row: FormRow) => row.amount.trim().replace(/^[-−]/, '')

function actionOf(row: FormRow): ResourceAction | undefined {
	if (variant === 'cost') return
	if (isTransfer(row)) return 'give'
	if (row.kind === 'user-item') return isLose(row) ? 'delete' : 'copy'
	return isLose(row) ? 'lose' : 'get'
}

function typeOf(row: FormRow): ResourceType {
	if (row.kind === 'user-item-transfer') return 'user-item'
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
		'user-item': [],
	}
})

function addRow() {
	const kind = variant === 'cost' ? 'item' : 'points'
	rows.value.push({
		kind,
		targetId:
			variant === 'reward' ? '' : String(store.targets[kind][0]?.id ?? ''),
		amount: '1',
		who: 'self',
	})
}

function setType(row: FormRow, type: ResourceType) {
	if (type === typeOf(row)) return
	row.kind = type
	row.targetId = ''
	if (type === 'perk' || (type === 'effect' && variant !== 'reward')) {
		row.amount = isLose(row) ? '-1' : '1'
	}
}

function setTarget(row: FormRow, id: string) {
	row.targetId = id
	if (row.kind === 'shared-points') row.kind = 'points'
}

function setAction(row: FormRow, action: ResourceAction) {
	if (action === 'copy' || action === 'delete' || action === 'give') {
		row.kind = action === 'give' ? 'user-item-transfer' : 'user-item'
		row.targetId = ''
	}
	row.amount =
		(action === 'delete' || action === 'lose' ? '-' : '') + absolute(row)
}

function setAmount(row: FormRow, digits: string) {
	row.amount = (variant !== 'cost' && isLose(row) ? '-' : '') + digits
}
</script>

<template>
	<UiFormSection
		:title="label"
		:empty
		:is-empty="!rows.length"
		:add-label
		:hint
		:invalid="!!problem && problem.row === undefined"
		@add="addRow"
	>
		<template v-if="$slots.aside" #aside>
			<slot name="aside" />
		</template>
		<div v-if="rows.length" class="collection">
			<div
				v-for="(row, i) in rows"
				:key="i"
				class="entry"
				:class="`entry--${variant}`"
			>
				<UiPicker
					v-if="variant === 'item-entry'"
					:label="isTransfer(row) ? 'Кто' : 'Кому'"
					sub
					:groups="isTransfer(row) ? transferWhoGroups : whoGroups"
					:model-value="row.who"
					@update:model-value="row.who = $event as FormRow['who']"
				/>
				<ResourceFields
					:variant
					:type="typeOf(row)"
					:resources="options[typeOf(row)]"
					:resource="row.targetId"
					:action="actionOf(row)"
					:amount="variant === 'cost' ? row.amount : absolute(row)"
					:invalid-amount="isWrong(i, 'amount')"
					:invalid-resource="isWrong(i, 'target')"
					@kind="setType(row, $event)"
					@target="setTarget(row, $event)"
					@act="setAction(row, $event)"
					@quantity="setAmount(row, $event)"
				/>
				<UiIconButton
					class="entry__remove"
					type="button"
					icon="x"
					size="sm"
					label="Убрать"
					@click="rows.splice(i, 1)"
				/>
			</div>
		</div>
	</UiFormSection>
</template>

<style scoped>
.collection {
	container-type: inline-size;
}

.entry {
	display: grid;
	align-items: end;
	gap: 10px var(--space-2);
	grid-template-columns: 125px minmax(0, 1fr) 120px 90px 32px;
}

.entry + .entry {
	padding-top: var(--space-3);
	margin-top: var(--space-3);
	border-top: 1px solid var(--border-subtle);
}

.entry__remove {
	margin-bottom: var(--space-1);
}

.entry--cost {
	grid-template-columns: 128px minmax(0, 1fr) 90px 32px;
}

.entry--item-entry {
	grid-template-columns: repeat(3, minmax(0, 1fr)) 32px;
}

.entry--item-entry .entry__remove {
	grid-column: 4;
	grid-row: 1 / 3;
	align-self: center;
}

@container (width < 535px) {
	.entry:not(.entry--cost) {
		grid-template-columns: repeat(2, minmax(0, 1fr)) 32px;
	}

	.entry:not(.entry--cost) .entry__remove {
		grid-column: 3;
		grid-row: 1 / 3;
		align-self: center;
	}
}

@container (width < 425px) {
	.entry--cost {
		grid-template-columns: minmax(0, 1fr) 95px 32px;
	}
	.entry--cost > :first-child {
		grid-column: 1 / 3;
	}
	.entry--cost .entry__remove {
		grid-column: 3;
		grid-row: 1 / 3;
		align-self: center;
	}
}
</style>
