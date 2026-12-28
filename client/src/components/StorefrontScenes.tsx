import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { SiteBlock } from '@shared/website';
import type { Product } from '@/data/mock';
import { buildCategoryTree, formatCategoryDisplayName, getCategoryPath, isProductInCategory, getProductPath, getStockLabel } from '@shared/catalog';
import { defaultSite } from '@shared/website';
import { toPublicImageUrl } from '@/lib/media';
import { getCategoryArtwork, getStorefrontProductImage, getHeroImage, getEditorialImage } from '@/lib/storefront-artwork';
import {PriceDisplay} from '@shared/PriceDisplay';

export function EnergyOrbit({ className = '' }: { className?: string }) {
  return <svg className={`zx-orbit ${className}`} viewBox="0 0 800 800" fill="none" aria-hidden="true">
    <ellipse cx="400" cy="400" rx="310" ry="230" transform="rotate(-35 400 400)" stroke="currentColor" strokeWidth="1" opacity=".22" />
    <ellipse cx="400" cy="400" rx="290" ry="320" transform="rotate(35 400 400)" stroke="currentColor" strokeWidth="1" opacity=".12" />
    <path d="M151 578C35 413 197 136 434 151C671 166 748 357 632 565C553 707 317 720 211 621" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    <circle cx="151" cy="578" r="6" fill="currentColor" />
  </svg>;
}

function SceneImage({ src, alt, priority = false, fallbackSrc }: { src: string; alt: string; priority?: boolean; fallbackSrc?: string }) {
  const [failed, setFailed] = useState<string[]>([]);
  useEffect(() => setFailed([]), [src, fallbackSrc]);
  const current = src && !failed.includes(src) ? src : fallbackSrc && !failed.includes(fallbackSrc) ? fallbackSrc : '';
  if (!current) return <div className="zx-image-fallback"><span aria-hidden="true">↗</span><span>{alt || 'Tecnología que conecta'}</span></div>;
  return <img src={current} alt={alt} loading={priority ? 'eager' : 'lazy'} decoding="async" fetchPriority={priority ? 'high' : 'auto'} onError={() => setFailed(previous => [...previous, current])} />;
}

/** Progressive enhancement: content stays visible without JS or scroll effects. */
export function useSceneMotion(structureKey: string) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const preference = window.matchMedia('(prefers-reduced-motion: reduce)');
    let cleanup = () => {};
    const setup = () => {
      cleanup();
      if (preference.matches) return;
      const scenes = Array.from(root.querySelectorAll<HTMLElement>('[data-zx-reveal]'));
      if ('IntersectionObserver' in window) {
        const observer = new IntersectionObserver(entries => entries.forEach(entry => {
          if (entry.isIntersecting) {
            (entry.target as HTMLElement).dataset.zxVisible = 'true';
            observer.unobserve(entry.target);
          }
        }), { threshold: .08 });
        scenes.forEach(scene => {
          if (scene.getBoundingClientRect().top > window.innerHeight) {
            scene.dataset.zxVisible = 'false';
            observer.observe(scene);
          }
        });
        cleanup = () => {
          observer.disconnect();
          scenes.forEach(scene => delete scene.dataset.zxVisible);
        };
      }
    };
    setup();
    preference.addEventListener('change', setup);
    return () => { cleanup(); preference.removeEventListener('change', setup); };
  }, [structureKey]);
  return ref;
}

