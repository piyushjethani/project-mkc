export const INDIA_STATE_CODES = {
  'jammu and kashmir': '01',
  'jammu & kashmir': '01',
  'himachal pradesh': '02',
  'punjab': '03',
  'chandigarh': '04',
  'uttarakhand': '05',
  'haryana': '06',
  'delhi': '07',
  'delhi ncr': '07',
  'new delhi': '07',
  'nct of delhi': '07',
  'rajasthan': '08',
  'uttar pradesh': '09',
  'bihar': '10',
  'sikkim': '11',
  'arunachal pradesh': '12',
  'nagaland': '13',
  'manipur': '14',
  'mizoram': '15',
  'tripura': '16',
  'meghalaya': '17',
  'assam': '18',
  'west bengal': '19',
  'jharkhand': '20',
  'odisha': '21',
  'chhattisgarh': '22',
  'madhya pradesh': '23',
  'gujarat': '24',
  'dadra and nagar haveli and daman and diu': '26',
  'maharashtra': '27',
  'andhra pradesh': '37',
  'karnataka': '29',
  'goa': '30',
  'lakshadweep': '31',
  'kerala': '32',
  'tamil nadu': '33',
  'puducherry': '34',
  'andaman and nicobar islands': '35',
  'telangana': '36',
  'ladakh': '38',
};

export function resolveStateCode(stateName, customerGstin = null) {
  const gstin = String(customerGstin || '').trim().toUpperCase();
  if (/^\d{2}[A-Z0-9]{13}$/.test(gstin)) {
    return gstin.slice(0, 2);
  }
  const normalized = String(stateName || '')
    .trim()
    .toLowerCase()
    .replace(/&/g, 'and')
    .replace(/\s+/g, ' ');
  if (!normalized) return null;
  if (INDIA_STATE_CODES[normalized]) return INDIA_STATE_CODES[normalized];
  for (const [key, code] of Object.entries(INDIA_STATE_CODES)) {
    if (normalized.includes(key) || key.includes(normalized)) {
      return code;
    }
  }
  return null;
}

export function getFinancialYear(dateInput = new Date()) {
  const date = new Date(dateInput);
  const year = date.getFullYear();
  const month = date.getMonth(); // 0 = Jan, 3 = Apr
  const fyStart = month >= 3 ? year : year - 1;
  const fyEndShort = String((fyStart + 1) % 100).padStart(2, '0');
  return `${fyStart}-${fyEndShort}`;
}

export function toPaise(rupees) {
  return Math.round((Number(rupees) || 0) * 100);
}

export function formatPaiseNumber(paise) {
  const num = Number(paise || 0) / 100;
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatPaiseINR(paise) {
  return `₹${formatPaiseNumber(paise)}`;
}

const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine',
  'Ten', 'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen',
  'Seventeen', 'Eighteen', 'Nineteen',
];
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety'];

function twoDigitsToWords(n) {
  if (n < 20) return ONES[n];
  return `${TENS[Math.floor(n / 10)]}${n % 10 ? ` ${ONES[n % 10]}` : ''}`;
}

function intToIndianWords(num) {
  if (num === 0) return 'Zero';
  const parts = [];
  const crore = Math.floor(num / 10000000);
  const lakh = Math.floor((num % 10000000) / 100000);
  const thousand = Math.floor((num % 100000) / 1000);
  const hundred = Math.floor((num % 1000) / 100);
  const remainder = num % 100;

  if (crore > 0) parts.push(`${intToIndianWords(crore)} Crore`);
  if (lakh > 0) parts.push(`${twoDigitsToWords(lakh)} Lakh`);
  if (thousand > 0) parts.push(`${twoDigitsToWords(thousand)} Thousand`);
  if (hundred > 0) parts.push(`${ONES[hundred]} Hundred`);
  if (remainder > 0) parts.push(twoDigitsToWords(remainder));
  return parts.join(' ').trim();
}

export function amountInWordsIndian(paiseInput) {
  const absPaise = Math.max(0, Math.round(Number(paiseInput) || 0));
  const rupees = Math.floor(absPaise / 100);
  const paise = absPaise % 100;

  if (rupees === 0 && paise === 0) return 'Rupees Zero Only';
  const rupeePart = `Rupees ${intToIndianWords(rupees)}`;
  if (paise === 0) return `${rupeePart} Only`;
  return `${rupeePart} and ${twoDigitsToWords(paise)} Paise Only`;
}

