import { computed, inject, provide, reactive, type InjectionKey } from 'vue'

export type EditorDraft = { target?: unknown; fields?: unknown }
const draftKey: InjectionKey<EditorDraft> = Symbol('editorDraft')

export function provideEditorDraft(draft: EditorDraft) {
	provide(draftKey, draft)
}

export function useEditorTarget<T>() {
	const draft = inject(draftKey)!
	return computed<T | undefined>({
		get: () => draft.target as T | undefined,
		set: (target) => {
			draft.target = target
			if (target === undefined) draft.fields = undefined
		},
	})
}

// Keep raw inputs, including hidden fields, separately from validated submit values.
export function useEditorFields<T extends object>(inline: boolean, initial: T) {
	const draft = inline ? inject(draftKey, null) : null
	const restoring = !!draft?.fields
	const fields = reactive((draft?.fields as T | undefined) ?? initial)
	if (draft) draft.fields = fields
	return { fields, restoring }
}
