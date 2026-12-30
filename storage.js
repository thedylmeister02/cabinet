let db;
export async function openDB() {
  if (db) return db;
  db = await new Promise((resolve, reject) => {
    const request = indexedDB.open('cabinet', 1);
    request.onupgradeneeded = () => { request.result.createObjectStore('items', { keyPath: 'id' }); request.result.createObjectStore('settings'); };
    request.onsuccess = () => { request.result.onversionchange = () => { request.result.close(); db = null; }; resolve(request.result); };
    request.onerror = () => reject(new Error('Collection storage is unavailable. Try a regular browser window.'));
    request.onblocked = () => reject(new Error('Close other Cabinet tabs and try again.'));
  });
  return db;
}
async function transaction(store, mode, perform) {
  const database = await openDB();
  return new Promise((resolve, reject) => {
    const tx = database.transaction(store, mode); let result;
    try { const request = perform(tx.objectStore(store)); if (request) request.onsuccess = () => { result = request.result; }; } catch (e) { tx.abort(); reject(e); }
    tx.oncomplete = () => resolve(result); tx.onerror = () => reject(new Error('Could not save your collection. Storage may be full. Export a backup before clearing any data.')); tx.onabort = () => reject(new Error('Storage update was cancelled. Your previous collection is unchanged.'));
  });
}
export const allItems = () => transaction('items', 'readonly', s => s.getAll());
export const putItem = item => transaction('items', 'readwrite', s => s.put(item));
export const deleteItem = id => transaction('items', 'readwrite', s => s.delete(id));
export const getSetting = key => transaction('settings', 'readonly', s => s.get(key));
export const setSetting = (key, value) => transaction('settings', 'readwrite', s => s.put(value, key));
export const replaceItems = items => transaction('items', 'readwrite', s => { s.clear(); items.forEach(item => s.put(item)); });
