import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import PDFDocument from 'pdfkit';
import { formatPaiseNumber, formatPaiseINR } from '../utils/gstCalculator.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const REPO_ROOT = path.resolve(__dirname, '../../..');
const FONT_DIR = path.resolve(__dirname, '../../assets/fonts');

const FONT_REGULAR = path.join(FONT_DIR, 'DejaVuSans.ttf');
const FONT_BOLD = path.join(FONT_DIR, 'DejaVuSans-Bold.ttf');
const FONT_SERIF = path.join(FONT_DIR, 'DejaVuSerif.ttf');
const FONT_SERIF_BOLD = path.join(FONT_DIR, 'DejaVuSerif-Bold.ttf');

function resolveLocalAsset(assetPath) {
  if (!assetPath) return null;
  if (fs.existsSync(assetPath)) return assetPath;
  const fromRepo = path.resolve(REPO_ROOT, assetPath.replace(/^\/+/, ''));
  if (fs.existsSync(fromRepo)) return fromRepo;
  const fromFrontendPublic = path.resolve(
    REPO_ROOT,
    'frontend/public',
    assetPath.replace(/^\/+/, '')
  );
  if (fs.existsSync(fromFrontendPublic)) return fromFrontendPublic;
  const fallbackLogo = path.resolve(REPO_ROOT, 'frontend/public/logo/brand-emblem.jpg');
  return fs.existsSync(fallbackLogo) ? fallbackLogo : null;
}

