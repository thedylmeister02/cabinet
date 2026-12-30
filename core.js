export const CATEGORIES = ['Statues', 'Action figures', 'Hot Toys', 'LEGO', 'DVD', 'Blu-ray', 'Trading cards'];
export const CURRENCIES = ['EUR', 'GBP', 'USD'];
export const CONDITIONS = ['Sealed', 'Opened'];
export const GRADES = ['Mint', 'Near mint', 'Excellent', 'Good', 'Fair', 'Poor'];
export const money = (minor, currency = 'EUR') => new Intl.NumberFormat('en-IE', { style: 'currency', currency }).format(minor / 100);
export function parseMoney(input, optional = false) {
  const value = String(input ?? '').trim();
  if (!value && optional) return null;
  if (!/^\d{1,9}(\.\d{1,2})?$/.test(value)) throw new Error('Enter a positive price with at most two decimal places.');
  const [whole, fraction = ''] = value.split('.');
  return Number(whole) * 100 + Number(fraction.padEnd(2, '0'));
}
export function validGTIN(code) {
  if (!/^(\d{8}|\d{12}|\d{13}|\d{14})$/.test(code)) return false;
  const digits = [...code].map(Number); const check = digits.pop();
  const sum = digits.reverse().reduce((s, d, i) => s + d * (i % 2 ? 1 : 3), 0);
  return (10 - sum % 10) % 10 === check;
}
const text = (value, max = 500) => typeof value === 'string' && value.length <= max;
export function validateItem(item) {
  if (!item || typeof item !== 'object') throw new Error('Invalid item.');
  if (!text(item.id, 100) || !item.id || !text(item.title, 180) || !item.title.trim()) throw new Error('An item needs a title.');
  if (!CATEGORIES.includes(item.category) || !CONDITIONS.includes(item.condition) || !CURRENCIES.includes(item.currency)) throw new Error('Invalid category, condition or currency.');
  if (!['owned', 'wish'].includes(item.status) || !GRADES.includes(item.grade)) throw new Error('Invalid collection status or grade.');
  if (!Number.isInteger(item.quantity) || item.quantity < 1 || item.quantity > 9999) throw new Error('Quantity must be between 1 and 9,999.');
  for (const field of ['paid', 'value']) if (item[field] !== null && (!Number.isSafeInteger(item[field]) || item[field] < 0 || item[field] > 99999999999)) throw new Error('Invalid price.');
  for (const field of ['brand', 'edition', 'barcode', 'location', 'store', 'grading']) if (!text(item[field], 200)) throw new Error('Item detail is missing or too long.');
  if (!text(item.notes, 5000)) throw new Error('Notes are missing or too long.');
  if (!text(item.photo, 1500000) || (item.photo && !(/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/.test(item.photo) || /^https:\/\/[^/]+\.ebayimg\.com\//.test(item.photo)))) throw new Error('Invalid photo.');
  if (!text(item.acquired ?? '', 10) || (item.acquired && (!/^\d{4}-\d{2}-\d{2}$/.test(item.acquired) || new Date(item.acquired).toISOString().slice(0, 10) !== item.acquired))) throw new Error('Invalid purchase date.');
  if (!text(item.createdAt, 40) || !Number.isFinite(Date.parse(item.createdAt))) throw new Error('Invalid creation date.');
  if (!text(item.updatedAt, 40) || !Number.isFinite(Date.parse(item.updatedAt))) throw new Error('Invalid update date.');
  return item;
}
export function totals(items, currency) {
  const owned = items.filter(x => x.status === 'owned' && x.currency === currency);
  return {
    count: owned.reduce((s, x) => s + x.quantity, 0),
    paid: owned.reduce((s, x) => s + (x.paid ?? 0) * x.quantity, 0),
    value: owned.reduce((s, x) => s + (x.value ?? 0) * x.quantity, 0),
    valued: owned.filter(x => x.value !== null).reduce((s, x) => s + x.quantity, 0),
    costKnown: owned.filter(x => x.paid !== null).reduce((s, x) => s + x.quantity, 0),
    comparableCost: owned.filter(x => x.value !== null && x.paid !== null).reduce((s, x) => s + x.paid * x.quantity, 0),
    comparableValue: owned.filter(x => x.value !== null && x.paid !== null).reduce((s, x) => s + x.value * x.quantity, 0),
    otherCurrency: items.filter(x => x.status === 'owned' && x.currency !== currency).length
  };
}
export function filterItems(items, { query = '', category = 'All', condition = 'All', status = 'owned', sort = 'newest' } = {}) {
  const q = query.trim().toLowerCase();
  const result = items.filter(x => x.status === status && (category === 'All' || x.category === category) && (condition === 'All' || x.condition === condition) && [x.title, x.brand, x.edition, x.barcode, x.location, x.notes].join(' ').toLowerCase().includes(q));
  result.sort((a, b) => sort === 'title' ? a.title.localeCompare(b.title) : sort === 'category' ? a.category.localeCompare(b.category) || a.title.localeCompare(b.title) : b.createdAt.localeCompare(a.createdAt));
  return result;
}
export function duplicateOf(items, item) {
  return items.find(x => x.id !== item.id && x.status === item.status && ((item.barcode && x.barcode === item.barcode) || (x.title.toLowerCase() === item.title.toLowerCase() && x.edition.toLowerCase() === item.edition.toLowerCase())));
}
export function parseBackup(raw) {
  if (raw.length > 50 * 1024 * 1024) throw new Error('Backup exceeds 50 MB.');
  const data = JSON.parse(raw);
  if (data.app !== 'cabinet' || data.version !== 1 || !Array.isArray(data.items) || data.items.length > 10000) throw new Error('This is not a supported Cabinet backup.');
  const ids = new Set();
  data.items.forEach(item => { validateItem(item); if (ids.has(item.id)) throw new Error('Backup contains duplicate IDs.'); ids.add(item.id); });
  return data.items;
}
export function toCSV(items) {
  const fields = ['title', 'category', 'brand', 'edition', 'condition', 'grade', 'grading', 'status', 'quantity', 'currency', 'paid', 'value', 'barcode', 'acquired', 'store', 'location', 'notes'];
  const quote = value => '"' + String(value ?? '').replace(/^[=+@\-\t\r]/, "'$&").replaceAll('"', '""') + '"';
  return '\uFEFF' + [fields.map(quote).join(','), ...items.map(item => fields.map(f => quote(['paid', 'value'].includes(f) && item[f] !== null ? (item[f] / 100).toFixed(2) : item[f])).join(','))].join('\r\n');
}
export function safeURL(value) { try { const url = new URL(value); return url.protocol === 'https:' ? url.href : ''; } catch { return ''; } }
