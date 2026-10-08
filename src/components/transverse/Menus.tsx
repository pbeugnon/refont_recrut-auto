import { useEffect, useId, useRef, useState, type KeyboardEvent, type ReactNode, type RefObject } from "react";

// Drop-down menus of the transverse screens: actions (« Ajouter à une campagne ▾ »),
// single choice (Monitoring filters) and multiple choice (Base de profils filters).
// Escape closes and gives the focus back to the button; a click outside closes.

function useOutside(open: boolean, close: () => void, ref: RefObject<HTMLElement>) {
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) close();
    };
    document.addEventListener("mousedown", onDown);
    return () => document.removeEventListener("mousedown", onDown);
  }, [open, close, ref]);
}

export interface MenuItem {
  key: string;
  label: ReactNode;
  hint?: string;
  disabled?: boolean;
  /** For single-choice menus. */
  checked?: boolean;
  onSelect: () => void;
}

interface MenuButtonProps {
  label: ReactNode;
  items: MenuItem[];
  className?: string;
  /** Accessible name of the menu. */
  menuLabel: string;
  /** Single choice: items are `menuitemradio`. */
  radio?: boolean;
  align?: "start" | "end";
}

export function MenuButton({ label, items, className = "row-btn", menuLabel, radio, align = "start" }: MenuButtonProps) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);
  const id = useId();
  const close = () => setOpen(false);
  useOutside(open, close, wrap);

  useEffect(() => {
    if (!open) return;
    const els = menu.current?.querySelectorAll<HTMLButtonElement>("button:not([disabled])");
    const checked = menu.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]:not([disabled])');
    (checked ?? els?.[0])?.focus();
  }, [open]);

  const onKeyDown = (e: KeyboardEvent) => {
    const els = [...(menu.current?.querySelectorAll<HTMLButtonElement>("button:not([disabled])") ?? [])];
    const i = els.indexOf(document.activeElement as HTMLButtonElement);
    if (e.key === "ArrowDown") {
      e.preventDefault();
      els[(i + 1) % els.length]?.focus();
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      els[(i - 1 + els.length) % els.length]?.focus();
    } else if (e.key === "Home") {
      e.preventDefault();
      els[0]?.focus();
    } else if (e.key === "End") {
      e.preventDefault();
      els[els.length - 1]?.focus();
    } else if (e.key === "Escape") {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      button.current?.focus();
    } else if (e.key === "Tab") {
      setOpen(false);
    }
  };

  return (
    <div className="tv-pop" ref={wrap}>
      <button
        ref={button}
        type="button"
        className={className}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((v) => !v)}
        onKeyDown={(e) => {
          if (e.key === "ArrowDown" && !open) {
            e.preventDefault();
            setOpen(true);
          }
        }}
      >
        {label}
      </button>
      {open && (
        <div id={id} ref={menu} role="menu" aria-label={menuLabel} className={`tv-pop__panel tv-pop__panel--${align}`} onKeyDown={onKeyDown}>
          {items.map((it) => (
            <button
              key={it.key}
              type="button"
              role={radio ? "menuitemradio" : "menuitem"}
              aria-checked={radio ? Boolean(it.checked) : undefined}
              disabled={it.disabled}
              className="tv-pop__item"
              onClick={() => {
                setOpen(false);
                button.current?.focus();
                it.onSelect();
              }}
            >
              <span className="tv-pop__label">
                {radio && <span aria-hidden="true" className="tv-pop__check">{it.checked ? "✓" : ""}</span>}
                {it.label}
              </span>
              {it.hint && <span className="t-note muted">{it.hint}</span>}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

interface FilterMenuProps {
  label: string;
  options: { value: string; label: string; count?: number }[];
  selected: string[];
  onChange: (next: string[]) => void;
  align?: "start" | "end";
}

/** A filter with several choices (checkboxes). The button says how many are checked. */
export function FilterMenu({ label, options, selected, onChange, align = "start" }: FilterMenuProps) {
  const [open, setOpen] = useState(false);
  const wrap = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();
  const close = () => setOpen(false);
  useOutside(open, close, wrap);

  useEffect(() => {
    if (open) panel.current?.querySelector<HTMLInputElement>("input")?.focus();
  }, [open]);

  const toggle = (value: string) => onChange(selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value]);

  return (
    <div className="tv-pop" ref={wrap}>
      <button
        ref={button}
        type="button"
        className={`tv-filter${selected.length ? " is-on" : ""}`}
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen((v) => !v)}
      >
        {label}
        {selected.length > 0 && <span className="tv-filter__n">· {selected.length}</span>}
        <span aria-hidden="true">▾</span>
      </button>
      {open && (
        <div
          id={id}
          ref={panel}
          className={`tv-pop__panel tv-pop__panel--${align}`}
          onKeyDown={(e) => {
            if (e.key === "Escape") {
              e.preventDefault();
              e.stopPropagation();
              setOpen(false);
              button.current?.focus();
            }
          }}
        >
          <fieldset className="tv-pop__set">
            <legend className="sr-only">{label}</legend>
            {options.length === 0 && <span className="t-note muted">Aucune valeur dans la base.</span>}
            {options.map((o) => (
              <label key={o.value} className="tv-pop__check-row">
                <input type="checkbox" checked={selected.includes(o.value)} onChange={() => toggle(o.value)} />
                <span>{o.label}</span>
                {o.count !== undefined && <span className="t-note muted">{o.count}</span>}
              </label>
            ))}
          </fieldset>
          {selected.length > 0 && (
            <button type="button" className="link-btn link-btn--muted tv-pop__clear" onClick={() => onChange([])}>
              Effacer
            </button>
          )}
        </div>
      )}
    </div>
  );
}
