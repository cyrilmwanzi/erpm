import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { ProductConfigureSheet } from '@/src/components/pos/ProductConfigureSheet';
import { mapScaceItemsAndBalancesToProducts } from '@/src/services/scaceBridge';
import type { Product } from '@/src/types/pos';

describe('Enterprise variant mapping and attribute-axis POS picker', () => {
  it('filters out POS-hidden variants, sanitizes image URLs, and maps structured attributes', () => {
    const products = mapScaceItemsAndBalancesToProducts(
      {
        items: [
          {
            id: 'tpl-jacket',
            sku: 'JKT',
            name: 'Merino Jacket',
            variantKind: 'TEMPLATE',
            category: { name: 'Apparel' },
            imageUrl: 'javascript:alert(1)',
          },
          {
            id: 'var-blk-m',
            parentItemId: 'tpl-jacket',
            sku: 'JKT-BLK-M',
            barcode: '123456789001',
            name: 'Merino Jacket — Black / M',
            variantKind: 'VARIANT',
            salePriceCents: 12000,
            visibleInPos: true,
            imageUrl: 'https://cdn.example.com/jkt-blk.png',
            variantAttributes: [
              {
                option: { id: 'opt-color', code: 'COLOR', name: 'Color', displayType: 'COLOR' },
                optionValue: {
                  id: 'val-blk',
                  code: 'BLK',
                  label: 'Obsidian Black',
                  swatchHex: '#111827',
                },
              },
              {
                option: { id: 'opt-size', code: 'SIZE', name: 'Size', displayType: 'SIZE' },
                optionValue: { id: 'val-m', code: 'M', label: 'M', swatchHex: null },
              },
            ],
            effectivePricing: { salePriceSource: 'DELTA_CALC' },
          },
          {
            id: 'var-blk-l',
            parentItemId: 'tpl-jacket',
            sku: 'JKT-BLK-L',
            barcode: '123456789002',
            name: 'Merino Jacket — Black / L',
            variantKind: 'VARIANT',
            salePriceCents: 14500,
            salePriceOverrideCents: 14500,
            visibleInPos: true,
            variantAttributes: [
              {
                option: { id: 'opt-color', code: 'COLOR', name: 'Color', displayType: 'COLOR' },
                optionValue: {
                  id: 'val-blk',
                  code: 'BLK',
                  label: 'Obsidian Black',
                  swatchHex: '#111827',
                },
              },
              {
                option: { id: 'opt-size', code: 'SIZE', name: 'Size', displayType: 'SIZE' },
                optionValue: { id: 'val-l', code: 'L', label: 'L', swatchHex: null },
              },
            ],
          },
          {
            id: 'var-hidden',
            parentItemId: 'tpl-jacket',
            sku: 'JKT-B2B-XL',
            name: 'Merino Jacket — B2B Only',
            variantKind: 'VARIANT',
            salePriceCents: 13000,
            visibleInPos: false,
          },
        ],
      },
      {
        balances: [
          { itemId: 'var-blk-m', availableQty: 8 },
          { itemId: 'var-blk-l', availableQty: 0 },
          { itemId: 'var-hidden', availableQty: 99 },
        ],
      },
    );

    expect(products).toHaveLength(1);
    const jacket = products[0];
    expect(jacket.variants).toHaveLength(2);
    expect(jacket.variants?.some((v) => v.sku === 'JKT-B2B-XL')).toBe(false);
    expect(jacket.imageUrl).toBe('https://cdn.example.com/jkt-blk.png');
    expect(jacket.variants?.[0].priceDeltaLabel).toBe('Adjusted price');
    expect(jacket.variants?.[1].priceDeltaLabel).toBe('Custom price');
    expect(jacket.variants?.[0].attributes).toHaveLength(2);
  });

  it('switches variants via grouped Color/Size axes and displays updated SKU, barcode, and custom price label', async () => {
    const product: Product = {
      id: 'var-blk-m',
      scaceTemplateId: 'tpl-jacket',
      sku: 'JKT',
      barcode: '123456789001',
      name: 'Merino Jacket',
      category: 'Apparel',
      unitPrice: 120,
      stockCount: 8,
      hqStock: 8,
      whStock: 0,
      isService: false,
      variants: [
        {
          id: 'var-blk-m',
          label: 'Black · M',
          sku: 'JKT-BLK-M',
          barcode: '123456789001',
          unitPrice: 120,
          stockCount: 5,
          hqStock: 5,
          whStock: 0,
          priceDeltaLabel: 'Adjusted price',
          attributes: [
            {
              optionId: 'opt-color',
              optionCode: 'COLOR',
              optionName: 'Color',
              displayType: 'COLOR',
              optionValueId: 'val-blk',
              valueCode: 'BLK',
              valueLabel: 'Black',
              swatchHex: '#111827',
            },
            {
              optionId: 'opt-size',
              optionCode: 'SIZE',
              optionName: 'Size',
              displayType: 'SIZE',
              optionValueId: 'val-m',
              valueCode: 'M',
              valueLabel: 'M',
              swatchHex: null,
            },
          ],
        },
        {
          id: 'var-slv-l',
          label: 'Slate · L',
          sku: 'JKT-SLV-L',
          barcode: '123456789009',
          unitPrice: 145,
          stockCount: 3,
          hqStock: 3,
          whStock: 0,
          priceDeltaLabel: 'Custom price',
          attributes: [
            {
              optionId: 'opt-color',
              optionCode: 'COLOR',
              optionName: 'Color',
              displayType: 'COLOR',
              optionValueId: 'val-slv',
              valueCode: 'SLV',
              valueLabel: 'Slate',
              swatchHex: '#64748B',
            },
            {
              optionId: 'opt-size',
              optionCode: 'SIZE',
              optionName: 'Size',
              displayType: 'SIZE',
              optionValueId: 'val-l',
              valueCode: 'L',
              valueLabel: 'L',
              swatchHex: null,
            },
          ],
        },
      ],
    };

    const onConfirm = vi.fn().mockResolvedValue(undefined);
    render(
      <ProductConfigureSheet
        open={true}
        onOpenChange={() => {}}
        product={product}
        onConfirm={onConfirm}
      />,
    );

    expect(screen.getByRole('radiogroup', { name: 'Color' })).toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Size' })).toBeInTheDocument();
    expect(screen.queryByRole('img')).not.toBeInTheDocument();
    expect(screen.getByText(/JKT-BLK-M/)).toBeInTheDocument();
    expect(screen.getByText(/Adjusted price/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: /Slate/i }));

    expect(await screen.findByText(/JKT-SLV-L/)).toBeInTheDocument();
    expect(screen.getByText(/123456789009/)).toBeInTheDocument();
    expect(screen.getByText(/Custom price/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Add to Sale/i }));

    await waitFor(() => {
      expect(onConfirm).toHaveBeenCalledWith('var-blk-m', {
        variantId: 'var-slv-l',
        addonIds: [],
        addonSelections: undefined,
        quantity: 1,
      });
    });
  });
});
