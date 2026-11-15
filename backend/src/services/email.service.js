import nodemailer from 'nodemailer';

let transporter = null;

function getTransporter() {
  if (!transporter && process.env.EMAIL_USER && process.env.EMAIL_PASSWORD) {
    transporter = nodemailer.createTransport({
      host: process.env.EMAIL_HOST || 'smtp.gmail.com',
      port: parseInt(process.env.EMAIL_PORT, 10) || 587,
      secure: false,
      auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASSWORD,
      },
    });
  }
  return transporter;
}

/**
 * Send order confirmation email to customer & alert to admin
 * Fails gracefully without throwing
 */
export async function sendOrderEmails({ order, items }) {
  const mailer = getTransporter();
  if (!mailer) {
    console.log(`[Email] Mailer not configured. Skipping email dispatch for order ${order.orderNumber}.`);
    return;
  }

  const itemsListHtml = items
    .map(
      (item) => `
      <tr>
        <td style="padding: 8px; border-bottom: 1px solid #eee;">
          <strong>${item.productName}</strong><br/>
          <small>Color: ${item.colorName} | Size: ${item.sizeName} | SKU: ${item.productSku}</small>
        </td>
        <td style="padding: 8px; border-bottom: 1px solid #eee; text-align: center;">${item.quantity}</td>
        <td style="padding: 8px; border-bottom: 1px solid #eee; text-align: right;">₹${Number(item.subtotal).toLocaleString('en-IN')}</td>
      </tr>
    `
    )
    .join('');

  // 1. Customer Email (if email provided)
  if (order.customerEmail) {
    const customerMailOptions = {
      from: `"Muskan Collection" <${process.env.EMAIL_USER}>`,
      to: order.customerEmail,
      subject: `Order Received: ${order.orderNumber} - Muskan Collection`,
      html: `
        <div style="font-family: serif, Arial; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #F6DDE5; border-radius: 8px;">
          <div style="text-align: center; padding-bottom: 15px; border-bottom: 2px solid #9B2C4B;">
            <h1 style="color: #9B2C4B; margin: 0; font-size: 24px;">MUSKAN COLLECTION</h1>
            <p style="color: #853E56; margin: 4px 0 0; font-style: italic;">Elegance in Every Thread</p>
          </div>
          <h2 style="color: #222; font-size: 18px; margin-top: 20px;">Dear ${order.customerName},</h2>
          <p style="color: #555; line-height: 1.6;">
            Thank you for shopping with Muskan Collection. We have received your order <strong>#${order.orderNumber}</strong>.
            Our team will call or WhatsApp you shortly on <strong>${order.customerPhone}</strong> to confirm your order details and delivery window.
          </p>
          <table style="width: 100%; border-collapse: collapse; margin: 20px 0;">
            <thead>
              <tr style="background: #FCE8EF; color: #853E56;">
                <th style="padding: 8px; text-align: left;">Item</th>
                <th style="padding: 8px; text-align: center;">Qty</th>
                <th style="padding: 8px; text-align: right;">Price</th>
              </tr>
            </thead>
            <tbody>
              ${itemsListHtml}
            </tbody>
          </table>
          <div style="text-align: right; margin-top: 10px; color: #333;">
            <p style="margin: 4px 0;">Subtotal: ₹${Number(order.subtotal).toLocaleString('en-IN')}</p>
            ${Number(order.discountAmount) > 0 ? `<p style="margin: 4px 0; color: #9B2C4B;">Discount: -₹${Number(order.discountAmount).toLocaleString('en-IN')}</p>` : ''}
            <p style="margin: 4px 0;">Delivery: ${Number(order.deliveryCharge) === 0 ? 'Free' : `₹${Number(order.deliveryCharge)}`}</p>
            <h3 style="color: #9B2C4B; margin: 8px 0 0;">Total Amount: ₹${Number(order.total).toLocaleString('en-IN')}</h3>
          </div>
          <p style="color: #777; font-size: 12px; margin-top: 30px; border-top: 1px solid #eee; padding-top: 10px; text-align: center;">
            Shop No. 12-14, Heritage Couture Plaza, Fashion Street, Fort, Mumbai · Founder: Piyush Jethani
          </p>
        </div>
      `,
    };

    mailer.sendMail(customerMailOptions).catch((err) => {
      console.error('[Email Error] Failed to send customer order confirmation:', err.message);
    });
  }

  // 2. Admin Alert
  const adminNotify = process.env.ADMIN_NOTIFY_EMAIL || 'admin@muskancollection.com';
  const adminMailOptions = {
    from: `"Muskan Store Bot" <${process.env.EMAIL_USER}>`,
    to: adminNotify,
    subject: `🚨 New Order Alert: ${order.orderNumber} - ₹${Number(order.total).toLocaleString('en-IN')}`,
    html: `
      <div style="font-family: sans-serif; padding: 20px;">
        <h2>New Order Placed: ${order.orderNumber}</h2>
        <p><strong>Customer:</strong> ${order.customerName} (${order.customerPhone})</p>
        <p><strong>City / PIN:</strong> ${order.city}, ${order.state} - ${order.pincode}</p>
        <p><strong>Total:</strong> ₹${Number(order.total).toLocaleString('en-IN')}</p>
        <p>Please log in to the Muskan Collection Admin Panel to confirm this order.</p>
      </div>
    `,
  };

  mailer.sendMail(adminMailOptions).catch((err) => {
    console.error('[Email Error] Failed to send admin order alert:', err.message);
  });
}
