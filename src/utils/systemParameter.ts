import type { SystemParameter } from '../api-facade/contracts'

export const checkParameterValue = (
	parameter: SystemParameter,
	value: string,
): string | undefined => {
	if (parameter.type === 'bool')
		return value === 'true' || value === 'false'
			? undefined
			: 'Значение должно быть «да» или «нет»'

	if (!value && parameter.allowsNull) return undefined
	if (!value) return 'Введите значение'
	if (!/^-?\d+$/.test(value)) return 'Значение должно быть целым числом'

	const number = BigInt(value)

	if (parameter.minValue !== null && number < parameter.minValue)
		return `Значение должно быть не меньше ${parameter.minValue}`

	if (parameter.maxValue !== null && number > parameter.maxValue)
		return `Значение должно быть не больше ${parameter.maxValue}`

	return undefined
}
