import { useEffect, useState } from 'react';

const show = (v: number): string => String(Number(v.toFixed(3)));

/**
 * Number input that keeps what the person is typing ("1." or "-") and commits only finite numbers.
 * When the state value changes from elsewhere (undo, rejected edit), the draft follows it.
 */
export function NumberField({
  value,
  onCommit,
  label,
  testId,
  step = 0.1,
  min,
  disabled,
}: {
  value: number;
  onCommit: (v: number) => void;
  label: string;
  testId: string;
  step?: number;
  min?: number;
  disabled?: boolean;
}) {
  const [draft, setDraft] = useState(show(value));
  useEffect(() => {
    setDraft((d) => (d.trim() !== '' && Number(d) === Number(show(value)) ? d : show(value)));
  }, [value]);
  return (
    <input
      type="number"
      inputMode="decimal"
      className="wb-num"
      data-testid={testId}
      aria-label={label}
      step={step}
      min={min}
      disabled={disabled}
      value={draft}
      onChange={(e) => {
        setDraft(e.target.value);
        const n = Number(e.target.value);
        if (e.target.value.trim() !== '' && Number.isFinite(n)) onCommit(n);
      }}
      onBlur={() => setDraft(show(value))}
    />
  );
}
