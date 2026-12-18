import React, { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as XLSX from 'xlsx';
import { apiFetch } from '../api.js';

const inr = (n) => '₹' + Math.round(Number(n) || 0).toLocaleString('en-IN');
const HOME_TAGS = ['Best Sellers', 'New Arrivals', 'Top Rated', 'Popular Items'];

const isLocalhost =
  typeof window !== 'undefined' && ['localhost', '127.0.0.1'].includes(window.location.hostname);
const API_ORIGIN =
  (import.meta.env.VITE_API_URL || '').replace(/\/api\/?$/, '').replace(/\/+$/, '') ||
  (isLocalhost ? 'http://127.0.0.1:5000' : 'https://mha-production-c977c1c9.up.railway.app');
const PUBLIC_ORIGIN =
  (import.meta.env.VITE_PUBLIC_SITE_URL || '').replace(/\/+$/, '') ||
  (isLocalhost ? 'http://127.0.0.1:5174' : 'https://melodious-passion-production-30694a3f.up.railway.app');

function resolveImg(url) {
  if (!url) return '';
  if (url.startsWith('http://') || url.startsWith('https://') || url.startsWith('blob:')) return url;
  if (url.startsWith('/uploads/')) return `${API_ORIGIN}${url}`;
  const clean = url.replace(/^\/+/, '');
  if (clean.startsWith('image/')) return `${PUBLIC_ORIGIN}/${clean}`;
  return `${API_ORIGIN}/${clean}`;
}

function isVideoMedia(url) {
  const clean = String(url || '').toLowerCase();
  return /\.(mp4|webm|mov)(\?|$)/.test(clean) || clean.includes('/video/upload/');
}

function toSlug(val) {
  return String(val || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

const EMPTY_FORM = {
  name: '',
  categoryId: '',
  subcategory: '',
  brand: 'MHA',
  actualPrice: '',
  offerPrice: '',
  rating: '4.5',
  stock: '50',
  description: '',
  showInStore: true,
  existingImageUrl: '',
};

const MegaphoneIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="m3 11 18-5v12L3 14v-3z" />
    <path d="M11.6 16.8a3 3 0 1 1-5.8-1.6" />
  </svg>
);

const EyeIcon = ({ off }) =>
  off ? (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M17.94 17.94A10.94 10.94 0 0 1 12 20c-7 0-11-8-11-8a21.77 21.77 0 0 1 5.06-6.94" />
      <path d="M9.9 4.24A10.94 10.94 0 0 1 12 4c7 0 11 8 11 8a21.8 21.8 0 0 1-2.16 3.19" />
      <line x1="1" y1="1" x2="23" y2="23" />
    </svg>
  ) : (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8Z" />
      <circle cx="12" cy="12" r="3" />
    </svg>
  );

const DotsIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
    <circle cx="5" cy="12" r="1.8" />
    <circle cx="12" cy="12" r="1.8" />
    <circle cx="19" cy="12" r="1.8" />
  </svg>
);

const EditIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M12 20h9" />
    <path d="M16.5 3.5a2.12 2.12 0 1 1 3 3L7 19l-4 1 1-4Z" />
  </svg>
);

const DuplicateIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <rect x="9" y="9" width="13" height="13" rx="2" />
    <path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1" />
  </svg>
);

const TrashIcon = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <polyline points="3 6 5 6 21 6" />
    <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2" />
  </svg>
);

