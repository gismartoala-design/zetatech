import { Suspense, lazy, useEffect, useRef, useState, type CSSProperties, type ComponentType, type ReactNode } from "react";
import { useLocation } from "wouter";
import { Navbar } from "@/components/Navbar";
import { Logo } from '@/components/Logo';
import { WebsiteTheme } from '@/components/WebsiteTheme';
import { useCompany } from "@/hooks/useCompany";
import { useWebsite } from "@/hooks/useWebsite";
import { useCart } from "@/context/CartContext";
import { initGoogleAnalytics, trackGaEvent } from "@/lib/analytics";
import { getPublicAppConfig } from "@/lib/runtime-config";
import '@/styles/storefront-experience.css';
import '@/styles/storefront-refinement.css';

const Toaster = lazy(() =>
  import("@/components/ui/toaster").then((module) => ({ default: module.Toaster })),
);
const FloatingWhatsApp = lazy(() =>
  import("@/components/FloatingWhatsApp").then((module) => ({ default: module.FloatingWhatsApp })),
);
const FloatingFaq = lazy(() =>
  import("@/components/FloatingFaq").then((module) => ({ default: module.FloatingFaq })),
);
const CartSheet = lazy(() =>
  import("@/components/CartSheet").then((module) => ({ default: module.CartSheet })),
);
const WelcomePopup = lazy(() =>
  import("@/components/WelcomePopup").then((module) => ({ default: module.WelcomePopup })),
);

function isMeaningfulInteraction(event: Event) {
  if (event.type === "scroll") {
    return typeof window !== "undefined" && window.scrollY > 24;
  }

  return true;
}

function RouteFallback() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-background">
      <div className="w-10 h-10 border-4 border-accent border-t-transparent rounded-full animate-spin" />
    </div>
  );
}

interface AppFrameProps {
  Routes: ComponentType;
  fallback?: ReactNode;
}

