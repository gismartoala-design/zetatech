export interface Variant {
  id?: string;
  name: string;
  price: number;
  isDefault: boolean;
  sortOrder: number;
}

export interface Product {
  id: string;
  name: string;
  description: string | null;
  image: string | null;
  category: string;
  sku: string | null;
  stock: number;
  isActive: boolean;
  featured: boolean;
  hasVariants: boolean;
  fakeDiscountEnabled: boolean | null;
  fakeDiscountPercent: number | null;
  createdAt: string;
  // Para productos con variantes
  variants?: Array<Variant>;
  // Precio calculado (de la variante por defecto o 0)
  price?: number;
  originalPrice?: number;
  currentPrice?: number;
  discountPercent?: number;
  offerActive?: boolean;
  discounts: Array<{
    id: number;
    percent: number;
    percent_value: number;
    priority: number;
    stackable: boolean;
  }>;
}

export interface FormData {
  name: string;
  description: string;
  category: string;
  sku: string;
  stock: number;
  price: number;
  image: string;
  isActive: boolean;
  featured: boolean;
  hasVariants: boolean;
  fakeDiscountEnabled: boolean;
  fakeDiscountPercent: number | null;
}
