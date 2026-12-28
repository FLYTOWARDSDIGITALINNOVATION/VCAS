import React, { useState } from 'react';
import { ChevronDown } from 'lucide-react';

export default function SearchableFeeComponent({
  value, options, onChange, id = 'tuition-fee-component',
  placeholder = 'Search fee component', required = false,
  containerClassName = '',
  inputClassName = 'w-full p-2.5 pr-9 bg-white border border-slate-200 rounded-xl text-slate-800 font-semibold focus:border-blue-500 focus:outline-none shadow-2xs'
}) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [active, setActive] = useState(0);
  const selected = options.find(option => option.value === value);
  const filtered = options.filter(option =>
    option.label.toLowerCase().includes(query.trim().toLowerCase())
  );

  const close = () => {
    setOpen(false);
    setQuery('');
    setActive(0);
  };

  const select = option => {
    onChange(option.value);
    close();
  };

  return (
    <div className={`relative ${containerClassName}`} onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) close();
    }}>
      <input
        id={id}
        role="combobox"
        aria-autocomplete="list"
        aria-expanded={open}
        aria-controls={`${id}-options`}
        aria-activedescendant={open && filtered[active] ? `${id}-option-${filtered[active].value}` : undefined}
        autoComplete="off"
        value={open ? query : selected?.label || ''}
        placeholder={selected?.label || placeholder}
        required={required}
        onFocus={event => {
          setOpen(true);
          setActive(Math.max(0, options.findIndex(option => option.value === value)));
          event.currentTarget.select();
        }}
        onClick={() => setOpen(true)}
        onChange={event => {
          setQuery(event.target.value);
          setActive(0);
          setOpen(true);
        }}
        onKeyDown={event => {
          if (event.key === 'Escape') close();
          if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
            event.preventDefault();
            setOpen(true);
            setActive(index => Math.max(0, Math.min(filtered.length - 1, index + (event.key === 'ArrowDown' ? 1 : -1))));
          }
          if (event.key === 'Enter' && open) {
            event.preventDefault();
            if (filtered[active]) select(filtered[active]);
          }
        }}
        className={inputClassName}
      />
      <ChevronDown aria-hidden="true" className="absolute right-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-600 pointer-events-none" />
      {open && (
        <div id={`${id}-options`} role="listbox" className="absolute z-30 mt-1 w-full min-w-max max-h-60 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg font-['Segoe_UI',Arial,sans-serif]">
          {filtered.length ? filtered.map((option, index) => (
            <div
              key={option.value}
              id={`${id}-option-${option.value}`}
              role="option"
              aria-selected={option.value === value}
              onMouseDown={event => event.preventDefault()}
              onClick={() => select(option)}
              className={`px-3 py-1 cursor-default text-[13px] leading-5 font-normal ${index === active ? 'bg-blue-600 text-white' : 'text-slate-900'}`}
            >
              {option.label}
            </div>
          )) : <div className="px-3 py-2 text-sm text-slate-500">No matching components</div>}
        </div>
      )}
    </div>
  );
}
