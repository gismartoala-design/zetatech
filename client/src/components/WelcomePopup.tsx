import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useCustomerAccount } from '@/hooks/useCustomerAccount';

const STORAGE_KEY = 'zt-welcome-popup-dismissed-v1';
const SHOW_DELAY_MS = 3500;
// No tiene sentido invitar a crear cuenta en estas rutas: ya se está en la
// cuenta, o a mitad de pagar.
const SKIP_PATH_PATTERN = /^\/(mi-cuenta|checkout|payment-gateway|payment-result|datafast-payment)/;

export function WelcomePopup() {
  const { data: account, isLoading } = useCustomerAccount();
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    if (typeof window === 'undefined' || isLoading || account) return;
    let dismissed = false;
    try { dismissed = Boolean(localStorage.getItem(STORAGE_KEY)); } catch { /* El modo privado puede bloquear el almacenamiento. */ }
    if (dismissed || SKIP_PATH_PATTERN.test(window.location.pathname)) return;
    const timeoutId = window.setTimeout(() => setVisible(true), SHOW_DELAY_MS);
    return () => window.clearTimeout(timeoutId);
  }, [isLoading, account]);

  const dismiss = () => {
    setVisible(false);
    try { localStorage.setItem(STORAGE_KEY, '1'); } catch { /* El modo privado puede bloquear el almacenamiento. */ }
  };

  if (!visible) return null;
  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="zx-welcome-title"
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/55 p-4 backdrop-blur-sm"
      onClick={event => { if (event.target === event.currentTarget) dismiss(); }}
    >
      <div className="relative w-full max-w-sm overflow-hidden rounded-[28px] bg-white text-center shadow-2xl">
        <button
          type="button"
          onClick={dismiss}
          aria-label="Cerrar"
          className="absolute right-3 top-3 z-10 inline-flex h-8 w-8 items-center justify-center rounded-full bg-white/90 text-[#101614]/70 shadow-md transition hover:bg-white hover:text-[#101614]"
        >
          <X size={18} />
        </button>

        <div className="relative flex h-36 items-center justify-center overflow-hidden bg-gradient-to-br from-[#1fae55] via-[#188b42] to-[#0d5c2b]">
          <svg className="absolute inset-0 h-full w-full opacity-30" viewBox="0 0 400 160" fill="none" aria-hidden="true">
            <circle cx="40" cy="30" r="70" stroke="white" strokeWidth="1" />
            <circle cx="360" cy="140" r="90" stroke="white" strokeWidth="1" />
            <circle cx="330" cy="20" r="3" fill="white" />
            <circle cx="60" cy="130" r="2.5" fill="white" />
            <circle cx="200" cy="18" r="2" fill="white" />
          </svg>
          <svg width="92" height="92" viewBox="0 0 92 92" fill="none" aria-hidden="true" className="relative drop-shadow-[0_6px_16px_rgba(0,0,0,0.25)]">
            <circle cx="46" cy="46" r="44" fill="white" fillOpacity="0.14" />
            <circle cx="46" cy="46" r="34" fill="white" fillOpacity="0.95" />
            <text x="46" y="52" textAnchor="middle" fontSize="22" fontWeight="800" fill="#188b42" fontFamily="inherit">%</text>
            <path d="M46 4 L49.5 13 L59 13 L51.5 19 L54.5 28 L46 22.5 L37.5 28 L40.5 19 L33 13 L42.5 13 Z" fill="#ffe27a" />
          </svg>
        </div>

        <div className="px-7 pb-7 pt-6">
          <span className="mb-2 inline-block text-xs font-bold uppercase tracking-wide text-[#188b42]">¡Bienvenido a ZettaTech!</span>
          <h2 id="zx-welcome-title" className="mb-5 text-xl font-semibold leading-snug text-[#101614]">
            Regístrate en segundos sin costo y obtén acceso inmediato a descuentos exclusivos
          </h2>
          <a
            href="/mi-cuenta?modo=registro"
            onClick={dismiss}
            className="inline-flex w-full items-center justify-center rounded-full bg-[#188b42] px-6 py-3 font-bold text-white shadow-[0_10px_24px_-8px_rgba(24,139,66,0.7)] transition hover:brightness-110"
          >
            Crear mi cuenta gratis
          </a>
        </div>
      </div>
    </div>
  );
}
