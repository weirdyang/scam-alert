// Tiny escaping template. Every interpolated value is escaped unless wrapped in raw().

const RAW = Symbol('raw');
export type Raw = { [RAW]: true; value: string };

export const raw = (value: string): Raw => ({ [RAW]: true, value });

const isRaw = (v: unknown): v is Raw => typeof v === 'object' && v !== null && RAW in v;

export function escape(value: unknown): string {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function render(v: unknown): string {
  if (v === null || v === undefined || v === false) return '';
  if (Array.isArray(v)) return v.map(render).join('');
  if (isRaw(v)) return v.value;
  return escape(v);
}

export function html(strings: TemplateStringsArray, ...values: unknown[]): Raw {
  let out = strings[0] ?? '';
  values.forEach((v, i) => {
    out += render(v) + (strings[i + 1] ?? '');
  });
  return raw(out);
}