function splitLineTax({ lineAmountPaise, gstRate, isIntraState }) {
  const cleanAmount = Math.max(0, Math.round(lineAmountPaise));
  const rateNum = Math.max(0, Number(gstRate) || 0);
  const rateBasis = Math.round(rateNum * 100); // e.g., 5% -> 500

  const taxablePaise =
    rateBasis === 0
      ? cleanAmount
      : Math.round((cleanAmount * 10000) / (10000 + rateBasis));

  const gstPaise = cleanAmount - taxablePaise;

  let cgstPaise = 0;
  let sgstPaise = 0;
  let igstPaise = 0;

  if (gstPaise > 0) {
    if (isIntraState) {
      // Odd paisa goes consistently to CGST
      cgstPaise = Math.ceil(gstPaise / 2);
      sgstPaise = gstPaise - cgstPaise;
    } else {
      igstPaise = gstPaise;
    }
  }

  return {
    lineAmountPaise: cleanAmount,
    taxablePaise,
    gstPaise,
    cgstPaise,
    sgstPaise,
    igstPaise,
  };
}

/**
 * Pure integer-paise GST calculator for GST-inclusive boutique pricing.
 *
 * Rules:
 * - All line item amounts are GST-inclusive.
 * - Discounts are distributed proportionally across lines BEFORE tax calculation.
 * - Tax is computed per line, then aggregated per slab.
 * - Intra-state (customerStateCode === storeStateCode): CGST + SGST (extra odd paisa on CGST).
 * - Inter-state: IGST.
 * - Guarantees exact reconciliation to `netAmountPaise` (adjusting last line if needed).
 */
