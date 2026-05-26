import React, { useState, useEffect } from 'react';

const API = '/api';

const BUILTIN_FONTS = [
  { label: 'Helvetica',         value: 'helv' },
  { label: 'Helvetica Bold',    value: 'hebo' },
  { label: 'Helvetica Oblique', value: 'heit' },
  { label: 'Times Roman',       value: 'tiro' },
  { label: 'Times Bold',        value: 'tibo' },
  { label: 'Times Italic',      value: 'tiit' },
  { label: 'Courier',           value: 'cour' },
  { label: 'Courier Bold',      value: 'cobo' },
];

export default function TextEditor({ block, onChange, onDelete }) {
  const [installedFonts, setInstalled] = useState([]);

  useEffect(() => {
    fetch(`${API}/fonts/catalog`)
      .then(r => r.json())
      .then(d => setInstalled(d.installed || []))
      .catch(() => {});
  }, []);

  const upd = (key, val) => onChange({ ...block, [key]: val });

  const allFonts = [
    ...BUILTIN_FONTS,
    ...installedFonts.map(f => ({ label: `★ ${f.name}`, value: f.name })),
  ];

  return (
    <div className="editor-panel">
      {/* Content */}
      <label>Content</label>
      <textarea
        value={block.content || ''}
        onChange={e => upd('content', e.target.value)}
        rows={6}
        className="te-textarea"
      />

      {/* Toolbar row 1: font + size */}
      <div className="te-row">
        <div className="te-field" style={{ flex: 2 }}>
          <label>Font</label>
          <select value={block.font_name || 'helv'} onChange={e => upd('font_name', e.target.value)}>
            {allFonts.map(f => <option key={f.value} value={f.value}>{f.label}</option>)}
          </select>
        </div>
        <div className="te-field">
          <label>Size</label>
          <input type="number" min={6} max={144} step={0.5}
            value={block.font_size || 12}
            onChange={e => upd('font_size', parseFloat(e.target.value))} />
        </div>
      </div>

      {/* Toolbar row 2: style toggles + color */}
      <div className="te-row te-row-tight">
        <button className={`te-tog ${block.bold ? 'on' : ''}`}
          onClick={() => upd('bold', !block.bold)} title="Bold"><b>B</b></button>
        <button className={`te-tog ${block.italic ? 'on' : ''}`}
          onClick={() => upd('italic', !block.italic)} title="Italic"><i>I</i></button>
        <button className={`te-tog ${block.underline ? 'on' : ''}`}
          onClick={() => upd('underline', !block.underline)} title="Underline"><u>U</u></button>

        <div className="te-divider" />

        {['left', 'center', 'right'].map(a => (
          <button key={a} className={`te-tog ${block.align === a ? 'on' : ''}`}
            onClick={() => upd('align', a)} title={`Align ${a}`}>
            {a === 'left' ? '⬅' : a === 'center' ? '☰' : '➡'}
          </button>
        ))}

        <div className="te-divider" />

        <div className="te-color-pair">
          <label title="Text color">A</label>
          <input type="color" value={block.color || '#000000'}
            onChange={e => upd('color', e.target.value)} />
        </div>
        <div className="te-color-pair">
          <label title="Background">⬜</label>
          <input type="color" value={block.bg_color || '#ffffff'}
            onChange={e => upd('bg_color', e.target.value)} />
        </div>
      </div>

      {/* Line height */}
      <div className="te-row">
        <div className="te-field">
          <label>Line Height</label>
          <input type="number" min={1} max={3} step={0.05}
            value={block.line_height || 1.2}
            onChange={e => upd('line_height', parseFloat(e.target.value))} />
        </div>
        <div className="te-field">
          <label>Opacity</label>
          <input type="range" min={0} max={1} step={0.05}
            value={block.opacity ?? 1}
            onChange={e => upd('opacity', parseFloat(e.target.value))} />
          <span className="te-val">{Math.round((block.opacity ?? 1) * 100)}%</span>
        </div>
      </div>

      {/* Position/size */}
      <details className="te-details">
        <summary>Position & Size</summary>
        <div className="te-row">
          {['x', 'y', 'width', 'height'].map(k => (
            <div key={k} className="te-field">
              <label>{k}</label>
              <input type="number" step={0.5}
                value={Math.round(block[k] || 0)}
                onChange={e => upd(k, parseFloat(e.target.value))} />
            </div>
          ))}
        </div>
      </details>

      <button className="del-btn" onClick={onDelete}>🗑 Delete Block</button>
    </div>
  );
}
