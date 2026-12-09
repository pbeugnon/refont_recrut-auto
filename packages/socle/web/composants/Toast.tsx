import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";

// Action feedback (Système · « Retour d’action »): 8 s on screen, with an optional « Annuler ».

interface Toast {
  id: number;
  text: string;
  action?: { label: string; onClick: () => void };
}

const ToastContext = createContext<(t: Omit<Toast, "id">) => void>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout>>();
  const counter = useRef(0);

  const show = useCallback((t: Omit<Toast, "id">) => {
    clearTimeout(timer.current);
    counter.current += 1;
    setToast({ ...t, id: counter.current });
    timer.current = setTimeout(() => setToast(null), 8000);
  }, []);

  useEffect(() => () => clearTimeout(timer.current), []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div className="toast-region" role="status" aria-live="polite">
        {toast && (
          <div className="toast" key={toast.id}>
            <span>{toast.text}</span>
            {toast.action && (
              <button
                className="toast__action"
                onClick={() => {
                  toast.action?.onClick();
                  setToast(null);
                }}
              >
                {toast.action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
