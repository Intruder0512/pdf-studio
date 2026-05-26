import React, { useState, useRef } from 'react';

const API = '/api';

export default function PageManager({ pages, originalPdf, currentPage, onPagesChanged, onClose, showToast }) {
  const [pageList, setPageList] = useState(pages.map((p,i) => ({ ...p, origIdx: i })));
  const [busy, setBusy]         = useState(false);
  const [dragIdx, setDragIdx]   = useState(null);
  const [overIdx, setOverIdx]   = useState(null);

  const apply = async (ops) => {
    setBusy(true);
    try {
      const r = await fetch(`${API}/pages/manage`, {
        method: 'POST',
        headers: { 'Content-Type':'application/json' },
        body: JSON.stringify({ pdf_data: originalPdf, operations: ops }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.detail || 'Failed');
      onPagesChanged(d);
      showToast('✓ Pages updated');
    } catch(e) {
      showToast('✗ ' + e.message);
    }
    setBusy(false);
  };

  // ── Drag reorder ────────────────────────────────────────────────────────────
  const dragStart = (i) => { setDragIdx(i); };
  const dragOver  = (e, i) => { e.preventDefault(); setOverIdx(i); };
  const dragDrop  = (i) => {
    if (dragIdx === null || dragIdx === i) { setDragIdx(null); setOverIdx(null); return; }
    const newList = [...pageList];
    const [moved] = newList.splice(dragIdx, 1);
    newList.splice(i, 0, moved);
    setPageList(newList);
    setDragIdx(null); setOverIdx(null);
  };

  const commitReorder = () => {
    const order = pageList.map(p => p.origIdx);
    apply([{ type:'reorder', order }]);
  };

  const deletePage = (i) => {
    if (pageList.length <= 1) { showToast('Cannot delete the only page'); return; }
    const newList = pageList.filter((_,idx) => idx !== i);
    setPageList(newList);
  };

  const commitDeletes = () => {
    const order = pageList.map(p => p.origIdx);
    apply([{ type:'reorder', order }]);
  };

  const rotatePage = (origIdx) => {
    apply([{ type:'rotate', page: origIdx, degrees: 90 }]);
  };

  const insertBlank = (afterOrigIdx) => {
    apply([{ type:'insert_blank', after: afterOrigIdx }]);
  };

  const reorderChanged = JSON.stringify(pageList.map(p=>p.origIdx)) !== JSON.stringify(pages.map((_,i)=>i));

  return (
    <div className="pm-overlay" onClick={e => e.target===e.currentTarget && onClose()}>
      <div className="pm-modal">
        <div className="pm-header">
          <span>📄 Page Manager <span className="pm-count">({pageList.length} pages)</span></span>
          <button className="fm-close" onClick={onClose}>✕</button>
        </div>

        <div className="pm-hint">Drag thumbnails to reorder · click icons to rotate or delete</div>

        <div className="pm-grid">
          {pageList.map((p, i) => (
            <div key={p.origIdx}
              className={`pm-page ${i === overIdx ? 'drag-over' : ''} ${dragIdx === i ? 'dragging' : ''} ${p.origIdx === currentPage ? 'current' : ''}`}
              draggable
              onDragStart={() => dragStart(i)}
              onDragOver={e => dragOver(e, i)}
              onDrop={() => dragDrop(i)}
              onDragEnd={() => { setDragIdx(null); setOverIdx(null); }}>
              <div className="pm-page-num">{i + 1}</div>
              <img src={p.thumbnail} alt={`Page ${i+1}`} draggable={false} />
              <div className="pm-page-actions">
                <button title="Rotate 90°" onClick={() => rotatePage(p.origIdx)}>🔄</button>
                <button title="Insert blank after" onClick={() => insertBlank(p.origIdx)}>+</button>
                <button title="Delete page" className="pm-del" onClick={() => deletePage(i)}>🗑</button>
              </div>
            </div>
          ))}
        </div>

        <div className="pm-footer">
          {reorderChanged && (
            <button className="pm-apply-btn" onClick={commitReorder} disabled={busy}>
              {busy ? '⏳' : '✓ Apply order'}
            </button>
          )}
          {pageList.length !== pages.length && (
            <button className="pm-apply-btn" onClick={commitDeletes} disabled={busy}>
              {busy ? '⏳' : `✓ Apply (${pages.length - pageList.length} deleted)`}
            </button>
          )}
          <button className="pm-cancel-btn" onClick={onClose}>Close</button>
        </div>
      </div>
    </div>
  );
}