export function calculateInvoiceTaxes({
  items = [],
  discountPaise = 0,
  shippingPaise = 0,
  expectedNetPaise = null,
  customerState = '',
  customerGstin = null,
  storeStateCode = '08',
}) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new Error('At least one line item is required for GST calculation.');
  }

  const customerStateCode = resolveStateCode(customerState, customerGstin);
  const isIntraState = !customerStateCode || customerStateCode === String(storeStateCode || '08');

  const baseLines = items.map((item, idx) => {
    const qty = Math.max(1, parseInt(item.quantity, 10) || 1);
    const unitPricePaise =
      item.unitPricePaise !== undefined
        ? Math.round(item.unitPricePaise)
        : toPaise(item.unitPrice);

    const grossPaise =
      item.subtotalPaise !== undefined
        ? Math.round(item.subtotalPaise)
        : unitPricePaise * qty;

    const gstRate = Number(item.gstRate ?? 5);

    return {
      srNo: idx + 1,
      productId: item.productId || null,
      variantId: item.variantId || null,
      productName: item.productName || 'Garment',
      colorName: item.colorName || '',
      sizeName: item.sizeName || '',
      sku: item.productSku || item.sku || '',
      hsnCode: String(item.hsnCode || '6204'),
      quantity: qty,
      gstRate,
      unitPricePaise,
      grossPaise,
    };
  });

  const subtotalPaise = baseLines.reduce((sum, l) => sum + l.grossPaise, 0);
  const cleanDiscountPaise = Math.max(0, Math.min(subtotalPaise, Math.round(discountPaise)));
  const cleanShippingPaise = Math.max(0, Math.round(shippingPaise));

  // Distribute discount proportionally BEFORE tax calculation
  let remainingDiscount = cleanDiscountPaise;
  const lineAfterDiscount = baseLines.map((line, idx) => {
    let lineDiscount = 0;
    if (cleanDiscountPaise > 0 && subtotalPaise > 0) {
      if (idx === baseLines.length - 1) {
        lineDiscount = Math.min(line.grossPaise, Math.max(0, remainingDiscount));
      } else {
        lineDiscount = Math.min(
          line.grossPaise,
          Math.round((line.grossPaise * cleanDiscountPaise) / subtotalPaise)
        );
      }
      remainingDiscount -= lineDiscount;
    }
    return {
      ...line,
      discountPaise: lineDiscount,
      netLinePaise: line.grossPaise - lineDiscount,
    };
  });

  // If proportional rounding left +/- paisa in discount, reconcile on last line cleanly
  if (remainingDiscount !== 0 && lineAfterDiscount.length > 0) {
    const last = lineAfterDiscount[lineAfterDiscount.length - 1];
    const adj = Math.min(last.grossPaise, Math.max(0, last.discountPaise + remainingDiscount));
    last.discountPaise = adj;
    last.netLinePaise = last.grossPaise - adj;
  }

  // Reconcile against expectedNetPaise if provided (adjust last line paise cleanly)
  const targetItemsSum =
    expectedNetPaise !== null && expectedNetPaise !== undefined
      ? Math.max(0, Math.round(expectedNetPaise) - cleanShippingPaise)
      : lineAfterDiscount.reduce((s, l) => s + l.netLinePaise, 0);

  const currentItemsSum = lineAfterDiscount.reduce((s, l) => s + l.netLinePaise, 0);
  if (currentItemsSum !== targetItemsSum && lineAfterDiscount.length > 0) {
    const diff = targetItemsSum - currentItemsSum;
    const last = lineAfterDiscount[lineAfterDiscount.length - 1];
    last.netLinePaise = Math.max(0, last.netLinePaise + diff);
  }

  // Per-line tax breakdown
  const computedLines = lineAfterDiscount.map((line) => {
    const split = splitLineTax({
      lineAmountPaise: line.netLinePaise,
      gstRate: line.gstRate,
      isIntraState,
    });
    const gstDisplay =
      line.gstRate === 0
        ? '0%'
        : isIntraState
        ? `${line.gstRate / 2}+${line.gstRate / 2}`
        : `IGST ${line.gstRate}%`;

    return {
      ...line,
      ...split,
      gstDisplay,
    };
  });

  // Aggregate per slab
  const slabMap = new Map();
  let totalQty = 0;
  let totalTaxablePaise = 0;
  let gstTotalPaise = 0;
  let totalCgstPaise = 0;
  let totalSgstPaise = 0;
  let totalIgstPaise = 0;
  let itemsNetPaise = 0;

  for (const line of computedLines) {
    totalQty += line.quantity;
    totalTaxablePaise += line.taxablePaise;
    gstTotalPaise += line.gstPaise;
    totalCgstPaise += line.cgstPaise;
    totalSgstPaise += line.sgstPaise;
    totalIgstPaise += line.igstPaise;
    itemsNetPaise += line.lineAmountPaise;

    const rateKey = Number(line.gstRate);
    if (!slabMap.has(rateKey)) {
      slabMap.set(rateKey, {
        gstRate: rateKey,
        halfRate: rateKey / 2,
        taxablePaise: 0,
        cgstPaise: 0,
        sgstPaise: 0,
        igstPaise: 0,
        gstPaise: 0,
        grossPaise: 0,
      });
    }
    const slab = slabMap.get(rateKey);
    slab.taxablePaise += line.taxablePaise;
    slab.cgstPaise += line.cgstPaise;
    slab.sgstPaise += line.sgstPaise;
    slab.igstPaise += line.igstPaise;
    slab.gstPaise += line.gstPaise;
    slab.grossPaise += line.lineAmountPaise;
  }

  const slabs = Array.from(slabMap.values()).sort((a, b) => a.gstRate - b.gstRate);
  const netAmountPaise = itemsNetPaise + cleanShippingPaise;

  return {
    isIntraState,
    supplyType: isIntraState ? 'INTRA_STATE' : 'INTER_STATE',
    storeStateCode: String(storeStateCode || '08'),
    customerStateCode: customerStateCode || String(storeStateCode || '08'),
    totalQty,
    subtotalPaise,
    discountPaise: cleanDiscountPaise,
    shippingPaise: cleanShippingPaise,
    itemsNetPaise,
    totalTaxablePaise,
    gstTotalPaise,
    totalCgstPaise,
    totalSgstPaise,
    totalIgstPaise,
    netAmountPaise,
    amountInWords: amountInWordsIndian(netAmountPaise),
    slabs,
    lines: computedLines,
  };
}