export default function ProductsPage() {
  const navigate = useNavigate();
  const [products, setProducts] = useState([]);
  const [trashedProducts, setTrashedProducts] = useState([]);
  const [listTab, setListTab] = useState('active'); // 'active' | 'trash'
  const [categories, setCategories] = useState([]);
  const [editorOpen, setEditorOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY_FORM);
  const [selectedTags, setSelectedTags] = useState([]);
  const [imageFile, setImageFile] = useState(null);
  const [extraImageFiles, setExtraImageFiles] = useState([]);
  const [videoFile, setVideoFile] = useState(null);
  const [videoPreviewUrl, setVideoPreviewUrl] = useState('');
  const [keptMediaUrls, setKeptMediaUrls] = useState([]);
  const [previewUrl, setPreviewUrl] = useState('');
  const [previewIsVideo, setPreviewIsVideo] = useState(false);
  const [mediaMenuOpen, setMediaMenuOpen] = useState(false);
  const [heroMenuOpen, setHeroMenuOpen] = useState(false);
  const [newMenuOpen, setNewMenuOpen] = useState(false);
  const [bulkOpen, setBulkOpen] = useState(false);
  const [bulkRows, setBulkRows] = useState([]);
  const [bulkFileName, setBulkFileName] = useState('');
  const [bulkBusy, setBulkBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [search, setSearch] = useState('');
  const [selectedIds, setSelectedIds] = useState([]);
  const [openMenuId, setOpenMenuId] = useState(null);
  const [promotingProduct, setPromotingProduct] = useState(null);
  const [promoteTags, setPromoteTags] = useState([]);
  const [promoteBusy, setPromoteBusy] = useState(false);
  const menuWrapRef = useRef(null);
  const mediaMenuRef = useRef(null);
  const heroMenuRef = useRef(null);
  const newMenuRef = useRef(null);
  const imageInputRef = useRef(null);
  const replaceMainInputRef = useRef(null);
  const videoInputRef = useRef(null);

  const [showNewCat, setShowNewCat] = useState(false);
  const [newCatName, setNewCatName] = useState('');
  const [catBusy, setCatBusy] = useState(false);

  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  async function load() {
    try {
      const [pRes, tRes, cRes] = await Promise.all([
        apiFetch('/admin/products?limit=200'),
        apiFetch('/admin/products/trash').catch(() => ({ products: [] })),
        apiFetch('/categories'),
      ]);
      setProducts(pRes.products || []);
      setTrashedProducts(tRes.products || []);
      setCategories(cRes.categories || []);
    } catch (e) {
      setErr(e.message || 'Failed to load products');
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
      if (mediaMenuRef.current && !mediaMenuRef.current.contains(e.target)) {
        setMediaMenuOpen(false);
      }
      if (heroMenuRef.current && !heroMenuRef.current.contains(e.target)) {
        setHeroMenuOpen(false);
      }
      if (newMenuRef.current && !newMenuRef.current.contains(e.target)) {
        setNewMenuOpen(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    return () => {
      if (previewUrl && previewUrl.startsWith('blob:')) {
        URL.revokeObjectURL(previewUrl);
      }
    };
  }, [previewUrl]);

  function openNewProduct() {
    setErr('');
    setMsg('');
    setEditing(null);
    setForm({ ...EMPTY_FORM, categoryId: String(categories[0]?.id || '') });
    setSelectedTags([]);
    setImageFile(null);
    setExtraImageFiles([]);
    setVideoFile(null);
    setVideoPreviewUrl('');
    setKeptMediaUrls([]);
    setPreviewUrl('');
    setPreviewIsVideo(false);
    setMediaMenuOpen(false);
    setHeroMenuOpen(false);
    setShowNewCat(false);
    setEditorOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function startEdit(p) {
    setErr('');
    setMsg('');
    setEditing(p);
    setForm({
      name: p.name || '',
      categoryId: String(p.categoryId || p.category?.id || categories[0]?.id || ''),
      subcategory: p.subcategory || '',
      brand: p.brand || 'MHA',
      actualPrice: String(p.actualPrice ?? ''),
      offerPrice: String(p.offerPrice ?? ''),
      rating: String(p.rating ?? 4.5),
      stock: String(p.stock ?? 50),
      description: p.description || '',
      showInStore: p.isActive !== false,
      existingImageUrl: p.imageUrl || '',
    });
    setSelectedTags(Array.isArray(p.tags) ? p.tags : []);
    setImageFile(null);
    setExtraImageFiles([]);
    setVideoFile(null);
    setVideoPreviewUrl('');
    setKeptMediaUrls(Array.isArray(p.images) ? p.images.map((m) => m.imageUrl).filter(Boolean) : []);
    setPreviewUrl(resolveImg(p.imageUrl));
    setPreviewIsVideo(isVideoMedia(p.imageUrl));
    setMediaMenuOpen(false);
    setShowNewCat(false);
    setOpenMenuId(null);
    setEditorOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function startDuplicate(p) {
    setErr('');
    setMsg('');
    setEditing(null);
    setForm({
      name: `${p.name || 'Product'} (Copy)`,
      categoryId: String(p.categoryId || p.category?.id || categories[0]?.id || ''),
      subcategory: p.subcategory || '',
      brand: p.brand || 'MHA',
      actualPrice: String(p.actualPrice ?? ''),
      offerPrice: String(p.offerPrice ?? ''),
      rating: String(p.rating ?? 4.5),
      stock: String(p.stock ?? 50),
      description: p.description || '',
      showInStore: true,
      existingImageUrl: p.imageUrl || '',
    });
    setSelectedTags(Array.isArray(p.tags) ? p.tags : []);
    setImageFile(null);
    setExtraImageFiles([]);
    setVideoFile(null);
    setVideoPreviewUrl('');
    setKeptMediaUrls([]);
    setPreviewUrl(resolveImg(p.imageUrl));
    setPreviewIsVideo(isVideoMedia(p.imageUrl));
    setMediaMenuOpen(false);
    setShowNewCat(false);
    setOpenMenuId(null);
    setEditorOpen(true);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }

  function openPromote(p) {
    setOpenMenuId(null);
    setPromotingProduct(p);
    setPromoteTags(Array.isArray(p.tags) ? p.tags : []);
  }

  async function savePromoteTags() {
    if (!promotingProduct) return;
    setPromoteBusy(true);
    setErr('');
    setMsg('');
    try {
      await apiFetch(`/admin/products/${promotingProduct.id}`, {
        method: 'PUT',
        body: JSON.stringify({ tags: promoteTags }),
      });
      setMsg(`Updated promotion tags for "${promotingProduct.name}".`);
      setPromotingProduct(null);
      load();
    } catch (e) {
      setErr(e.message || 'Could not update promotion tags');
    } finally {
      setPromoteBusy(false);
    }
  }

  async function toggleStoreVisibility(p) {
    setOpenMenuId(null);
    setErr('');
    setMsg('');
    try {
      const nextActive = p.isActive === false;
      await apiFetch(`/admin/products/${p.id}`, {
        method: 'PUT',
        body: JSON.stringify({ isActive: nextActive }),
      });
      setMsg(`"${p.name}" is now ${nextActive ? 'visible in online store' : 'hidden from store'}.`);
      load();
    } catch (e) {
      setErr(e.message || 'Could not update visibility');
    }
  }

  function closeEditor() {
    setEditorOpen(false);
    setEditing(null);
    setImageFile(null);
    setExtraImageFiles([]);
    setVideoFile(null);
    setVideoPreviewUrl('');
    setKeptMediaUrls([]);
    setPreviewUrl('');
    setPreviewIsVideo(false);
    setMediaMenuOpen(false);
    setHeroMenuOpen(false);
    setShowNewCat(false);
  }

  function toggleTag(tag) {
    setSelectedTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]));
  }

  function handleImageSelect(e) {
    const files = Array.from(e.target.files || []);
    if (!files.length) return;
    setMediaMenuOpen(false);
    if (!imageFile && !form.existingImageUrl) {
      const [first, ...rest] = files;
      setImageFile(first);
      const url = URL.createObjectURL(first);
      setPreviewUrl(url);
      setPreviewIsVideo(false);
      if (rest.length) setExtraImageFiles((prev) => [...prev, ...rest]);
    } else {
      setExtraImageFiles((prev) => [...prev, ...files]);
      setPreviewUrl(URL.createObjectURL(files[0]));
      setPreviewIsVideo(false);
    }
    e.target.value = '';
  }

  function handleReplaceMainImage(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setMediaMenuOpen(false);
    setImageFile(file);
    setPreviewUrl(URL.createObjectURL(file));
    setPreviewIsVideo(false);
    e.target.value = '';
  }

  function handleVideoSelect(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setMediaMenuOpen(false);
    const vUrl = URL.createObjectURL(file);
    setVideoFile(file);
    setVideoPreviewUrl(vUrl);
    setPreviewUrl(vUrl);
    setPreviewIsVideo(true);
    e.target.value = '';
  }

  function downloadSampleTemplate() {
    const sampleData = [
      {
        Name: 'MHA Urban EV Pro Scooter',
        Category: 'EV Scooters',
        Subcategory: 'City Rider',
        Brand: 'MHA',
        ActualPrice: 89999,
        OfferPrice: 79999,
        Stock: 25,
        Rating: 4.8,
        Tags: 'New Arrivals, Best Sellers',
        ImageUrl: '/image/Sector.webp',
        Description: '110km range electric scooter with fast charging.',
      },
      {
        Name: 'Royal Comfort 3-Seater Sofa',
        Category: 'Furniture',
        Subcategory: 'Living Room',
        Brand: 'MHA',
        ActualPrice: 24999,
        OfferPrice: 18999,
        Stock: 15,
        Rating: 4.7,
        Tags: 'New Arrivals',
        ImageUrl: '/image/Sofa.webp',
        Description: 'Premium solid wood frame sofa with velvet upholstery.',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Products');
    XLSX.writeFile(wb, 'mha-bulk-products-template.xlsx');
  }

  async function handleBulkFileChange(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setErr('');
    setMsg('');
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array' });
      const firstSheet = wb.SheetNames[0];
      if (!firstSheet) throw new Error('No sheet found in file.');
      const rawRows = XLSX.utils.sheet_to_json(wb.Sheets[firstSheet], { defval: '' });
      const pick = (obj, keys) => {
        const lowerMap = {};
        for (const [k, v] of Object.entries(obj)) {
          lowerMap[String(k).trim().toLowerCase().replace(/[\s_-]+/g, '')] = v;
        }
        for (const k of keys) {
          if (lowerMap[k] !== undefined && String(lowerMap[k]).trim() !== '') return lowerMap[k];
        }
        return '';
      };

      const parsed = rawRows
        .map((r) => ({
          name: String(pick(r, ['name', 'productname', 'title'])).trim(),
          category: String(pick(r, ['category', 'categoryname', 'productcategory']) || 'Electronics').trim(),
          subcategory: String(pick(r, ['subcategory', 'subcat', 'type']) || 'General').trim(),
          brand: String(pick(r, ['brand']) || 'MHA').trim(),
          actualPrice: Number(pick(r, ['actualprice', 'mrp', 'compareprice', 'price']) || 0),
          offerPrice: Number(pick(r, ['offerprice', 'sellingprice', 'saleprice', 'price', 'actualprice']) || 0),
          stock: Number(pick(r, ['stock', 'qty', 'quantity']) || 50),
          rating: Number(pick(r, ['rating']) || 4.5),
          tags: String(pick(r, ['tags', 'hometags', 'ribbon']) || 'New Arrivals').trim(),
          imageUrl: String(pick(r, ['imageurl', 'image', 'photo']) || '').trim(),
          description: String(pick(r, ['description', 'desc', 'details']) || '').trim(),
        }))
        .filter((r) => r.name);

      if (!parsed.length) {
        throw new Error('No valid product rows found. Ensure your file has a "Name" and "OfferPrice" column.');
      }
      setBulkFileName(file.name);
      setBulkRows(parsed);
    } catch (error) {
      setErr(error.message || 'Could not parse CSV/Excel file.');
      setBulkRows([]);
      setBulkFileName('');
    } finally {
      e.target.value = '';
    }
  }

  async function submitBulkImport() {
    if (!bulkRows.length) return;
    setBulkBusy(true);
    setErr('');
    setMsg('');
    try {
      const res = await apiFetch('/admin/products/bulk', {
        method: 'POST',
        body: JSON.stringify({ products: bulkRows }),
      });
      setMsg(res.message || `Imported ${res.createdCount || 0} products.`);
      setBulkOpen(false);
      setBulkRows([]);
      setBulkFileName('');
      load();
    } catch (error) {
      setErr(error.message || 'Bulk product import failed.');
    } finally {
      setBulkBusy(false);
    }
  }

  async function handleCreateCategory(e) {
    e.preventDefault();
    const clean = newCatName.trim();
    if (!clean) return;
    setCatBusy(true);
    setErr('');
    try {
      const res = await apiFetch('/admin/categories', {
        method: 'POST',
        body: JSON.stringify({ name: clean, slug: toSlug(clean), sortOrder: categories.length + 1 }),
      });
      if (res?.category) {
        setCategories((prev) => [...prev, res.category]);
        setForm((prev) => ({ ...prev, categoryId: String(res.category.id) }));
      }
      setNewCatName('');
      setShowNewCat(false);
      setMsg(`Category "${clean}" created.`);
    } catch (error) {
      setErr(error.message || 'Could not create category');
    } finally {
      setCatBusy(false);
    }
  }

  async function handleSave(e) {
    e.preventDefault();
    setErr('');
    setMsg('');
    if (!form.name.trim() || !form.subcategory.trim()) {
      setErr('Product Name and Subcategory are required.');
      return;
    }
    setSaving(true);
    try {
      const fd = new FormData();
      fd.set('name', form.name.trim());
      fd.set('categoryId', String(form.categoryId || categories[0]?.id || ''));
      fd.set('subcategory', form.subcategory.trim());
      fd.set('brand', form.brand.trim() || 'MHA');
      fd.set('actualPrice', String(form.actualPrice));
      fd.set('offerPrice', String(form.offerPrice));
      fd.set('rating', String(form.rating || 4.5));
      fd.set('stock', String(form.stock || 50));
      fd.set('description', form.description.trim());
      fd.set('tags', JSON.stringify(selectedTags));
      fd.set('isActive', form.showInStore ? 'true' : 'false');
      if (imageFile) {
        fd.set('image', imageFile);
      } else if (form.existingImageUrl && form.existingImageUrl !== editing?.imageUrl) {
        fd.set('imageUrl', form.existingImageUrl);
      } else if (!editing && form.existingImageUrl) {
        fd.set('imageUrl', form.existingImageUrl);
      }
      extraImageFiles.forEach((f) => fd.append('extraImages', f));
      if (videoFile) {
        fd.set('video', videoFile);
      }
      if (editing) {
        fd.set('keepMediaUrls', JSON.stringify(keptMediaUrls));
      }

      if (editing) {
        await apiFetch(`/admin/products/${editing.id}`, { method: 'PUT', body: fd });
        setMsg(`Updated "${form.name.trim()}" in database!`);
      } else {
        await apiFetch('/admin/products', { method: 'POST', body: fd });
        setMsg(`Added new product "${form.name.trim()}" to database!`);
      }
      closeEditor();
      load();
    } catch (error) {
      setErr(error.message || 'Could not save product');
    } finally {
      setSaving(false);
    }
  }

  async function handleRemove(id) {
    setOpenMenuId(null);
    if (!confirm('Move this product to Trash? You can recover it later from Trash.')) return;
    await apiFetch(`/admin/products/${id}`, { method: 'DELETE' });
    setSelectedIds((prev) => prev.filter((x) => x !== id));
    setMsg('Product moved to Trash.');
    load();
  }

  async function handleRestore(p) {
    setErr('');
    setMsg('');
    try {
      const res = await apiFetch(`/admin/products/${p.id}/restore`, { method: 'POST' });
      setMsg(res.message || `Recovered "${p.name}".`);
      load();
    } catch (e) {
      setErr(e.message || 'Could not recover product');
    }
  }

  async function handlePermanentDelete(p) {
    if (!confirm(`Permanently delete "${p.name}"? This cannot be undone.`)) return;
    setErr('');
    setMsg('');
    try {
      const res = await apiFetch(`/admin/products/${p.id}/permanent`, { method: 'DELETE' });
      setMsg(res.message || `Permanently deleted "${p.name}".`);
      load();
    } catch (e) {
      setErr(e.message || 'Could not permanently delete product');
    }
  }

  async function handleEmptyTrash() {
    if (!trashedProducts.length) return;
    if (!confirm(`Permanently delete all ${trashedProducts.length} trashed product(s) from database?`)) return;
    setErr('');
    setMsg('');
    try {
      const results = await Promise.allSettled(
        trashedProducts.map((p) => apiFetch(`/admin/products/${p.id}/permanent`, { method: 'DELETE' }))
      );
      const ok = results.filter((r) => r.status === 'fulfilled').length;
      const failed = results.length - ok;
      setMsg(
        `Deleted ${ok} product(s) permanently from database.${failed ? ` (${failed} kept because they have past orders.)` : ''}`
      );
      load();
    } catch (e) {
      setErr(e.message || 'Could not empty trash');
    }
  }

  async function handleBulkRemove() {
    if (!selectedIds.length) return;
    if (!confirm(`Deactivate ${selectedIds.length} selected product(s)?`)) return;
    setErr('');
    setMsg('');
    try {
      await Promise.all(selectedIds.map((id) => apiFetch(`/admin/products/${id}`, { method: 'DELETE' })));
      setMsg(`Deactivated ${selectedIds.length} product(s).`);
      setSelectedIds([]);
      load();
    } catch (e) {
      setErr(e.message || 'Bulk delete failed');
    }
  }

  const actualNum = Number(form.actualPrice) || 0;
  const offerNum = Number(form.offerPrice) || 0;
  const savingsAmt = actualNum > offerNum && offerNum > 0 ? actualNum - offerNum : 0;
  const discountPct = actualNum > 0 && offerNum > 0 && actualNum > offerNum
    ? Math.round(((actualNum - offerNum) / actualNum) * 100)
    : 0;
  const primaryRibbon = selectedTags[0] || '';

  const filteredProducts = products.filter((p) => {
    const q = search.trim().toLowerCase();
    if (!q) return true;
    return (
      String(p.name || '').toLowerCase().includes(q) ||
      String(p.category?.name || '').toLowerCase().includes(q) ||
      String(p.subcategory || '').toLowerCase().includes(q)
    );
  });

  return (
    <>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '12px' }}>
        <div>
          <h2 style={{ marginBottom: '4px' }}>Product Management</h2>
          <p className="subtitle" style={{ marginBottom: 0 }}>
            {products.length} products in database. Add, edit, and organize store products.
          </p>
        </div>
        {!editorOpen && (
          <div style={{ position: 'relative' }} ref={newMenuRef}>
            <button
              type="button"
              className="btn"
              onClick={() => setNewMenuOpen((prev) => !prev)}
            >
              + New Product ▾
            </button>
            {newMenuOpen && (
              <div className="mha-menu-pop" role="menu" style={{ minWidth: '220px' }}>
                <button
                  type="button"
                  className="mha-menu-item"
                  role="menuitem"
                  onClick={() => {
                    setNewMenuOpen(false);
                    setBulkOpen(false);
                    openNewProduct();
                  }}
                >
                  <span>+ Single Product</span>
                </button>
                <button
                  type="button"
                  className="mha-menu-item"
                  role="menuitem"
                  onClick={() => {
                    setNewMenuOpen(false);
                    setBulkOpen(true);
                  }}
                >
                  <span>Bulk Add (CSV / Excel)</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>

      {msg && <div className="cms-toast-bar">{msg}</div>}
      {err && <div className="err" style={{ marginBottom: '14px' }}>{err}</div>}

      {bulkOpen && !editorOpen && (
        <div className="card-box" style={{ borderColor: 'var(--brand)', marginBottom: '18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
            <div>
              <h3 style={{ margin: 0, color: 'var(--brand)' }}>Bulk Add Products (CSV / Excel)</h3>
              <small style={{ color: 'var(--mut)' }}>
                Upload `.csv`, `.xlsx`, or `.xls` — products auto-map to their Category &amp; appear on the Public Website.
              </small>
            </div>
            <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
              <button type="button" className="btn sm teal" onClick={downloadSampleTemplate}>
                Download Excel Template
              </button>
              <button
                type="button"
                className="btn sm ghost"
                onClick={() => {
                  setBulkOpen(false);
                  setBulkRows([]);
                  setBulkFileName('');
                }}
              >
                Close
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap', marginBottom: '12px' }}>
            <label className="btn sm" style={{ display: 'inline-flex', alignItems: 'center', cursor: 'pointer', margin: 0 }}>
              <input
                type="file"
                accept=".csv,.xlsx,.xls"
                style={{ display: 'none' }}
                onChange={handleBulkFileChange}
              />
              <span>{bulkFileName ? `Change File (${bulkFileName})` : 'Choose CSV / Excel File'}</span>
            </label>
            {bulkRows.length > 0 && (
              <button type="button" className="btn sm teal" disabled={bulkBusy} onClick={submitBulkImport}>
                {bulkBusy ? 'Importing…' : `Import ${bulkRows.length} Products to Database`}
              </button>
            )}
          </div>

          {bulkRows.length > 0 && (
            <div className="table-wrap" style={{ maxHeight: '260px', overflowY: 'auto' }}>
              <table>
                <thead>
                  <tr><th>#</th><th>Name</th><th>Category</th><th>Subcategory</th><th>MRP</th><th>Offer Price</th><th>Stock</th><th>Tags</th></tr>
                </thead>
                <tbody>
                  {bulkRows.map((r, i) => (
                    <tr key={`${r.name}-${i}`}>
                      <td>{i + 1}</td>
                      <td><b>{r.name}</b></td>
                      <td>{r.category}</td>
                      <td>{r.subcategory}</td>
                      <td>{inr(r.actualPrice)}</td>
                      <td><b>{inr(r.offerPrice)}</b></td>
                      <td>{r.stock}</td>
                      <td><small>{r.tags}</small></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {editorOpen && (
        <form onSubmit={handleSave} className="mha-prod-shell" style={{ marginBottom: '22px' }}>
          <div className="mha-prod-hero">
            <div className="mha-prod-hero-bg-wrap">
              {(previewUrl && !previewIsVideo ? previewUrl : resolveImg(form.existingImageUrl)) && (
                <img
                  className="mha-prod-hero-bg-img"
                  src={previewUrl && !previewIsVideo ? previewUrl : resolveImg(form.existingImageUrl)}
                  alt=""
                />
              )}
              <div className="mha-prod-hero-scrim" />
            </div>
            <div className="mha-prod-hero-left">
              <div className="mha-prod-crumb">
                <button type="button" onClick={closeEditor}>Products</button>
                <span>›</span>
                <span>{form.name.trim() || (editing ? `Product #${editing.id}` : 'Untitled Product')}</span>
              </div>
              <h2 className="mha-prod-hero-title">
                {form.name.trim() || (editing ? `Edit Product #${editing.id}` : 'Add New Product')}
              </h2>
            </div>
            <div className="mha-prod-hero-actions" ref={heroMenuRef}>
              {editing && (
                <div style={{ position: 'relative' }}>
                  <button
                    type="button"
                    className="mha-hero-dots-btn"
                    title="Product actions"
                    aria-label="Product actions"
                    onClick={() => setHeroMenuOpen((prev) => !prev)}
                  >
                    <DotsIcon />
                  </button>
                  {heroMenuOpen && (
                    <div className="mha-menu-pop" role="menu">
                      <button
                        type="button"
                        className="mha-menu-item"
                        role="menuitem"
                        onClick={() => {
                          setHeroMenuOpen(false);
                          startDuplicate(editing);
                        }}
                      >
                        <DuplicateIcon />
                        <span>Duplicate</span>
                      </button>
                      <button
                        type="button"
                        className="mha-menu-item danger"
                        role="menuitem"
                        onClick={() => {
                          setHeroMenuOpen(false);
                          handleRemove(editing.id);
                          closeEditor();
                        }}
                      >
                        <TrashIcon />
                        <span>Delete</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
              <button type="button" className="mha-pill-cancel" onClick={closeEditor}>
                Cancel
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
                  <h3>Images and videos</h3>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <small style={{ color: 'var(--mut)' }}>Main + up to 8 angle images · Videos (MP4/WebM up to 25MB)</small>
                    {(imageFile || form.existingImageUrl) && (
                      <button
                        type="button"
                        className="btn sm ghost"
                        style={{ padding: '4px 10px', fontSize: '12px' }}
                        onClick={() => replaceMainInputRef.current?.click()}
                      >
                        Change Main Image
                      </button>
                    )}
                  </div>
                </div>
                <div className="mha-media-row">
                  <div className="mha-media-main">
                    {previewUrl ? (
                      previewIsVideo ? (
                        <video
                          src={previewUrl}
                          controls
                          playsInline
                          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                        />
                      ) : (
                        <img src={previewUrl} alt={form.name || 'Product preview'} />
                      )
                    ) : (
                      <span style={{ color: 'var(--mut)', fontSize: '12.5px', textAlign: 'center', padding: '12px' }}>
                        No media selected
                      </span>
                    )}
                  </div>

                  {(imageFile || form.existingImageUrl) && (
                    <div
                      className={`mha-media-thumb ${previewUrl === (imageFile ? previewUrl : resolveImg(form.existingImageUrl)) && !previewIsVideo ? 'active' : ''}`}
                      onClick={() => {
                        setPreviewUrl(imageFile ? URL.createObjectURL(imageFile) : resolveImg(form.existingImageUrl));
                        setPreviewIsVideo(false);
                      }}
                    >
                      <img src={imageFile ? URL.createObjectURL(imageFile) : resolveImg(form.existingImageUrl)} alt="Main thumbnail" />
                      <button
                        type="button"
                        className="mha-media-remove"
                        title="Remove main image"
                        onClick={(e) => {
                          e.stopPropagation();
                          setImageFile(null);
                          setForm((prev) => ({ ...prev, existingImageUrl: '' }));
                          setPreviewUrl('');
                          setPreviewIsVideo(false);
                        }}
                      >
                        ✕
                      </button>
                    </div>
                  )}

                  {keptMediaUrls.map((rawUrl, i) => {
                    const resolved = resolveImg(rawUrl);
                    const vid = isVideoMedia(rawUrl);
                    return (
                      <div
                        key={`${rawUrl}-${i}`}
                        className={`mha-media-thumb ${previewUrl === resolved ? 'active' : ''}`}
                        onClick={() => {
                          setPreviewUrl(resolved);
                          setPreviewIsVideo(vid);
                        }}
                      >
                        {vid ? (
                          <div style={{ width: '100%', height: '100%', background: '#1e293b', color: '#fff', display: 'grid', placeItems: 'center', fontSize: '11px', fontWeight: 700 }}>
                            ▶ Video
                          </div>
                        ) : (
                          <img src={resolved} alt={`Media ${i + 1}`} />
                        )}
                        <button
                          type="button"
                          className="mha-media-remove"
                          title="Remove"
                          onClick={(e) => {
                            e.stopPropagation();
                            setKeptMediaUrls((prev) => prev.filter((_, idx) => idx !== i));
                          }}
                        >
                          ✕
                        </button>
                      </div>
                    );
                  })}

                  {extraImageFiles.map((f, i) => {
                    const objUrl = URL.createObjectURL(f);
                    return (
                      <div
                        key={`extra-${f.name}-${i}`}
                        className="mha-media-thumb"
                        onClick={() => {
                          setPreviewUrl(objUrl);
                          setPreviewIsVideo(false);
                        }}
                      >
                        <img src={objUrl} alt={f.name} />
                        <button
                          type="button"
                          className="mha-media-remove"
                          title="Remove"
                          onClick={(e) => {
                            e.stopPropagation();
                            setExtraImageFiles((prev) => prev.filter((_, idx) => idx !== i));
                          }}
                        >
                          ✕
                        </button>
                      </div>
                    );
                  })}

                  {videoPreviewUrl && (
                    <div
                      className={`mha-media-thumb ${previewUrl === videoPreviewUrl ? 'active' : ''}`}
                      onClick={() => {
                        setPreviewUrl(videoPreviewUrl);
                        setPreviewIsVideo(true);
                      }}
                    >
                      <div style={{ width: '100%', height: '100%', background: '#1e293b', color: '#fff', display: 'grid', placeItems: 'center', fontSize: '11px', fontWeight: 700 }}>
                        ▶ Video
                      </div>
                      <button
                        type="button"
                        className="mha-media-remove"
                        title="Remove video"
                        onClick={(e) => {
                          e.stopPropagation();
                          setVideoFile(null);
                          setVideoPreviewUrl('');
                          setPreviewUrl(resolveImg(form.existingImageUrl));
                          setPreviewIsVideo(false);
                        }}
                      >
                        ✕
                      </button>
                    </div>
                  )}

                  <div className="mha-media-add-wrap" ref={mediaMenuRef}>
                    <button
                      type="button"
                      className="mha-media-add"
                      onClick={() => setMediaMenuOpen((prev) => !prev)}
                      title="Add image or video"
                    >
                      <span style={{ fontSize: '28px', lineHeight: 1, fontWeight: 400 }}>+</span>
                      <span>Add Media</span>
                    </button>

                    <input
                      ref={imageInputRef}
                      type="file"
                      accept="image/*"
                      multiple
                      style={{ display: 'none' }}
                      onChange={handleImageSelect}
                    />
                    <input
                      ref={replaceMainInputRef}
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={handleReplaceMainImage}
                    />
                    <input
                      ref={videoInputRef}
                      type="file"
                      accept="video/mp4,video/webm,video/quicktime"
                      style={{ display: 'none' }}
                      onChange={handleVideoSelect}
                    />

                    {mediaMenuOpen && (
                      <div className="mha-media-popover">
                        <button
                          type="button"
                          className="mha-media-choice"
                          onClick={() => imageInputRef.current?.click()}
                        >
                          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <rect x="3" y="3" width="18" height="18" rx="3" />
                            <circle cx="8.5" cy="8.5" r="1.5" />
                            <path d="m21 15-5-5L5 21" />
                          </svg>
                          <span>IMAGES</span>
                        </button>
                        <button
                          type="button"
                          className="mha-media-choice"
                          onClick={() => videoInputRef.current?.click()}
                        >
                          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                            <polygon points="23 7 16 12 23 17 23 7" />
                            <rect x="1" y="5" width="15" height="14" rx="2" ry="2" />
                          </svg>
                          <span>VIDEOS</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>
                <label style={{ marginTop: '12px' }}>
                  Or Paste Image URL (Optional)
                  <input
                    value={form.existingImageUrl || ''}
                    onChange={(e) => {
                      const nextUrl = e.target.value;
                      setImageFile(null);
                      setForm({ ...form, existingImageUrl: nextUrl });
                      setPreviewUrl(resolveImg(nextUrl));
                      setPreviewIsVideo(isVideoMedia(nextUrl));
                    }}
                    placeholder="https://... or /image/AllEle.webp"
                  />
                </label>
              </div>

              <div className="mha-card">
                <div className="mha-card-head">
                  <h3>Product info</h3>
                </div>
                <p className="mha-section-sub">BASIC INFO</p>
                <div className="form-grid">
                  <label>
                    Name
                    <input
                      required
                      value={form.name}
                      onChange={(e) => setForm({ ...form, name: e.target.value })}
                      placeholder="e.g. Royal Comfort 3-Seater Sofa"
                    />
                  </label>
                  <label>
                    Ribbon
                    <select
                      value={primaryRibbon}
                      onChange={(e) => {
                        const val = e.target.value;
                        if (!val) setSelectedTags([]);
                        else setSelectedTags((prev) => [val, ...prev.filter((t) => t !== val)]);
                      }}
                    >
                      <option value="">None</option>
                      {HOME_TAGS.map((tag) => (
                        <option key={tag} value={tag}>{tag}</option>
                      ))}
                    </select>
                  </label>
                  <label>
                    Subcategory
                    <input
                      required
                      value={form.subcategory}
                      onChange={(e) => setForm({ ...form, subcategory: e.target.value })}
                      placeholder="Living Room / Audio / City Rider"
                    />
                  </label>
                </div>
                <label style={{ marginTop: '12px' }}>
                  Description
                  <div className="mha-rte-bar" aria-hidden="true">
                    <span><b>B</b></span>
                    <span><i>I</i></span>
                    <span><u>U</u></span>
                    <span>• List</span>
                    <span>1. List</span>
                    <span>Align</span>
                  </div>
                  <textarea
                    rows="4"
                    className="mha-rte-textarea"
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                    placeholder="Write clear product details, dimensions, warranty & highlights…"
                  />
                </label>

                <hr style={{ border: 0, borderTop: '1px solid var(--ln)', margin: '16px 0 12px' }} />
                <p className="mha-section-sub">ADDITIONAL INFO SECTIONS</p>
                <div style={{ display: 'grid', gap: '8px', fontSize: '13px', color: 'var(--mut)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 10px', background: 'var(--bg)', borderRadius: '8px' }}>
                    <b style={{ color: 'var(--ink)' }}>Product Info</b>
                    <span>{form.brand || 'MHA'} · {form.subcategory || 'Standard Quality'}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 10px', background: 'var(--bg)', borderRadius: '8px' }}>
                    <b style={{ color: 'var(--ink)' }}>Shipping Info</b>
                    <span>Fast Dispatch from MHA Warehouse</span>
                  </div>
                </div>
              </div>

              <div className="mha-card">
                <div className="mha-card-head">
                  <h3>Pricing</h3>
                  {discountPct > 0 && (
                    <span className="badge" style={{ background: '#dcfce7', color: '#166534' }}>
                      {discountPct}% OFF
                    </span>
                  )}
                </div>
                <div className="form-grid">
                  <label>
                    Actual Price (MRP ₹)
                    <input
                      type="number"
                      required
                      value={form.actualPrice}
                      onChange={(e) => setForm({ ...form, actualPrice: e.target.value })}
                      placeholder="14999"
                    />
                  </label>
                  <label>
                    Offer Price (Selling ₹)
                    <input
                      type="number"
                      required
                      value={form.offerPrice}
                      onChange={(e) => setForm({ ...form, offerPrice: e.target.value })}
                      placeholder="9999"
                    />
                  </label>
                </div>
                <div className="mha-metric-3">
                  <div className="mha-metric-box">
                    <span>Compare Price (MRP)</span>
                    <strong>{inr(actualNum)}</strong>
                  </div>
                  <div className="mha-metric-box">
                    <span>Customer Savings</span>
                    <strong>{inr(savingsAmt)}</strong>
                  </div>
                  <div className="mha-metric-box">
                    <span>Discount</span>
                    <strong>{discountPct}%</strong>
                  </div>
                </div>
              </div>

              <div className="mha-card">
                <div className="mha-card-head">
                  <h3>Inventory and shipping</h3>
                </div>
                <div className="form-grid">
                  <label>
                    Status
                    <select
                      value={Number(form.stock || 0) > 0 ? 'in' : 'out'}
                      onChange={(e) =>
                        setForm({ ...form, stock: e.target.value === 'in' ? (Number(form.stock) > 0 ? form.stock : '50') : '0' })
                      }
                    >
                      <option value="in">In stock</option>
                      <option value="out">Out of stock</option>
                    </select>
                  </label>
                  <label>
                    SKU
                    <input
                      readOnly
                      value={editing ? `MHA-${String(editing.id).padStart(4, '0')}` : 'Auto-generated'}
                    />
                  </label>
                  <label>
                    Stock Quantity
                    <input
                      type="number"
                      value={form.stock}
                      onChange={(e) => setForm({ ...form, stock: e.target.value })}
                    />
                  </label>
                  <label>
                    Rating (0–5)
                    <input
                      type="number"
                      step="0.1"
                      min="0"
                      max="5"
                      value={form.rating}
                      onChange={(e) => setForm({ ...form, rating: e.target.value })}
                    />
                  </label>
                </div>
              </div>
            </div>

            <div className="mha-prod-side">
              <div className="mha-card">
                <div className="mha-card-head">
                  <h3>Visibility</h3>
                </div>
                <div className="mha-check-list">
                  <label className="mha-check-item">
                    <input
                      type="checkbox"
                      checked={form.showInStore}
                      onChange={(e) => setForm({ ...form, showInStore: e.target.checked })}
                    />
                    <span>Show in online store</span>
                  </label>
                  <hr style={{ border: 0, borderTop: '1px solid var(--ln)', margin: '4px 0' }} />
                  {HOME_TAGS.map((tag) => (
                    <label key={tag} className="mha-check-item">
                      <input
                        type="checkbox"
                        checked={selectedTags.includes(tag)}
                        onChange={() => toggleTag(tag)}
                      />
                      <span>{tag}</span>
                    </label>
                  ))}
                </div>
              </div>

              <div className="mha-card">
                <div className="mha-card-head">
                  <h3>Categories</h3>
                </div>
                <div className="mha-check-list">
                  {categories.map((c) => (
                    <label key={c.id} className="mha-check-item">
                      <input
                        type="radio"
                        name="mhaCategoryRadio"
                        checked={String(form.categoryId) === String(c.id)}
                        onChange={() => setForm({ ...form, categoryId: String(c.id) })}
                      />
                      <span>{c.name}</span>
                    </label>
                  ))}
                </div>

                {!showNewCat ? (
                  <button
                    type="button"
                    className="mha-cat-create-btn"
                    onClick={() => setShowNewCat(true)}
                  >
                    + Create Category
                  </button>
                ) : (
                  <div style={{ marginTop: '12px', display: 'flex', gap: '6px' }}>
                    <input
                      value={newCatName}
                      onChange={(e) => setNewCatName(e.target.value)}
                      placeholder="Category name"
                      style={{ padding: '7px 10px', fontSize: '13px' }}
                    />
                    <button
                      type="button"
                      className="btn sm teal"
                      disabled={catBusy}
                      onClick={handleCreateCategory}
                    >
                      Add
                    </button>
                    <button
                      type="button"
                      className="btn sm ghost"
                      onClick={() => { setShowNewCat(false); setNewCatName(''); }}
                    >
                      ✕
                    </button>
                  </div>
                )}
              </div>

              <div className="mha-card">
                <div className="mha-card-head">
                  <h3>Marketing &amp; SEO</h3>
                </div>
                <div className="mha-side-links">
                  <button type="button" className="mha-side-link" onClick={() => navigate('/offers')}>
                    <MegaphoneIcon />
                    <span>Create Coupon / Offer</span>
                  </button>
                  {editing && (
                    <button type="button" className="mha-side-link" onClick={() => openPromote(editing)}>
                      <EditIcon />
                      <span>Promote this product</span>
                    </button>
                  )}
                </div>
              </div>

              <div className="mha-card">
                <div className="mha-card-head">
                  <h3>Advanced</h3>
                </div>
                <label>
                  Fulfilled by
                  <input readOnly value="MHA Store (Self fulfilled)" />
                </label>
                <label>
                  Brand
                  <input
                    value={form.brand}
                    onChange={(e) => setForm({ ...form, brand: e.target.value })}
                    placeholder="MHA"
                  />
                </label>
              </div>

              <div className="mha-card">
                <div className="mha-card-head">
                  <h3>Product summary</h3>
                </div>
                <div className="mha-perf-grid">
                  <div>
                    <span>Selling Price</span>
                    <strong>{inr(offerNum)}</strong>
                  </div>
                  <div>
                    <span>Stock</span>
                    <strong>{form.stock || 0}</strong>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <div className="mha-bottom-bar">
            <button type="button" className="btn ghost" onClick={closeEditor}>
              Cancel
            </button>
            <button type="submit" className="btn" disabled={saving}>
              {saving ? 'Saving…' : 'Save'}
            </button>
          </div>
        </form>
      )}

      {!editorOpen && (
      <>

      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            className={`btn sm ${listTab === 'active' ? '' : 'ghost'}`}
            onClick={() => setListTab('active')}
          >
            All Products ({filteredProducts.length})
          </button>
          <button
            type="button"
            className={`btn sm ${listTab === 'trash' ? 'danger' : 'ghost'}`}
            onClick={() => setListTab('trash')}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
          >
            <TrashIcon />
            <span>Trash ({trashedProducts.length})</span>
          </button>
          {listTab === 'active' && selectedIds.length > 0 && (
            <button type="button" className="btn sm danger" onClick={handleBulkRemove}>
              Move Selected to Trash ({selectedIds.length})
            </button>
          )}
          {listTab === 'trash' && trashedProducts.length > 0 && (
            <button type="button" className="btn sm danger" onClick={handleEmptyTrash}>
              Empty Trash ({trashedProducts.length})
            </button>
          )}
        </div>
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search product, category…"
          style={{ width: '240px', padding: '7px 12px', fontSize: '13px' }}
        />
      </div>

      {promotingProduct && (
        <div className="card-box" style={{ borderColor: 'var(--brand)', marginBottom: '14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '10px', flexWrap: 'wrap', marginBottom: '10px' }}>
            <h4 style={{ margin: 0, color: 'var(--brand)' }}>Promote Product: {promotingProduct.name}</h4>
            <button type="button" className="btn sm ghost" onClick={() => setPromotingProduct(null)}>Close</button>
          </div>
          <p style={{ margin: '0 0 10px', fontSize: '13px', color: 'var(--mut)' }}>
            Select Home page showcase sections where this product should be promoted:
          </p>
          <div style={{ display: 'flex', gap: '14px', flexWrap: 'wrap', marginBottom: '12px' }}>
            {HOME_TAGS.map((tag) => (
              <label key={tag} className="mha-check-item" style={{ width: 'auto' }}>
                <input
                  type="checkbox"
                  checked={promoteTags.includes(tag)}
                  onChange={() =>
                    setPromoteTags((prev) => (prev.includes(tag) ? prev.filter((t) => t !== tag) : [...prev, tag]))
                  }
                />
                <span>{tag}</span>
              </label>
            ))}
          </div>
          <button type="button" className="btn sm teal" disabled={promoteBusy} onClick={savePromoteTags}>
            {promoteBusy ? 'Saving…' : 'Save Promotion'}
          </button>
        </div>
      )}

      {listTab === 'trash' ? (
        <div className="mha-list-wrap">
          <table className="mha-list-table">
            <thead>
              <tr>
                <th>Product</th>
                <th>Category</th>
                <th>Price</th>
                <th>Deleted On</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {trashedProducts
                .filter((p) => {
                  const q = search.trim().toLowerCase();
                  if (!q) return true;
                  return (
                    String(p.name || '').toLowerCase().includes(q) ||
                    String(p.category?.name || '').toLowerCase().includes(q)
                  );
                })
                .map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        {p.imageUrl && (
                          <img
                            src={resolveImg(p.imageUrl)}
                            alt={p.name}
                            style={{ width: '42px', height: '42px', borderRadius: '8px', objectFit: 'cover', flexShrink: 0, opacity: 0.75, border: '1px solid var(--ln)' }}
                          />
                        )}
                        <div>
                          <b style={{ display: 'block' }}>{p.name}</b>
                          <small style={{ color: 'var(--mut)' }}>{p.subcategory || p.brand || 'MHA'}</small>
                        </div>
                      </div>
                    </td>
                    <td>{p.category?.name || '—'}</td>
                    <td><b>{inr(p.offerPrice)}</b></td>
                    <td><small style={{ color: 'var(--mut)' }}>{p.updatedAt ? new Date(p.updatedAt).toLocaleString() : '—'}</small></td>
                    <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <button type="button" className="btn sm teal" onClick={() => handleRestore(p)}>
                        Recover
                      </button>{' '}
                      <button type="button" className="btn sm danger" onClick={() => handlePermanentDelete(p)}>
                        Delete Forever
                      </button>
                    </td>
                  </tr>
                ))}
              {trashedProducts.length === 0 && (
                <tr><td colSpan={5} style={{ textAlign: 'center', color: 'var(--mut)' }}>Trash is empty.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      ) : (
      <div className="mha-list-wrap" ref={menuWrapRef}>
        <table className="mha-list-table">
          <thead>
            <tr>
              <th style={{ width: '40px' }}>
                <input
                  type="checkbox"
                  className="mha-row-check"
                  aria-label="Select all products"
                  checked={filteredProducts.length > 0 && filteredProducts.every((p) => selectedIds.includes(p.id))}
                  onChange={(e) => {
                    if (e.target.checked) setSelectedIds(filteredProducts.map((p) => p.id));
                    else setSelectedIds([]);
                  }}
                />
              </th>
              <th>Name</th>
              <th>Category</th>
              <th>SKU</th>
              <th>Price</th>
              <th>Inventory</th>
              <th style={{ textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {filteredProducts.map((p, idx) => {
              const isChecked = selectedIds.includes(p.id);
              const isMenuOpen = openMenuId === p.id;
              const openUp = idx >= filteredProducts.length - 2 && filteredProducts.length > 3;
              const inStock = Number(p.stock || 0) > 0;
              return (
                <tr
                  key={p.id}
                  className="mha-row-clickable"
                  onClick={() => startEdit(p)}
                >
                  <td onClick={(e) => e.stopPropagation()}>
                    <input
                      type="checkbox"
                      className="mha-row-check"
                      aria-label={`Select ${p.name}`}
                      checked={isChecked}
                      onChange={(e) => {
                        if (e.target.checked) setSelectedIds((prev) => [...new Set([...prev, p.id])]);
                        else setSelectedIds((prev) => prev.filter((x) => x !== p.id));
                      }}
                    />
                  </td>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                      {p.imageUrl && (
                        <img
                          src={resolveImg(p.imageUrl)}
                          alt={p.name}
                          style={{ width: '44px', height: '44px', borderRadius: '8px', objectFit: 'cover', flexShrink: 0, border: '1px solid var(--ln)' }}
                        />
                      )}
                      <div>
                        <b style={{ display: 'block', lineHeight: 1.3 }}>{p.name}</b>
                        <small style={{ color: 'var(--mut)' }}>
                          {p.subcategory || p.brand || 'MHA'}
                          {Array.isArray(p.tags) && p.tags.length ? ` · ${p.tags.join(', ')}` : ''}
                        </small>
                      </div>
                    </div>
                  </td>
                  <td>{p.category?.name || 'Physical'}</td>
                  <td><code style={{ fontSize: '12.5px', color: 'var(--mut)' }}>MHA-{String(p.id).padStart(4, '0')}</code></td>
                  <td>
                    <b>{inr(p.offerPrice)}</b>{' '}
                    <small style={{ color: 'var(--mut)', textDecoration: 'line-through' }}>{inr(p.actualPrice)}</small>
                  </td>
                  <td>
                    <span style={{ color: inStock ? '#15803d' : '#dc2626', fontWeight: 700, fontSize: '13px' }}>
                      {inStock ? `In stock (${p.stock})` : 'Out of stock'}
                    </span>
                  </td>
                  <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                    <div className="mha-row-actions">
                      <button
                        type="button"
                        className="mha-icon-action"
                        title="Promote this product"
                        aria-label="Promote this product"
                        onClick={() => openPromote(p)}
                      >
                        <MegaphoneIcon />
                      </button>
                      <button
                        type="button"
                        className="mha-icon-action"
                        title={p.isActive === false ? 'Show in online store' : 'Visible in online store (click to hide)'}
                        aria-label="Toggle store visibility"
                        onClick={() => toggleStoreVisibility(p)}
                      >
                        <EyeIcon off={p.isActive === false} />
                      </button>
                      <button
                        type="button"
                        className={`mha-icon-action ${isMenuOpen ? 'open' : ''}`}
                        title="More actions"
                        aria-label="More actions"
                        onClick={() => setOpenMenuId(isMenuOpen ? null : p.id)}
                      >
                        <DotsIcon />
                      </button>

                      {isMenuOpen && (
                        <div className={`mha-menu-pop ${openUp ? 'up' : ''}`} role="menu">
                          <button type="button" className="mha-menu-item" role="menuitem" onClick={() => openPromote(p)}>
                            <MegaphoneIcon />
                            <span>Promote this product</span>
                          </button>
                          <button type="button" className="mha-menu-item" role="menuitem" onClick={() => startEdit(p)}>
                            <EditIcon />
                            <span>Edit product</span>
                          </button>
                          <button type="button" className="mha-menu-item" role="menuitem" onClick={() => startDuplicate(p)}>
                            <DuplicateIcon />
                            <span>Duplicate</span>
                          </button>
                          <button type="button" className="mha-menu-item danger" role="menuitem" onClick={() => handleRemove(p.id)}>
                            <TrashIcon />
                            <span>Delete</span>
                          </button>
                        </div>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      )}
      </>
      )}
    </>
  );
}
