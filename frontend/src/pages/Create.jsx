import { useEffect, useMemo, useState, useRef } from 'react';
import api from '../lib/api';
import { toast } from 'react-toastify';
import './Create.css';
import { useNavigate } from 'react-router-dom';

function Create() {
  const [title, setTitle] = useState('');
  const [titleErr, setTitleErr] = useState(false);   
  const titleRef = useRef(null);                     

  const [comics, setComics] = useState([]);
  const [filter, setFilter] = useState('');
  const [editingId, setEditingId] = useState(null);
  const [editingTitle, setEditingTitle] = useState('');
  const navigate = useNavigate();


function formatDate(createdAt) {
  if (!createdAt) return "";

  const localIso = createdAt.replace(" ", "T");
  const date = new Date(localIso);

  return date.toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}



  const load = async () => {
    try {
      const res = await api.get('/api/comics');
      setComics(res.data);
    } catch {
      toast.error('Could not load comics');
    }
  };
    const add = async () => {
      const t = title.trim();

      // üres cím → piros keret + fókusz, és kilépünk
      if (!t) {
        setTitleErr(true);
        titleRef.current?.focus();
        return;
      }
      setTitleErr(false);

  try {
    await api.post('/api/comics', { title: t });
    setTitle('');
    await load();
    toast.success('Comic created');
  } catch (err) {
    console.error(err);
    toast.error('Create failed');
  }
};


  const startEdit = (c) => {
    setEditingId(c.id);
    setEditingTitle(c.title);
  };

  const saveEdit = async () => {
    const t = editingTitle.trim();
    if (!t) return;
    try {
      await api.put(`/api/comics/${editingId}`, { title: t });
      setEditingId(null);
      setEditingTitle('');
      await load();
      toast.success('Comic updated');
    } catch {
      toast.error('Update failed');
    }
  };

  const cancelEdit = () => {
    setEditingId(null);
    setEditingTitle('');
  };

const remove = async (id, title) => {
  const ok = window.confirm(`Delete "${title}"?`);
  if (!ok) return;
  try {
    await api.delete(`/api/comics/${id}`);
    await load();
    toast.success('Comic deleted');
  } catch (e) {
    const msg = e?.response?.data?.error || e.message;
    console.error('Delete failed:', msg);
    toast.error(`Delete failed: ${msg}`);
  }
};


  const onAddKey = (e) => {
    if (e.key === 'Enter') add();
  };
  const onEditKey = (e) => {
    if (e.key === 'Enter') saveEdit();
    if (e.key === 'Escape') cancelEdit();
  };

  // Keresőszűrés
  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return comics;
    return comics.filter(c => c.title.toLowerCase().includes(q));
  }, [comics, filter]);

  useEffect(() => { load(); }, []);

return (
  <div className="create-wrap">
    <h1 className="page-title">My Comics</h1>

    <div className="create-toolbar">
      <div className="create-left">
        <input
          ref={titleRef}
          className={`input ${titleErr ? 'input-error' : ''}`}
          value={title}
          placeholder="New comic title"
          onChange={(e) => {
            setTitle(e.target.value);
            if (titleErr && e.target.value.trim()) setTitleErr(false);
          }}
          onKeyDown={(e) => e.key === 'Enter' && add()}
        />
        <button className="create-buttons add" onClick={add} >
          Add
        </button>
      </div>

      <div className="create-right">
        <input
          className="input input-search"
          placeholder="Search..."
          value={filter}
          onChange={(e) => setFilter(e.target.value)}
        />
        <span className="count-badge">{filtered.length}</span>
      </div>
    </div>


    {/* lista */}
    <ul className="comic-list">
      {filtered.map((c) => (
        <li key={c.id} className="comic-item">
        {editingId === c.id ? (
          /* ======== EDITING (átnevezés) ======== */
          <div className="comic-row">
            <input
              className="input input-edit"
              value={editingTitle}
              onChange={(e) => setEditingTitle(e.target.value)}
              onKeyDown={onEditKey}
              autoFocus
            />
            <div className="actions">
              <button type="button" className="create-buttons save"  onClick={saveEdit}>Save</button>
              <button type="button" className="create-buttons back"  onClick={cancelEdit}>Back</button>
              <button type="button" className="create-buttons open"  onClick={() => navigate(`/editor/${c.id}`)}>Open</button>
              <button type="button" className="create-buttons delete" onClick={() => remove(c.id, c.title)}>Delete</button>
            </div>
          </div>
        ) : (
          /* ======== DEFAULT ======== */
          <div className="comic-row">
            <div className="comic-meta">
              <span className="comic-title">{c.title}</span>
              {c.created_at && (
                <span className="comic-date">
                  {c.created_at ? formatDate(c.created_at) : ''}
                </span>
              )}
            </div>
            <div className="actions">
              <button type="button" className="create-buttons open"  onClick={() => navigate(`/editor/${c.id}`)}>Open</button>
              <button type="button" className="create-buttons rename"  onClick={() => startEdit(c)}>Rename</button>
              <button type="button" className="create-buttons delete" onClick={() => remove(c.id, c.title)}>Delete</button>
            </div>
          </div>
        )}

        </li>
      ))}

      {filtered.length === 0 && (
        <li className="empty-state"> Create your first comic now! ✨</li>
      )}
    </ul>
  </div>
);
}


export default Create;