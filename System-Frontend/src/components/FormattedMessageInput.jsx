import { useRef } from "react";

const formats = [
  { label: "Bold", marker: "**", title: "Bold" },
  { label: "Italic", marker: "*", title: "Italic" },
  { label: "Code", marker: "`", title: "Inline code" },
];

export default function FormattedMessageInput({
  id,
  value,
  onChange,
  rows = 4,
  maxLength = 5000,
  required = false,
  disabled = false,
  placeholder,
  className = "",
}) {
  const inputRef = useRef(null);

  const applyFormat = (marker) => {
    const input = inputRef.current;
    if (!input) return;
    const start = input.selectionStart;
    const end = input.selectionEnd;
    const selected = value.slice(start, end);
    const insertion = selected ? `${marker}${selected}${marker}` : `${marker}${marker}`;
    const nextValue = `${value.slice(0, start)}${insertion}${value.slice(end)}`;
    onChange(nextValue);

    const selectionStart = selected ? start : start + marker.length;
    const selectionEnd = selected ? start + insertion.length : selectionStart;
    requestAnimationFrame(() => {
      input.focus();
      input.setSelectionRange(selectionStart, selectionEnd);
    });
  };

  return (
    <div>
      <div className="mb-2 flex gap-1" aria-label="Message formatting">
        {formats.map(({ label, marker, title }) => (
          <button
            key={label}
            type="button"
            title={title}
            aria-label={title}
            disabled={disabled}
            onClick={() => applyFormat(marker)}
            className="rounded border border-slate-300 px-2 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
          >
            {label}
          </button>
        ))}
      </div>
      <textarea
        ref={inputRef}
        id={id}
        rows={rows}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        maxLength={maxLength}
        required={required}
        disabled={disabled}
        placeholder={placeholder}
        className={`w-full rounded-lg border border-slate-300 px-4 py-3 outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-100 disabled:bg-slate-50 ${className}`}
      />
    </div>
  );
}
