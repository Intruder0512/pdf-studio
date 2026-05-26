import React, { useState, useEffect, useRef } from 'react';

const COMMANDS = [
  { id:'export',    label:'Export PDF',           icon:'⬇', hint:'Ctrl+S',  group:'File'   },
  { id:'open',      label:'Open / upload PDF',    icon:'📂', hint:'',        group:'File'   },
  { id:'undo',      label:'Undo',                 icon:'↩', hint:'Ctrl+Z',  group:'Edit'   },
  { id:'redo',      label:'Redo',                 icon:'↪', hint:'Ctrl+Y',  group:'Edit'   },
  { id:'search',    label:'Search & Replace',     icon:'🔍', hint:'Ctrl+F',  group:'Edit'   },
  { id:'select_all_text',  label:'Select all text blocks',   icon:'📝', hint:'', group:'Select' },
  { id:'select_all_tables',label:'Select all table blocks',  icon:'📊', hint:'', group:'Select' },
  { id:'select_all_images',label:'Select all image blocks',  icon:'🖼️', hint:'', group:'Select' },
  { id:'delete_selected',  label:'Delete selected block',    icon:'🗑', hint:'Del', group:'Edit' },
  { id:'zoom_in',   label:'Zoom in',              icon:'+',  hint:'',        group:'View'   },
  { id:'zoom_out',  label:'Zoom out',             icon:'−',  hint:'',        group:'View'   },
  { id:'zoom_reset',label:'Reset zoom to 100%',  icon:'↺',  hint:'',        group:'View'   },
  { id:'fonts',     label:'Font manager',         icon:'🔤', hint:'',        group:'Tools'  },
  { id:'page_add',  label:'Insert blank page',    icon:'📄', hint:'',        group:'Pages'  },
  { id:'page_del',  label:'Delete current page',  icon:'🗑', hint:'',        group:'Pages'  },
  { id:'page_rot',  label:'Rotate page 90°',      icon:'🔄', hint:'',        group:'Pages'  },
  { id:'ocr',       label:'Run OCR on this page', icon:'🔎', hint:'',        group:'Tools'  },
  { id:'annot_highlight',  label:'Add highlight annotation', icon:'🟡', hint:'', group:'Annotate' },
  { id:'annot_note',       label:'Add sticky note',          icon:'📌', hint:'', group:'Annotate' },
];

export default function CommandPalette({ onCommand, onClose }) {
  const [query, setQuery]   = useState('');
  const [active, setActive] = useState(0);
  const inputRef = useRef();
  const listRef  = useRef();

  const filtered = COMMANDS.filter(c =>
    c.label.toLowerCase().includes(query.toLowerCase()) ||
    c.group.toLowerCase().includes(query.toLowerCase())
  );

  useEffect(() => { inputRef.current?.focus(); }, []);
  useEffect(() => { setActive(0); }, [query]);

  const run = (cmd) => { onCommand(cmd.id); onClose(); };

  const onKey = (e) => {
    if (e.key === 'ArrowDown') { e.preventDefault(); setActive(a => Math.min(a+1, filtered.length-1)); }
    if (e.key === 'ArrowUp')   { e.preventDefault(); setActive(a => Math.max(a-1, 0)); }
    if (e.key === 'Enter' && filtered[active]) run(filtered[active]);
    if (e.key === 'Escape') onClose();
  };

  useEffect(() => {
    const el = listRef.current?.children[active];
    el?.scrollIntoView({ block:'nearest' });
  }, [active]);

  return (
    <div className="cp-overlay" onClick={e => e.target === e.currentTarget && onClose()}>
      <div className="cp-modal">
        <div className="cp-search-row">
          <span className="cp-search-icon">⌘</span>
          <input ref={inputRef} className="cp-input" placeholder="Type a command…"
            value={query} onChange={e => setQuery(e.target.value)} onKeyDown={onKey} />
          <kbd className="cp-esc" onClick={onClose}>Esc</kbd>
        </div>
        <div className="cp-list" ref={listRef}>
          {filtered.length === 0
            ? <div className="cp-empty">No commands match "{query}"</div>
            : filtered.map((cmd, i) => (
              <div key={cmd.id}
                className={`cp-item ${i === active ? 'active' : ''}`}
                onClick={() => run(cmd)}
                onMouseEnter={() => setActive(i)}>
                <span className="cp-item-icon">{cmd.icon}</span>
                <span className="cp-item-label">{cmd.label}</span>
                <span className="cp-item-group">{cmd.group}</span>
                {cmd.hint && <kbd className="cp-item-hint">{cmd.hint}</kbd>}
              </div>
            ))
          }
        </div>
      </div>
    </div>
  );
}
