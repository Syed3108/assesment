import { Injectable } from '@angular/core';
import type * as ExcelJS from 'exceljs';
import { CatalogueData, CatalogueProduct } from './catalogue.models';

const ATTRIBUTE_HEADERS = [
  'Department',
  'Vertical',
  'Category',
  'Brick',
  'Occasion',
  'Sleeve',
  'Neck',
  'Collar',
  'Pattern',
  'Fabric_Construction',
  'Fit',
  'Material',
  'Composition',
  'Fabric',
  'Length',
  'Hemline',
  'Rise',
  'Pleat',
  'Closure_Type',
  'Weather',
  'Style_Type',
  'Collection',
  'Vendor_Category',
  'Vendor_Brick',
];

const NON_ATTRIBUTE_HEADERS = new Set([
  'Vendor_Name',
  'Vendor_Code',
  'Brand_Name',
  'Style_Code',
  'Style_Name',
  'Style_Description',
  'Vendor_Colour_Name',
  'Vendor_Colour_Code',
  'IK_Colour_Name',
  'IK_Colour_Code',
  'Size_Unit',
  'Size_Name',
  'Size_Code',
  'Equivalent_US_Size',
  'Equivalent_UK_Size',
  'EAN_Code',
  'Currency',
  'MRP',
  'Season_Code',
  'Year',
  'Country_Of_Origin',
  'HSN_Code',
  'GST_Tax_Slab',
  'Availability',
  'Pack_Qty',
  'Vendor_Season',
  'Vendor_Article_Number',
  'Special_Feature_1',
  'Special_Feature_2',
  'Special_Feature_3',
]);

@Injectable({ providedIn: 'root' })
export class CatalogueService {
  async parseFile(file: File): Promise<CatalogueData> {
    if (!file.name.toLowerCase().endsWith('.xlsx')) {
      throw new Error('Choose an Excel workbook with the .xlsx extension.');
    }

    return this.parseWorkbook(await file.arrayBuffer());
  }

  async parseWorkbook(buffer: ArrayBuffer): Promise<CatalogueData> {
    const ExcelJS = await import('exceljs');
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(buffer);

    const sheet = workbook.worksheets[0];
    if (!sheet) {
      throw new Error('This workbook does not contain a worksheet.');
    }

    const headers = this.readHeaders(sheet);
    const styleNameColumn = this.findColumn(headers, ['Style_Name', 'Product_Name', 'Product']);
    const styleCodeColumn = this.findColumn(headers, ['Style_Code', 'Product_Code', 'SKU']);
    const colourColumn = this.findColumn(headers, ['Vendor_Colour_Name', 'Colour', 'Color']);
    const sizeColumns = [
      this.findColumn(headers, ['Equivalent_US_Size']),
      this.findColumn(headers, ['Size_Code']),
      this.findColumn(headers, ['Equivalent_UK_Size']),
      this.findColumn(headers, ['Size_Name', 'Size']),
    ].filter((column): column is number => column !== undefined);

    if (styleNameColumn === undefined && styleCodeColumn === undefined) {
      throw new Error('Could not find a product name or product code column.');
    }
    if (sizeColumns.length === 0) {
      throw new Error('Could not find a size column in the first worksheet.');
    }

    const rawRows: Array<{ row: ExcelJS.Row; cells: Record<string, string> }> = [];
    for (let rowNumber = 2; rowNumber <= sheet.rowCount; rowNumber += 1) {
      const row = sheet.getRow(rowNumber);
      const cells = Object.fromEntries(
        headers.map(({ name, column }) => [name, row.getCell(column).text.trim()]),
      );
      const name = styleNameColumn === undefined ? '' : row.getCell(styleNameColumn).text.trim();
      const code = styleCodeColumn === undefined ? '' : row.getCell(styleCodeColumn).text.trim();
      const size = sizeColumns.map((column) => row.getCell(column).text.trim()).find(Boolean);

      if ((!name && !code) || !size) {
        continue;
      }

      rawRows.push({ row, cells });
    }

    if (rawRows.length === 0) {
      throw new Error('No product rows with sizes were found in the first worksheet.');
    }

    const attributeKeys = this.findAttributeKeys(headers, rawRows);
    const productsById = new Map<string, CatalogueProduct>();

    for (const { row, cells } of rawRows) {
      const name =
        (styleNameColumn === undefined ? '' : row.getCell(styleNameColumn).text.trim()) ||
        (styleCodeColumn === undefined ? '' : row.getCell(styleCodeColumn).text.trim()) ||
        'Unnamed product';
      const styleCode =
        styleCodeColumn === undefined ? '' : row.getCell(styleCodeColumn).text.trim();
      const colour = colourColumn === undefined ? '' : row.getCell(colourColumn).text.trim();
      const productId = [styleCode || name, colour].join('::');
      const size = sizeColumns.map((column) => row.getCell(column).text.trim()).find(Boolean) ?? '';
      const product = productsById.get(productId);

      if (product) {
        if (!product.sizes.includes(size)) {
          product.sizes.push(size);
        }
        continue;
      }

      const attributes = Object.fromEntries(
        attributeKeys
          .map((key) => [key, cells[key] ?? ''] as const)
          .filter(([, value]) => value.length > 0),
      );

      productsById.set(productId, {
        id: productId,
        name,
        styleCode,
        colour,
        brand: cells['Brand_Name'] || cells['Vendor_Name'] || '',
        attributes,
        sizes: [size],
      });
    }

    return { products: [...productsById.values()], attributeKeys };
  }

  private readHeaders(sheet: ExcelJS.Worksheet): Array<{ name: string; column: number }> {
    const headerRow = sheet.getRow(1);
    const headers: Array<{ name: string; column: number }> = [];
    const seen = new Set<string>();

    for (let column = 1; column <= headerRow.cellCount; column += 1) {
      const name = headerRow.getCell(column).text.trim();
      if (name && !seen.has(name)) {
        headers.push({ name, column });
        seen.add(name);
      }
    }

    if (headers.length === 0) {
      throw new Error('The first worksheet is missing a header row.');
    }

    return headers;
  }

  private findColumn(
    headers: Array<{ name: string; column: number }>,
    candidates: string[],
  ): number | undefined {
    const match = headers.find(({ name }) => candidates.includes(name));
    return match?.column;
  }

  private findAttributeKeys(
    headers: Array<{ name: string; column: number }>,
    rows: Array<{ row: ExcelJS.Row; cells: Record<string, string> }>,
  ): string[] {
    return headers
      .filter(({ name }) => {
        if (NON_ATTRIBUTE_HEADERS.has(name)) {
          return false;
        }

        const values = new Set(rows.map(({ cells }) => cells[name]).filter(Boolean));
        return (
          values.size > 1 &&
          values.size <= 30 &&
          (ATTRIBUTE_HEADERS.includes(name) || values.size <= 20)
        );
      })
      .map(({ name }) => name);
  }
}
