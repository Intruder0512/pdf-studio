import React, { useState } from 'react';

const API = '/api';

export default function SearchReplace({ originalPdf, pages, onHighlights, onMultiPageReplace, onClose }) {
  const [find, setFind]         = useState('');
  const [replace, setReplace]   = useState('');
  const [caseSensitive, setCS]  = useState(false);
  const [results, setResults]   = useState([]);
  const [searching, setSearching] = useState(false);
  const [replacing, setReplacing] = useState(false);

  const doSearch = async () => {
    if (!find.trim() || !originalPdf) return;
    setSearching(true);
    try {
      const r = await fetch(`${API}/search-replace`, {
        method:'POST', headers:{'Content-Type':'application/json'},
        body: JSON.stringify({ pdf_data:originalPdf, find, replace,
                               case_sensitive:caseSensitive, page_count:pages.length }),
      });
      const d = await r.json();
      setResults(d.matches||[]);
      onHighlights&&onHighlights(d.matches||[]);
    } catch{}
    setSearching(false);
  };

  const doReplace = async () => {
    if (!find.trim() || !replace) return;
    setReplacing(true);
    await onMultiPageReplace(find, replace);
    setResults([]); onHighlights&&onHighlights([]);
    setReplacing(false);
  };

  return (
    <div className="sr-panel">
      <div className="sr-header">
        <span>🔍 Search & Replace</span>
        <button className="fm-close" onClick={()=>{onHighlights([]);onClose();}}>✕</button>
      </div>
      <div className="sr-row">
        <input className="sr-input" placeholder="Find…" value={find}
          onChange={e=>setFind(e.target.value)}
          onKeyDown={e=>e.key==='Enter'&&doSearch()} />
        <button className="sr-btn" onClick={doSearch} disabled={searching}>
          {searching?'…':'Find'}
        </button>
      </div>
      <div className="sr-row">
        <input className="sr-input" placeholder="Replace with…" value={replace}
          onChange={e=>setReplace(e.target.value)} />
        <button className="sr-btn sr-btn-replace" onClick={doReplace} disabled={replacing||!results.length||!replace}>
          {replacing?'…':'Replace all'}
        </button>
      </div>
      <div className="sr-row sr-opts">
        <label>
          <input type="checkbox" checked={caseSensitive} onChange={e=>setCS(e.target.checked)} />
          &nbsp;Case-sensitive
        </label>
        {results.length>0 && <span className="sr-count">{results.length} match{results.length!==1?'es':''}</span>}
      </div>
      {results.length>0 && (
        <div className="sr-results">
          {results.map((m,i)=>(
            <div key={i} className="sr-match">
              Page {m.page+1} · x{Math.round(m.x)}, y{Math.round(m.y)}
            </div>
          ))}
        </div>
      )}
      {results.length===0&&find&&!searching&&(
        <div className="sr-no-results">No matches found</div>
      )}
    </div>
  );
}
