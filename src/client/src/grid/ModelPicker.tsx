import type { ModelList } from '../api/types'

interface ModelPickerProps {
  id: string
  list: ModelList
  /** The chosen model id. */
  value: string
  onChange: (model: string) => void
  disabled: boolean
}

/** Which LLM gets the request (FR24), grouped by family. */
export default function ModelPicker({
  id,
  list,
  value,
  onChange,
  disabled,
}: ModelPickerProps) {
  const families = [...new Set(list.models.map((model) => model.family))]
  return (
    <div className="request-bars">
      <label htmlFor={id}>AI model</label>
      <select
        id={id}
        value={value}
        disabled={disabled}
        onChange={(event) => onChange(event.target.value)}
      >
        {families.map((family) => (
          <optgroup key={family} label={family}>
            {list.models
              .filter((model) => model.family === family)
              .map((model) => (
                <option key={model.id} value={model.id}>
                  {model.name}
                  {model.id === list.default ? ' (default)' : ''}
                </option>
              ))}
          </optgroup>
        ))}
      </select>
    </div>
  )
}
