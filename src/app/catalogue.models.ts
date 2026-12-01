export const GRADES = ['A', 'B', 'C', 'D'] as const;

export type Grade = (typeof GRADES)[number];

export interface CatalogueProduct {
  id: string;
  name: string;
  styleCode: string;
  colour: string;
  brand: string;
  attributes: Record<string, string>;
  sizes: string[];
}

export interface CatalogueData {
  products: CatalogueProduct[];
  attributeKeys: string[];
}

export interface CartItem {
  productId: string;
  grade: Grade;
}

export interface RatioGroup {
  id: string;
  label: string;
  grade: Grade;
  attributes: Array<{ key: string; value: string }>;
  productIds: string[];
  sizes: string[];
}

export interface RatioExportItem {
  title: string;
  style_code: string;
  colour: string;
  attribute_data: Array<{ key: string; value: string }>;
  size: Array<{ size: string; value: number }>;
  grade: Grade;
}
