import React, { useState, useRef, useCallback, useEffect } from 'react';
import axios from 'axios';
import './App.css';
import TextEditor      from './components/TextEditor';
import TableEditor     from './components/TableEditor';
import ImageEditor     from './components/ImageEditor';
import AnnotationEditor from './components/AnnotationEditor';
import FontManager     from './components/FontManager';
import SearchReplace   from './components/SearchReplace';
import CommandPalette  from './components/CommandPalette';
import PageManager     from './components/PageManager';
import LoginScreen    from './components/LoginScreen';

const API = '/api';

const typeIcon  = { text:'📝', table:'📊', image:'🖼️', annotation:'🔖' };
const typeLabel = { text:'Text', table:'Table', image:'Image', annotation:'Annotation' };
const typeColor = { text:'#4f8ef7', table:'#f59e0b', image:'#10b981', annotation:'#a78bfa' };

// ── Draggable block overlay ──────────────────────────────────────────────────
function BlockOverlay({ block, scale, selected, onClick, onDragEnd }) {
  const col        = typeColor[block.type] || '#8b5cf6';
  const dragStart  = useRef(null);
  const [dragging, setDragging] = useState(false);
  const [offset, setOffset]     = useState({ x:0, y:0 });

  const onMouseDown = (e) => {
    e.stopPropagation();
    if (e.button !== 0) return;
    dragStart.current = { mx: e.clientX, my: e.clientY, bx: block.x, by: block.y };
    setDragging(true);
    onClick(block);
  };

  useEffect(() => {
    if (!dragging) return;
    const onMove = (e) => {
      const dx = (e.clientX - dragStart.current.mx) / scale;
      const dy = (e.clientY - dragStart.current.my) / scale;
      setOffset({ x: dx, y: dy });
    };
    const onUp = (e) => {
      const dx = (e.clientX - dragStart.current.mx) / scale;
      const dy = (e.clientY - dragStart.current.my) / scale;
      setDragging(false);
      setOffset({ x:0, y:0 });
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2) {
        onDragEnd(block, dragStart.current.bx + dx, dragStart.current.by + dy);
      }
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
    return () => { window.removeEventListener('mousemove', onMove); window.removeEventListener('mouseup', onUp); };
  }, [dragging]);

  const lx = (block.x + (dragging ? offset.x : 0)) * scale;
  const ly = (block.y + (dragging ? offset.y : 0)) * scale;

  return (
    <div
      onMouseDown={onMouseDown}
      style={{
        position:'absolute', left:lx, top:ly,
        width: block.width*scale, height: block.height*scale,
        border:`2px solid ${col}`,
        background: selected ? `${col}35` : `${col}10`,
        cursor: dragging ? 'grabbing' : 'grab',
        boxSizing:'border-box', borderRadius:2,
        transition: dragging ? 'none' : 'background 0.12s',
        zIndex: dragging ? 10 : selected ? 3 : 2,
        outline: selected ? `2px solid ${col}` : 'none',
        outlineOffset:1,
      }}
      title={`${typeLabel[block.type]}: ${block.content?.slice?.(0,60) ?? ''}`}
    />
  );
}

