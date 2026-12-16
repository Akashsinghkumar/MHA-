import React, { useEffect, useState } from 'react';
import { inr, useStore } from '../context/StoreContext.jsx';

function isVideoUrl(url) {
  const clean = String(url || '').toLowerCase();
  return /\.(mp4|webm|mov)(\?|$)/.test(clean) || clean.includes('/video/upload/');
}

export default function ProductModal() {
  const { selectedProduct, setSelectedProduct, addToCart } = useStore();
  const [activeMedia, setActiveMedia] = useState('');

  useEffect(() => {
    setActiveMedia(selectedProduct?.imageUrl || '');
  }, [selectedProduct]);

  if (!selectedProduct) return null;

  const p = selectedProduct;
  const mediaList = [p.imageUrl, ...(Array.isArray(p.images) ? p.images : [])].filter(Boolean);
  const currentMedia = activeMedia || p.imageUrl;
  const off = Math.round((1 - p.offerPrice / p.actualPrice) * 100);

  return (
    <div className="ov on" onClick={(e) => { if (e.target === e.currentTarget) setSelectedProduct(null); }}>
      <div className="md" role="dialog" aria-modal="true" aria-label="Product">
        <button className="x" type="button" onClick={() => setSelectedProduct(null)} aria-label="Close">×</button>
        <div className="pd">
          <div>
            <div className="im" style={{ background: p.accentColor }}>
              {isVideoUrl(currentMedia) ? (
                <video src={currentMedia} controls playsInline style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: '10px' }} />
              ) : (
                <img src={currentMedia} alt={p.name} />
              )}
            </div>
            {mediaList.length > 1 && (
              <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '10px' }}>
                {mediaList.map((m, idx) => (
                  <button
                    key={`${m}-${idx}`}
                    type="button"
                    onClick={() => setActiveMedia(m)}
                    style={{
                      width: '54px',
                      height: '54px',
                      padding: 0,
                      borderRadius: '8px',
                      overflow: 'hidden',
                      border: currentMedia === m ? '2px solid var(--bl)' : '1px solid var(--ln)',
                      background: '#fff',
                      position: 'relative',
                    }}
                  >
                    {isVideoUrl(m) ? (
                      <span style={{ display: 'grid', placeItems: 'center', width: '100%', height: '100%', background: '#1e293b', color: '#fff', fontSize: '11px', fontWeight: 700 }}>
                        ▶ Video
                      </span>
                    ) : (
                      <img src={m} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    )}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div>
            <h2 style={{ margin: '0 0 6px' }}>{p.name}</h2>
            <span className="rt">{p.rating} ★</span>
            <div className="pr" style={{ fontSize: '28px', margin: '10px 0' }}>
              {inr(p.offerPrice)}
              <s>{inr(p.actualPrice)}</s>
              <em>{off}% off</em>
            </div>
            {p.description && <p className="product-description">{p.description}</p>}
            <button
              className="btn"
              type="button"
              onClick={() => {
                addToCart(p.id);
                setSelectedProduct(null);
              }}
            >
              Add to cart
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