function formatDateIN(dateInput) {
  const d = new Date(dateInput || Date.now());
  return d.toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function drawTableHeader(doc, startX, y, colWidths) {
  const headers = [
    { text: 'Sr.', align: 'center' },
    { text: 'Particulars', align: 'left' },
    { text: 'HSN', align: 'center' },
    { text: 'Size', align: 'center' },
    { text: 'SKU', align: 'left' },
    { text: 'Qty', align: 'right' },
    { text: 'GST%', align: 'center' },
    { text: 'Price', align: 'right' },
    { text: 'Amount', align: 'right' },
  ];

  const totalWidth = colWidths.reduce((a, b) => a + b, 0);
  doc.save();
  doc.rect(startX, y, totalWidth, 22).fillAndStroke('#F4EFE6', '#222222');
  doc.fillColor('#111111').font('SansBold').fontSize(8.5);

  let x = startX;
  headers.forEach((col, i) => {
    doc.text(col.text, x + 4, y + 7, {
      width: colWidths[i] - 8,
      align: col.align,
      lineBreak: false,
    });
    if (i < headers.length - 1) {
      doc
        .moveTo(x + colWidths[i], y)
        .lineTo(x + colWidths[i], y + 22)
        .strokeColor('#BDB5A8')
        .lineWidth(0.5)
        .stroke();
    }
    x += colWidths[i];
  });
  doc.restore();
  return y + 22;
}

export async function generateInvoicePdfBuffer({
  invoice,
  storeSettings,
  creditNote = null,
}) {
  return new Promise((resolve, reject) => {
    try {
      const doc = new PDFDocument({
        size: 'A4',
        margins: { top: 32, bottom: 42, left: 32, right: 32 },
        bufferPages: true,
        info: {
          Title: creditNote
            ? `Credit Note ${creditNote.creditNoteNumber}`
            : `GST Tax Invoice ${invoice.invoiceNumber}`,
          Author: storeSettings?.businessName || 'MUSKAN COLLECTION',
        },
      });

      const chunks = [];
      doc.on('data', (chunk) => chunks.push(chunk));
      doc.on('end', () => resolve(Buffer.concat(chunks)));
      doc.on('error', reject);

      // Register embedded fonts with ₹ glyph support
      doc.registerFont('Sans', FONT_REGULAR);
      doc.registerFont('SansBold', FONT_BOLD);
      doc.registerFont('Serif', FONT_SERIF);
      doc.registerFont('SerifBold', FONT_SERIF_BOLD);

      const pageLeft = 32;
      const pageWidth = doc.page.width - 64; // 531pt on A4
      const bottomLimit = doc.page.height - 62;

      const customer = invoice.customerSnapshot || {};
      const billing = invoice.billingAddressSnapshot || {};
      const shipping = invoice.shippingAddressSnapshot || {};
      const taxSummary = invoice.taxSummary || {};
      const items = invoice.itemsSnapshot || [];

      const logoFile = resolveLocalAsset(storeSettings?.logoPath);
      const signatureFile = storeSettings?.signaturePath
        ? resolveLocalAsset(storeSettings.signaturePath)
        : null;

      // =======================================================================
      // 1. HEADER ("|| SHREE ||", Logo + Brand Name, Address, GSTIN & Tel)
      // =======================================================================
      let y = 26;
      doc
        .fillColor('#9A7B1C')
        .font('SansBold')
        .fontSize(8.5)
        .text('|| SHREE ||', pageLeft, y, { width: pageWidth, align: 'center' });
      y += 14;

      if (logoFile) {
        try {
          doc.image(logoFile, pageLeft + 4, y + 2, { fit: [44, 44], align: 'center', valign: 'center' });
        } catch {
          // ignore invalid image files gracefully
        }
      }

      doc
        .fillColor('#111111')
        .font('SerifBold')
        .fontSize(19)
        .text(
          String(storeSettings?.businessName || 'MUSKAN COLLECTION').toUpperCase(),
          pageLeft,
          y + 2,
          { width: pageWidth, align: 'center', characterSpacing: 1.5 }
        );

      const titleLabel = creditNote ? 'CREDIT NOTE (GST)' : 'TAX INVOICE';
      doc
        .fillColor('#9B2C4B')
        .font('SansBold')
        .fontSize(10.5)
        .text(titleLabel, pageLeft, y + 26, {
          width: pageWidth,
          align: 'center',
          underline: true,
        });

      const fullShopAddress = [
        storeSettings?.address || 'Shop No. 13 & 26, D Plaza, Azad Chowk',
        storeSettings?.city || 'Bhilwara',
        storeSettings?.pincode ? `- ${storeSettings.pincode}` : '',
      ]
        .filter(Boolean)
        .join(', ')
        .replace(', -', ' -');

      doc
        .fillColor('#333333')
        .font('Sans')
        .fontSize(8.5)
        .text(fullShopAddress, pageLeft, y + 42, { width: pageWidth, align: 'center' });

      y += 58;

      // GSTIN / State / Tel Strip
      doc.rect(pageLeft, y, pageWidth, 20).fillAndStroke('#FAF7F2', '#222222');
      doc
        .fillColor('#111111')
        .font('SansBold')
        .fontSize(8.5)
        .text(
          `GSTIN: ${storeSettings?.gstin || '08AFIPJ8349C1ZC'}   |   State: ${
            storeSettings?.state || 'Rajasthan'
          } (Code: ${storeSettings?.stateCode || '08'})`,
          pageLeft + 8,
          y + 6,
          { width: pageWidth * 0.62, align: 'left', lineBreak: false }
        );
      doc.text(
        `Tel: ${[storeSettings?.phone1, storeSettings?.phone2].filter(Boolean).join(', ')}`,
        pageLeft + pageWidth * 0.62,
        y + 6,
        { width: pageWidth * 0.38 - 8, align: 'right', lineBreak: false }
      );

      y += 24;

      // =======================================================================
      // 2. META & CUSTOMER BOX
      // =======================================================================
      const halfW = pageWidth / 2;
      const metaHeight = 96;
      doc.rect(pageLeft, y, pageWidth, metaHeight).strokeColor('#222222').lineWidth(0.8).stroke();
      doc
        .moveTo(pageLeft + halfW, y)
        .lineTo(pageLeft + halfW, y + metaHeight)
        .strokeColor('#888888')
        .lineWidth(0.6)
        .stroke();

      // Left Box: Customer + Billing/Shipping
      let ly = y + 7;
      doc.fillColor('#9A7B1C').font('SansBold').fontSize(8).text('BILLED TO:', pageLeft + 8, ly);
      ly += 11;
      doc
        .fillColor('#111111')
        .font('SansBold')
        .fontSize(9.5)
        .text(customer.name || 'Valued Patron', pageLeft + 8, ly, { width: halfW - 16, ellipsis: true });
      ly += 12;
      doc.fillColor('#222222').font('Sans').fontSize(8.2);
      const billingText = [
        billing.address,
        `${billing.city || ''}${billing.city && billing.state ? ', ' : ''}${billing.state || ''} ${
          billing.pincode ? `- ${billing.pincode}` : ''
        }`,
      ]
        .filter(Boolean)
        .join('\n');
      doc.text(billingText, pageLeft + 8, ly, { width: halfW - 16, height: 32, ellipsis: true });
      ly += 27;

      const phoneEmail = [
        customer.phone ? `Ph: +91 ${customer.phone}` : null,
        customer.email ? customer.email : null,
      ]
        .filter(Boolean)
        .join(' · ');
      doc.text(phoneEmail || 'Ph: Not provided', pageLeft + 8, ly, {
        width: halfW - 16,
        lineBreak: false,
        ellipsis: true,
      });
      ly += 11;

      const custStateLine = `State: ${billing.state || '—'} (Code: ${
        taxSummary.customerStateCode || storeSettings?.stateCode || '08'
      })${customer.gstin ? `  |  GSTIN: ${customer.gstin}` : ''}`;
      doc.text(custStateLine, pageLeft + 8, ly, { width: halfW - 16, lineBreak: false });

      if (shipping?.address && shipping.address !== billing.address) {
        doc
          .font('SansBold')
          .fontSize(7.5)
          .text(`Ship To: ${shipping.address}, ${shipping.city || ''}`, pageLeft + 8, y + metaHeight - 12, {
            width: halfW - 16,
            lineBreak: false,
            ellipsis: true,
          });
      }

      // Right Box: Invoice Identifiers
      const rx = pageLeft + halfW + 10;
      let ry = y + 8;
      const rightRows = creditNote
        ? [
            ['Credit Note No:', creditNote.creditNoteNumber],
            ['Credit Note Date:', formatDateIN(creditNote.issuedAt)],
            ['Orig. Invoice No:', invoice.invoiceNumber],
            ['Orig. Invoice Date:', formatDateIN(invoice.invoiceDate)],
            ['Order ID:', `#${customer.orderNumber || ''}`],
            ['Reason:', creditNote.reason || 'Order Cancelled / Returned'],
          ]
        : [
            ['Invoice No:', invoice.invoiceNumber],
            ['Invoice Date:', formatDateIN(invoice.invoiceDate)],
            ['Order ID:', `#${customer.orderNumber || ''}`],
            [
              'Payment Method:',
              `${customer.paymentMethod || 'ONLINE'} (${customer.paymentStatus || 'PAID'})`,
            ],
            [
              'Supply Type:',
              taxSummary.isIntraState
                ? 'Intra-State (CGST + SGST)'
                : 'Inter-State (IGST)',
            ],
            ['Financial Year:', invoice.financialYear],
          ];

      for (const [k, v] of rightRows) {
        doc.fillColor('#555555').font('Sans').fontSize(8.2).text(k, rx, ry, { width: 88 });
        doc
          .fillColor('#111111')
          .font('SansBold')
          .fontSize(8.5)
          .text(String(v), rx + 88, ry, { width: halfW - 106, align: 'right', lineBreak: false, ellipsis: true });
        ry += 14;
      }

      y += metaHeight + 10;

      // =======================================================================
      // 3. ITEMS TABLE (Sr.No | Particulars | HSN | Size | Design/SKU | Qty | GST% | Price | Amount)
      // =======================================================================
      // Total width = 531pt: [24, 174, 42, 34, 65, 28, 44, 58, 62] = 531
      const colWidths = [24, 174, 42, 34, 65, 28, 44, 58, 62];
      y = drawTableHeader(doc, pageLeft, y, colWidths);

      for (const line of items) {
        const particulars = line.colorName
          ? `${line.productName} (${line.colorName})`
          : line.productName;

        const textHeight = doc.font('Sans').fontSize(8.5).heightOfString(particulars, {
          width: colWidths[1] - 8,
        });
        const rowHeight = Math.max(22, textHeight + 10);

        if (y + rowHeight > bottomLimit) {
          doc.addPage();
          y = 32;
          y = drawTableHeader(doc, pageLeft, y, colWidths);
        }

        doc.rect(pageLeft, y, pageWidth, rowHeight).strokeColor('#CCCCCC').lineWidth(0.5).stroke();

        const cells = [
          { text: String(line.srNo), align: 'center', font: 'Sans' },
          { text: particulars, align: 'left', font: 'SansBold' },
          { text: line.hsnCode || '6204', align: 'center', font: 'Sans' },
          { text: line.sizeName || '—', align: 'center', font: 'Sans' },
          { text: line.sku || '—', align: 'left', font: 'Sans' },
          { text: String(line.quantity), align: 'right', font: 'Sans' },
          { text: line.gstDisplay || `${line.gstRate}%`, align: 'center', font: 'Sans' },
          { text: formatPaiseNumber(line.unitPricePaise), align: 'right', font: 'Sans' },
          { text: formatPaiseNumber(line.lineAmountPaise), align: 'right', font: 'SansBold' },
        ];

        let cx = pageLeft;
        cells.forEach((cell, idx) => {
          doc
            .fillColor('#111111')
            .font(cell.font)
            .fontSize(8.3)
            .text(cell.text, cx + 4, y + 6, {
              width: colWidths[idx] - 8,
              align: cell.align,
              ellipsis: idx !== 1,
            });
          if (idx < colWidths.length - 1) {
            doc
              .moveTo(cx + colWidths[idx], y)
              .lineTo(cx + colWidths[idx], y + rowHeight)
              .strokeColor('#E0DCD5')
              .lineWidth(0.5)
              .stroke();
          }
          cx += colWidths[idx];
        });

        y += rowHeight;
      }

      // Total Qty & Total Amount Row
      if (y + 24 > bottomLimit) {
        doc.addPage();
        y = 32;
      }
      doc.rect(pageLeft, y, pageWidth, 22).fillAndStroke('#F4EFE6', '#222222');
      doc
        .fillColor('#111111')
        .font('SansBold')
        .fontSize(8.5)
        .text('Total', pageLeft + 4, y + 7, { width: colWidths[0] + colWidths[1] + colWidths[2] + colWidths[3] + colWidths[4] - 8, align: 'right' });

      const qtyX = pageLeft + colWidths.slice(0, 5).reduce((a, b) => a + b, 0);
      doc.text(String(taxSummary.totalQty || 0), qtyX + 4, y + 7, {
        width: colWidths[5] - 8,
        align: 'right',
      });
      const amtX = pageLeft + colWidths.slice(0, 8).reduce((a, b) => a + b, 0);
      doc.text(
        formatPaiseNumber(taxSummary.itemsNetPaise ?? invoice.subtotalPaise),
        amtX + 4,
        y + 7,
        { width: colWidths[8] - 8, align: 'right' }
      );

      y += 28;

      // =======================================================================
      // 4. TOTALS + AMOUNT IN WORDS + GST SLAB SUMMARY
      // =======================================================================
      const neededFooterHeight = 200;
      if (y + neededFooterHeight > bottomLimit) {
        doc.addPage();
        y = 32;
      }

      const totalsTop = y;
      const leftSummaryW = pageWidth * 0.56;
      const rightSummaryW = pageWidth - leftSummaryW;

      doc.rect(pageLeft, totalsTop, pageWidth, 88).strokeColor('#222222').lineWidth(0.7).stroke();
      doc
        .moveTo(pageLeft + leftSummaryW, totalsTop)
        .lineTo(pageLeft + leftSummaryW, totalsTop + 88)
        .strokeColor('#888888')
        .lineWidth(0.6)
        .stroke();

      // Amount in Words (Left)
      doc
        .fillColor('#555555')
        .font('SansBold')
        .fontSize(8)
        .text('Amount Chargeable (in words):', pageLeft + 8, totalsTop + 10);
      doc
        .fillColor('#111111')
        .font('SerifBold')
        .fontSize(10.5)
        .text(
          taxSummary.amountInWords || 'Rupees Zero Only',
          pageLeft + 8,
          totalsTop + 24,
          { width: leftSummaryW - 18 }
        );
      doc
        .fillColor('#444444')
        .font('Sans')
        .fontSize(8)
        .text(
          `Includes GST Amount of ${formatPaiseINR(invoice.gstTotalPaise)} (All product prices are GST inclusive).`,
          pageLeft + 8,
          totalsTop + 62,
          { width: leftSummaryW - 18 }
        );

      // Numerical Totals (Right)
      const txLabelX = pageLeft + leftSummaryW + 10;
      const txValW = rightSummaryW - 20;
      let ty = totalsTop + 8;

      const totalsLines = [
        ['Subtotal (Gross):', formatPaiseINR(invoice.subtotalPaise)],
        ...(Number(invoice.discountPaise) > 0
          ? [['Coupon Discount:', `-${formatPaiseINR(invoice.discountPaise)}`]]
          : []),
        [
          'Shipping Charges:',
          Number(invoice.shippingPaise) > 0 ? formatPaiseINR(invoice.shippingPaise) : 'Free',
        ],
        ['Includes GST Total:', formatPaiseINR(invoice.gstTotalPaise)],
      ];

      for (const [label, value] of totalsLines) {
        doc.fillColor('#444444').font('Sans').fontSize(8.2).text(label, txLabelX, ty);
        doc
          .fillColor('#111111')
          .font('SansBold')
          .fontSize(8.5)
          .text(value, txLabelX, ty, { width: txValW, align: 'right' });
        ty += 14;
      }

      // Highlighted NET AMOUNT bar
      doc
        .rect(pageLeft + leftSummaryW + 0.5, totalsTop + 64, rightSummaryW - 1, 23.5)
        .fill('#FAF7F2');
      doc
        .fillColor('#111111')
        .font('SansBold')
        .fontSize(9.5)
        .text('NET AMOUNT:', txLabelX, totalsTop + 71);
      doc
        .fillColor('#9B2C4B')
        .font('SansBold')
        .fontSize(11)
        .text(formatPaiseINR(invoice.netAmountPaise), txLabelX, totalsTop + 70, {
          width: txValW,
          align: 'right',
        });

      y = totalsTop + 96;

      // GST Summary Per Slab
      const slabs = taxSummary.slabs || [];
      const slabBoxHeight = 20 + Math.max(1, slabs.length) * 15;
      doc.rect(pageLeft, y, pageWidth, slabBoxHeight).strokeColor('#222222').lineWidth(0.6).stroke();
      doc
        .fillColor('#111111')
        .font('SansBold')
        .fontSize(8)
        .text('GST TAX SUMMARY BY SLAB', pageLeft + 8, y + 6);

      let sy = y + 19;
      for (const slab of slabs) {
        const lineText = taxSummary.isIntraState
          ? `Sales ${slab.gstRate}% = ${formatPaiseINR(slab.taxablePaise)},   CGST ${
              slab.halfRate
            }% = ${formatPaiseINR(slab.cgstPaise)},   SGST ${slab.halfRate}% = ${formatPaiseINR(
              slab.sgstPaise
            )}`
          : `Sales ${slab.gstRate}% = ${formatPaiseINR(slab.taxablePaise)},   IGST ${
              slab.gstRate
            }% = ${formatPaiseINR(slab.igstPaise)}`;

        doc.fillColor('#222222').font('Sans').fontSize(8.2).text(lineText, pageLeft + 8, sy);
        sy += 14;
      }

      y += slabBoxHeight + 12;

      // =======================================================================
      // 5. FOOTER: TERMS & SIGNATORY
      // =======================================================================
      const termsLines = String(
        storeSettings?.invoiceTerms ||
          'Goods once sold will not be exchanged unless found with manufacturing defect before use.\nAll subject to Bhilwara jurisdiction only.\nE&OE'
      )
        .split('\n')
        .filter(Boolean);

      doc.rect(pageLeft, y, pageWidth, 74).strokeColor('#888888').lineWidth(0.6).stroke();
      doc
        .fillColor('#111111')
        .font('SansBold')
        .fontSize(8)
        .text('Terms & Conditions:', pageLeft + 8, y + 7);
      doc
        .fillColor('#333333')
        .font('Sans')
        .fontSize(7.6)
        .text(termsLines.map((t, i) => `${i + 1}. ${t}`).join('\n'), pageLeft + 8, y + 19, {
          width: pageWidth * 0.64,
        });

      // Signatory Block (Right)
      const sigX = pageLeft + pageWidth * 0.68;
      const sigW = pageWidth * 0.30;
      doc
        .fillColor('#111111')
        .font('SansBold')
        .fontSize(8)
        .text(
          `For ${String(storeSettings?.businessName || 'MUSKAN COLLECTION').toUpperCase()}`,
          sigX,
          y + 8,
          { width: sigW, align: 'right' }
        );

      if (signatureFile) {
        try {
          doc.image(signatureFile, sigX + sigW - 90, y + 20, { fit: [85, 30], align: 'right' });
        } catch {
          // skip invalid image
        }
      }

      doc
        .moveTo(sigX + 20, y + 54)
        .lineTo(sigX + sigW, y + 54)
        .strokeColor('#555555')
        .lineWidth(0.5)
        .stroke();
      doc
        .fillColor('#333333')
        .font('Sans')
        .fontSize(7.8)
        .text('Authorised Signatory', sigX, y + 58, { width: sigW, align: 'right' });

      doc
        .fillColor('#555555')
        .font('Sans')
        .fontSize(7.5)
        .text(
          'This is a computer-generated invoice. Thank you for shopping with Muskan Collection.',
          pageLeft,
          y + 80,
          { width: pageWidth, align: 'center' }
        );

      // Stamp Page Numbers across every page
      const range = doc.bufferedPageRange();
      for (let i = range.start; i < range.start + range.count; i++) {
        doc.switchToPage(i);
        doc
          .fillColor('#666666')
          .font('Sans')
          .fontSize(8)
          .text(`Page ${i + 1} of ${range.count}`, pageLeft, doc.page.height - 28, {
            width: pageWidth,
            align: 'right',
          });
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}
