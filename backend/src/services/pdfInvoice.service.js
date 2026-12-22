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

function resolveLocalAsset(assetPath, { fallbackToLogo = false } = {}) {
  if (assetPath) {
    if (fs.existsSync(assetPath)) return assetPath;
    const fromRepo = path.resolve(REPO_ROOT, assetPath.replace(/^\/+/, ''));
    if (fs.existsSync(fromRepo)) return fromRepo;
    const fromFrontendPublic = path.resolve(
      REPO_ROOT,
      'frontend/public',
      assetPath.replace(/^\/+/, '')
    );
    if (fs.existsSync(fromFrontendPublic)) return fromFrontendPublic;
  }
  if (!fallbackToLogo) return null;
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
    { text: 'Sr.\nNo.', align: 'center', top: 5 },
    { text: 'Product Name', align: 'left', top: 9 },
    { text: 'HSN\nCode', align: 'center', top: 5 },
    { text: 'Size', align: 'center', top: 9 },
    { text: 'Design', align: 'left', top: 9 },
    { text: 'Qty', align: 'right', top: 9 },
    { text: 'GST\nRate', align: 'center', top: 5 },
    { text: 'Price\n(Incl. GST)', align: 'right', top: 5 },
    { text: 'Amount\n(Incl. GST)', align: 'right', top: 5 },
  ];

  const headerH = 28;
  const totalWidth = colWidths.reduce((a, b) => a + b, 0);
  doc.save();
  doc.rect(startX, y, totalWidth, headerH).fillAndStroke('#F4EFE6', '#222222');
  doc.fillColor('#111111').font('SansBold').fontSize(7.8);

  let x = startX;
  headers.forEach((col, i) => {
    doc.text(col.text, x + 3, y + col.top, {
      width: colWidths[i] - 6,
      align: col.align,
    });
    if (i < headers.length - 1) {
      doc
        .moveTo(x + colWidths[i], y)
        .lineTo(x + colWidths[i], y + headerH)
        .strokeColor('#BDB5A8')
        .lineWidth(0.5)
        .stroke();
    }
    x += colWidths[i];
  });
  doc.restore();
  return y + headerH;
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
            : `Tax Invoice ${invoice.invoiceNumber}`,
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

      const logoFile = resolveLocalAsset(storeSettings?.logoPath, { fallbackToLogo: true });
      const signatureFile = resolveLocalAsset(
        storeSettings?.signaturePath || 'frontend/public/logo/authorised-signature.png'
      );

      // =======================================================================
      // 1. HEADER (Logo + Brand Name, TAX INVOICE, Full Address, GSTIN & Tel)
      // =======================================================================
      let y = 28;

      if (logoFile) {
        try {
          doc.image(logoFile, pageLeft + 4, y + 2, { fit: [44, 44], align: 'center', valign: 'center' });
        } catch {
          // ignore invalid image files gracefully
        }
      }

      const businessTitle = String(storeSettings?.businessName || 'MUSKAN COLLECTION').toUpperCase();
      doc
        .fillColor('#111111')
        .font('SerifBold')
        .fontSize(18.5)
        .text(businessTitle, pageLeft, y + 2, {
          width: pageWidth,
          align: 'center',
          characterSpacing: 1.4,
        });

      const titleLabel = creditNote ? 'CREDIT NOTE' : 'TAX INVOICE';
      doc
        .fillColor('#9B2C4B')
        .font('SansBold')
        .fontSize(10.5)
        .text(titleLabel, pageLeft, y + 25, {
          width: pageWidth,
          align: 'center',
          underline: true,
        });

      const addressMain = storeSettings?.address || '2nd Floor, Azad Chowk';
      const cityPart = storeSettings?.city || 'Bhilwara';
      const statePart = storeSettings?.state || 'Rajasthan';
      const pinPart = storeSettings?.pincode ? `– ${storeSettings.pincode}` : '';
      const fullShopAddress = `${addressMain}, ${cityPart}, ${statePart} ${pinPart}`.trim();

      doc
        .fillColor('#333333')
        .font('Sans')
        .fontSize(8.5)
        .text(fullShopAddress, pageLeft, y + 41, { width: pageWidth, align: 'center' });

      y += 57;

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
      // 3. ITEMS TABLE (Sr. No. | Product Name | HSN Code | Size | Design | Qty | GST Rate | Price (Incl. GST) | Amount (Incl. GST))
      // =======================================================================
      // Total width = 531pt: [28, 145, 42, 34, 64, 28, 44, 70, 76] = 531
      const colWidths = [28, 145, 42, 34, 64, 28, 44, 70, 76];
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
      // 4. TOTALS + AMOUNT IN WORDS + GST SUMMARY + FINAL BILL
      // =======================================================================
      const neededFooterHeight = 230;
      if (y + neededFooterHeight > bottomLimit) {
        doc.addPage();
        y = 32;
      }

      const totalsTop = y;
      const leftSummaryW = pageWidth * 0.54;
      const rightSummaryW = pageWidth - leftSummaryW;
      const summaryBoxH = 112;

      doc.rect(pageLeft, totalsTop, pageWidth, summaryBoxH).strokeColor('#222222').lineWidth(0.7).stroke();
      doc
        .moveTo(pageLeft + leftSummaryW, totalsTop)
        .lineTo(pageLeft + leftSummaryW, totalsTop + summaryBoxH)
        .strokeColor('#888888')
        .lineWidth(0.6)
        .stroke();

      // Amount in Words & Inclusive Note (Left)
      doc
        .fillColor('#555555')
        .font('SansBold')
        .fontSize(8)
        .text('Amount Chargeable (in words):', pageLeft + 8, totalsTop + 10);
      doc
        .fillColor('#111111')
        .font('SerifBold')
        .fontSize(10.2)
        .text(
          taxSummary.amountInWords || 'Rupees Zero Only',
          pageLeft + 8,
          totalsTop + 24,
          { width: leftSummaryW - 18 }
        );
      doc
        .fillColor('#444444')
        .font('Sans')
        .fontSize(7.8)
        .text('All product prices are inclusive of applicable GST rates.', pageLeft + 8, totalsTop + 76, {
          width: leftSummaryW - 18,
        });

      // Final Bill Numerical Summary (Right)
      const txLabelX = pageLeft + leftSummaryW + 10;
      const txValW = rightSummaryW - 20;
      let ty = totalsTop + 8;

      const totalsLines = [
        ['Total Quantity:', `${taxSummary.totalQty || 0} pcs`],
        ['Subtotal (Incl. GST):', formatPaiseINR(invoice.subtotalPaise)],
        ...(Number(invoice.discountPaise) > 0
          ? [['Discount / Coupon:', `-${formatPaiseINR(invoice.discountPaise)}`]]
          : []),
        [
          'Shipping Charges:',
          Number(invoice.shippingPaise) > 0 ? formatPaiseINR(invoice.shippingPaise) : 'Free',
        ],
        ['Grand Total:', formatPaiseINR(invoice.netAmountPaise)],
      ];

      for (const [label, value] of totalsLines) {
        doc.fillColor('#444444').font('Sans').fontSize(8).text(label, txLabelX, ty);
        doc
          .fillColor('#111111')
          .font('SansBold')
          .fontSize(8.2)
          .text(value, txLabelX, ty, { width: txValW, align: 'right' });
        ty += 14;
      }

      // Highlighted NET PAYABLE AMOUNT bar
      doc
        .rect(pageLeft + leftSummaryW + 0.5, totalsTop + summaryBoxH - 25, rightSummaryW - 1, 24.5)
        .fill('#FAF7F2');
      doc
        .fillColor('#111111')
        .font('SansBold')
        .fontSize(8.5)
        .text('NET PAYABLE AMOUNT:', txLabelX, totalsTop + summaryBoxH - 17);
      doc
        .fillColor('#9B2C4B')
        .font('SansBold')
        .fontSize(10.5)
        .text(formatPaiseINR(invoice.netAmountPaise), txLabelX, totalsTop + summaryBoxH - 18, {
          width: txValW,
          align: 'right',
        });

      y = totalsTop + summaryBoxH + 10;

      // GST Summary Box (Percentage Breakdown Only)
      const slabs = taxSummary.slabs || [];
      const slabBoxHeight = 38 + Math.max(1, slabs.length) * 14;
      doc.rect(pageLeft, y, pageWidth, slabBoxHeight).strokeColor('#222222').lineWidth(0.6).stroke();
      doc
        .fillColor('#111111')
        .font('SansBold')
        .fontSize(8)
        .text('GST SUMMARY (TAX PERCENTAGE BREAKDOWN)', pageLeft + 8, y + 6);

      const aggTaxLine = taxSummary.isIntraState
        ? 'Tax Type: Intra-State (CGST + SGST)'
        : 'Tax Type: Inter-State (IGST)';

      doc
        .fillColor('#9B2C4B')
        .font('SansBold')
        .fontSize(8)
        .text(aggTaxLine, pageLeft + 8, y + 19, { width: pageWidth - 16 });

      let sy = y + 34;
      for (const slab of slabs) {
        const lineText = taxSummary.isIntraState
          ? `GST Rate: ${slab.gstRate}%   —   CGST: ${slab.halfRate}%   |   SGST: ${slab.halfRate}%`
          : `GST Rate: ${slab.gstRate}%   —   IGST: ${slab.gstRate}%`;

        doc.fillColor('#222222').font('Sans').fontSize(8).text(lineText, pageLeft + 8, sy);
        sy += 14;
      }

      y += slabBoxHeight + 12;

      // =======================================================================
      // 5. FOOTER: TERMS & AUTHORISED SIGNATORY
      // =======================================================================
      const termsLines = String(
        storeSettings?.invoiceTerms ||
          'NO CLAIM, NO GUARANTEE, NO EXCHANGE.\nGoods once sold will not be exchanged unless a manufacturing defect is found before use.\nAll subject to Bhilwara jurisdiction only.\nE. & O.E.'
      )
        .split('\n')
        .filter(Boolean);

      const footerBoxH = Math.max(88, 22 + termsLines.length * 12);
      if (y + footerBoxH + 18 > bottomLimit) {
        doc.addPage();
        y = 32;
      }

      doc.rect(pageLeft, y, pageWidth, footerBoxH).strokeColor('#888888').lineWidth(0.6).stroke();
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
          width: pageWidth * 0.63,
        });

      // Signatory Block (Bottom Right)
      const sigX = pageLeft + pageWidth * 0.67;
      const sigW = pageWidth * 0.31;
      doc
        .fillColor('#111111')
        .font('SansBold')
        .fontSize(8)
        .text(
          `For ${businessTitle}`,
          sigX,
          y + 8,
          { width: sigW, align: 'right' }
        );

      if (signatureFile) {
        try {
          doc.image(signatureFile, sigX + sigW - 102, y + 20, { fit: [100, 38], align: 'right' });
        } catch {
          // skip invalid image
        }
      }

      const sigLineY = y + footerBoxH - 22;
      doc
        .moveTo(sigX + 20, sigLineY)
        .lineTo(sigX + sigW, sigLineY)
        .strokeColor('#555555')
        .lineWidth(0.5)
        .stroke();
      doc
        .fillColor('#333333')
        .font('Sans')
        .fontSize(7.8)
        .text('Authorised Signatory', sigX, sigLineY + 4, { width: sigW, align: 'right' });

      doc
        .fillColor('#555555')
        .font('Sans')
        .fontSize(7.5)
        .text(
          `This is a computer-generated invoice. Thank you for shopping with ${businessTitle}.`,
          pageLeft,
          y + footerBoxH + 6,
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
            lineBreak: false,
          });
      }

      doc.end();
    } catch (err) {
      reject(err);
    }
  });
}
