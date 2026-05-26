import React, { useState, useEffect } from 'react';

const API = '/api';

export default function FontManager({ onClose, onFontInstalled, token }) {
  const [catalog, setCatalog]     = useState(null);
  const [loading, setLoading]     = useState(true);
  const [downloading, setDownloading] = useState(null);
  const [uploading, setUploading] = useState(false);
  const [msg, setMsg]             = useState('');
  const [search, setSearch]       = useState('');
  const [tab, setTab]             = useState('google'); // google | installed | upload

  const load = async () => {
    setLoading(true);
    try {
      const r = await fetch(`${API}/fonts/catalog`, { headers: { 'Authorization': `Bearer ${token}` } });
      setCatalog(await r.json());
    } catch { setMsg('Cannot reach backend'); }
    setLoading(false);
  };

  useEffect(() => { load(); }, []);

  const downloadFont = async (family, variant) => {
    const key = `${family}_${variant}`;
    setDownloading(key);
    setMsg('');
    try {
      const r  = await fetch(`${API}/fonts/download`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${token}` },
        body: JSON.stringify({ family, variant }),
      });
      const d = await r.json();
      if (r.ok) {
        setMsg(`✓ ${d.name} installed (${d.size_kb} KB)`);
        onFontInstalled && onFontInstalled(d.name);
        load();
      } else {
        setMsg(`✗ ${d.detail || 'Download failed'}`);
      }
    } catch { setMsg('Network error'); }
    setDownloading(null);
  };

  const uploadFont = async (file) => {
    setUploading(true);
    setMsg('');
    const fd = new FormData();
    fd.append('file', file);
    try {
      const r = await fetch(`${API}/fonts/upload`, { method: 'POST', body: fd });
      const d = await r.json();
      if (r.ok) {
        setMsg(`✓ ${d.name} uploaded (${d.size_kb} KB)`);
        onFontInstalled && onFontInstalled(d.name);
        load();
      } else {
        setMsg(`✗ ${d.detail || 'Upload failed'}`);
      }
    } catch { setMsg('Network error'); }
    setUploading(false);
  };

  const deleteFont = async (name) => {
    if (!window.confirm(`Delete font "${name}"?`)) return;
    await fetch(`${API}/fonts/${name}`, { method: 'DELETE', headers: { 'Authorization': `Bearer ${token}` } });
    load();
  };

  const googleFamilies = catalog
    ? Object.entries(catalog.google || {}).filter(([f]) =>
        f.toLowerCase().includes(search.toLowerCase()))
    : [];

  return (
    <div className="fm-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="fm-modal">
        <div className="fm-header">
          <span>🔤 Font Manager</span>
          <button className="fm-close" onClick={onClose}>✕</button>
        </div>

        <div className="fm-tabs">
          {['google', 'installed', 'upload'].map(t => (
            <button key={t} className={`fm-tab ${tab === t ? 'active' : ''}`}
              onClick={() => setTab(t)}>
              {t === 'google' ? '☁ Google Fonts' : t === 'installed' ? '📦 Installed' : '⬆ Upload'}
            </button>
          ))}
        </div>

        {msg && <div className={`fm-msg ${msg.startsWith('✓') ? 'ok' : 'err'}`}>{msg}</div>}

        {loading ? <div className="fm-loading">Loading catalog…</div> : (
          <>
            {tab === 'google' && (
              <div className="fm-body">
                <input className="fm-search" placeholder="Search fonts…"
                  value={search} onChange={e => setSearch(e.target.value)} />
                <div className="fm-list">
                  {googleFamilies.map(([family, variants]) => (
                    <div key={family} className="fm-family">
                      <div className="fm-family-name" style={{ fontFamily: family }}>{family}</div>
                      <div className="fm-variants">
                        {Object.keys(variants).map(variant => {
                          const key = `${family}_${variant}`;
                          const stem = `${family.replace(/ /g, '_')}_${variant}`;
                          const isInstalled = catalog?.installed?.some(f => f.name === stem);
                          return (
                            <button key={variant}
                              className={`fm-variant-btn ${isInstalled ? 'installed' : ''}`}
                              disabled={!!downloading || isInstalled}
                              onClick={() => downloadFont(family, variant)}>
                              {downloading === key ? '⏳' : isInstalled ? '✓' : '↓'} {variant}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {tab === 'installed' && (
              <div className="fm-body">
                <div className="fm-section-title">Built-in Fonts (always available)</div>
                <div className="fm-builtin-list">
                  {(catalog?.builtin || []).map(f => (
                    <span key={f} className="fm-builtin-chip">{f}</span>
                  ))}
                </div>
                <div className="fm-section-title" style={{ marginTop: 16 }}>Installed Custom Fonts</div>
                {(catalog?.installed || []).length === 0
                  ? <p className="fm-empty">No fonts installed yet.</p>
                  : (catalog?.installed || []).map(f => (
                    <div key={f.name} className="fm-installed-row">
                      <span className="fm-installed-name">{f.name}</span>
                      <span className="fm-installed-size">{f.size_kb} KB</span>
                      <button className="fm-del-btn" onClick={() => deleteFont(f.name)}>🗑</button>
                    </div>
                  ))
                }
              </div>
            )}

            {tab === 'upload' && (
              <div className="fm-body fm-upload-body">
                <div className="fm-upload-zone"
                  onDragOver={e => e.preventDefault()}
                  onDrop={e => { e.preventDefault(); uploadFont(e.dataTransfer.files[0]); }}>
                  <div style={{ fontSize: '2.5rem' }}>🔤</div>
                  <p>Drop a <strong>.ttf</strong> or <strong>.otf</strong> file here</p>
                  <p style={{ fontSize: '0.8rem', opacity: 0.6 }}>or</p>
                  <label className="fm-upload-btn">
                    {uploading ? 'Uploading…' : 'Browse File'}
                    <input type="file" accept=".ttf,.otf" style={{ display: 'none' }}
                      onChange={e => e.target.files[0] && uploadFont(e.target.files[0])} />
                  </label>
                </div>
                <p className="fm-upload-hint">
                  Uploaded fonts are available immediately for text editing and PDF export.
                  They are saved in <code>backend/fonts/</code>.
                </p>
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
}
