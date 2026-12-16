import React, { useEffect, useState } from 'react';
import { apiFetch } from '../api.js';

const inr = (n) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');

export default function OrdersPage() {
  const [orders, setOrders] = useState([]);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [shipBusyId, setShipBusyId] = useState(null);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  async function load() {
    setErr('');
    try {
      const { orders: data } = await apiFetch('/admin/orders');
      setOrders(data || []);
    } catch (e) {
      setErr(e.message || 'Failed to load orders.');
    }
  }

  useEffect(() => { load(); }, []);

  async function updateStatus(id, status) {
    setMsg('');
    setErr('');
    try {
      await apiFetch(`/admin/orders/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ status }),
      });
      setMsg(`Order status updated to ${status}.`);
      load();
    } catch (e) {
      setErr(e.message);
    }
  }

  async function markPaid(order) {
    if (!confirm(`Mark Order #${order.orderNumber} (${inr(order.total)}) as Paid?`)) return;
    setMsg('');
    setErr('');
    try {
      await apiFetch(`/admin/orders/${order.id}`, {
        method: 'PUT',
        body: JSON.stringify({ paymentStatus: 'Paid' }),
      });
      setMsg(`Order #${order.orderNumber} marked as Paid.`);
      load();
    } catch (e) {
      setErr(e.message);
    }
  }

  async function shipViaShiprocket(order) {
    if (!confirm(`Book courier via Shiprocket for Order #${order.orderNumber}?`)) return;
    setShipBusyId(order.id);
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch(`/admin/orders/${order.id}/shiprocket`, { method: 'POST' });
      const sr = res.shiprocket || {};
      setMsg(
        `Shiprocket booked for #${order.orderNumber} (${sr.courierName || 'Shiprocket'}${sr.awbCode ? ` · AWB: ${sr.awbCode}` : ''})`
      );
      load();
    } catch (e) {
      setErr(e.message);
    } finally {
      setShipBusyId(null);
    }
  }

  async function processRefund(order) {
    if (!confirm(`Process full refund of ${inr(order.total)} for Order #${order.orderNumber}?`)) return;
    setMsg('');
    setErr('');
    try {
      const res = await apiFetch(`/admin/orders/${order.id}/refund`, { method: 'POST' });
      setMsg(`Refund processed for #${order.orderNumber} (${res.refund?.refundId || 'done'})`);
      load();
    } catch (e) {
      setErr(e.message);
    }
  }

  return (
    <>
      <h2>Order Management</h2>
      <p className="subtitle">Manage customer orders, payments, returns, and Razorpay refunds.</p>
      {err && <div className="err">{err}</div>}
      {msg && <p style={{ color: 'var(--teal)', fontWeight: 700 }}>{msg}</p>}

      {selectedOrder && (
        <div className="card-box" style={{ borderColor: 'var(--teal)', marginBottom: '16px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
            <div>
              <h3 style={{ margin: 0, color: 'var(--teal)' }}>Order #{selectedOrder.orderNumber}</h3>
              <small style={{ color: 'var(--mut)' }}>
                {selectedOrder.user?.name || 'Customer'} ({selectedOrder.user?.phone || '—'}) ·{' '}
                {selectedOrder.createdAt ? new Date(selectedOrder.createdAt).toLocaleString() : ''}
              </small>
            </div>
            <button type="button" className="btn sm ghost" onClick={() => setSelectedOrder(null)}>Close</button>
          </div>
          <div style={{ fontSize: '13px', marginBottom: '10px', lineHeight: 1.55 }}>
            <div><b>Payment:</b> {selectedOrder.paymentMethod} ({selectedOrder.paymentStatus}) · <b>Status:</b> {selectedOrder.status}</div>
            <div><b>Total:</b> {inr(selectedOrder.total)}</div>
            {selectedOrder.shippingAddress && <div><b>Shipping Address:</b> {selectedOrder.shippingAddress}</div>}
            {selectedOrder.shiprocket && (
              <div>
                <b>Shiprocket:</b> {selectedOrder.shiprocket.courierName}
                {selectedOrder.shiprocket.awbCode ? ` · AWB: ${selectedOrder.shiprocket.awbCode}` : ''}
                {selectedOrder.shiprocket.trackingUrl && (
                  <>
                    {' '}
                    ·{' '}
                    <a href={selectedOrder.shiprocket.trackingUrl} target="_blank" rel="noreferrer" style={{ color: 'var(--teal)', fontWeight: 700 }}>
                      Track Shipment ↗
                    </a>
                  </>
                )}
              </div>
            )}
          </div>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Item</th><th>Qty</th><th>Price</th></tr></thead>
              <tbody>
                {selectedOrder.items?.length ? selectedOrder.items.map((it) => (
                  <tr key={it.id}>
                    <td><b>{it.product?.name || `Product #${it.productId}`}</b></td>
                    <td>{it.quantity}</td>
                    <td>{inr(it.price)}</td>
                  </tr>
                )) : (
                  <tr><td colSpan={3} style={{ textAlign: 'center', color: 'var(--mut)' }}>No item details found.</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      <div className="table-wrap">
        <table>
          <thead><tr><th>Order #</th><th>Customer</th><th>Total</th><th>Payment</th><th>Status</th><th>Action</th></tr></thead>
          <tbody>
            {orders.length ? orders.map((o) => {
              const canRefund =
                (o.status === 'Cancelled' || o.status === 'Return Requested') &&
                (o.paymentStatus === 'Paid' || o.paymentStatus === 'Refund Pending');
              const canMarkPaid = o.paymentStatus === 'Pending' && o.status !== 'Cancelled' && o.status !== 'Refunded';
              const canShiprocket = o.status !== 'Cancelled' && o.status !== 'Refunded' && !o.shiprocket?.awbCode;
              const canCancel = o.status !== 'Cancelled' && o.status !== 'Delivered' && o.status !== 'Refunded';
              return (
                <tr key={o.id}>
                  <td><b>{o.orderNumber}</b></td>
                  <td>{o.user?.name} ({o.user?.phone})</td>
                  <td>{inr(o.total)}</td>
                  <td>{o.paymentMethod} · <span className="badge">{o.paymentStatus}</span></td>
                  <td>
                    <select value={o.status} onChange={(e) => updateStatus(o.id, e.target.value)}>
                      {['Processing', 'Shipped', 'Out for delivery', 'Delivered', 'Cancelled', 'Return Requested', 'Refunded'].map((s) => (
                        <option key={s} value={s}>{s}</option>
                      ))}
                    </select>
                  </td>
                  <td style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                    <button type="button" className="btn sm ghost" onClick={() => setSelectedOrder(o)}>
                      View
                    </button>
                    {canMarkPaid && (
                      <button type="button" className="btn sm teal" onClick={() => markPaid(o)}>
                        Mark Paid
                      </button>
                    )}
                    {canShiprocket && (
                      <button
                        type="button"
                        className="btn sm"
                        disabled={shipBusyId === o.id}
                        onClick={() => shipViaShiprocket(o)}
                      >
                        {shipBusyId === o.id ? 'Booking…' : 'Shiprocket'}
                      </button>
                    )}
                    {o.shiprocket?.trackingUrl && (
                      <a
                        href={o.shiprocket.trackingUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="btn sm teal"
                        style={{ textDecoration: 'none' }}
                      >
                        Track {o.shiprocket.awbCode ? `(${o.shiprocket.awbCode})` : ''}
                      </a>
                    )}
                    {canCancel && (
                      <button
                        type="button"
                        className="btn sm danger"
                        onClick={() => {
                          if (confirm(`Cancel Order #${o.orderNumber}?`)) updateStatus(o.id, 'Cancelled');
                        }}
                      >
                        Cancel
                      </button>
                    )}
                    {canRefund && (
                      <button type="button" className="btn sm teal" onClick={() => processRefund(o)}>
                        Process Refund
                      </button>
                    )}
                  </td>
                </tr>
              );
            }) : <tr><td colSpan="6">No orders placed yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </>
  );
}
