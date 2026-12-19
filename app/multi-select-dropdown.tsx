"use client";

type Option = { value: string; label: string };

export function MultiSelectDropdown({ label, options, selected, onChange, emptyLabel }: { label: string; options: Option[]; selected: string[]; onChange: (values: string[]) => void; emptyLabel: string }) {
  const selectedLabels = options.filter((option) => selected.includes(option.value)).map((option) => option.label);
  const summary = selectedLabels.length ? selectedLabels.join(", ") : emptyLabel;

  function toggle(value: string) {
    onChange(selected.includes(value) ? selected.filter((item) => item !== value) : [...selected, value]);
  }

  return (
    <details className="multi-select-dropdown">
      <summary><span>{summary}</span><span aria-hidden="true">⌄</span></summary>
      <div className="multi-select-menu">
        {options.map((option) => (
          <label className="multi-select-option" key={option.value}>
            <input type="checkbox" checked={selected.includes(option.value)} onChange={() => toggle(option.value)} />
            <span>{option.label}</span>
          </label>
        ))}
      </div>
    </details>
  );
}