export function ProductJourney({ block, product }: { block: SiteBlock; product?: Product }) {
  const ref = useRef<HTMLElement>(null);
  useEffect(() => {
    const root = ref.current;
    if (!root) return;
    const motion = window.matchMedia('(min-width: 901px) and (prefers-reduced-motion: no-preference)');
    let frame = 0;
    let previousProgress = -1;
    const update = () => {
      frame = 0;
      const rect = root.getBoundingClientRect();
      const progress = motion.matches ? Math.max(0, Math.min(1, -rect.top / Math.max(1, rect.height - window.innerHeight))) : 0;
      if (progress !== previousProgress) {
        root.style.setProperty('--zx-progress', String(progress));
        previousProgress = progress;
      }
    };
    const schedule = () => { if (!frame) frame = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    motion.addEventListener('change', schedule);
    return () => {
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
      motion.removeEventListener('change', schedule);
      cancelAnimationFrame(frame);
    };
  }, [product?.id]);
  const src = product ? getStorefrontProductImage(product) : getHeroImage(block.image);
  const alt = product?.name || (src.includes('asus-vivobook-cutout') ? 'Laptop ASUS Vivobook sobre fondo transparente' : block.alt || 'Tecnología ZettaTech');
  const href = product ? getProductPath(product) : block.href || '/shop';
  return <section ref={ref} id={block.id} className="zx-journey zx-journey-product" aria-label="Descubre ZettaTech">
    <div className="zx-journey-grid" aria-hidden="true" />
    <div className="zx-stage-rail"><div className="zx-stage">
      <EnergyOrbit />
      <div className="zx-product-halo" aria-hidden="true" />
      <div className="zx-product-visual"><picture>{!product && block.mobileImage && <source media="(max-width: 640px)" srcSet={getHeroImage(block.mobileImage)} />}<SceneImage src={src} alt={alt} priority /></picture></div>
      <span className="zx-stage-caption">{product?.category || 'Diseñado para tu día a día'}<span aria-hidden="true"> ↗</span></span>
      <span className="zx-stage-coordinate" aria-hidden="true">ZT / CONECTA</span>
    </div></div>
    <div className="zx-scene zx-scene-intro">
      <div className="zx-scene-copy">
        <span className="zx-eyebrow"><i aria-hidden="true" /> {block.eyebrow || 'Tecnología que va contigo'}</span>
        <h1>{block.title}</h1>
        {block.text && <p>{block.text}</p>}
        <a className="zt-button zx-primary" href={block.href || '/shop'}>{block.button || 'Explorar la tienda'}<span aria-hidden="true">↗</span></a>
        <a className="zx-scroll-cue" href={`#${block.id}-detalle`}><span aria-hidden="true">↓</span> Sigue la conexión</a>
      </div>
      <span className="zx-scene-number" aria-hidden="true">01 — DESCUBRE</span>
    </div>
    <div id={`${block.id}-detalle`} className="zx-scene zx-scene-detail">
      <div className="zx-scene-copy" data-zx-reveal>
        <span className="zx-eyebrow">02 / Un poco más cerca</span>
        <h2>{product ? product.name : 'La tecnología se vive. No solo se mira.'}</h2>
        <p>{product ? 'Conoce sus detalles, consulta su disponibilidad y encuentra tu próxima conexión.' : 'Explora audio, wearables y accesorios. Encuentra lo que acompaña tu ritmo, tu espacio y tu forma de disfrutar.'}</p>
        {product && <div className="zx-product-facts"><div><PriceDisplay price={product.price} originalPrice={product.originalPrice}/></div><div><span>Disponibilidad</span><strong className="zx-stock">{getStockLabel(product.stock)}</strong></div></div>}
        <a className="zx-text-link" href={href}>{product ? 'Ver el producto' : 'Encuentra tu próxima conexión'} <span aria-hidden="true">↗</span></a>
      </div>
      <span className="zx-scene-number" aria-hidden="true">02 — CONECTA</span>
    </div>
    <div className="zx-journey-exit" aria-hidden="true"><span /></div>
  </section>;
}

export function CategoryScene({ block, products }: { block: SiteBlock; products: Product[] }) {
  const defaults = defaultSite.blocks.find(item => item.type === 'benefits')!;
  const isDefault = JSON.stringify(block.items) === JSON.stringify(defaults.items);
  const roots = buildCategoryTree(products.map(product => product.category));
  // Se muestran todas las categorías disponibles (ya no solo las 6 primeras):
  // al ir en carrusel horizontal, agregar más categorías con el tiempo no
  // alarga la página hacia abajo, así que no hace falta recortar la lista.
  const items = isDefault && roots.length ? roots.map(root => ({title:root.name,text:'Explorar colección',image:'',href:getCategoryPath(root.name)})) : block.items;
  const trackRef = useRef<HTMLDivElement>(null);
  const scrollByCards = (direction: 1 | -1) => {
    const track = trackRef.current;
    if (!track) return;
    track.scrollBy({ left: direction * Math.min(track.clientWidth * 0.8, 640), behavior: 'smooth' });
  };
  return <section id={block.id} className="zx-categories zx-section" style={{ background: block.background, color: block.foreground }}>
    <div className="zx-section-heading" data-zx-reveal>
      <span className="zx-eyebrow">{block.eyebrow || 'Elige tu mundo'}</span>
      <div className="zx-section-heading-row">
        <h2>{block.title}</h2>
        {items.length > 1 && <div className="zx-carousel-nav">
          <button type="button" className="zx-carousel-arrow" onClick={() => scrollByCards(-1)} aria-label="Ver categorías anteriores">‹</button>
          <button type="button" className="zx-carousel-arrow" onClick={() => scrollByCards(1)} aria-label="Ver categorías siguientes">›</button>
        </div>}
      </div>
      {block.text && <p>{block.text}</p>}
    </div>
    <div className="zx-category-grid" ref={trackRef}>{items.map((item, index) => {
      const matchingProduct = products.find(product => isProductInCategory(product.category, item.title) && product.image);
      const artwork = getCategoryArtwork(item.title);
      // Antes esto solo usaba la foto real del producto cuando coincidia con
      // una de las dos fotos de laptop ya recortadas a mano; para cualquier
      // otra categoria (Accesorios, Impresoras y Escaneres...) la condicion
      // nunca se cumplia y la tarjeta caia siempre en el arte generico de
      // respaldo -que ademas, para esas dos categorias en concreto, resulto
      // ser una foto de un set de microfonos, no un accesorio genuino. Ahora
      // se usa la foto del producto que de verdad corresponde a esa
      // categoria; el arte generico queda solo para cuando no hay ningun
      // producto con foto en ella.
      const image = toPublicImageUrl(item.image) || (matchingProduct ? getStorefrontProductImage(matchingProduct) : artwork);
      return <a className="zx-category" key={`${item.title}-${index}`} href={item.href || '/shop'} data-zx-reveal>
        <div className="zx-category-top"><span>{String(index + 1).padStart(2, '0')}</span><span className="zx-round-arrow" aria-hidden="true">↗</span></div>
        <div className="zx-category-art" aria-hidden="true"><SceneImage src={image || artwork} fallbackSrc={artwork} alt="" /></div>
        <div className="zx-category-copy"><h3>{formatCategoryDisplayName(item.title)}</h3>{item.text && <p>{item.text}</p>}</div>
      </a>;
    })}</div>
  </section>;
}

/** Productos estrella entre "Encuentra lo que va contigo" y el catálogo: ambas
 * secciones ya llevan a la tienda, así que aquí se da un empujón extra con
 * los productos que el admin marcó como "Producto destacado" antes de llegar
 * al catálogo completo. Si no hay ninguno marcado, se usa el primero
 * disponible para que la sección nunca quede vacía. */
export function FeaturedProductScene({ products }: { products: Product[] }) {
  const trackRef = useRef<HTMLDivElement>(null);
  const featured = products.filter(item => item.isBestSeller);
  const items = featured.length ? featured : products.slice(0, 1);
  if (!items.length) return null;
  const scrollByCards = (direction: 1 | -1) => {
    const track = trackRef.current;
    if (!track) return;
    track.scrollBy({ left: direction * Math.min(track.clientWidth * 0.8, 640), behavior: 'smooth' });
  };
  return <section className="zx-section zx-featured-product">
    <div className="zx-section-heading" data-zx-reveal>
      <div className="zx-section-heading-row">
        <div><span className="zx-eyebrow">Producto estrella</span><h2>Lo que más se lleva la gente</h2></div>
        {items.length > 1 && <div className="zx-carousel-nav">
          <button type="button" className="zx-carousel-arrow" onClick={() => scrollByCards(-1)} aria-label="Ver producto anterior">‹</button>
          <button type="button" className="zx-carousel-arrow" onClick={() => scrollByCards(1)} aria-label="Ver producto siguiente">›</button>
        </div>}
      </div>
    </div>
    <div className="zt-spotlight-track" ref={trackRef}>
      {items.map(product => {
        const image = getStorefrontProductImage(product);
        return <article className="zt-spotlight-slide" key={product.id} data-zx-reveal>
          <div className="zt-spotlight-copy">
            <span className="zt-spotlight-badge">Más vendido</span>
            <h3>{product.name}</h3>
            <PriceDisplay price={product.price} originalPrice={product.originalPrice} />
            <span className="zt-spotlight-stock">{getStockLabel(product.stock)}</span>
            <span className="zx-spotlight-ship">Envío gratis en Guayaquil · Entrega en 24 horas</span>
            <div className="zt-spotlight-actions">
              <a className="zt-button zx-primary" href={getProductPath(product)}>Comprar ahora<span aria-hidden="true">↗</span></a>
              <a className="zt-spotlight-link" href={getProductPath(product)}>Ver detalles <span aria-hidden="true">↗</span></a>
            </div>
          </div>
          <div className="zt-spotlight-media"><SceneImage src={image} alt={product.name} /></div>
        </article>;
      })}
    </div>
  </section>;
}

export function EditorialScene({ block, index }: { block: SiteBlock; index: number }) {
  return <section id={block.id} className={`zx-editorial zx-section ${index % 2 ? 'zx-editorial-reverse' : ''}`} style={{ background: block.background, color: block.foreground, '--zx-editorial-zoom': block.zoom } as CSSProperties}>
    <div className="zx-editorial-art" data-zx-reveal><EnergyOrbit /><picture>{block.mobileImage && <source media="(max-width: 640px)" srcSet={getEditorialImage(block.mobileImage)} />}<SceneImage src={getEditorialImage(block.image)} alt={block.alt || block.title} /></picture><span className="zx-art-tag" aria-hidden="true">ZT / {String(index + 1).padStart(2, '0')}</span></div>
    <div className="zx-editorial-copy" data-zx-reveal><span className="zx-eyebrow">{block.eyebrow || 'Conecta con lo que te mueve'}</span><h2>{block.title}</h2>{block.text && <p>{block.text}</p>}{block.button && <a className="zx-text-link" href={block.href || '/shop'}>{block.button} <span aria-hidden="true">↗</span></a>}</div>
  </section>;
}
