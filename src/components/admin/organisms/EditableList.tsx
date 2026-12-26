import { Plus, Trash2 } from "lucide-react";
import { useState } from "react";
import { INPUT_BASE } from "../products/productEditorFields";

function EditableList({
  label,
  items,
  onChange,
  placeholder,
}: {
  label: string;
  items: string[];
  onChange: (items: string[]) => void;
  placeholder: string;
}) {
  const [draft, setDraft] = useState('');

  const addItem = () => {
    const v = draft.trim();
    if (!v || items.length >= 30 || items.includes(v)) return;
    onChange([v, ...items]);
    setDraft('');
  };

  const removeItem = (idx: number) => {
    onChange(items.filter((_, i) => i !== idx));
  };

  return (
    <div className="min-w-0 space-y-3 rounded-ui border border-ui-line bg-ui-tint p-3">
      <p className="text-xs font-semibold text-gray-700">{label}</p>
      <div className="flex min-w-0 gap-2">
        <input
          type="text"
          className={`${INPUT_BASE} min-w-0 min-h-11 text-base`}
          aria-label={label}
          maxLength={500}
          placeholder={placeholder}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault();
              addItem();
            }
          }}
        />
        <button
          type="button"
          onClick={addItem}
          disabled={!draft.trim() || items.length >= 30 || items.includes(draft.trim())}
          aria-label={`${label} əlavə et`}
          className="inline-flex items-center justify-center min-h-11 shrink-0 rounded-ui-sm bg-ui-brand px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
        >
          <Plus className="h-3 w-3" />
        </button>
      </div>

      <ul className="space-y-1 text-xs">
        {items.map((it, idx) => (
          <li
            key={idx}
            className="flex items-start justify-between rounded-ui-sm bg-ui-surface px-2 py-1 shadow-ui"
          >
            <input aria-label={`${label} ${idx + 1}`} className="mr-2 min-w-0 flex-1 bg-transparent p-2 text-base sm:text-sm" value={it} maxLength={500} onChange={event => onChange(items.map((item, index) => index === idx ? event.target.value : item))} />
            <button
              type="button"
              onClick={() => removeItem(idx)}
              aria-label="Bəndi sil"
              className="grid size-11 shrink-0 place-items-center rounded-ui-sm text-ui-muted hover:bg-red-50 hover:text-red-600"
            >
              <Trash2 className="h-3 w-3" />
            </button>
          </li>
        ))}
        {items.length === 0 && (
          <li className="text-[11px] italic text-gray-400">
            Hələ heç nə əlavə edilməyib.
          </li>
        )}
      </ul>
    </div>
  );
}
export default EditableList;