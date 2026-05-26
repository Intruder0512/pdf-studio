import React, { useRef, useState } from 'react';

export default function ImageEditor({ block, onChange, onDelete }) {
  const fileRef  = useRef();
  const [preview, setPreview] = useState(block.data || null);
  const upd = (key, val) => onChange({ ...block, [key]: val });

  const handleFile = e => {
    const f = e.target.files[0];
    if (!f) return;
    const reader = new FileReader();
    reader.onload = ev => {
      const dataUrl = ev.target.result;
      setPreview(dataUrl);
      // FIX: set BOTH data (for canvas preview) and image_data (sent to backend)
      onChange({ ...block, data: dataUrl, image_data: dataUrl });
    };
    reader.readAsDataURL(f);
  };

  const currentSrc = preview || block.data;

  return (
    <div className="editor-panel">
      <label>Current image</label>

      {currentSrc
        ? <img src={currentSrc} alt="preview" className="img-preview" />
        : <div className="img-placeholder">No image — click Replace to add one</div>
      }

      {block.image_data && block.image_data !== block._originalData && (
        <div className="img-changed-banner">✓ New image selected — click Save Changes to apply</div>
      )}

      <button className="img-replace-btn" onClick={() => fileRef.current.click()}>
        📂 Replace Image
      </button>
      <input type="file" accept="image/png,image/jpeg,image/webp,image/gif"
        ref={fileRef} style={{ display: 'none' }} onChange={handleFile} />

      <div className="te-row">
        <div className="te-field">
          <label>Fit mode</label>
          <select value={block.fit || 'fill'} onChange={e => upd('fit', e.target.value)}>
            <option value="fill">Fill (stretch to fit)</option>
            <option value="contain">Contain (keep ratio)</option>
            <option value="cover">Cover (crop to fill)</option>
          </select>
        </div>
      </div>

      <div className="te-row">
        <div className="te-field">
          <label>Opacity — {Math.round((block.opacity ?? 1) * 100)}%</label>
          <input type="range" min={0} max={1} step={0.05}
            value={block.opacity ?? 1}
            onChange={e => upd('opacity', parseFloat(e.target.value))} />
        </div>
      </div>

      <details className="te-details">
        <summary>Position & Size</summary>
        <div className="te-row">
          {['x', 'y', 'width', 'height'].map(k => (
            <div key={k} className="te-field">
              <label>{k}</label>
              <input type="number" step={0.5} value={Math.round(block[k] || 0)}
                onChange={e => onChange({ ...block, [k]: parseFloat(e.target.value) })} />
            </div>
          ))}
        </div>
      </details>

      <button className="del-btn" onClick={onDelete}>🗑 Delete Image</button>
    </div>
  );
}
