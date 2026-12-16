import React, { useEffect, useRef, useState } from 'react';
import { apiFetch } from '../api.js';

const inr = (n) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
const ORDER_STATUSES = [
  'Processing',
  'Shipped',
  'Out for delivery',
  'Delivered',
  'Cancelled',
  'Return Requested',
  'Refunded',
];

const EyeIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z" />
    <circle cx="12" cy="12" r="3" />
  </svg>
);

const TruckIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M10 17h4V5H2v12h3" />
    <path d="M20 17h2v-3.34a4 4 0 0 0-1.17-2.83L19 9h-5v8h1" />
    <circle cx="7.5" cy="17.5" r="2.5" />
    <circle cx="17.5" cy="17.5" r="2.5" />
  </svg>
);

const DotsIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="5" cy="12" r="1.8" />
    <circle cx="12" cy="12" r="1.8" />
    <circle cx="19" cy="12" r="1.8" />
  </svg>
);

const CheckIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <polyline points="20 6 9 17 4 12" />
  </svg>
);

const RefundIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M3 12a9 9 0 1 0 3-6.7L3 8" />
    <path d="M3 3v5h5" />
  </svg>
);

const CancelIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="12" cy="12" r="10" />
    <line x1="15" y1="9" x2="9" y2="15" />
    <line x1="9" y1="9" x2="15" y2="15" />
  </svg>
);

function statusColors(status) {
  if (status === 'Delivered' || status === 'Paid') return { bg: '#dcfce7', color: '#166534' };
  if (status === 'Cancelled' || status === 'Failed') return { bg: '#fee2e2', color: '#b91c1c' };
  if (status === 'Shipped') return { bg: '#dbeafe', color: '#1d4ed8' };
  if (status === 'Out for delivery') return { bg: '#ffedd5', color: '#c2410c' };
  if (status === 'Return Requested') return { bg: '#fef3c7', color: '#92400e' };
  if (status === 'Refunded') return { bg: '#f3e8ff', color: '#7e22ce' };
  return { bg: '#f1f5f9', color: '#334155' };
}

function StatusSign({ status }) {
  if (status === 'Out for delivery') {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <circle cx="5.5" cy="17.5" r="2.5" />
        <circle cx="18.5" cy="17.5" r="2.5" />
        <path d="M8 17.5h8M14 6h4l3 5v6.5h-1" />
        <path d="M2 12h6l2-5h4" />
      </svg>
    );
  }
  if (status === 'Shipped') {
    return <TruckIcon />;
  }
  if (status === 'Delivered') {
    return (
      <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M22 11.08V12a10 10 0 1 1-5.93-9.14" />
        <polyline points="22 4 12 14.01 9 11.01" />
      </svg>
    );
  }
  if (status === 'Cancelled') {
    return <CancelIcon />;
  }
  if (status === 'Return Requested' || status === 'Refunded') {
    return <RefundIcon />;
  }
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="10" />
      <polyline points="12 6 12 12 16 14" />
    </svg>
  );
}

function StatusBadge({ status }) {
  const c = statusColors(status);
  return (
    <span
      className="badge"
      style={{
        background: c.bg,
        color: c.color,
        display: 'inline-flex',
        alignItems: 'center',
        gap: '5px',
        padding: '4px 9px',
        fontWeight: 700,
      }}
    >
      <StatusSign status={status} />
      <span>{status}</span>
    </span>
  );
}

