import { Search } from 'lucide-react';

export function FilterBar({ filters, values, onChange }) {
  return (
    <div className="filter-bar">
      {filters.map((f) => (
        <div className="filter-field" key={f.key}>
          <label>{f.label}</label>
          {f.type === 'select' ? (
            <select value={values[f.key] || ''} onChange={(e) => onChange(f.key, e.target.value)}>
              <option value="">All</option>
              {f.options.map((opt) => (
                <option key={opt.value} value={opt.value}>{opt.label}</option>
              ))}
            </select>
          ) : (
            <input
              type={f.type || 'text'}
              placeholder={f.placeholder || ''}
              value={values[f.key] || ''}
              onChange={(e) => onChange(f.key, e.target.value)}
            />
          )}
        </div>
      ))}
    </div>
  );
}

export function SearchField({ value, onChange, placeholder = 'Search name or phone…' }) {
  return (
    <div className="filter-field" style={{ minWidth: 220 }}>
      <label>Search</label>
      <div style={{ position: 'relative' }}>
        <Search size={14} style={{ position: 'absolute', left: 10, top: 10, color: 'var(--muted-soft)' }} />
        <input
          style={{ paddingLeft: 30 }}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
        />
      </div>
    </div>
  );
}

const statusBadgeClass = (status) => {
  if (status === 'served' || status === 'approved') return '';
  if (status === 'skipped' || status === 'rejected' || status === 'cancelled') return 'paused';
  return 'pending';
};

export function DataTable({ columns, rows, emptyLabel = 'No records found' }) {
  if (!rows || rows.length === 0) {
    return <div className="table-wrap"><div className="center-note">{emptyLabel}</div></div>;
  }

  return (
    <div className="table-wrap">
      <div className="table-scroll">
        <table className="data-table">
          <thead>
            <tr>
              {columns.map((c) => <th key={c.key}>{c.label}</th>)}
            </tr>
          </thead>
          <tbody>
            {rows.map((row, i) => (
              <tr key={row._id || i}>
                {columns.map((c) => (
                  <td key={c.key} className={c.mono ? 'mono' : ''}>
                    {c.render ? c.render(row) : row[c.key]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function StatusBadge({ status }) {
  return <span className={`badge ${statusBadgeClass(status)}`}><span className="badge-dot" />{status}</span>;
}
