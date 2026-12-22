'use client';

import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Download, Moon, Printer, Sun, X } from 'lucide-react';
import { useThemeStore } from '@/store/themeStore';
import './invoice-theme.css';

const INVOICE_THEME_KEY = 'mc_invoice_theme';

function fmtPaise(paise) {
  const num = (Number(paise) || 0) / 100;
  return `₹${num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function fmtNum(paise) {
  const num = (Number(paise) || 0) / 100;
  return num.toLocaleString('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

function fmtDate(val) {
  if (!val) return '—';
  return new Date(val).toLocaleDateString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

function resolveStoreAssetUrl(assetPath) {
  if (!assetPath) return null;
  const clean = String(assetPath).trim();
  if (!clean) return null;
  if (/^https?:\/\//i.test(clean)) return clean;
  const apiBase = (process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000/api').replace(/\/+$/, '');
  const originBase = apiBase.replace(/\/api$/, '');
  if (clean.includes('backend/assets/store/')) {
    const fileName = clean.split('backend/assets/store/').pop();
    return `${originBase}/store-assets/${fileName}`;
  }
  if (clean.startsWith('frontend/public/')) {
    return `/${clean.replace(/^frontend\/public\//, '')}`;
  }
  return clean.startsWith('/') ? clean : `/${clean}`;
}

export default function InvoicePreviewModal({
  isOpen,
  onClose,
  invoice,
  creditNote = null,
  storeSettings = {},
  onDownloadPdf,
  downloading = false,
}) {
  const siteTheme = useThemeStore((s) => s.theme);
  const [mounted, setMounted] = useState(false);
  const [invoiceTheme, setInvoiceTheme] = useState('light');
  const dialogRef = useRef(null);
  const previousFocusRef = useRef(null);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Resolve invoice-specific theme preference (localStorage override -> siteTheme fallback)
  useEffect(() => {
    if (!isOpen) return;
    let resolved = siteTheme === 'dark' ? 'dark' : 'light';
    try {
      const saved = localStorage.getItem(INVOICE_THEME_KEY);
      if (saved === 'dark' || saved === 'light') {
        resolved = saved;
      }
    } catch {
      // ignore storage errors
    }
    setInvoiceTheme(resolved);
  }, [isOpen, siteTheme]);

  // Body print helper class, focus restore & focus trap + Escape close
  useEffect(() => {
    if (!isOpen || typeof document === 'undefined') return undefined;

    previousFocusRef.current = document.activeElement;
    document.body.classList.add('has-invoice-modal');

    const focusFirst = () => {
      const dialogEl = dialogRef.current;
      if (!dialogEl) return;
      const focusables = dialogEl.querySelectorAll(
        'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
      );
      if (focusables.length > 0) {
        focusables[0].focus();
      } else {
        dialogEl.focus();
      }
    };
    const timer = requestAnimationFrame(focusFirst);

    const handleKeyDown = (e) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose?.();
        return;
      }

      if (e.key === 'Tab' && dialogRef.current) {
        const focusables = Array.from(
          dialogRef.current.querySelectorAll(
            'button:not([disabled]), [href], input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        );
        if (focusables.length === 0) return;

        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey) {
          if (document.activeElement === first || !dialogRef.current.contains(document.activeElement)) {
            e.preventDefault();
            last.focus();
          }
        } else if (document.activeElement === last || !dialogRef.current.contains(document.activeElement)) {
          e.preventDefault();
          first.focus();
        }
      }
    };

    document.addEventListener('keydown', handleKeyDown);
    return () => {
      cancelAnimationFrame(timer);
      document.removeEventListener('keydown', handleKeyDown);
      document.body.classList.remove('has-invoice-modal');
      if (previousFocusRef.current && typeof previousFocusRef.current.focus === 'function') {
        previousFocusRef.current.focus();
      }
    };
  }, [isOpen, onClose]);

  if (!mounted || !isOpen || !invoice) return null;

  const toggleInvoiceTheme = () => {
    const next = invoiceTheme === 'dark' ? 'light' : 'dark';
    setInvoiceTheme(next);
    try {
      localStorage.setItem(INVOICE_THEME_KEY, next);
    } catch {
      // ignore storage errors
    }
  };

  const customer = invoice.customerSnapshot || {};
  const billing = invoice.billingAddressSnapshot || {};
  const shipping = invoice.shippingAddressSnapshot || {};
  const tax = invoice.taxSummary || {};
  const items = invoice.itemsSnapshot || [];
  const slabs = tax.slabs || [];
  const terms = String(
    storeSettings?.invoiceTerms ||
      'NO CLAIM, NO GUARANTEE, NO EXCHANGE.\nGoods once sold will not be exchanged unless a manufacturing defect is found before use.\nAll subject to Bhilwara jurisdiction only.\nE. & O.E.'
  )
    .split('\n')
    .filter(Boolean);

  const phones = [storeSettings?.phone1 || '98293-56967', storeSettings?.phone2 || '92146-33654']
    .filter(Boolean)
    .join(', ');

  const businessName = storeSettings?.businessName || 'MUSKAN COLLECTION';
  const signatureUrl = resolveStoreAssetUrl(
    storeSettings?.signaturePath || 'frontend/public/logo/authorised-signature.png'
  );
  const logoUrl = resolveStoreAssetUrl(storeSettings?.logoPath) || '/logo/brand-emblem.jpg';

  const modalContent = (
    <div className="invoice-root" data-theme={invoiceTheme}>
      <div
        className="inv-backdrop"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose?.();
        }}
      >
        <div
          ref={dialogRef}
          role="dialog"
          aria-modal="true"
          aria-labelledby="invoice-modal-title"
          tabIndex={-1}
          className="inv-dialog"
        >
          {/* Sticky Toolbar */}
          <div className="inv-toolbar">
            <div>
              <p className="inv-toolbar-eyebrow">
                {creditNote ? 'Credit Note Preview' : 'Invoice Preview'}
              </p>
              <p id="invoice-modal-title" className="inv-toolbar-title">
                {creditNote ? creditNote.creditNoteNumber : invoice.invoiceNumber}
              </p>
            </div>

            <div className="inv-toolbar-actions">
              {onDownloadPdf && (
                <button
                  type="button"
                  disabled={downloading}
                  onClick={() => onDownloadPdf('invoice')}
                  aria-label="Download Invoice PDF"
                  className="inv-btn inv-btn-primary"
                >
                  <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>{downloading ? 'Downloading...' : 'Download Invoice'}</span>
                </button>
              )}

              {onDownloadPdf && creditNote && (
                <button
                  type="button"
                  disabled={downloading}
                  onClick={() => onDownloadPdf('credit-note')}
                  aria-label="Download Credit Note PDF"
                  className="inv-btn inv-btn-secondary"
                >
                  <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
                  <span>Credit Note</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => window.print()}
                aria-label="Print A4 invoice"
                className="inv-btn inv-btn-secondary"
              >
                <Printer className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>Print A4</span>
              </button>

              <button
                type="button"
                onClick={toggleInvoiceTheme}
                aria-label="Switch invoice theme"
                title={
                  invoiceTheme === 'dark'
                    ? 'Switch invoice to light theme'
                    : 'Switch invoice to dark theme'
                }
                className="inv-btn inv-btn-secondary inv-btn-icon"
              >
                {invoiceTheme === 'dark' ? (
                  <Sun className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Moon className="w-4 h-4" aria-hidden="true" />
                )}
              </button>

              <button
                type="button"
                onClick={onClose}
                aria-label="Close invoice preview"
                className="inv-btn inv-btn-secondary inv-btn-icon"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Printable Sheet Wrapper */}
          <div className="inv-scroll-body">
            <div className="inv-paper">
              {/* 1. Header */}
              <header className="inv-header inv-no-break">
                <div className="inv-brand-row">
                  <img
                    src={logoUrl}
                    alt={`${businessName} Logo`}
                    className="inv-logo"
                  />
                  <div>
                    <h1 className="inv-brand-name">{businessName}</h1>
                    <p className="inv-doc-type">
                      {creditNote ? 'CREDIT NOTE' : 'TAX INVOICE'}
                    </p>
                  </div>
                </div>
                <p className="inv-address">
                  {storeSettings?.address || '2nd Floor, Azad Chowk'},{' '}
                  {storeSettings?.city || 'Bhilwara'}, {storeSettings?.state || 'Rajasthan'} –{' '}
                  {storeSettings?.pincode || '311001'}
                </p>
              </header>

              {/* 2. Store GSTIN / State / Tel Strip */}
              <div className="inv-band inv-store-strip inv-no-break">
                <span>
                  <span className="inv-band-accent">GSTIN:</span>{' '}
                  {storeSettings?.gstin || '08AFIPJ8349C1ZC'} &nbsp;|&nbsp;{' '}
                  <span className="inv-band-accent">State:</span>{' '}
                  {storeSettings?.state || 'Rajasthan'} (Code: {storeSettings?.stateCode || '08'})
                </span>
                <span>
                  <span className="inv-band-accent">Tel:</span> {phones}
                </span>
              </div>

              {/* 3. Billed To / Invoice Metadata */}
              <div className="inv-meta-grid inv-no-break">
                <div className="inv-billed-col">
                  <p className="inv-section-gold-title">Billed To:</p>
                  <p className="inv-customer-name">{customer.name || 'Customer'}</p>
                  <p className="inv-billed-line">
                    {[billing.address, billing.city, billing.state]
                      .filter(Boolean)
                      .join(', ')}
                    {billing.pincode ? ` - ${billing.pincode}` : ''}
                  </p>
                  <p className="inv-billed-line">
                    Ph: {customer.phone ? `+91 ${customer.phone}` : '—'}
                    {customer.email ? ` · ${customer.email}` : ''}
                  </p>
                  <p className="inv-billed-line">
                    State: {billing.state || '—'} (Code: {tax.customerStateCode || '08'})
                    {customer.gstin ? ` | GSTIN: ${customer.gstin}` : ''}
                  </p>
                  {shipping?.address && shipping.address !== billing.address && (
                    <p className="inv-billed-line" style={{ marginTop: 6, fontWeight: 600 }}>
                      Ship To: {[shipping.address, shipping.city, shipping.state].filter(Boolean).join(', ')}
                      {shipping.pincode ? ` - ${shipping.pincode}` : ''}
                    </p>
                  )}
                </div>

                <div className="inv-meta-col">
                  <div className="inv-meta-row">
                    <span className="inv-meta-label">Invoice No:</span>
                    <span className="inv-meta-value" style={{ fontFamily: 'monospace' }}>
                      {invoice.invoiceNumber}
                    </span>
                  </div>
                  <div className="inv-meta-row">
                    <span className="inv-meta-label">Invoice Date:</span>
                    <span className="inv-meta-value">{fmtDate(invoice.invoiceDate)}</span>
                  </div>
                  <div className="inv-meta-row">
                    <span className="inv-meta-label">Order ID:</span>
                    <span className="inv-meta-value" style={{ fontFamily: 'monospace' }}>
                      #{customer.orderNumber || '—'}
                    </span>
                  </div>
                  <div className="inv-meta-row">
                    <span className="inv-meta-label">Payment Method:</span>
                    <span className="inv-meta-value">
                      {customer.paymentMethod || 'ONLINE'} ({customer.paymentStatus || 'PAID'})
                    </span>
                  </div>
                  <div className="inv-meta-row">
                    <span className="inv-meta-label">Supply Type:</span>
                    <span className="inv-meta-value">
                      {tax.isIntraState ? 'Intra-State (CGST + SGST)' : 'Inter-State (IGST)'}
                    </span>
                  </div>
                  {creditNote && (
                    <div
                      className="inv-meta-row"
                      style={{
                        paddingTop: 6,
                        borderTop: '1px solid var(--inv-border-soft)',
                      }}
                    >
                      <span className="inv-meta-label" style={{ color: 'var(--inv-accent)' }}>
                        Credit Note No:
                      </span>
                      <span
                        className="inv-meta-value"
                        style={{ fontFamily: 'monospace', color: 'var(--inv-accent)' }}
                      >
                        {creditNote.creditNoteNumber}
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* 4. Line Items Table */}
              <p className="inv-scroll-hint">Scroll horizontally to view all columns →</p>
              <div className="inv-table-wrap">
                <table className="inv-table">
                  <thead>
                    <tr>
                      <th scope="col" style={{ textAlign: 'center' }}>Sr. No.</th>
                      <th scope="col" style={{ textAlign: 'left' }}>Product Name</th>
                      <th scope="col" style={{ textAlign: 'center' }}>HSN Code</th>
                      <th scope="col" style={{ textAlign: 'center' }}>Size</th>
                      <th scope="col" style={{ textAlign: 'left' }}>Design</th>
                      <th scope="col" className="inv-num">Qty</th>
                      <th scope="col" style={{ textAlign: 'center' }}>GST Rate</th>
                      <th scope="col" className="inv-num">Price (Incl. GST)</th>
                      <th scope="col" className="inv-num">Amount (Incl. GST)</th>
                    </tr>
                  </thead>
                  <tbody>
                    {items.map((item, idx) => (
                      <tr key={idx}>
                        <td style={{ textAlign: 'center' }}>{item.srNo || idx + 1}</td>
                        <td style={{ color: 'var(--inv-text)', fontWeight: 500 }}>
                          {item.productName}
                          {item.colorName ? ` (${item.colorName})` : ''}
                        </td>
                        <td style={{ textAlign: 'center' }}>{item.hsnCode || '6204'}</td>
                        <td style={{ textAlign: 'center' }}>{item.sizeName || '—'}</td>
                        <td style={{ fontFamily: 'monospace' }}>{item.sku || '—'}</td>
                        <td className="inv-num">{item.quantity}</td>
                        <td style={{ textAlign: 'center' }}>{item.gstDisplay}</td>
                        <td className="inv-num">{fmtNum(item.unitPricePaise)}</td>
                        <td className="inv-num" style={{ color: 'var(--inv-text)', fontWeight: 600 }}>
                          {fmtNum(item.lineAmountPaise)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot>
                    <tr>
                      <td colSpan={5} style={{ textAlign: 'right' }}>
                        Total
                      </td>
                      <td className="inv-num">{tax.totalQty || 0}</td>
                      <td colSpan={2} />
                      <td className="inv-num">
                        {fmtNum(tax.itemsNetPaise ?? invoice.subtotalPaise)}
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>

              {/* 5. Totals & Amount Chargeable in Words */}
              <div className="inv-totals-grid inv-no-break">
                <div className="inv-words-col">
                  <div>
                    <p className="inv-words-label">Amount Chargeable (in words):</p>
                    <p className="inv-words-value">{tax.amountInWords}</p>
                  </div>
                  <p className="inv-gst-note">
                    All product prices are inclusive of applicable GST rates.
                  </p>
                </div>

                <div className="inv-summary-col">
                  <div className="inv-summary-lines">
                    <div className="inv-summary-line">
                      <span className="inv-summary-label">Total Quantity:</span>
                      <span className="inv-summary-val">{tax.totalQty || 0} pcs</span>
                    </div>
                    <div className="inv-summary-line">
                      <span className="inv-summary-label">Subtotal (Incl. GST):</span>
                      <span className="inv-summary-val">{fmtPaise(invoice.subtotalPaise)}</span>
                    </div>
                    {Number(invoice.discountPaise) > 0 && (
                      <div className="inv-summary-line">
                        <span className="inv-summary-label">Discount / Coupon:</span>
                        <span className="inv-summary-val" style={{ color: 'var(--inv-accent)' }}>
                          -{fmtPaise(invoice.discountPaise)}
                        </span>
                      </div>
                    )}
                    <div className="inv-summary-line">
                      <span className="inv-summary-label">Shipping Charges:</span>
                      <span className="inv-summary-val">
                        {Number(invoice.shippingPaise) > 0
                          ? fmtPaise(invoice.shippingPaise)
                          : 'Free'}
                      </span>
                    </div>
                    <div className="inv-summary-line">
                      <span className="inv-summary-label">Grand Total:</span>
                      <span className="inv-summary-val">{fmtPaise(invoice.netAmountPaise)}</span>
                    </div>
                  </div>

                  <div className="inv-net-box">
                    <span className="inv-net-label">NET PAYABLE AMOUNT</span>
                    <span className="inv-net-amount">{fmtPaise(invoice.netAmountPaise)}</span>
                  </div>
                </div>
              </div>

              {/* 6. GST Summary (Percentage Breakdown Only) */}
              <div className="inv-slab-box inv-no-break">
                <p className="inv-section-gold-title">GST Summary</p>
                <div className="inv-gst-totals-strip">
                  <span>
                    Tax Type:{' '}
                    <strong>
                      {tax.isIntraState ? 'Intra-State (CGST + SGST)' : 'Inter-State (IGST)'}
                    </strong>
                  </span>
                </div>
                <div className="inv-slab-table-wrap">
                  <table className="inv-slab-table">
                    <thead>
                      <tr>
                        <th scope="col">GST Rate</th>
                        <th scope="col" className="inv-num">CGST (%)</th>
                        <th scope="col" className="inv-num">SGST / IGST (%)</th>
                      </tr>
                    </thead>
                    <tbody>
                      {slabs.map((slab) => (
                        <tr key={slab.gstRate}>
                          <td style={{ fontWeight: 600 }}>{slab.gstRate}% GST</td>
                          <td className="inv-num">
                            {tax.isIntraState ? `${slab.halfRate}%` : '—'}
                          </td>
                          <td className="inv-num">
                            {tax.isIntraState ? `${slab.halfRate}%` : `${slab.gstRate}%`}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* 7. Terms & Conditions + Authorised Signatory */}
              <div className="inv-terms-grid inv-no-break">
                <div>
                  <p className="inv-terms-title">Terms &amp; Conditions:</p>
                  <ol className="inv-terms-list">
                    {terms.map((line, i) => (
                      <li key={i}>{line}</li>
                    ))}
                  </ol>
                </div>
                <div className="inv-sign-col">
                  <p className="inv-sign-for">For {businessName}</p>
                  <div className="inv-sign-box">
                    {signatureUrl && (
                      <img
                        src={signatureUrl}
                        alt="Authorised Signatory Signature"
                        className="inv-sign-img"
                      />
                    )}
                  </div>
                  <div className="inv-sign-line" />
                  <p className="inv-sign-label">Authorised Signatory</p>
                </div>
              </div>

              {/* 8. Computer-Generated Footer */}
              <p className="inv-footer-note">
                This is a computer-generated invoice · Thank you for shopping with {businessName}.
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );

  return createPortal(modalContent, document.body);
}
