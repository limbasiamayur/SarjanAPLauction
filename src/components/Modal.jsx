import { useEffect, useRef } from 'react';
import { X } from 'lucide-react';

export function Modal({ title, onClose, children, wide = false }) {
  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose?.();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Move the keyboard into the dialog, keep Tab inside it, and hand focus back on close.
  const boxRef = useRef(null);
  useEffect(() => {
    const opener = document.activeElement;
    const box = boxRef.current;
    box.focus();
    const trap = (e) => {
      if (e.key !== 'Tab') return;
      const items = [...box.querySelectorAll('button, [href], input, select, textarea, [tabindex="0"]')].filter((el) => !el.disabled);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || document.activeElement === box)) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
    };
    box.addEventListener('keydown', trap);
    return () => { box.removeEventListener('keydown', trap); opener?.focus?.(); };
  }, []);

  return (
    <div className="fixed inset-0 z-40 flex items-end justify-center bg-navy3/60 backdrop-blur-sm sm:items-center sm:p-4" onClick={onClose}>
      <div
        className={`card max-h-[92dvh] w-full animate-reveal overflow-auto rounded-b-none p-5 sm:rounded-b-[1.25rem] sm:p-7 ${wide === 'xl' ? 'sm:max-w-6xl' : wide ? 'sm:max-w-3xl' : 'sm:max-w-xl'}`}
        onClick={(e) => e.stopPropagation()}
        ref={boxRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label={typeof title === 'string' ? title : undefined}
      >
        <div className="mb-4 flex items-start justify-between gap-4">
          <h2 className="font-display text-3xl font-extrabold leading-tight text-navy2 sm:text-4xl">{title}</h2>
          {onClose && (
            <button onClick={onClose} className="grid h-11 w-11 shrink-0 place-items-center rounded-xl text-muted hover:bg-paper hover:text-navy" aria-label="Close">
              <X size={26} />
            </button>
          )}
        </div>
        {children}
      </div>
    </div>
  );
}

export function ConfirmDialog({ title, children, confirmText = 'CONFIRM', danger = false, onConfirm, onCancel }) {
  // Focus the confirm button shortly after opening, so Enter confirms — but the key press
  // that opened the dialog can never confirm it by accident.
  const confirmRef = useRef(null);
  useEffect(() => {
    const t = setTimeout(() => confirmRef.current?.focus(), 250);
    return () => clearTimeout(t);
  }, []);
  return (
    <Modal title={title} onClose={onCancel}>
      <div className="mb-7 text-xl leading-snug text-navy2 sm:text-2xl">{children}</div>
      <div className="flex flex-col-reverse gap-3 sm:flex-row">
        <button onClick={onCancel} className="font-display min-h-14 flex-1 rounded-xl border-2 border-line text-xl font-bold text-navy hover:bg-paper">
          CANCEL
        </button>
        <button
          ref={confirmRef}
          onClick={onConfirm}
          className={`font-display min-h-14 flex-1 rounded-xl text-xl font-bold text-white ${danger ? 'bg-lose hover:bg-red-700' : 'bg-gradient-to-b from-[#C2570A] to-[#A94A06] hover:brightness-105'}`}
        >
          {confirmText}
        </button>
      </div>
    </Modal>
  );
}
