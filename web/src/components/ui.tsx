import { crestsHidden } from '../lib/assets';
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode, type ButtonHTMLAttributes, type InputHTMLAttributes, type SelectHTMLAttributes, type TextareaHTMLAttributes } from 'react';

/* ---------------- toasts ---------------- */
type Toast = { id: number; text: string; kind: 'ok' | 'error' };
const ToastCtx = createContext<{ push: (text: string, kind?: 'ok' | 'error') => void }>({ push: () => {} });

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<Toast[]>([]);
  const push = useCallback((text: string, kind: 'ok' | 'error' = 'ok') => {
    const id = Date.now() + Math.random();
    setItems((prev) => [...prev, { id, text, kind }]);
    setTimeout(() => setItems((prev) => prev.filter((t) => t.id !== id)), 3200);
  }, []);
  return (
    <ToastCtx.Provider value={{ push }}>
      {children}
      <div className="toast-wrap">
        {items.map((t) => <div key={t.id} className={`toast ${t.kind === 'error' ? 'error' : ''}`}>{t.text}</div>)}
      </div>
    </ToastCtx.Provider>
  );
}
export const useToast = () => useContext(ToastCtx);

/* ---------------- primitives ---------------- */
export function Button({ variant, size, className = '', ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'ghost' | 'soft' | 'danger'; size?: 'sm' }) {
  return <button className={`btn ${variant ?? ''} ${size === 'sm' ? 'sm' : ''} ${className}`} {...rest} />;
}

export function Card({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`card ${className}`}>{children}</div>;
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <div className="field">
      <label>{label}</label>
      {children}
      {hint ? <small>{hint}</small> : null}
    </div>
  );
}

export function Input(props: InputHTMLAttributes<HTMLInputElement>) { return <input {...props} />; }
export function Select(props: SelectHTMLAttributes<HTMLSelectElement>) { return <select {...props} />; }
export function Textarea(props: TextareaHTMLAttributes<HTMLTextAreaElement>) { return <textarea {...props} />; }

export function Badge({ children, kind = '' }: { children: ReactNode; kind?: '' | 'live' | 'ok' | 'warn' | 'primary' }) {
  return <span className={`badge ${kind}`}>{children}</span>;
}

export function Spinner() { return <div className="spinner" />; }

export function Empty({ icon = '⚽', title, sub }: { icon?: string; title: string; sub?: string }) {
  return (
    <div className="empty">
      <div className="big">{icon}</div>
      <div style={{ fontWeight: 800 }}>{title}</div>
      {sub ? <small>{sub}</small> : null}
    </div>
  );
}

export function Modal({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="modal-backdrop" onClick={onClose}>
      <div className="modal" onClick={(e) => e.stopPropagation()}>
        <div className="row between mb">
          <h2 style={{ margin: 0 }}>{title}</h2>
          <button className="icon-btn" onClick={onClose} aria-label="إغلاق">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

export function Tabs<T extends string>({ tabs, value, onChange }: { tabs: { key: T; label: string }[]; value: T; onChange: (v: T) => void }) {
  return (
    <div className="tabs">
      {tabs.map((t) => (
        <button key={t.key} className={value === t.key ? 'active' : ''} onClick={() => onChange(t.key)}>{t.label}</button>
      ))}
    </div>
  );
}

export function TeamLogo({ name, url, size }: { name?: string | null; url?: string | null; size?: 'lg' | number }) {
  const cls = typeof size === 'number' ? 'team-logo' : `team-logo ${size ?? ''}`;
  const st = typeof size === 'number' ? { width: size, height: size } : undefined;
  const [failed, setFailed] = useState(false);
  const words = (name ?? '').replace(/[^\u0600-\u06FF\s]/g, ' ').trim().split(/\s+/).filter(Boolean);
  const letters = words.length
    ? words.slice(0, 2).map((w) => (w.replace(/^ال/, '') || w)[0]).join('')
    : '⚽';
  if (url && !failed && !crestsHidden()) {
    return <img className={cls} style={st} src={url} alt={name ?? ''} onError={() => setFailed(true)} />;
  }
  return <div className={cls} style={st}>{letters}</div>;
}

export function Confirm({ open, title, body, confirmText = 'تأكيد', onConfirm, onCancel }: { open: boolean; title: string; body: string; confirmText?: string; onConfirm: () => void; onCancel: () => void }) {
  return (
    <Modal open={open} onClose={onCancel} title={title}>
      <p className="muted">{body}</p>
      <div className="row" style={{ justifyContent: 'flex-end', marginTop: 8 }}>
        <Button variant="ghost" onClick={onCancel}>إلغاء</Button>
        <Button variant="danger" onClick={onConfirm}>{confirmText}</Button>
      </div>
    </Modal>
  );
}

/** Home score on the right, away on the left, matching RTL reading order. */
export function ScoreLine({ home, away }: { home: number | null; away: number | null }) {
  if (home === null || away === null) return null;
  return (
    <span className="score-line">
      <span>{home}</span>
      <span className="dash">-</span>
      <span>{away}</span>
    </span>
  );
}
