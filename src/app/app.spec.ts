import { TestBed } from '@angular/core/testing';
import { App } from './app';
import { CatalogueProduct } from './catalogue.models';

describe('App', () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [App],
    }).compileComponents();
  });

  it('should create the app', () => {
    const fixture = TestBed.createComponent(App);
    expect(fixture.componentInstance).toBeTruthy();
  });

  it('should render the size-ratio builder heading', async () => {
    const fixture = TestBed.createComponent(App);
    await fixture.whenStable();

    const compiled = fixture.nativeElement as HTMLElement;
    expect(compiled.querySelector('h1')?.textContent).toContain('Build your size ratios.');
  });

  it('keeps ratios separate by grade and selected attribute combination', () => {
    const app = TestBed.createComponent(App).componentInstance;
    const products: CatalogueProduct[] = [
      {
        id: 'shirt-blue',
        name: 'Everyday shirt',
        styleCode: '100',
        colour: 'Blue',
        brand: '',
        attributes: { Brick: 'Shirts', Neck: 'Round Neck' },
        sizes: ['S', 'M'],
      },
      {
        id: 'shirt-white',
        name: 'Everyday shirt',
        styleCode: '100',
        colour: 'White',
        brand: '',
        attributes: { Brick: 'Shirts', Neck: 'Round Neck' },
        sizes: ['M', 'L'],
      },
      {
        id: 'shirt-polo',
        name: 'Polo shirt',
        styleCode: '200',
        colour: 'Navy',
        brand: '',
        attributes: { Brick: 'Shirts', Neck: 'Polo Neck' },
        sizes: ['S', 'M'],
      },
    ];

    app.catalogue.set(products);
    app.groupingAttributes.set(['Brick', 'Neck']);
    app.cart.set([
      { productId: 'shirt-blue', grade: 'A' },
      { productId: 'shirt-white', grade: 'A' },
      { productId: 'shirt-blue', grade: 'B' },
      { productId: 'shirt-polo', grade: 'B' },
    ]);

    const groups = app.ratioGroups();
    expect(groups).toHaveLength(3);
    expect(
      groups.map(({ grade, label, productIds, sizes }) => ({ grade, label, productIds, sizes })),
    ).toEqual([
      {
        grade: 'A',
        label: 'Brick: Shirts · Neck: Round Neck',
        productIds: ['shirt-blue', 'shirt-white'],
        sizes: ['S', 'M', 'L'],
      },
      {
        grade: 'B',
        label: 'Brick: Shirts · Neck: Polo Neck',
        productIds: ['shirt-polo'],
        sizes: ['S', 'M'],
      },
      {
        grade: 'B',
        label: 'Brick: Shirts · Neck: Round Neck',
        productIds: ['shirt-blue'],
        sizes: ['S', 'M'],
      },
    ]);
  });

  it("saves only each product's own sizes in the JSON payload", () => {
    const storageKey = 'assortment-ratio-builder.saved-ratios';
    localStorage.removeItem(storageKey);

    const app = TestBed.createComponent(App).componentInstance;
    app.catalogue.set([
      {
        id: 'trouser-black',
        name: 'Everyday trouser',
        styleCode: '300',
        colour: 'Black',
        brand: '',
        attributes: { Brick: 'Trousers' },
        sizes: ['S', 'M'],
      },
      {
        id: 'trouser-navy',
        name: 'Everyday trouser',
        styleCode: '300',
        colour: 'Navy',
        brand: '',
        attributes: { Brick: 'Trousers' },
        sizes: ['M', 'L'],
      },
    ]);
    app.groupingAttributes.set(['Brick']);
    app.cart.set([
      { productId: 'trouser-black', grade: 'A' },
      { productId: 'trouser-navy', grade: 'A' },
    ]);

    try {
      app.saveRatios();
      expect(app.savedPayload()?.map((item) => item.size)).toEqual([
        [
          { size: 'S', value: 1 },
          { size: 'M', value: 1 },
        ],
        [
          { size: 'M', value: 1 },
          { size: 'L', value: 1 },
        ],
      ]);
    } finally {
      localStorage.removeItem(storageKey);
    }
  });
});
