import { useEffect, useRef, useState } from "react";

// Form controls of the settings screens (16 · Mon compte, 20 · Profil entreprise).

/** True for a moment after each automatic save, for a discreet « Enregistré » (aria-live). */
export function useSavedFlash(savedAt: number | undefined): boolean {
  const [shown, setShown] = useState(false);
  const first = useRef(savedAt);
  useEffect(() => {
    if (!savedAt || savedAt === first.current) return;
    setShown(true);
    const t = setTimeout(() => setShown(false), 2000);
    return () => clearTimeout(t);
  }, [savedAt]);
  return shown;
}

interface SwitchProps {
  checked: boolean;
  onChange: (checked: boolean) => void;
  /** Id of the visible label of the row. */
  labelledBy: string;
  describedBy?: string;
  disabled?: boolean;
}

export function Switch({ checked, onChange, labelledBy, describedBy, disabled }: SwitchProps) {
  return (
    <span className="tv-switch">
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        disabled={disabled}
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        onChange={(e) => onChange(e.target.checked)}
      />
    </span>
  );
}

export interface SegmentOption<T extends string> {
  value: T;
  label: string;
  disabled?: boolean;
  /** Why the option is not available. */
  title?: string;
}

interface SegmentsProps<T extends string> {
  name: string;
  value: T;
  options: SegmentOption<T>[];
  onChange: (value: T) => void;
  labelledBy: string;
  describedBy?: string;
}

/** Single choice shown as a segmented control; native radios keep the arrow keys. */
export function Segments<T extends string>({ name, value, options, onChange, labelledBy, describedBy }: SegmentsProps<T>) {
  return (
    <div role="radiogroup" aria-labelledby={labelledBy} aria-describedby={describedBy} className="tv-seg">
      {options.map((o) => (
        <label key={o.value} className={`${o.value === value ? "is-on" : ""}${o.disabled ? " is-disabled" : ""}`} title={o.title}>
          <input type="radio" name={name} value={o.value} checked={o.value === value} disabled={o.disabled} onChange={() => onChange(o.value)} />
          <span>{o.label}</span>
        </label>
      ))}
    </div>
  );
}

/** Reads an image chosen by the user as a data URL (logo, photo). */
export function readImage(file: File, maxBytes = 1_500_000): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!file.type.startsWith("image/")) return reject(new Error("type"));
    if (file.size > maxBytes) return reject(new Error("size"));
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}