export default function OrdersPage() {
  const [orders, setOrders] = useState([]);
  const [selectedOrder, setSelectedOrder] = useState(null);
  const [draftStatus, setDraftStatus] = useState('');
  const [draftNote, setDraftNote] = useState('');
  const [openMenuId, setOpenMenuId] = useState(null);
  const [heroMenuOpen, setHeroMenuOpen] = useState(false);
  const [shipBusyId, setShipBusyId] = useState(null);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const menuWrapRef = useRef(null);
  const heroMenuRef = useRef(null);

  async function load() {
    setErr('');
    try {
      const { orders: data } = await apiFetch('/admin/orders');
      const list = data || [];
      setOrders(list);
      setSelectedOrder((prev) => (prev ? list.find((o) => o.id === prev.id) || null : null));
    } catch (e) {
      setErr(e.message || 'Failed to load orders.');
    }
  }

  useEffect(() => {
    load();
  }, []);

  useEffect(() => {
    function handleOutside(e) {
      if (menuWrapRef.current && !menuWrapRef.current.contains(e.target)) {
        setOpenMenuId(null);
      }
      if (heroMenuRef.current && !heroMenuRef.current.contains(e.target)) {
        setHeroMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  function openOrderDetail(order) {
    setOpenMenuId(null);
    setHeroMenuOpen(false);
    setSelectedOrder(order);
    setDraftStatus(order.status || 'Processing');
    setDraftNote(order.statusNote || '');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function closeOrderDetail() {
    setSelectedOrder(null);
    setHeroMenuOpen(false);
  }

  async function updateStatus(id, status, statusNote) {
    setMsg('');
    setErr('');
    setSaving(true);
    try {
      await apiFetch(`/admin/orders/${id}`, {
        method: 'PUT',
        body: JSON.stringify({ status, ...(statusNote !== undefined ? { statusNote } : {}) }),
      });
      setMsg(`Order status updated to ${status}.`);
      load();
    } catch (e) {
      setErr(e.message);
    } finally {
      setSaving(false);
    }
  }

  async function markPaid(order) {
    setOpenMenuId(null);
    setHeroMenuOpen(false);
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
    setOpenMenuId(null);
    setHeroMenuOpen(false);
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
    setOpenMenuId(null);
    setHeroMenuOpen(false);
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

  const filteredOrders = orders.filter((o) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      String(o.orderNumber || '').toLowerCase().includes(q) ||
      String(o.user?.name || '').toLowerCase().includes(q) ||
      String(o.user?.phone || '').toLowerCase().includes(q) ||
      String(o.status || '').toLowerCase().includes(q)
    );
  });

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '12px' }}>
        <div>
          <h2 style={{ marginBottom: '4px' }}>Order Management</h2>
          <p className="subtitle" style={{ marginBottom: 0 }}>
            {orders.length} orders in store. Tap any order to inspect items, shipping, Shiprocket &amp; refunds.
          </p>
        </div>
        {!selectedOrder && (
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search order #, customer, phone…"
            style={{ width: '250px', padding: '8px 12px', fontSize: '13px' }}
          />
        )}
      </div>

      {err && <div className="err" style={{ marginBottom: '12px' }}>{err}</div>}
      {msg && <div className="cms-toast-bar">{msg}</div>}

      {selectedOrder ? (
        <form
          className="mha-prod-shell"
          style={{ marginBottom: '22px' }}
          onSubmit={(e) => {
            e.preventDefault();
            updateStatus(selectedOrder.id, draftStatus, draftNote);
          }}
        >
          <div className="mha-prod-hero">
            <div className="mha-prod-hero-bg-wrap">
              <div
                className="mha-prod-hero-scrim"
                style={{ background: 'linear-gradient(125deg, #4b0a32 0%, #6d0b45 60%, #0d9488 100%)' }}
              />
            </div>
            <div className="mha-prod-hero-left">
              <div className="mha-prod-crumb">
                <button type="button" onClick={closeOrderDetail}>Orders</button>
                <span>›</span>
                <span>#{selectedOrder.orderNumber}</span>
              </div>
              <h2 className="mha-prod-hero-title">Order #{selectedOrder.orderNumber}</h2>
            </div>
            <div className="mha-prod-hero-actions" ref={heroMenuRef}>
              <div style={{ position: 'relative' }}>
                <button
                  type="button"
                  className="mha-hero-dots-btn"
                  title="Order actions"
                  aria-label="Order actions"
                  onClick={() => setHeroMenuOpen((prev) => !prev)}
                >
                  <DotsIcon />
                </button>
                {heroMenuOpen && (
                  <div className="mha-menu-pop" role="menu">
                    {selectedOrder.paymentStatus === 'Pending' &&
                      selectedOrder.status !== 'Cancelled' &&
                      selectedOrder.status !== 'Refunded' && (
                        <button type="button" className="mha-menu-item" role="menuitem" onClick={() => markPaid(selectedOrder)}>
                          <CheckIcon />
                          <span>Mark as Paid</span>
                        </button>
                      )}
                    {selectedOrder.status !== 'Cancelled' &&
                      selectedOrder.status !== 'Refunded' &&
                      !selectedOrder.shiprocket?.awbCode && (
                        <button
                          type="button"
                          className="mha-menu-item"
                          role="menuitem"
                          onClick={() => shipViaShiprocket(selectedOrder)}
                        >
                          <TruckIcon />
                          <span>Ship via Shiprocket</span>
                        </button>
                      )}
                    {(selectedOrder.status === 'Cancelled' || selectedOrder.status === 'Return Requested') &&
                      (selectedOrder.paymentStatus === 'Paid' || selectedOrder.paymentStatus === 'Refund Pending') && (
                        <button type="button" className="mha-menu-item" role="menuitem" onClick={() => processRefund(selectedOrder)}>
                          <RefundIcon />
                          <span>Process Refund</span>
                        </button>
                      )}
                    {selectedOrder.status !== 'Cancelled' &&
                      selectedOrder.status !== 'Delivered' &&
                      selectedOrder.status !== 'Refunded' && (
                        <button
                          type="button"
                          className="mha-menu-item danger"
                          role="menuitem"
                          onClick={() => {
                            setHeroMenuOpen(false);
                            if (confirm(`Cancel Order #${selectedOrder.orderNumber}?`)) {
                              updateStatus(selectedOrder.id, 'Cancelled');
                            }
                          }}
                        >
                          <CancelIcon />
                          <span>Cancel Order</span>
                        </button>
                      )}
                  </div>
                )}
              </div>
              <button type="button" className="mha-pill-cancel" onClick={closeOrderDetail}>
                Back
              </button>
              <button type="submit" className="mha-pill-save" disabled={saving}>
                {saving ? 'Saving…' : 'Save'}
              </button>
            </div>
          </div>

          <div className="mha-prod-grid">
            <div className="mha-prod-main">
              <div className="mha-card">
                <div className="mha-card-head">
                  <h3>Order Items ({selectedOrder.items?.length ?? 0})</h3>
                  <small style={{ color: 'var(--mut)' }}>
                    {selectedOrder.createdAt ? new Date(selectedOrder.createdAt).toLocaleString() : ''}
                  </small>
                </div>
                <div className="table-wrap" style={{ marginTop: 0 }}>
                  <table>
                    <thead><tr><th>Product</th><th>Qty</th><th>Unit Price</th></tr></thead>
                    <tbody>
                      {selectedOrder.items?.length ? selectedOrder.items.map((it) => (
                        <tr key={it.id}>
                          <td><b>{it.product?.name || `Product #${it.productId}`}</b></td>
                          <td>{it.quantity}</td>
                          <td><b>{inr(it.price)}</b></td>
                        </tr>
                      )) : (
                        <tr><td colSpan={3} style={{ textAlign: 'center', color: 'var(--mut)' }}>No item details found.</td></tr>
                      )}
                    </tbody>
                  </table>
                </div>
                <div className="mha-metric-3">
                  <div className="mha-metric-box">
                    <span>Subtotal</span>
                    <strong>{inr(selectedOrder.subtotal ?? selectedOrder.total)}</strong>
                  </div>
                  <div className="mha-metric-box">
                    <span>Discount</span>
                    <strong>{inr(selectedOrder.discountAmount ?? 0)}</strong>
                  </div>
                  <div className="mha-metric-box">
                    <span>Order Total</span>
                    <strong>{inr(selectedOrder.total)}</strong>
                  </div>
                </div>
              </div>

              <div className="mha-card">
                <div className="mha-card-head">
                  <h3>Customer &amp; Shipping</h3>
                </div>
                <div style={{ fontSize: '13.5px', lineHeight: 1.65 }}>
                  <div><b>Customer:</b> {selectedOrder.user?.name || 'Customer'} ({selectedOrder.user?.phone || '—'})</div>
                  {selectedOrder.user?.email && <div><b>Email:</b> {selectedOrder.user.email}</div>}
                  {selectedOrder.shippingAddress && (
                    <div style={{ marginTop: '6px', padding: '10px 12px', borderRadius: '8px', background: 'var(--bg)' }}>
                      <b>Delivery Address:</b><br />
                      {selectedOrder.shippingAddress}
                    </div>
                  )}
                </div>
              </div>

              <div className="mha-card">
                <div className="mha-card-head">
                  <h3>Shiprocket &amp; Courier Tracking</h3>
                  {selectedOrder.shiprocket?.awbCode ? (
                    <span className="badge" style={{ background: '#dcfce7', color: '#166534' }}>Booked</span>
                  ) : (
                    <span className="badge">Not Shipped</span>
                  )}
                </div>
                {selectedOrder.shiprocket ? (
                  <div style={{ fontSize: '13.5px', lineHeight: 1.6 }}>
                    <div><b>Courier:</b> {selectedOrder.shiprocket.courierName}</div>
                    {selectedOrder.shiprocket.awbCode && (
                      <div><b>AWB Code:</b> <code>{selectedOrder.shiprocket.awbCode}</code></div>
                    )}
                    {selectedOrder.shiprocket.trackingUrl && (
                      <a
                        href={selectedOrder.shiprocket.trackingUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="btn sm teal"
                        style={{ display: 'inline-block', marginTop: '10px', textDecoration: 'none' }}
                      >
                        Track Live Shipment ↗
                      </a>
                    )}
                  </div>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '13px', color: 'var(--mut)' }}>
                      Book courier pickup &amp; generate AWB tracking via Shiprocket.
                    </span>
                    {selectedOrder.status !== 'Cancelled' && selectedOrder.status !== 'Refunded' && (
                      <button
                        type="button"
                        className="btn sm"
                        disabled={shipBusyId === selectedOrder.id}
                        onClick={() => shipViaShiprocket(selectedOrder)}
                      >
                        {shipBusyId === selectedOrder.id ? 'Booking…' : 'Ship via Shiprocket'}
                      </button>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="mha-prod-side">
              <div className="mha-card">
                <div className="mha-card-head">
                  <h3>Order Status</h3>
                  <StatusBadge status={draftStatus || selectedOrder.status} />
                </div>
                <label>
                  Fulfillment Status
                  <select value={draftStatus} onChange={(e) => setDraftStatus(e.target.value)}>
                    {ORDER_STATUSES.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <label>
                  Status / Tracking Note
                  <textarea
                    rows="3"
                    value={draftNote}
                    onChange={(e) => setDraftNote(e.target.value)}
                    placeholder="Optional delivery or tracking note"
                  />
                </label>
              </div>

              <div className="mha-card">
                <div className="mha-card-head">
                  <h3>Payment &amp; Quick Actions</h3>
                </div>
                <div style={{ fontSize: '13.5px', lineHeight: 1.65, marginBottom: '12px' }}>
                  <div><b>Method:</b> {selectedOrder.paymentMethod}</div>
                  <div>
                    <b>Payment Status:</b>{' '}
                    <span className="badge" style={statusColors(selectedOrder.paymentStatus)}>
                      {selectedOrder.paymentStatus}
                    </span>
                  </div>
                </div>
                <div className="mha-side-links">
                  {selectedOrder.paymentStatus === 'Pending' &&
                    selectedOrder.status !== 'Cancelled' &&
                    selectedOrder.status !== 'Refunded' && (
                      <button type="button" className="btn sm teal" onClick={() => markPaid(selectedOrder)}>
                        Mark as Paid
                      </button>
                    )}
                  {(selectedOrder.status === 'Cancelled' || selectedOrder.status === 'Return Requested') &&
                    (selectedOrder.paymentStatus === 'Paid' || selectedOrder.paymentStatus === 'Refund Pending') && (
                      <button type="button" className="btn sm" onClick={() => processRefund(selectedOrder)}>
                        Process Refund
                      </button>
                    )}
                </div>
              </div>
            </div>
          </div>

          <div className="mha-bottom-bar">
            <button type="button" className="btn ghost" onClick={closeOrderDetail}>Back to Orders</button>
            <button type="submit" className="btn" disabled={saving}>{saving ? 'Saving…' : 'Save Changes'}</button>
          </div>
        </form>
      ) : (
        <div className="mha-list-wrap" ref={menuWrapRef}>
          <table className="mha-list-table">
            <thead>
              <tr>
                <th>Order #</th>
                <th>Customer</th>
                <th>Total</th>
                <th>Payment</th>
                <th>Status</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredOrders.length ? filteredOrders.map((o, idx) => {
                const canRefund =
                  (o.status === 'Cancelled' || o.status === 'Return Requested') &&
                  (o.paymentStatus === 'Paid' || o.paymentStatus === 'Refund Pending');
                const canMarkPaid = o.paymentStatus === 'Pending' && o.status !== 'Cancelled' && o.status !== 'Refunded';
                const canShiprocket = o.status !== 'Cancelled' && o.status !== 'Refunded' && !o.shiprocket?.awbCode;
                const canCancel = o.status !== 'Cancelled' && o.status !== 'Delivered' && o.status !== 'Refunded';
                const isMenuOpen = openMenuId === o.id;
                const openUp = idx >= filteredOrders.length - 2 && filteredOrders.length > 3;
                const payStyle = statusColors(o.paymentStatus);

                return (
                  <tr key={o.id} className="mha-row-clickable" onClick={() => openOrderDetail(o)}>
                    <td>
                      <b style={{ display: 'block' }}>{o.orderNumber}</b>
                      <small style={{ color: 'var(--mut)' }}>
                        {o.createdAt ? new Date(o.createdAt).toLocaleDateString() : ''}
                        {o.shiprocket?.awbCode ? ` · AWB: ${o.shiprocket.awbCode}` : ''}
                      </small>
                    </td>
                    <td>
                      <b style={{ display: 'block' }}>{o.user?.name || 'Customer'}</b>
                      <small style={{ color: 'var(--mut)' }}>{o.user?.phone || '—'}</small>
                    </td>
                    <td><b>{inr(o.total)}</b></td>
                    <td>
                      <span>{o.paymentMethod}</span>{' '}
                      <span className="badge" style={{ background: payStyle.bg, color: payStyle.color }}>
                        {o.paymentStatus}
                      </span>
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '5px' }}>
                        <StatusBadge status={o.status} />
                        <select
                          value={o.status}
                          onChange={(e) => updateStatus(o.id, e.target.value)}
                          style={{ padding: '5px 8px', fontSize: '12.5px', minWidth: '140px' }}
                        >
                          {ORDER_STATUSES.map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </div>
                    </td>
                    <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                      <div className="mha-row-actions">
                        <button
                          type="button"
                          className="mha-icon-action"
                          title="View order details"
                          aria-label="View order details"
                          onClick={() => openOrderDetail(o)}
                        >
                          <EyeIcon />
                        </button>
                        {canShiprocket ? (
                          <button
                            type="button"
                            className="mha-icon-action"
                            title="Ship via Shiprocket"
                            aria-label="Ship via Shiprocket"
                            disabled={shipBusyId === o.id}
                            onClick={() => shipViaShiprocket(o)}
                          >
                            <TruckIcon />
                          </button>
                        ) : o.shiprocket?.trackingUrl ? (
                          <a
                            href={o.shiprocket.trackingUrl}
                            target="_blank"
                            rel="noreferrer"
                            className="mha-icon-action"
                            title={`Track (${o.shiprocket.awbCode || 'Shiprocket'})`}
                            aria-label="Track shipment"
                          >
                            <TruckIcon />
                          </a>
                        ) : null}
                        <button
                          type="button"
                          className={`mha-icon-action ${isMenuOpen ? 'open' : ''}`}
                          title="More actions"
                          aria-label="More actions"
                          onClick={() => setOpenMenuId(isMenuOpen ? null : o.id)}
                        >
                          <DotsIcon />
                        </button>

                        {isMenuOpen && (
                          <div className={`mha-menu-pop ${openUp ? 'up' : ''}`} role="menu">
                            <button type="button" className="mha-menu-item" role="menuitem" onClick={() => openOrderDetail(o)}>
                              <EyeIcon />
                              <span>View order details</span>
                            </button>
                            {canMarkPaid && (
                              <button type="button" className="mha-menu-item" role="menuitem" onClick={() => markPaid(o)}>
                                <CheckIcon />
                                <span>Mark as Paid</span>
                              </button>
                            )}
                            {canShiprocket && (
                              <button
                                type="button"
                                className="mha-menu-item"
                                role="menuitem"
                                disabled={shipBusyId === o.id}
                                onClick={() => shipViaShiprocket(o)}
                              >
                                <TruckIcon />
                                <span>{shipBusyId === o.id ? 'Booking…' : 'Ship via Shiprocket'}</span>
                              </button>
                            )}
                            {o.shiprocket?.trackingUrl && (
                              <a
                                href={o.shiprocket.trackingUrl}
                                target="_blank"
                                rel="noreferrer"
                                className="mha-menu-item"
                                role="menuitem"
                                style={{ textDecoration: 'none' }}
                                onClick={() => setOpenMenuId(null)}
                              >
                                <TruckIcon />
                                <span>Track Shipment</span>
                              </a>
                            )}
                            {canRefund && (
                              <button type="button" className="mha-menu-item" role="menuitem" onClick={() => processRefund(o)}>
                                <RefundIcon />
                                <span>Process Refund</span>
                              </button>
                            )}
                            {canCancel && (
                              <button
                                type="button"
                                className="mha-menu-item danger"
                                role="menuitem"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  if (confirm(`Cancel Order #${o.orderNumber}?`)) updateStatus(o.id, 'Cancelled');
                                }}
                              >
                                <CancelIcon />
                                <span>Cancel order</span>
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              }) : (
                <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--mut)' }}>No orders found.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}
    </>
  );
}
