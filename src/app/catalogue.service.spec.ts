import * as ExcelJS from 'exceljs';
import { CatalogueService } from './catalogue.service';

describe('CatalogueService', () => {
  const service = new CatalogueService();

  async function createWorkbookFile(headers: string[], rows: string[][]): Promise<File> {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet('Catalogue');
    sheet.addRow(headers);
    rows.forEach((row) => sheet.addRow(row));
    const buffer = await workbook.xlsx.writeBuffer();
    return new File([new Uint8Array(buffer)], 'catalogue.xlsx');
  }

  it('groups size rows by style and colour and exposes usable attribute fields', async () => {
    const file = await createWorkbookFile(
      [
        'Style_Code',
        'Style_Name',
        'Vendor_Colour_Name',
        'Size_Name',
        'Equivalent_US_Size',
        'Category',
        'Brick',
        'Neck',
      ],
      [
        ['100', 'Everyday shirt', 'Blue', 'Small', 'S', 'Top_Wear', 'Shirts', 'Round Neck'],
        ['100', 'Everyday shirt', 'Blue', 'Medium', 'M', 'Top_Wear', 'Shirts', 'Round Neck'],
        ['100', 'Everyday shirt', 'White', 'Small', 'S', 'Top_Wear', 'Shirts', 'Polo Neck'],
        ['200', 'Classic trouser', 'Black', 'Small', 'S', 'Bottom_Wear', 'Trousers', 'Polo Neck'],
      ],
    );

    const result = await service.parseFile(file);

    expect(result.products).toHaveLength(3);
    expect(result.products[0].sizes).toEqual(['S', 'M']);
    expect(result.products[1].colour).toBe('White');
    expect(result.attributeKeys).toEqual(expect.arrayContaining(['Category', 'Brick', 'Neck']));
  });

  it('reports a clear error when the worksheet has no size column', async () => {
    const file = await createWorkbookFile(
      ['Style_Code', 'Style_Name'],
      [['100', 'Everyday shirt']],
    );

    await expect(service.parseFile(file)).rejects.toThrow(
      'Could not find a size column in the first worksheet.',
    );
  });
});
