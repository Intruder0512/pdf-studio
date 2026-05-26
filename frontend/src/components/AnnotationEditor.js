import React from 'react';

const ANNOT_TYPES = [
  { value:'highlight',  label:'Highlight',   icon:'🟡' },
  { value:'underline',  label:'Underline',   icon:'_U_' },
  { value:'strikeout',  label:'Strikeout',   icon:'~~S~~' },
  { value:'note',       label:'Sticky note', icon:'📌' },
];

export default function AnnotationEditor({ block, onChange, onDelete }) {
  const upd = (k, v) => onChange({ ...block, [k]: v });

  return (
    <div className="editor-panel">
      <label>Annotation type</label>
      <div className="annot-type-row">
        {ANNOT_TYPES.map(t => (
          <button key={t.value}
            className={`annot-type-btn ${(block.annot_type||'highlight')===t.value ? 'on':''}`}
            onClick={() => upd('annot_type', t.value)}>
            {t.icon}<br/><span>{t.label}</span>
          </button>
        ))}
      </div>

      <label>Color</label>
      <div className="te-row te-row-tight">
        {['#FFFF00','#90EE90','#FFB6C1','#87CEEB','#FFA500','#FF6B6B'].map(c => (
          <div key={c}
            className={`annot-swatch ${block.annot_color===c?'selected':''}`}
            style={{ background: c }}
            onClick={() => upd('annot_color', c)} />
        ))}
        <input type="color" value={block.annot_color||'#FFFF00'}
          onChange={e => upd('annot_color', e.target.value)} />
      </div>

      {(block.annot_type==='note' || !block.annot_type) && (
        <>
          <label>Note text</label>
          <textarea value={block.annot_note||block.content||''}
            onChange={e => upd('annot_note', e.target.value)}
            rows={4} className="te-textarea" placeholder="Enter note content…" />
        </>
      )}

      <details className="te-details">
        <summary>Position & Size</summary>
        <div className="te-row">
          {['x','y','width','height'].map(k => (
            <div key={k} className="te-field">
              <label>{k}</label>
              <input type="number" step={0.5} value={Math.round(block[k]||0)}
                onChange={e => onChange({...block,[k]:parseFloat(e.target.value)})} />
            </div>
          ))}
        </div>
      </details>

      <button className="del-btn" onClick={onDelete}>🗑 Remove Annotation</button>
    </div>
  );
}