// ── OCR panel ────────────────────────────────────────────────────────────────
function OCRPanel({ originalPdf, currentPage, onBlocksAdded, onClose, showToast }) {
  const [running, setRunning] = useState(false);
  const [lang, setLang]       = useState('eng');
  const [allPages, setAllPages] = useState(false);

  const run = async () => {
    setRunning(true);
    try {
      const r = await authFetch(`${API}/ocr`, {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({
          pdf_data: originalPdf,
          pages: allPages ? null : [currentPage],
          language: lang,
        }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.detail || 'OCR failed');
      const blocks = Object.values(d.pages).flat();
      onBlocksAdded(blocks);
      showToast(`✓ OCR found ${blocks.length} text blocks`);
      onClose();
    } catch(e) {
      showToast('✗ ' + e.message);
    }
    setRunning(false);
  };

  return (
    <div className="ocr-panel">
      <div className="sr-header">
        <span>🔎 OCR — Extract text from scanned pages</span>
        <button className="fm-close" onClick={onClose}>✕</button>
      </div>
      <div style={{ padding:'10px 14px', display:'flex', flexDirection:'column', gap:8 }}>
        <div className="te-row">
          <div className="te-field">
            <label>Language</label>
            <select value={lang} onChange={e => setLang(e.target.value)}>
              <option value="eng">English</option>
              <option value="hin">Hindi</option>
              <option value="fra">French</option>
              <option value="deu">German</option>
              <option value="spa">Spanish</option>
              <option value="chi_sim">Chinese (Simplified)</option>
              <option value="jpn">Japanese</option>
              <option value="ara">Arabic</option>
            </select>
          </div>
        </div>
        <label style={{ display:'flex', gap:6, alignItems:'center', fontSize:'0.78rem', color:'var(--muted)' }}>
          <input type="checkbox" checked={allPages} onChange={e => setAllPages(e.target.checked)} />
          Run on all pages (slower)
        </label>
        <button className="export-btn" onClick={run} disabled={running}>
          {running ? '⏳ Running OCR…' : '🔎 Run OCR'}
        </button>
        <p style={{ fontSize:'0.72rem', color:'var(--muted)', lineHeight:1.5 }}>
          Requires: <code>pip install pytesseract pdf2image</code> and <code>apt install tesseract-ocr</code>
        </p>
      </div>
    </div>
  );
}

// ── Add annotation toolbar ────────────────────────────────────────────────────
function AddAnnotBar({ onAdd }) {
  return (
    <div className="annot-bar">
      <span className="annot-bar-label">Add:</span>
      {[
        { type:'highlight', label:'Highlight', icon:'🟡' },
        { type:'underline', label:'Underline', icon:'_U_' },
        { type:'strikeout', label:'Strikeout', icon:'S̶' },
        { type:'note',      label:'Note',      icon:'📌' },
      ].map(a => (
        <button key={a.type} className="annot-bar-btn" title={a.label}
          onClick={() => onAdd(a.type)}>
          {a.icon} {a.label}
        </button>
      ))}
    </div>
  );
}

// ── Main App ─────────────────────────────────────────────────────────────────
export default function App() {
  // ── Auth state ────────────────────────────────────────────────────────────
  const storedToken = sessionStorage.getItem('pdf_studio_token');
  const storedUser  = sessionStorage.getItem('pdf_studio_user');
  const [token, setToken]     = useState(storedToken || '');
  const [authUser, setAuthUser] = useState(storedUser || '');

  const handleLogin = (tok, user, prevSession) => {
    setToken(tok);
    setAuthUser(user);
    if (prevSession) {
      // Show warning after a brief delay so the UI has rendered
      setTimeout(() => showToast('⚠ Another session was active and has been signed out.', 5000), 500);
    }
  };
  const handleLogout = React.useCallback(async () => {
    const tok = sessionStorage.getItem('pdf_studio_token');
    if (tok) {
      // Tell server to invalidate the nonce (best-effort — don't await)
      fetch(`${API}/auth/logout`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${tok}`, 'Content-Type': 'application/json' },
      }).catch(() => {});
    }
    sessionStorage.removeItem('pdf_studio_token');
    sessionStorage.removeItem('pdf_studio_user');
    setToken(''); setAuthUser('');
    setPages([]); setOriginalPdf(null); setEdits({}); setDeletedIds(new Set());
  }, []);

  // Axios instance with auth header
  const authAxios = React.useMemo(() => {
    const ax = axios.create();
    ax.interceptors.request.use(cfg => {
      cfg.headers['Authorization'] = `Bearer ${token}`;
      return cfg;
    });
    ax.interceptors.response.use(r => r, err => {
      if (err.response?.status === 401) { handleLogout(); }
      return Promise.reject(err);
    });
    return ax;
  }, [token]);

  const [pages, setPages]           = useState([]);
  const [originalPdf, setOriginalPdf] = useState(null);
  const [filename, setFilename]     = useState('');
  const [currentPage, setCurrentPage] = useState(0);
  const [selectedBlock, setSelectedBlock] = useState(null);
  const [filter, setFilter]         = useState('all');
  const [zoom, setZoom]             = useState(1.4);
  const [loading, setLoading]       = useState(false);
  const [exporting, setExporting]   = useState(false);
  const [saving, setSaving]         = useState(false);
  const [error, setError]           = useState('');
  const [toast, setToast]           = useState('');
  const [showFontMgr, setShowFontMgr]   = useState(false);
  const [showSearch, setShowSearch]     = useState(false);
  const [showCmdPalette, setShowCmdPalette] = useState(false);
  const [showPageMgr, setShowPageMgr]   = useState(false);
  const [showOCR, setShowOCR]           = useState(false);
  const [highlights, setHighlights]     = useState([]);
  const [sidebarTab, setSidebarTab]     = useState('blocks');
  const [edits, setEdits]               = useState({});
  const [deletedIds, setDeletedIds]     = useState(new Set());
  const [history, setHistory]           = useState([{ edits:{}, deletedIds:new Set() }]);
  const [histCursor, setHistCursor]     = useState(0);
  const [addingAnnot, setAddingAnnot]   = useState(false);

  const dropRef  = useRef();
  const fileRef  = useRef();
  const canUndo  = histCursor > 0;
  const canRedo  = histCursor < history.length - 1;

  // Auth-aware fetch wrapper
  const authFetch = React.useCallback((url, opts = {}) => {
    return fetch(url, {
      ...opts,
      headers: { ...(opts.headers || {}), 'Authorization': `Bearer ${token}`, 'Content-Type': 'application/json' },
    });
  }, [token]);

  const showToast = useCallback((msg, dur=2800) => {
    setToast(msg); setTimeout(() => setToast(''), dur);
  }, []);

  const snapshot = useCallback((newEdits, newDel) => {
    setHistory(prev => {
      const next = prev.slice(0, histCursor+1);
      next.push({ edits:{...newEdits}, deletedIds:new Set(newDel) });
      return next.slice(-40);
    });
    setHistCursor(c => Math.min(c+1, 39));
  }, [histCursor]);

  const undo = useCallback(() => {
    if (!canUndo) return;
    const s = history[histCursor-1];
    setEdits({...s.edits}); setDeletedIds(new Set(s.deletedIds));
    setHistCursor(c => c-1); showToast('↩ Undone');
  }, [canUndo, history, histCursor]);

  const redo = useCallback(() => {
    if (!canRedo) return;
    const s = history[histCursor+1];
    setEdits({...s.edits}); setDeletedIds(new Set(s.deletedIds));
    setHistCursor(c => c+1); showToast('↪ Redone');
  }, [canRedo, history, histCursor]);

  // ── Command palette handler ──────────────────────────────────────────────────
  const handleCommand = useCallback((id) => {
    switch(id) {
      case 'export':      exportPdf(); break;
      case 'open':        fileRef.current?.click(); break;
      case 'undo':        undo(); break;
      case 'redo':        redo(); break;
      case 'search':      setShowSearch(s=>!s); break;
      case 'fonts':       setShowFontMgr(true); break;
      case 'zoom_in':     setZoom(z=>Math.min(3,z+0.15)); break;
      case 'zoom_out':    setZoom(z=>Math.max(0.4,z-0.15)); break;
      case 'zoom_reset':  setZoom(1.4); break;
      case 'page_add':    handlePageOp([{type:'insert_blank',after:currentPage}]); break;
      case 'page_del':    handlePageOp([{type:'delete',page:currentPage}]); break;
      case 'page_rot':    handlePageOp([{type:'rotate',page:currentPage,degrees:90}]); break;
      case 'ocr':         setShowOCR(s=>!s); break;
      case 'annot_highlight': addAnnotation('highlight'); break;
      case 'annot_note':      addAnnotation('note'); break;
      case 'delete_selected': selectedBlock && deleteBlock(selectedBlock.id); break;
      case 'select_all_text':   setFilter('text');  break;
      case 'select_all_tables': setFilter('table'); break;
      case 'select_all_images': setFilter('image'); break;
      default: break;
    }
  }, [currentPage, selectedBlock, undo, redo]);

  // ── Keyboard shortcuts ──────────────────────────────────────────────────────
  useEffect(() => {
    const h = e => {
      const inInput = ['TEXTAREA','INPUT'].includes(document.activeElement.tagName);
      if ((e.ctrlKey||e.metaKey) && e.key==='z' && !e.shiftKey) { e.preventDefault(); undo(); }
      if ((e.ctrlKey||e.metaKey) && (e.key==='y'||(e.key==='z'&&e.shiftKey))) { e.preventDefault(); redo(); }
      if ((e.ctrlKey||e.metaKey) && e.key==='f') { e.preventDefault(); setShowSearch(s=>!s); }
      if ((e.ctrlKey||e.metaKey) && e.key==='s') { e.preventDefault(); saveChanges(); }
      if ((e.ctrlKey||e.metaKey) && e.key==='k') { e.preventDefault(); setShowCmdPalette(s=>!s); }
      if (e.key==='Escape') {
        setSelectedBlock(null); setShowFontMgr(false); setShowSearch(false);
        setShowCmdPalette(false); setShowPageMgr(false); setShowOCR(false);
      }
      if (e.key==='Delete' && selectedBlock && !inInput) deleteBlock(selectedBlock.id);
    };
    window.addEventListener('keydown', h);
    return () => window.removeEventListener('keydown', h);
  });

  // ── Upload ──────────────────────────────────────────────────────────────────
  const handleFile = async (file) => {
    if (!file?.name.toLowerCase().endsWith('.pdf')) { setError('Please upload a PDF.'); return; }
    setError(''); setLoading(true); setSelectedBlock(null);
    setEdits({}); setDeletedIds(new Set());
    setHistory([{edits:{},deletedIds:new Set()}]); setHistCursor(0); setFilename(file.name);
    try {
      const fd = new FormData(); fd.append('file', file);
      const res = await authAxios.post(`${API}/parse`, fd);
      setPages(res.data.pages); setOriginalPdf(res.data.original_pdf); setCurrentPage(0);
      showToast(`✓ Loaded ${res.data.page_count} page${res.data.page_count!==1?'s':''}`);
    } catch(e) {
      setError(e.response?.data?.detail || 'Failed to parse PDF.');
    } finally { setLoading(false); }
  };

  // ── Page operations ─────────────────────────────────────────────────────────
  const handlePageOp = async (ops) => {
    if (!originalPdf) return;
    try {
      const r = await authFetch(`${API}/pages/manage`, {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ pdf_data: originalPdf, operations: ops }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.detail);
      setOriginalPdf(d.pdf_data);
      setPages(prev => {
        const newPages = d.thumbnails.map((t,i) => ({
          ...prev[i] || { blocks:[], width:595, height:842 },
          page_num: t.page_num,
          thumbnail: t.thumbnail,
          width: t.width, height: t.height,
        }));
        return newPages;
      });
      setCurrentPage(c => Math.min(c, d.page_count-1));
      showToast('✓ Page operation applied');
    } catch(e) { showToast('✗ ' + e.message); }
  };

  // ── Add annotation block ────────────────────────────────────────────────────
  const addAnnotation = (annot_type) => {
    if (!pages.length) return;
    const pd  = pages[currentPage];
    const id  = `annot_new_${Date.now()}`;
    const blk = {
      id, type:'annotation', page:currentPage,
      x: 60, y: 60, width: pd.width*0.7, height: 20,
      annot_type, annot_color: '#FFFF00', content:'',
    };
    const newEdits = { ...edits, [id]: blk };
    setEdits(newEdits);
    setPages(prev => {
      const updated = [...prev];
      updated[currentPage] = { ...updated[currentPage], blocks:[...(updated[currentPage].blocks||[]), blk] };
      return updated;
    });
    setSelectedBlock(blk);
    snapshot(newEdits, deletedIds);
    showToast('Annotation added — drag to position');
  };

  // ── OCR blocks ──────────────────────────────────────────────────────────────
  const handleOCRBlocks = (blocks) => {
    setPages(prev => {
      const updated = [...prev];
      blocks.forEach(b => {
        const pg = b.page;
        if (!updated[pg]) return;
        updated[pg] = { ...updated[pg], blocks:[...(updated[pg].blocks||[]), b] };
      });
      return updated;
    });
    const newEdits = { ...edits };
    blocks.forEach(b => { newEdits[b.id] = b; });
    setEdits(newEdits);
    snapshot(newEdits, deletedIds);
  };

  // ── Blocks ──────────────────────────────────────────────────────────────────
  const allBlocks     = pages.flatMap(p => p.blocks||[]);
  const currentBlocks = pages[currentPage]?.blocks || [];
  const visibleBlocks = currentBlocks.filter(b =>
    !deletedIds.has(b.id) && (filter==='all' || b.type===filter)
  );
  const getBlock = b => edits[b.id] ? {...b,...edits[b.id]} : b;

  const updateEdit = useCallback((updated) => {
    const n = {...edits,[updated.id]:updated};
    setEdits(n); setSelectedBlock(updated); snapshot(n, deletedIds);
  }, [edits, deletedIds]);

  const deleteBlock = useCallback((id) => {
    const n = new Set([...deletedIds, id]);
    setDeletedIds(n); setSelectedBlock(null); snapshot(edits, n); showToast('Block deleted');
  }, [edits, deletedIds]);

  const handleBlockDrag = useCallback((block, newX, newY) => {
    const updated = { ...(edits[block.id]||block), x: newX, y: newY };
    const n = {...edits,[block.id]:updated};
    setEdits(n); setSelectedBlock(updated); snapshot(n, deletedIds);
    showToast('Block repositioned');
  }, [edits, deletedIds]);

  // ── Multi-page replace ──────────────────────────────────────────────────────
  const handleMultiPageReplace = async (find, replace) => {
    if (!originalPdf) return;
    const r = await authFetch(`${API}/search-replace`, {
      method:'POST', headers:{'Content-Type':'application/json'},
      body: JSON.stringify({ pdf_data:originalPdf, find, replace,
                             page_count:pages.length, apply_replace:true }),
    });
    const d = await r.json();
    if (d.pdf_data) {
      setOriginalPdf(d.pdf_data);
      showToast(`✓ Replaced ${d.count} match${d.count!==1?'es':''} across all pages`);
    }
    return d;
  };


  // ── Save changes (preview) ──────────────────────────────────────────────────
  const saveChanges = async () => {
    if (!originalPdf) return;
    setSaving(true);
    setError('');
    try {
      const allEdits = buildAllEdits();
      const res = await authAxios.post(`${API}/preview`, {
        pdf_data: originalPdf,
        edits: allEdits,
        pages: null,
      });

      // ── Step 1: update thumbnails FIRST so the canvas shows the saved state ──
      // BUG FIX: previously edits were cleared before thumbnails updated,
      // causing React to re-render with empty edits and revert the canvas.
      if (res.data.thumbnails) {
        setPages(prev => prev.map((p, i) => {
          const newThumb = res.data.thumbnails[String(i)]
                        ?? res.data.thumbnails[i];
          return newThumb ? { ...p, thumbnail: newThumb } : p;
        }));
      }

      // ── Step 2: bake edits into the base PDF ─────────────────────────────────
      // Keep edits in React state so overlay boxes stay visible and the user
      // can keep editing. Only reset history so Undo starts from this point.
      if (res.data.pdf_data) {
        setOriginalPdf(res.data.pdf_data);
        // Snapshot current state as the new history base — keep edits alive
        const snap = { edits: { ...edits }, deletedIds: new Set(deletedIds) };
        setHistory([snap]);
        setHistCursor(0);
        // DO NOT call setEdits({}) here — that is what caused the blank canvas
      }

      showToast('✓ Changes saved — canvas updated!', 3000);
    } catch(e) {
      setError('Save failed: ' + (e.response?.data?.detail || e.message));
    } finally {
      setSaving(false);
    }
  };

  const buildAllEdits = () => [
    ...Object.values(edits),
    ...[...deletedIds].map(id => {
      const orig = allBlocks.find(b => b.id === id);
      return orig ? { ...orig, deleted: true } : null;
    }).filter(Boolean),
  ];

  // ── Export ──────────────────────────────────────────────────────────────────
  const exportPdf = async () => {
    if (!originalPdf) { setError('No PDF loaded.'); return; }
    setExporting(true); setError('');
    try {
      const allEdits = buildAllEdits();
      const res = await authAxios.post(`${API}/export`,
        { pdf_data:originalPdf, edits:allEdits, page_count:pages.length, filename },
        { responseType:'blob' });
      const url = URL.createObjectURL(res.data);
      const a = document.createElement('a');
      a.href=url; a.download=filename.replace('.pdf','_edited.pdf')||'edited.pdf';
      a.click(); URL.revokeObjectURL(url);
      showToast('✓ PDF exported!');
    } catch(e) { setError('Export failed.'); }
    finally { setExporting(false); }
  };

  const pageData  = pages[currentPage];
  const selBlock  = selectedBlock ? getBlock(selectedBlock) : null;
  const counts    = currentBlocks.reduce((a,b) => ({...a,[b.type]:(a[b.type]||0)+1}), {});
  const editCount = Object.keys(edits).length + deletedIds.size;

  // ── Auth gate ─────────────────────────────────────────────────────────────
  if (!token) return <LoginScreen onLogin={handleLogin} />;

  return (
    <div className="app">
      {/* ── Sidebar ── */}
      <aside className="sidebar">
        <div className="logo">
          <span className="logo-mark">◈</span>
          <span className="logo-text">PDF<b>Studio</b></span>
          {editCount>0 && <span className="edit-badge">{editCount}</span>}
          <button className="cmd-trigger" title="Command palette (Ctrl+K)"
            onClick={() => setShowCmdPalette(true)}>⌘K</button>
          {authUser && <span className="user-badge">👤 {authUser}</span>}
          <button className="logout-btn" title="Sign out" onClick={handleLogout}>⏻</button>
        </div>

        <div className="drop-zone" ref={dropRef}
          onDragOver={e=>{e.preventDefault();dropRef.current?.classList.add('drag-over');}}
          onDragLeave={()=>dropRef.current?.classList.remove('drag-over')}
          onDrop={e=>{e.preventDefault();dropRef.current?.classList.remove('drag-over');handleFile(e.dataTransfer.files[0]);}}
          onClick={()=>fileRef.current?.click()}>
          <input ref={fileRef} type="file" accept=".pdf" style={{display:'none'}}
            onChange={e=>handleFile(e.target.files[0])} />
          <div className="drop-icon">📄</div>
          <p>{filename||'Drop PDF here'}<br/><small>click or drag to open</small></p>
        </div>

        {error && <div className="error-msg">⚠ {error}</div>}

        {pages.length > 0 && (
          <>
            <div className="stat-row">
              <div className="stat"><span>📝</span><b>{counts.text||0}</b><small>text</small></div>
              <div className="stat"><span>📊</span><b>{counts.table||0}</b><small>tables</small></div>
              <div className="stat"><span>🖼️</span><b>{counts.image||0}</b><small>images</small></div>
              <div className="stat"><span>🔖</span><b>{counts.annotation||0}</b><small>annots</small></div>
            </div>

            <div className="sb-tabs">
              {['blocks','summary'].map(t => (
                <button key={t} className={`sb-tab ${sidebarTab===t?'active':''}`}
                  onClick={()=>setSidebarTab(t)}>
                  {t==='blocks'?'⬡ Blocks':'📋 Summary'}
                </button>
              ))}
            </div>

            {sidebarTab==='blocks' && (
              <>
                <div className="filter-row">
                  {['all','text','table','image','annotation'].map(f=>(
                    <button key={f} className={`filter-btn ${filter===f?'active':''}`}
                      style={{'--fc':typeColor[f]||'#8b5cf6'}} onClick={()=>setFilter(f)}>
                      {f==='all'?'All':typeLabel[f]}
                    </button>
                  ))}
                </div>
                <div className="block-list">
                  {visibleBlocks.length===0
                    ? <p className="muted">No blocks on this page</p>
                    : visibleBlocks.map(b => {
                        const eb = getBlock(b);
                        return (
                          <div key={b.id}
                            className={`block-item ${selectedBlock?.id===b.id?'selected':''} ${edits[b.id]?'edited':''}`}
                            onClick={()=>setSelectedBlock(b)}>
                            <span className="block-icon">{typeIcon[b.type]}</span>
                            <span className="block-preview">
                              {b.type==='text' ? (eb.content||'').slice(0,42) :
                               b.type==='table' ? `${(eb.rows||[]).length}r × ${(eb.rows?.[0]||[]).length}c` :
                               b.type==='annotation' ? `${eb.annot_type||'highlight'}` : 'Image'}
                            </span>
                            {edits[b.id] && <span className="block-dot" />}
                          </div>
                        );
                      })
                  }
                </div>
              </>
            )}

            {sidebarTab==='summary' && (
              <div className="summary-panel">
                <p className="summary-title">Edit Summary</p>
                <div className="summary-row"><span>Modified</span><b>{Object.keys(edits).length}</b></div>
                <div className="summary-row"><span>Deleted</span><b>{deletedIds.size}</b></div>
                <div className="summary-row"><span>Pages</span><b>{pages.length}</b></div>
                <div className="summary-row"><span>File</span><b className="summary-fname">{filename||'—'}</b></div>
                {Object.values(edits).slice(0,8).map(e=>(
                  <div key={e.id} className="summary-edit-row">
                    {typeIcon[e.type]} P{e.page+1} {e.content?`"${e.content.slice(0,18)}…"`:''}
                  </div>
                ))}
              </div>
            )}

            <AddAnnotBar onAdd={addAnnotation} />

            <div className="sidebar-actions">
              <button className="action-btn" onClick={()=>setShowSearch(s=>!s)} title="Ctrl+F">🔍 Search</button>
              <button className="action-btn" onClick={()=>setShowFontMgr(true)}>🔤 Fonts</button>
              <button className="action-btn" onClick={()=>setShowPageMgr(true)}>📄 Pages</button>
              <button className="action-btn" onClick={()=>setShowOCR(s=>!s)}>🔎 OCR</button>
            </div>

            <button className="save-btn" onClick={saveChanges}
              disabled={saving || !originalPdf || (Object.keys(edits).length === 0 && deletedIds.size === 0)}>
              {saving ? '⏳ Saving…' : '💾 Save Changes'}
            </button>
            <button className="export-btn" onClick={exportPdf} disabled={exporting||!originalPdf}>
              {exporting?'⏳ Exporting…':'⬇ Download PDF'}
            </button>
          </>
        )}
      </aside>

      {/* ── Main canvas ── */}
      <main className="main">
        {pages.length>0 && (
          <div className="toolbar">
            <button className="tb-btn" onClick={undo} disabled={!canUndo} title="Ctrl+Z">↩ Undo</button>
            <button className="tb-btn" onClick={redo} disabled={!canRedo} title="Ctrl+Y">↪ Redo</button>
            <div className="tb-sep"/>
            <button className="tb-btn" onClick={()=>setZoom(z=>Math.max(0.4,z-0.15))}>−</button>
            <span className="tb-zoom">{Math.round(zoom*100)}%</span>
            <button className="tb-btn" onClick={()=>setZoom(z=>Math.min(3,z+0.15))}>+</button>
            <button className="tb-btn" onClick={()=>setZoom(1.4)}>↺</button>
            <div className="tb-sep"/>
            <button className="tb-btn" onClick={()=>handlePageOp([{type:'rotate',page:currentPage,degrees:90}])}>🔄 Rotate</button>
            <button className="tb-btn" onClick={()=>handlePageOp([{type:'insert_blank',after:currentPage}])}>+ Page</button>
            <button className="tb-btn" onClick={()=>pages.length>1&&handlePageOp([{type:'delete',page:currentPage}])}
              disabled={pages.length<=1}>🗑 Del Page</button>
            <div style={{flex:1}}/>
            <button className="tb-btn" onClick={()=>setShowCmdPalette(true)} title="Ctrl+K">⌘K Commands</button>
            <span className="tb-hint">Drag blocks · Ctrl+K · Del key</span>
          </div>
        )}

        {showSearch && (
          <SearchReplace originalPdf={originalPdf} pages={pages}
            onHighlights={setHighlights}
            onMultiPageReplace={handleMultiPageReplace}
            onClose={()=>setShowSearch(false)} />
        )}

        {showOCR && (
          <OCRPanel originalPdf={originalPdf} currentPage={currentPage}
            onBlocksAdded={handleOCRBlocks}
            onClose={()=>setShowOCR(false)} showToast={showToast} />
        )}

        {loading && (
          <div className="loading-overlay">
            <div className="spinner"/>
            <p>Parsing PDF…<br/><small>extracting text, tables & images</small></p>
          </div>
        )}

        {pages.length===0 && !loading && (
          <div className="empty-state">
            <div className="empty-icon">📑</div>
            <h2>PDF Studio v3</h2>
            <p>Upload a PDF to start editing.<br/>
               Text, tables, images and annotations detected automatically.</p>
            <div className="empty-features">
              <span>📝 Edit text</span><span>📊 Tables</span>
              <span>🖼️ Images</span><span>🔖 Annotate</span>
              <span>🔎 OCR</span><span>📄 Page mgmt</span>
            </div>
          </div>
        )}

        {pageData && (
          <>
            <div className="pages-strip">
              {pages.map((p,i) => {
                const pgEdits = (p.blocks||[]).filter(b=>edits[b.id]||deletedIds.has(b.id)).length;
                const isScanned = p.is_scanned;
                return (
                  <div key={i} className={`page-thumb ${i===currentPage?'active':''}`}
                    onClick={()=>{setCurrentPage(i);setSelectedBlock(null);}}>
                    <img src={p.thumbnail} alt={`P${i+1}`} />
                    <span>P{i+1}</span>
                    {pgEdits>0 && <span className="thumb-badge">{pgEdits}</span>}
                    {isScanned && <span className="thumb-ocr-badge" title="Scanned page — run OCR">OCR</span>}
                  </div>
                );
              })}
            </div>

            <div className="canvas-scroll">
              <div className="page-canvas" style={{
                width:pageData.width*zoom, height:pageData.height*zoom, position:'relative'}}>
                <img src={pageData.thumbnail} alt={`Page ${currentPage+1}`}
                  style={{width:'100%',height:'100%',display:'block',userSelect:'none'}}
                  draggable={false} />

                {highlights.filter(h=>h.page===currentPage).map((h,i)=>(
                  <div key={i} style={{
                    position:'absolute',left:h.x*zoom,top:h.y*zoom,
                    width:h.width*zoom,height:h.height*zoom,
                    background:'rgba(255,200,0,0.4)',border:'2px solid #f59e0b',
                    borderRadius:2,zIndex:5,pointerEvents:'none'}} />
                ))}

                {visibleBlocks.map(b=>(
                  <BlockOverlay key={b.id} block={getBlock(b)} scale={zoom}
                    selected={selectedBlock?.id===b.id}
                    onClick={setSelectedBlock}
                    onDragEnd={handleBlockDrag} />
                ))}
              </div>
            </div>
          </>
        )}

        {toast && <div className="toast">{toast}</div>}
      </main>

      {/* ── Right panel ── */}
      <aside className={`right-panel ${selBlock?'open':''}`}>
        {selBlock ? (
          <>
            <div className="rp-header">
              <span>{typeIcon[selBlock.type]} {typeLabel[selBlock.type]} Editor</span>
              <button className="close-btn" onClick={()=>setSelectedBlock(null)}>✕</button>
            </div>
            <div className="rp-meta">
              Page {selBlock.page+1} · ({Math.round(selBlock.x)}, {Math.round(selBlock.y)}) ·
              {Math.round(selBlock.width)}×{Math.round(selBlock.height)} pt
            </div>
            {selBlock.type==='text'       && <TextEditor       block={selBlock} onChange={updateEdit} onDelete={()=>deleteBlock(selBlock.id)} />}
            {selBlock.type==='table'      && <TableEditor      block={selBlock} onChange={updateEdit} onDelete={()=>deleteBlock(selBlock.id)} />}
            {selBlock.type==='image'      && <ImageEditor      block={selBlock} onChange={updateEdit} onDelete={()=>deleteBlock(selBlock.id)} />}
            {selBlock.type==='annotation' && <AnnotationEditor block={selBlock} onChange={updateEdit} onDelete={()=>deleteBlock(selBlock.id)} />}
            {edits[selBlock?.id] && (
              <div style={{padding:'0 14px 14px'}}>
                <button className="save-block-btn" onClick={saveChanges} disabled={saving}>
                  {saving ? '⏳ Saving…' : '💾 Save & Preview Changes'}
                </button>
              </div>
            )}
          </>
        ) : pages.length>0 ? (
          <div className="rp-hint">
            <span className="rp-hint-icon">👆</span>
            <p>Click any coloured block on the page to edit it.<br/>
               <small>Drag blocks to reposition them.</small></p>
            <div className="rp-legend">
              {Object.entries(typeColor).map(([t,c])=>(
                <div key={t} className="rp-legend-row">
                  <span style={{width:10,height:10,borderRadius:2,background:c,display:'inline-block'}}/>&nbsp;{typeLabel[t]}
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </aside>

      {showFontMgr && <FontManager onClose={()=>setShowFontMgr(false)} onFontInstalled={n=>showToast(`✓ Font "${n}" ready`)} token={token} />}
      {showCmdPalette && <CommandPalette onCommand={handleCommand} onClose={()=>setShowCmdPalette(false)} />}
      {showPageMgr && <PageManager pages={pages} originalPdf={originalPdf} currentPage={currentPage}
        onPagesChanged={d=>{
          setOriginalPdf(d.pdf_data);
          setPages(prev => d.thumbnails.map((t,i)=>({...prev[i]||{blocks:[],width:595,height:842},...t})));
          setCurrentPage(c=>Math.min(c,d.page_count-1));
          setShowPageMgr(false);
        }}
        onClose={()=>setShowPageMgr(false)} showToast={showToast} />}
    </div>
  );
}
