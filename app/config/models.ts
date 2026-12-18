export const MODEL_OPTIONS: { label: string; value: string }[] = [
  { label: 'Claude Haiku 5.5', value: 'eu.anthropic.claude-haiku-5-5' },
]

export const DEFAULT_MODEL = MODEL_OPTIONS[0].value

export function isKnownModel(model: string): boolean {
  return MODEL_OPTIONS.some(option => option.value === model)
}
