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
      className="fixed inset-0 z-[200] flex items-center justify-center bg-black/55 p-4"
      onClick={event => { if (event.target === event.currentTarget) dismiss(); }}
    >
      <div className="relative w-full max-w-sm rounded-2xl bg-white p-7 text-center shadow-2xl">
        <button
          type="button"
          onClick={dismiss}
          aria-label="Cerrar"
          className="absolute right-3 top-3 inline-flex h-8 w-8 items-center justify-center rounded-full text-[#101614]/60 transition hover:bg-black/5 hover:text-[#101614]"
        >
          <X size={18} />
        </button>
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
  );
}
