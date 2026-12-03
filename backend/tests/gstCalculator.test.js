import { describe, it, expect } from 'vitest';
import {
  calculateInvoiceTaxes,
  amountInWordsIndian,
  formatPaiseNumber,
  getFinancialYear,
  resolveStateCode,
} from '../src/utils/gstCalculator.js';

describe('GST Tax Calculator (Integer Paise)', () => {
  it('reconciles 4 items at 1750, 3150, 4050, 2550 across 5% & 18% slabs with CGST=SGST', () => {
    const result = calculateInvoiceTaxes({
      items: [
        { productName: 'Anarkali Suit', unitPrice: 1750, quantity: 1, gstRate: 5, hsnCode: '6204' },
        { productName: 'Chanderi Kurti Set', unitPrice: 3150, quantity: 1, gstRate: 5, hsnCode: '6204' },
        { productName: 'Bridal Lehenga', unitPrice: 4050, quantity: 1, gstRate: 18, hsnCode: '6204' },
        { productName: 'Zari Saree', unitPrice: 2550, quantity: 1, gstRate: 18, hsnCode: '5007' },
      ],
      customerState: 'Rajasthan',
      storeStateCode: '08',
    });

    expect(result.isIntraState).toBe(true);
    expect(result.subtotalPaise).toBe(1150000);
    expect(result.netAmountPaise).toBe(1150000);
    expect(result.totalTaxablePaise + result.gstTotalPaise).toBe(result.netAmountPaise);
    expect(result.totalCgstPaise + result.totalSgstPaise).toBe(result.gstTotalPaise);

    const slab5 = result.slabs.find((s) => s.gstRate === 5);
    const slab18 = result.slabs.find((s) => s.gstRate === 18);
    expect(slab5).toBeDefined();
    expect(slab18).toBeDefined();
    expect(slab5.taxablePaise + slab5.gstPaise).toBe(490000);
    expect(slab18.taxablePaise + slab18.gstPaise).toBe(660000);
    expect(slab5.cgstPaise + slab5.sgstPaise).toBe(slab5.gstPaise);
    expect(slab18.cgstPaise + slab18.sgstPaise).toBe(slab18.gstPaise);
  });

  it('allocates coupon discounts proportionally BEFORE tax calculation and includes shipping', () => {
    const result = calculateInvoiceTaxes({
      items: [
        { productName: 'Suit A', unitPrice: 2000, quantity: 1, gstRate: 5 },
        { productName: 'Dress B', unitPrice: 4000, quantity: 1, gstRate: 18 },
      ],
      discountPaise: 60000, // ₹600 discount (10%)
      shippingPaise: 25000, // ₹250 shipping
      expectedNetPaise: 565000, // ₹6000 - ₹600 + ₹250 = ₹5650
      customerState: 'Rajasthan',
      storeStateCode: '08',
    });

    expect(result.lines[0].discountPaise).toBe(20000); // 1/3 of ₹600
    expect(result.lines[1].discountPaise).toBe(40000); // 2/3 of ₹600
    expect(result.totalTaxablePaise + result.gstTotalPaise + result.shippingPaise).toBe(565000);
    expect(result.netAmountPaise).toBe(565000);
  });

  it('computes IGST for inter-state orders (customer outside Rajasthan 08)', () => {
    const result = calculateInvoiceTaxes({
      items: [{ productName: 'Bridal Saree', unitPrice: 5250, quantity: 1, gstRate: 5 }],
      customerState: 'Maharashtra',
      storeStateCode: '08',
    });

    expect(result.isIntraState).toBe(false);
    expect(result.customerStateCode).toBe('27');
    expect(result.totalCgstPaise).toBe(0);
    expect(result.totalSgstPaise).toBe(0);
    expect(result.totalIgstPaise).toBe(result.gstTotalPaise);
    expect(result.totalTaxablePaise).toBe(500000);
    expect(result.totalIgstPaise).toBe(25000);
    expect(result.lines[0].gstDisplay).toBe('IGST 5%');
  });

  it('handles 0% GST items cleanly without tax charge', () => {
    const result = calculateInvoiceTaxes({
      items: [{ productName: 'Handloom Dupatta', unitPrice: 1200, quantity: 2, gstRate: 0 }],
      customerState: 'Rajasthan',
      storeStateCode: '08',
    });

    expect(result.totalTaxablePaise).toBe(240000);
    expect(result.gstTotalPaise).toBe(0);
    expect(result.netAmountPaise).toBe(240000);
    expect(result.lines[0].gstDisplay).toBe('0%');
  });

  it('assigns extra odd paisa consistently to CGST', () => {
    // At 5%, ₹10.00 (1000 paise): taxable = Math.round(1000 * 10000 / 10500) = 952 -> gst = 48 (even)
    // ₹10.01 (1001 paise): taxable = Math.round(1001 * 10000 / 10500) = 953 -> gst = 48 (even)
    // ₹10.10 (1010 paise): taxable = Math.round(1010 * 10000 / 10500) = 962 -> gst = 48
    // ₹10.30 (1030 paise): taxable = Math.round(1030 * 10000 / 10500) = 981 -> gst = 49 (ODD!)
    const result = calculateInvoiceTaxes({
      items: [{ productName: 'Accessory', unitPrice: 10.3, quantity: 1, gstRate: 5 }],
      customerState: 'Rajasthan',
      storeStateCode: '08',
    });

    expect(result.gstTotalPaise).toBe(49);
    expect(result.totalCgstPaise).toBe(25);
    expect(result.totalSgstPaise).toBe(24);
    expect(result.totalCgstPaise).toBeGreaterThan(result.totalSgstPaise);
  });

  it('formats Indian numbers and amount in words accurately', () => {
    expect(formatPaiseNumber(12500000)).toBe('1,25,000.00');
    expect(amountInWordsIndian(7560000)).toBe('Rupees Seventy Five Thousand Six Hundred Only');
    expect(amountInWordsIndian(125050)).toBe(
      'Rupees One Thousand Two Hundred Fifty and Fifty Paise Only'
    );
    expect(getFinancialYear(new Date('2026-05-15'))).toBe('2026-27');
    expect(getFinancialYear(new Date('2027-02-10'))).toBe('2026-27');
    expect(resolveStateCode('Rajasthan')).toBe('08');
    expect(resolveStateCode('Gujarat', '24ABCDE1234F1Z5')).toBe('24');
  });
});