export function AppFrame({ Routes, fallback = <RouteFallback /> }: AppFrameProps) {
  const [location] = useLocation();
  const hasTrackedInitialPageView = useRef(false);
  const hasInitializedPixel = useRef(false);
  const hasInitializedGa = useRef(false);
  const [shouldLoadToaster, setShouldLoadToaster] = useState(false);
  const [shouldFetchCompany, setShouldFetchCompany] = useState(false);
  const [shouldLoadFloatingWhatsApp, setShouldLoadFloatingWhatsApp] = useState(false);
  const { isCartOpen } = useCart();
  // Antes esta burbuja solo vivia en Home: quien llegaba por un enlace directo
  // a un producto o a /shop nunca la veia. useWebsite() ya esta en cache (Home
  // y el Navbar la piden con la misma clave), asi que pedirla aqui de nuevo no
  // cuesta una peticion extra.
  const { data: siteDocument } = useWebsite();
  const faqBlock = siteDocument?.blocks.find(block => block.type === 'faq');
  const gaMeasurementId = getPublicAppConfig().gaMeasurementId;
  const hideNavbar = location === "/checkout" || location === "/payment-gateway" || location === "/datafast-payment" || location === "/payment-result";
  const { data: company } = useCompany(shouldFetchCompany && !hideNavbar);
  const showClosedStoreBanner = !hideNavbar && company?.settings?.acceptOrders === false;
  const appFrameStyle = {
    "--closed-store-banner-height": showClosedStoreBanner ? "38px" : "0px",
  } as CSSProperties;

  useEffect(() => {
    if (!hasInitializedGa.current) {
      hasInitializedGa.current = initGoogleAnalytics(gaMeasurementId);
    }
    if (!hasInitializedGa.current) return;

    trackGaEvent("page_view", {
      page_location: window.location.href,
      page_path: `${window.location.pathname}${window.location.search}`,
      page_title: document.title,
    });
  }, [location, gaMeasurementId]);

  useEffect(() => {
    if (hasInitializedPixel.current || typeof window === "undefined") return;
    let interactionCleanup = () => {};
    let fallbackTimeout = 0;
    let interactionTimeout = 0;
    let idleCallbackId = 0;

    const bootPixel = async () => {
      if (hasInitializedPixel.current) return;
      hasInitializedPixel.current = true;
      interactionCleanup();
      if (fallbackTimeout) window.clearTimeout(fallbackTimeout);
      if (interactionTimeout) window.clearTimeout(interactionTimeout);
      if (idleCallbackId && "cancelIdleCallback" in window) {
        window.cancelIdleCallback(idleCallbackId);
      }
      const { initFacebookPixel } = await import("@/lib/facebook-pixel");
      initFacebookPixel();
    };

    const bootPixelWhenIdle = () => {
      if (hasInitializedPixel.current) return;

      if ("requestIdleCallback" in window) {
        idleCallbackId = window.requestIdleCallback(bootPixel, { timeout: 3000 });
        return;
      }

      bootPixel();
    };

    const setupDeferredBoot = () => {
      const interactionEvents: Array<keyof WindowEventMap> = [
        "pointerdown",
        "keydown",
        "touchstart",
        "scroll",
      ];

      const onInteraction = (event: Event) => {
        if (!isMeaningfulInteraction(event)) return;
        if (interactionTimeout || hasInitializedPixel.current) return;
        interactionTimeout = window.setTimeout(bootPixelWhenIdle, 1200);
      };

      interactionEvents.forEach((eventName) => {
        window.addEventListener(eventName, onInteraction, {
          passive: true,
          once: true,
        });
      });

      interactionCleanup = () => {
        interactionEvents.forEach((eventName) => {
          window.removeEventListener(eventName, onInteraction);
        });
      };

      // Fallback para sesiones sin interacción: después de cargar y con tiempo ocioso.
      fallbackTimeout = window.setTimeout(bootPixelWhenIdle, 4500);
    };

    if (document.readyState === "complete") {
      setupDeferredBoot();
      return () => {
        interactionCleanup();
        if (fallbackTimeout) window.clearTimeout(fallbackTimeout);
        if (interactionTimeout) window.clearTimeout(interactionTimeout);
        if (idleCallbackId && "cancelIdleCallback" in window) {
          window.cancelIdleCallback(idleCallbackId);
        }
      };
    }

    const onLoad = () => setupDeferredBoot();

    window.addEventListener("load", onLoad, { once: true });
    return () => {
      window.removeEventListener("load", onLoad);
      interactionCleanup();
      if (fallbackTimeout) window.clearTimeout(fallbackTimeout);
      if (interactionTimeout) window.clearTimeout(interactionTimeout);
      if (idleCallbackId && "cancelIdleCallback" in window) {
        window.cancelIdleCallback(idleCallbackId);
      }
    };
  }, []);

  useEffect(() => {
    if (shouldLoadToaster || typeof window === "undefined") return;

    let fallbackTimeout = 0;
    const interactionEvents: Array<keyof WindowEventMap> = ["pointerdown", "keydown", "touchstart"];

    const loadToaster = () => {
      setShouldLoadToaster(true);
      interactionEvents.forEach((eventName) => {
        window.removeEventListener(eventName, loadToaster);
      });
      if (fallbackTimeout) window.clearTimeout(fallbackTimeout);
    };

    interactionEvents.forEach((eventName) => {
      window.addEventListener(eventName, loadToaster, { passive: true, once: true });
    });

    fallbackTimeout = window.setTimeout(loadToaster, 10000);

    return () => {
      interactionEvents.forEach((eventName) => {
        window.removeEventListener(eventName, loadToaster);
      });
      if (fallbackTimeout) window.clearTimeout(fallbackTimeout);
    };
  }, [shouldLoadToaster]);

  useEffect(() => {
    if (shouldFetchCompany || hideNavbar || typeof window === "undefined") return;

    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let idleCallbackId = 0;

    const enableCompany = () => {
      setShouldFetchCompany(true);
    };

    const scheduleCompanyFetch = () => {
      if ("requestIdleCallback" in window) {
        idleCallbackId = window.requestIdleCallback(enableCompany, { timeout: 3500 });
        return;
      }

      timeoutId = globalThis.setTimeout(enableCompany, 1800);
    };

    if (document.readyState === "complete") {
      scheduleCompanyFetch();
    } else {
      window.addEventListener("load", scheduleCompanyFetch, { once: true });
    }

    return () => {
      window.removeEventListener("load", scheduleCompanyFetch);
      if (timeoutId) window.clearTimeout(timeoutId);
      if (idleCallbackId && "cancelIdleCallback" in window) {
        window.cancelIdleCallback(idleCallbackId);
      }
    };
  }, [hideNavbar, shouldFetchCompany]);

  const [shouldLoadFloatingFaq, setShouldLoadFloatingFaq] = useState(false);

  // Antes estas dos burbujas esperaban a la primera interacción (clic, tecla,
  // toque o scroll) para cargarse. En el celular un simple deslizar ya cuenta
  // como "touchstart", así que aparecían enseguida; en la laptop, con mouse o
  // trackpad, un scroll pequeño disparaba el listener de "scroll" (iba con
  // {once:true}) sin pasar el umbral de scrollY>24, y como esa bandera lo
  // deja consumido de una sola vez, la burbuja podía quedarse sin aparecer
  // nunca si la persona no llegaba a hacer clic ni a teclear. El soporte por
  // WhatsApp y las preguntas frecuentes son accesos que deben verse siempre,
  // en cualquier dispositivo, así que ahora se cargan solas poco después de
  // que la página termina de cargar (mismo patrón que ya usa el fetch de la
  // empresa más arriba), sin depender de qué haga la persona.
  useEffect(() => {
    if ((shouldLoadFloatingWhatsApp && shouldLoadFloatingFaq) || hideNavbar || typeof window === "undefined") return;

    let timeoutId: ReturnType<typeof setTimeout> | undefined;
    let idleCallbackId = 0;

    const enableFloatingWidgets = () => {
      setShouldLoadFloatingWhatsApp(true);
      setShouldLoadFloatingFaq(true);
    };

    const scheduleFloatingWidgets = () => {
      if ("requestIdleCallback" in window) {
        idleCallbackId = window.requestIdleCallback(enableFloatingWidgets, { timeout: 2500 });
        return;
      }

      timeoutId = globalThis.setTimeout(enableFloatingWidgets, 1200);
    };

    if (document.readyState === "complete") {
      scheduleFloatingWidgets();
    } else {
      window.addEventListener("load", scheduleFloatingWidgets, { once: true });
    }

    return () => {
      window.removeEventListener("load", scheduleFloatingWidgets);
      if (timeoutId) window.clearTimeout(timeoutId);
      if (idleCallbackId && "cancelIdleCallback" in window) {
        window.cancelIdleCallback(idleCallbackId);
      }
    };
  }, [hideNavbar, shouldLoadFloatingWhatsApp, shouldLoadFloatingFaq]);

  useEffect(() => {
    if (!hasTrackedInitialPageView.current) {
      hasTrackedInitialPageView.current = true;
      return;
    }

    if (typeof window.fbq !== "function") return;

    window.fbq("track", "PageView");
  }, [location]);

  return (
    <div
      className="relative min-h-screen text-foreground selection:bg-[#5A3F73] selection:text-white"
      style={appFrameStyle}
    >
      <div className="relative z-10">
        <WebsiteTheme />
        {showClosedStoreBanner ? (
          <div className="fixed left-0 top-0 z-[70] flex h-[38px] w-full items-center justify-center bg-red-700 px-4 text-center text-sm font-black uppercase tracking-[0.18em] text-white shadow-md ring-1 ring-red-900/20">
            Tienda cerrada temporalmente
          </div>
        ) : null}
        {!hideNavbar && location !== '/' && <Navbar />}
        {hideNavbar && <header className="flex justify-center bg-[#09150f] px-6 py-4"><a href="/" aria-label="ZettaTech: volver al inicio"><Logo size="sm"/></a></header>}
        <div id="storefront-content" tabIndex={-1}><Suspense fallback={fallback}>
          <Routes />
        </Suspense></div>
      </div>
      {shouldLoadFloatingWhatsApp ? (
        <Suspense fallback={null}>
          <FloatingWhatsApp />
        </Suspense>
      ) : null}
      {shouldLoadFloatingFaq && !hideNavbar ? (
        <Suspense fallback={null}>
          <FloatingFaq items={faqBlock?.items} />
        </Suspense>
      ) : null}
      {shouldLoadFloatingFaq && !hideNavbar ? (
        <Suspense fallback={null}>
          <WelcomePopup />
        </Suspense>
      ) : null}
      {!hideNavbar && isCartOpen ? (
        <Suspense fallback={null}>
          <CartSheet />
        </Suspense>
      ) : null}
      {shouldLoadToaster ? (
        <Suspense fallback={null}>
          <Toaster />
        </Suspense>
      ) : null}
    </div>
  );
}
