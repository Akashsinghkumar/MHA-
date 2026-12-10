import React, { useEffect, useState } from 'react';
import { apiFetch } from '../api.js';

const EMPTY_FORM = {
  id: null,
  slug: '',
  title: '',
  tagline: '',
  description: '',
  promoCode: '',
  endDate: '',
  isActive: true,
  productIds: [],
  bannerFile: null,
  bannerImage: '',
};

function toSlug(val) {
  return String(val || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export default function OffersPage() {
  const [offers, setOffers] = useState([]);
  const [products, setProducts] = useState([]);
  const [form, setForm] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');
  const [prodSearch, setProdSearch] = useState('');

  async function load() {
    setLoading(true);
    setErr('');
    try {
      const [oRes, pRes] = await Promise.all([
        apiFetch('/admin/offers'),
        apiFetch('/products?limit=200'),
      ]);
      setOffers(oRes.offers || []);
      setProducts(pRes.products || []);
    } catch (e) {
      setErr(e.message || 'Failed to load offers.');
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  function startNew() {
    setMsg('');
    setErr('');
    setProdSearch('');
    setForm({ ...EMPTY_FORM });
  }

  function startEdit(o) {
    setMsg('');
    setErr('');
    setProdSearch('');
    setForm({
      id: o.id,
      slug: o.slug || '',
      title: o.title || '',
      tagline: o.tagline || '',
      description: o.description || '',
      promoCode: o.promoCode || '',
      endDate: o.endDate ? new Date(o.endDate).toISOString().slice(0, 10) : '',
      isActive: o.isActive !== false,
      productIds: (o.products || []).map((p) => Number(p.productId || p.product?.id)).filter(Boolean),
      bannerFile: null,
      bannerImage: o.bannerImage || '',
    });
  }

  function toggleProduct(pid) {
    const num = Number(pid);
    setForm((prev) => {
      if (!prev) return prev;
      const exists = prev.productIds.includes(num);
      return {
        ...prev,
        productIds: exists ? prev.productIds.filter((x) => x !== num) : [...prev.productIds, num],
      };
    });
  }

  async function saveOffer(e) {
    e.preventDefault();
    if (!form) return;
    setSaving(true);
    setErr('');
    setMsg('');
    try {
      const fd = new FormData();
      if (form.id) fd.set('id', String(form.id));
      fd.set('slug', form.slug || toSlug(form.title));
      fd.set('title', form.title.trim());
      fd.set('tagline', form.tagline.trim());
      fd.set('description', form.description.trim());
      fd.set('promoCode', form.promoCode.trim().toUpperCase());
      if (form.endDate) fd.set('endDate', form.endDate);
      fd.set('isActive', form.isActive ? 'true' : 'false');
      fd.set('productIds', JSON.stringify(form.productIds || []));
      if (form.bannerFile) {
        fd.set('banner', form.bannerFile);
      } else if (form.bannerImage) {
        fd.set('bannerImage', form.bannerImage);
      }

      await apiFetch('/admin/offers', {
        method: 'POST',
        body: fd,
      });
      setMsg(form.id ? `Offer "${form.title}" updated.` : `New offer "${form.title}" created.`);
      setForm(null);
      load();
    } catch (e2) {
      setErr(e2.message || 'Failed to save offer.');
    } finally {
      setSaving(false);
    }
  }

  async function deleteOffer(o) {
    if (!confirm(`Delete offer "${o.title}" (${o.slug})?`)) return;
    setErr('');
    setMsg('');
    try {
      const res = await apiFetch(`/admin/offers/${o.id}`, { method: 'DELETE' });
      setMsg(res.message || 'Offer deleted.');
      if (form?.id === o.id) setForm(null);
      load();
    } catch (e2) {
      setErr(e2.message || 'Failed to delete offer.');
    }
  }

  const filteredProducts = products.filter((p) => {
    const q = prodSearch.trim().toLowerCase();
    if (!q) return true;
    return String(p.name || '').toLowerCase().includes(q) || String(p.brand || '').toLowerCase().includes(q);
  });

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        <div>
          <h2 style={{ marginBottom: '4px' }}>Offers Management</h2>
          <p className="subtitle" style={{ marginBottom: 0 }}>Create, edit, or manage offer sections &amp; promo codes on the public store.</p>
        </div>
        <button type="button" className="btn" onClick={startNew}>
          + Add New Offer
        </button>
      </div>

      {err && <div className="err" style={{ marginTop: '12px' }}>{err}</div>}
      {msg && <p style={{ color: 'var(--teal)', fontWeight: 700, marginTop: '12px' }}>{msg}</p>}

      {form && (
        <form onSubmit={saveOffer} className="card-box" style={{ marginTop: '16px', borderColor: 'var(--teal)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', marginBottom: '12px' }}>
            <h3 style={{ margin: 0 }}>{form.id ? `Edit Offer: ${form.title}` : 'Add New Offer'}</h3>
            <button type="button" className="btn sm ghost" onClick={() => setForm(null)}>Close</button>
          </div>

          <div className="form-grid">
            <label>Offer Title
              <input
                required
                value={form.title}
                onChange={(e) => {
                  const title = e.target.value;
                  setForm((prev) => ({
                    ...prev,
                    title,
                    slug: prev.id ? prev.slug : toSlug(title),
                  }));
                }}
                placeholder="e.g. Festive Mega Sale"
              />
            </label>
            <label>Slug (URL Key)
              <input
                required
                value={form.slug}
                onChange={(e) => setForm({ ...form, slug: toSlug(e.target.value) })}
                placeholder="e.g. festive-mega-sale"
              />
            </label>
            <label>Tagline / Badge
              <input
                value={form.tagline}
                onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                placeholder="e.g. LIMITED TIME DEAL"
              />
            </label>
            <label>Promo Code (Optional)
              <input
                value={form.promoCode}
                onChange={(e) => setForm({ ...form, promoCode: e.target.value.toUpperCase() })}
                placeholder="e.g. MHA20"
              />
            </label>
            <label>End Date (Optional)
              <input
                type="date"
                value={form.endDate}
                onChange={(e) => setForm({ ...form, endDate: e.target.value })}
              />
            </label>
            <label>Status
              <select
                value={form.isActive ? 'true' : 'false'}
                onChange={(e) => setForm({ ...form, isActive: e.target.value === 'true' })}
              >
                <option value="true">Active (Visible on Store)</option>
                <option value="false">Inactive (Hidden)</option>
              </select>
            </label>
            <label>Banner Image (Optional)
              <input
                type="file"
                accept="image/*"
                onChange={(e) => setForm({ ...form, bannerFile: e.target.files?.[0] || null })}
              />
            </label>
            <label>Description
              <input
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="Short offer summary for customers"
              />
            </label>
          </div>

          <div style={{ marginTop: '14px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '8px' }}>
              <strong style={{ fontSize: '13px' }}>
                Select Products for This Offer ({form.productIds.length} selected)
              </strong>
              <input
                type="text"
                value={prodSearch}
                onChange={(e) => setProdSearch(e.target.value)}
                placeholder="Search products…"
                style={{ width: '220px', padding: '6px 10px', fontSize: '12.5px' }}
              />
            </div>
            <div style={{ maxHeight: '210px', overflowY: 'auto', border: '1px solid var(--ln)', borderRadius: '8px', padding: '10px', display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(220px, 1fr))', gap: '8px', background: 'var(--sf)' }}>
              {filteredProducts.map((p) => {
                const checked = form.productIds.includes(Number(p.id));
                return (
                  <label key={p.id} style={{ display: 'flex', alignItems: 'center', gap: '8px', margin: 0, fontSize: '12.5px', fontWeight: 500, cursor: 'pointer' }}>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => toggleProduct(p.id)}
                      style={{ width: '16px', height: '16px', flexShrink: 0 }}
                    />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{p.name}</span>
                  </label>
                );
              })}
            </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', marginTop: '14px' }}>
            <button type="submit" className="btn teal" disabled={saving}>
              {saving ? 'Saving…' : form.id ? 'Save Offer Changes' : 'Create Offer'}
            </button>
            <button type="button" className="btn ghost" onClick={() => setForm(null)}>Cancel</button>
          </div>
        </form>
      )}

      {loading && <p style={{ color: 'var(--mut)', fontSize: '13px', marginTop: '14px' }}>Loading offers…</p>}

      <div className="table-wrap" style={{ marginTop: '16px' }}>
        <table>
          <thead><tr><th>Slug</th><th>Title</th><th>Promo Code</th><th>Products</th><th>Status</th><th>Actions</th></tr></thead>
          <tbody>
            {offers.length ? offers.map((o) => (
              <tr key={o.id}>
                <td><code>{o.slug}</code></td>
                <td>
                  <b>{o.title}</b>
                  {o.tagline && <div><small style={{ color: 'var(--mut)' }}>{o.tagline}</small></div>}
                </td>
                <td>{o.promoCode ? <span className="badge">{o.promoCode}</span> : '—'}</td>
                <td>{o.products?.length || 0} items</td>
                <td>
                  <span className="badge" style={{ background: o.isActive ? '#dcfce7' : '#fee2e2', color: o.isActive ? '#166534' : '#b91c1c' }}>
                    {o.isActive ? 'Active' : 'Inactive'}
                  </span>
                </td>
                <td style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                  <button type="button" className="btn sm teal" onClick={() => startEdit(o)}>Edit</button>
                  <button type="button" className="btn sm danger" onClick={() => deleteOffer(o)}>Delete</button>
                </td>
              </tr>
            )) : (
              <tr><td colSpan={6} style={{ textAlign: 'center', color: 'var(--mut)' }}>No offers found. Click "+ Add New Offer" to create one.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </>
  );
}
