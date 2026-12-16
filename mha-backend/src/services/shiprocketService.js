import { AppError } from '../middleware/errorHandler.js';

const SHIPROCKET_BASE = 'https://apiv2.shiprocket.in/v1/external';

let cachedToken = '';
let cachedTokenExpiresAt = 0;

export function isShiprocketConfigured() {
  return Boolean(process.env.SHIPROCKET_EMAIL && process.env.SHIPROCKET_PASSWORD);
}

export async function getShiprocketToken() {
  if (!isShiprocketConfigured()) {
    throw new AppError(
      'Shiprocket is not configured yet. Add SHIPROCKET_EMAIL and SHIPROCKET_PASSWORD in Railway Variables.',
      503
    );
  }

  if (cachedToken && Date.now() < cachedTokenExpiresAt) {
    return cachedToken;
  }

  const res = await fetch(`${SHIPROCKET_BASE}/auth/login`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      email: process.env.SHIPROCKET_EMAIL.trim(),
      password: process.env.SHIPROCKET_PASSWORD,
    }),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok || !data?.token) {
    throw new AppError(data?.message || `Shiprocket auth failed (${res.status})`, 502);
  }

  cachedToken = data.token;
  // Shiprocket tokens remain valid for 10 days; refresh every 9 days.
  cachedTokenExpiresAt = Date.now() + 9 * 24 * 60 * 60 * 1000;
  return cachedToken;
}

async function shiprocketRequest(path, options = {}) {
  const token = await getShiprocketToken();
  const res = await fetch(`${SHIPROCKET_BASE}${path}`, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg = data?.message || data?.errors?.error?.[0] || `Shiprocket API error (${res.status})`;
    throw new AppError(errMsg, 502);
  }
  return data;
}

function extractAddressParts(order) {
  const addr = order.address;
  const raw = String(order.shippingAddress || '');
  const pinMatch = raw.match(/\b([1-9]\d{5})\b/);
  const parts = raw.split(',').map((s) => s.trim()).filter(Boolean);

  return {
    fullName: addr?.fullName || order.user?.name || 'Customer',
    phone: String(addr?.phone || order.user?.phone || '9999999999').replace(/\D/g, '').slice(-10) || '9999999999',
    email: order.user?.email || 'customer@mhashopping.com',
    line1: addr?.line1 || parts[0] || raw.slice(0, 120) || 'Customer Address',
    city: addr?.city || parts[1] || 'Ranchi',
    state: addr?.state || parts[2] || 'Jharkhand',
    pincode: addr?.pincode || (pinMatch ? pinMatch[1] : '834001'),
  };
}

export async function createShiprocketShipment(order) {
  const dest = extractAddressParts(order);
  const nameParts = dest.fullName.trim().split(/\s+/);
  const firstName = nameParts[0] || 'Customer';
  const lastName = nameParts.slice(1).join(' ') || 'MHA';
  const orderDate = new Date(order.createdAt || Date.now()).toISOString().slice(0, 16).replace('T', ' ');
  const isCod = String(order.paymentMethod || '').toLowerCase().includes('cash') && order.paymentStatus !== 'Paid';

  const orderItems = (order.items || []).map((it) => ({
    name: it.product?.name || `Product #${it.productId}`,
    sku: `MHA-${String(it.productId).padStart(4, '0')}`,
    units: Number(it.quantity || 1),
    selling_price: Number(it.price || 0),
    discount: 0,
    tax: 0,
  }));

  const created = await shiprocketRequest('/orders/create/adhoc', {
    method: 'POST',
    body: JSON.stringify({
      order_id: order.orderNumber,
      order_date: orderDate,
      pickup_location: process.env.SHIPROCKET_PICKUP_LOCATION || 'Primary',
      billing_customer_name: firstName,
      billing_last_name: lastName,
      billing_address: dest.line1,
      billing_city: dest.city,
      billing_pincode: dest.pincode,
      billing_state: dest.state,
      billing_country: 'India',
      billing_email: dest.email,
      billing_phone: dest.phone,
      shipping_is_billing: true,
      order_items: orderItems.length
        ? orderItems
        : [{ name: `Order #${order.orderNumber}`, sku: order.orderNumber, units: 1, selling_price: Number(order.total || 0) }],
      payment_method: isCod ? 'COD' : 'Prepaid',
      sub_total: Number(order.total || 0),
      length: 20,
      breadth: 15,
      height: 10,
      weight: 0.5,
    }),
  });

  const shiprocketOrderId = created.order_id || null;
  const shipmentId = created.shipment_id || null;
  let awbCode = created.awb_code || '';
  let courierName = created.courier_name || '';

  if (shipmentId && !awbCode) {
    try {
      const awbRes = await shiprocketRequest('/courier/assign/awb', {
        method: 'POST',
        body: JSON.stringify({ shipment_id: shipmentId }),
      });
      const assigned = awbRes?.response?.data || awbRes?.data || {};
      awbCode = assigned.awb_code || awbCode;
      courierName = assigned.courier_name || courierName;

      if (awbCode) {
        await shiprocketRequest('/courier/generate/pickup', {
          method: 'POST',
          body: JSON.stringify({ shipment_id: [shipmentId] }),
        }).catch(() => {});
      }
    } catch {
      // Order created in Shiprocket; AWB can still be assigned from Shiprocket dashboard if wallet balance is low.
    }
  }

  const trackingUrl = awbCode
    ? `https://shiprocket.co/tracking/${encodeURIComponent(awbCode)}`
    : shipmentId
      ? `https://app.shiprocket.in/seller/orders/details/${encodeURIComponent(shiprocketOrderId || shipmentId)}`
      : '';

  return {
    shiprocketOrderId,
    shipmentId,
    awbCode,
    courierName: courierName || 'Shiprocket',
    trackingUrl,
  };
}

export async function trackShiprocketByAwb(awbCode) {
  if (!awbCode) throw new AppError('AWB tracking code is required', 400);
  return shiprocketRequest(`/courier/track/awb/${encodeURIComponent(awbCode)}`, { method: 'GET' });
}

export function formatShiprocketNote({ courierName, awbCode, shiprocketOrderId, shipmentId, trackingUrl }) {
  const parts = [];
  if (courierName) parts.push(`Courier: ${courierName}`);
  if (awbCode) parts.push(`AWB: ${awbCode}`);
  if (shiprocketOrderId) parts.push(`SR_ORDER: ${shiprocketOrderId}`);
  if (shipmentId) parts.push(`SR_SHIP: ${shipmentId}`);
  if (trackingUrl) parts.push(`Track: ${trackingUrl}`);
  return parts.join(' | ');
}

export function parseShiprocketNote(statusNote) {
  const raw = String(statusNote || '');
  if (!raw) return null;
  const awbMatch = raw.match(/AWB:\s*([^|\s]+)/i);
  const courierMatch = raw.match(/Courier:\s*([^|]+)/i);
  const srOrderMatch = raw.match(/SR_ORDER:\s*([^|\s]+)/i);
  const trackMatch = raw.match(/Track:\s*(https?:\/\/[^\s|]+)/i);
  if (!awbMatch && !srOrderMatch && !trackMatch) return null;
  return {
    courierName: courierMatch ? courierMatch[1].trim() : 'Shiprocket',
    awbCode: awbMatch ? awbMatch[1].trim() : '',
    shiprocketOrderId: srOrderMatch ? srOrderMatch[1].trim() : '',
    trackingUrl: trackMatch ? trackMatch[1].trim() : '',
  };
}
