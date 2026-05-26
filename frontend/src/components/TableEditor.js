import React, { useState } from 'react';

export default function TableEditor({ block, onChange, onDelete }) {
  const rows = block.rows || [['']];
  const nc   = (rows[0] || []).length;
  const upd  = (key, val) => onChange({ ...block, [key]: val });

  // ── Per-column width overrides (optional) ───────────────────────────────
  const [showColWidths, setShowColWidths] = useState(false);
  const colWidths = block.col_widths || [];

  const setColWidth = (ci, val) => {
    const cws = Array.from({ length: nc }, (_, i) =>
      colWidths[i] != null ? colWidths[i] : (block.width || 400) / nc
    );
    cws[ci] = parseFloat(val) || cws[ci];
    upd('col_widths', cws);
  };

  const clearColWidths = () => upd('col_widths', null);

  // ── Cell editing ────────────────────────────────────────────────────────
  const updateCell = (ri, ci, val) => {
    const newRows = rows.map((r, ridx) =>
      ridx === ri ? r.map((c, cidx) => cidx === ci ? val : c) : r
    );
    upd('rows', newRows);
  };

  const addRow = () => upd('rows', [...rows, Array(nc || 1).fill('')]);
  const addCol = () => upd('rows', rows.map(r => [...r, '']));
  const delRow = ri => upd('rows', rows.filter((_, i) => i !== ri));
  const delCol = ci => upd('rows', rows.map(r => r.filter((_, i) => i !== ci)));

  return (
    <div className="editor-panel">
      {/* Style controls */}
      <div className="te-row">
        <div className="te-field">
          <label>Border</label>
          <input type="color" value={block.border_color || '#000000'}
            onChange={e => upd('border_color', e.target.value)} />
        </div>
        <div className="te-field">
          <label>Header BG</label>
          <input type="color" value={block.header_bg || '#e8eaf6'}
            onChange={e => upd('header_bg', e.target.value)} />
        </div>
        <div className="te-field">
          <label>Cell pad</label>
          <input type="number" min={0} max={20} value={block.cell_padding ?? 3}
            onChange={e => upd('cell_padding', parseFloat(e.target.value))} />
        </div>
        <div className="te-field">
          <label>Font pt</label>
          <input type="number" min={5} max={20} step={0.5}
            value={block.font_size || ''}
            placeholder="auto"
            onChange={e => upd('font_size', e.target.value ? parseFloat(e.target.value) : null)} />
        </div>
      </div>

      <label style={{ display:'flex', alignItems:'center', gap:6, fontSize:'0.78rem', color:'var(--muted)' }}>
        <input type="checkbox" checked={block.header_row ?? true}
          onChange={e => upd('header_row', e.target.checked)} />
        &nbsp;Style first row as header (bold + coloured BG)
      </label>

      {/* Column width overrides */}
      <div className="tbl-section-hdr">
        <span>Column widths</span>
        <button className="tbl-toggle-btn" onClick={() => setShowColWidths(s => !s)}>
          {showColWidths ? 'Hide' : 'Adjust'}
        </button>
        {block.col_widths && (
          <button className="tbl-toggle-btn" style={{ color:'var(--danger)' }} onClick={clearColWidths}>
            Reset (auto)
          </button>
        )}
      </div>

      {showColWidths && (
        <div className="tbl-colw-row">
          {Array.from({ length: nc }, (_, ci) => (
            <div key={ci} className="te-field" style={{ minWidth:60 }}>
              <label>Col {ci+1} (pt)</label>
              <input type="number" min={20} step={1}
                value={Math.round(colWidths[ci] ?? (block.width || 400) / nc)}
                onChange={e => setColWidth(ci, e.target.value)} />
            </div>
          ))}
        </div>
      )}

      {/* Cell grid */}
      <label>Cells <span style={{ color:'var(--muted)', fontWeight:400 }}>— inputs expand to content width</span></label>
      <div className="table-scroll">
        <table className="edit-table">
          <thead>
            <tr>
              {(rows[0] || []).map((_, ci) => (
                <th key={ci}>
                  <button className="icon-btn" title={`Delete col ${ci+1}`} onClick={() => delCol(ci)}>✕</button>
                </th>
              ))}
              <th />
            </tr>
          </thead>
          <tbody>
            {rows.map((row, ri) => (
              <tr key={ri} className={ri === 0 && (block.header_row ?? true) ? 'header-row' : ''}>
                {row.map((cell, ci) => (
                  <td key={ci}>
                    {/* Use textarea so long text doesn't get clipped */}
                    <textarea
                      className="tbl-cell-input"
                      value={cell}
                      rows={Math.max(1, Math.ceil((cell.length || 1) / 18))}
                      onChange={e => updateCell(ri, ci, e.target.value)}
                      onBlur={e  => updateCell(ri, ci, e.target.value)}
                    />
                  </td>
                ))}
                <td>
                  <button className="icon-btn" title="Delete row" onClick={() => delRow(ri)}>−</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Info banner */}
      <div className="tbl-info-banner">
        💡 Column widths are auto-calculated from content length. Use "Adjust" above to override.
        Text wraps inside cells on export — nothing is truncated.
      </div>

      <div className="te-row te-row-tight">
        <button onClick={addRow}>+ Row</button>
        <button onClick={addCol}>+ Col</button>
      </div>

      <details className="te-details">
        <summary>Position & Size</summary>
        <div className="te-row">
          {['x','y','width','height'].map(k => (
            <div key={k} className="te-field">
              <label>{k}</label>
              <input type="number" step={0.5} value={Math.round(block[k] || 0)}
                onChange={e => onChange({ ...block, [k]: parseFloat(e.target.value) })} />
            </div>
          ))}
        </div>
      </details>

      <button className="del-btn" onClick={onDelete}>🗑 Delete Table</button>
    </div>
  );
}
