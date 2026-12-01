import { Component, computed, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import {
  CartItem,
  CatalogueProduct,
  Grade,
  GRADES,
  RatioExportItem,
  RatioGroup,
} from './catalogue.models';
import { CatalogueService } from './catalogue.service';

interface SavedRatios {
  savedAt: string;
  sourceFile: string;
  items: RatioExportItem[];
}

@Component({
  imports: [FormsModule],
  selector: 'app-root',
  styleUrl: './app.scss',
  templateUrl: './app.html',
})
export class App {
  private readonly storageKey = 'assortment-ratio-builder.saved-ratios';

  readonly grades = GRADES;
  readonly catalogue = signal<CatalogueProduct[]>([]);
  readonly attributeKeys = signal<string[]>([]);
  readonly groupingAttributes = signal<string[]>([]);
  readonly cart = signal<CartItem[]>([]);
  readonly gradeSelections = signal<Record<string, Grade>>({});
  readonly ratioValues = signal<Record<string, number>>({});
  readonly searchText = signal('');
  readonly categoryFilter = signal('All categories');
  readonly busy = signal(false);
  readonly fileName = signal('');
  readonly errorMessage = signal('');
  readonly successMessage = signal('');
  readonly saveError = signal('');
  readonly lastSavedAt = signal<string | null>(null);
  readonly savedPayload = signal<RatioExportItem[] | null>(null);

  readonly categoryOptions = computed(() => {
    const categories = new Set(
      this.catalogue()
        .map((product) => product.attributes['Category'])
        .filter((category): category is string => Boolean(category)),
    );
    return ['All categories', ...[...categories].sort((a, b) => a.localeCompare(b))];
  });

  readonly visibleProducts = computed(() => {
    const query = this.searchText().trim().toLowerCase();
    const category = this.categoryFilter();

    return this.catalogue().filter((product) => {
      const matchesCategory =
        category === 'All categories' || product.attributes['Category'] === category;
      const searchable = [
        product.name,
        product.styleCode,
        product.colour,
        product.brand,
        ...Object.values(product.attributes),
      ]
        .join(' ')
        .toLowerCase();

      return matchesCategory && (!query || searchable.includes(query));
    });
  });

  readonly cartProducts = computed(() => {
    const products = new Map(this.catalogue().map((product) => [product.id, product]));
    return this.cart()
      .map((item) => ({ item, product: products.get(item.productId) }))
      .filter(
        (entry): entry is { item: CartItem; product: CatalogueProduct } =>
          entry.product !== undefined,
      );
  });

  readonly ratioGroups = computed(() => {
    const products = new Map(this.catalogue().map((product) => [product.id, product]));
    const groups = new Map<
      string,
      {
        grade: Grade;
        attributes: Array<{ key: string; value: string }>;
        productIds: string[];
        sizes: string[];
      }
    >();

    for (const item of this.cart()) {
      const product = products.get(item.productId);
      if (!product) {
        continue;
      }

      const attributes = this.groupingAttributes().map((key) => ({
        key,
        value: product.attributes[key] || 'Unspecified',
      }));
      const id = JSON.stringify([item.grade, attributes]);
      const group = groups.get(id) ?? {
        grade: item.grade,
        attributes,
        productIds: [],
        sizes: [],
      };

      group.productIds.push(product.id);
      for (const size of product.sizes) {
        if (!group.sizes.includes(size)) {
          group.sizes.push(size);
        }
      }
      groups.set(id, group);
    }

    return [...groups.entries()]
      .map(([id, group]): RatioGroup => ({
        id,
        ...group,
        label:
          group.attributes.length > 0
            ? group.attributes
                .map(({ key, value }) => `${this.attributeLabel(key)}: ${value}`)
                .join(' · ')
            : 'All selected products',
      }))
      .sort((a, b) => {
        const gradeOrder = this.grades.indexOf(a.grade) - this.grades.indexOf(b.grade);
        return gradeOrder || a.label.localeCompare(b.label);
      });
  });

  constructor(private readonly catalogueService: CatalogueService) {
    this.restoreSavedRatios();
  }

  async onFileSelected(event: Event): Promise<void> {
    const input = event.target;
    if (!(input instanceof HTMLInputElement)) {
      return;
    }

    const file = input.files?.[0];
    input.value = '';
    if (file) {
      await this.importFile(file);
    }
  }

  allowDrop(event: DragEvent): void {
    event.preventDefault();
  }

  async onFileDrop(event: DragEvent): Promise<void> {
    event.preventDefault();
    const file = event.dataTransfer?.files[0];
    if (file) {
      await this.importFile(file);
    }
  }

  async loadSampleCatalogue(): Promise<void> {
    this.errorMessage.set('');
    this.successMessage.set('');
    this.busy.set(true);

    try {
      const response = await fetch('/sample-catalogue.xlsx');
      if (!response.ok) {
        throw new Error('The included sample catalogue could not be loaded.');
      }

      const file = new File([await response.blob()], 'sample catalogue file.xlsx', {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      });
      await this.importFile(file);
    } catch (error) {
      this.errorMessage.set(this.errorText(error));
    } finally {
      this.busy.set(false);
    }
  }

  addToCart(product: CatalogueProduct): void {
    if (this.cart().some((item) => item.productId === product.id)) {
      return;
    }

    const grade = this.gradeSelections()[product.id] ?? 'A';
    this.cart.update((items) => [...items, { productId: product.id, grade }]);
    this.invalidateSavedRatios();
  }

  changeGrade(productId: string, event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement)) {
      return;
    }

    const grade = target.value;
    if (!this.isGrade(grade)) {
      return;
    }

    this.gradeSelections.update((selections) => ({
      ...selections,
      [productId]: grade,
    }));
    this.invalidateSavedRatios();
  }

  changeCartGrade(productId: string, event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLSelectElement)) {
      return;
    }

    const grade = target.value;
    if (!this.isGrade(grade)) {
      return;
    }

    this.cart.update((items) =>
      items.map((item) => (item.productId === productId ? { ...item, grade } : item)),
    );
    this.gradeSelections.update((selections) => ({ ...selections, [productId]: grade }));
    this.invalidateSavedRatios();
  }

  removeFromCart(productId: string): void {
    this.cart.update((items) => items.filter((item) => item.productId !== productId));
    this.invalidateSavedRatios();
  }

  clearCart(): void {
    this.cart.set([]);
    this.invalidateSavedRatios();
  }

  isInCart(productId: string): boolean {
    return this.cart().some((item) => item.productId === productId);
  }

  selectedGrade(productId: string): Grade {
    return this.gradeSelections()[productId] ?? 'A';
  }

  isGroupingAttributeSelected(key: string): boolean {
    return this.groupingAttributes().includes(key);
  }

  toggleGroupingAttribute(key: string, event: Event): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) {
      return;
    }

    this.groupingAttributes.update((keys) =>
      target.checked ? [...keys, key] : keys.filter((selected) => selected !== key),
    );
    this.invalidateSavedRatios();
  }

  attributeLabel(key: string): string {
    return key.replaceAll('_', ' ');
  }

  ratioValue(groupId: string, size: string): number {
    return this.ratioValues()[this.ratioKey(groupId, size)] ?? 1;
  }

  onRatioInput(event: Event, groupId: string, size: string): void {
    const target = event.target;
    if (!(target instanceof HTMLInputElement)) {
      return;
    }

    const value = target.value === '' ? 0 : Number(target.value);
    if (!Number.isFinite(value) || value < 0) {
      return;
    }

    this.ratioValues.update((values) => ({
      ...values,
      [this.ratioKey(groupId, size)]: value,
    }));
    this.saveError.set('');
    this.invalidateSavedRatios();
  }

  saveRatios(): void {
    const groups = this.ratioGroups();
    if (groups.length === 0) {
      this.saveError.set('Add products to the cart before saving a ratio.');
      return;
    }

    for (const group of groups) {
      const values = group.sizes.map((size) => this.ratioValue(group.id, size));
      if (values.some((value) => !Number.isInteger(value) || value < 0)) {
        this.saveError.set('Ratio values must be whole numbers greater than or equal to zero.');
        return;
      }
      if (values.every((value) => value === 0)) {
        this.saveError.set(`Enter a non-zero ratio for ${group.label} · Grade ${group.grade}.`);
        return;
      }
    }

    const products = new Map(this.catalogue().map((product) => [product.id, product]));
    const payload = groups.flatMap((group) =>
      group.productIds.flatMap((productId) => {
        const product = products.get(productId);
        if (!product) {
          return [];
        }

        return [
          {
            title: product.name,
            style_code: product.styleCode,
            colour: product.colour,
            attribute_data: group.attributes,
            size: product.sizes.map((size) => ({
              size,
              value: this.ratioValue(group.id, size),
            })),
            grade: group.grade,
          },
        ];
      }),
    );
    const savedAt = new Date().toISOString();
    const saved: SavedRatios = {
      savedAt,
      sourceFile: this.fileName(),
      items: payload,
    };

    try {
      localStorage.setItem(this.storageKey, JSON.stringify(saved));
      this.savedPayload.set(payload);
      this.lastSavedAt.set(savedAt);
      this.successMessage.set('Your grade-wise ratios are saved in this browser.');
      this.saveError.set('');
    } catch (error) {
      console.error('Unable to save ratios to browser storage.', error);
      this.saveError.set(
        'The ratios could not be saved in browser storage. Check available storage and try again.',
      );
    }
  }

  downloadRatios(): void {
    const payload = this.savedPayload();
    if (!payload) {
      this.saveError.set('Save your ratios before downloading the JSON file.');
      return;
    }

    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = 'grade-wise-ratios.json';
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  formatSavedAt(value: string): string {
    return new Intl.DateTimeFormat(undefined, {
      dateStyle: 'medium',
      timeStyle: 'short',
    }).format(new Date(value));
  }

  private async importFile(file: File): Promise<void> {
    this.errorMessage.set('');
    this.successMessage.set('');
    this.busy.set(true);

    try {
      const data = await this.catalogueService.parseFile(file);
      this.catalogue.set(data.products);
      this.attributeKeys.set(data.attributeKeys);
      this.groupingAttributes.set(
        data.attributeKeys.includes('Brick') ? ['Brick'] : data.attributeKeys.slice(0, 1),
      );
      this.cart.set([]);
      this.ratioValues.set({});
      this.fileName.set(file.name);
      this.saveError.set('');
      this.successMessage.set(
        `${data.products.length} products loaded from ${file.name}. Assign grades as you add products.`,
      );
    } catch (error) {
      this.errorMessage.set(this.errorText(error));
    } finally {
      this.busy.set(false);
    }
  }

  private restoreSavedRatios(): void {
    try {
      const stored = localStorage.getItem(this.storageKey);
      if (!stored) {
        return;
      }

      const saved = JSON.parse(stored) as SavedRatios;
      if (!Array.isArray(saved.items) || typeof saved.savedAt !== 'string') {
        throw new Error('The saved ratio data is not in the expected format.');
      }

      this.savedPayload.set(saved.items);
      this.lastSavedAt.set(saved.savedAt);
    } catch (error) {
      console.error('Unable to restore saved ratios from browser storage.', error);
      this.errorMessage.set(
        'Previously saved ratios could not be read from browser storage. You can still import a catalogue and continue.',
      );
    }
  }

  private invalidateSavedRatios(): void {
    this.savedPayload.set(null);
    this.successMessage.set('');
    this.saveError.set('');
  }

  private ratioKey(groupId: string, size: string): string {
    return JSON.stringify([groupId, size]);
  }

  private isGrade(value: string): value is Grade {
    return this.grades.some((grade) => grade === value);
  }

  private errorText(error: unknown): string {
    return error instanceof Error ? error.message : 'The catalogue could not be read.';
  }
}
