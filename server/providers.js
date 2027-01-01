import { validGTIN, parseMoney, safeURL } from '../public/core.js';
const markets = new Set(['EBAY_IE', 'EBAY_GB', 'EBAY_US', 'EBAY_DE']);
export class ProviderError extends Error { constructor(message, status = 502) { super(message); this.status = status; } }
export function validateImageSearch(body) {
  if(!body || typeof body !== 'object' || !markets.has(body.marketplace))throw new ProviderError('Choose a supported marketplace.',400);
  if(typeof body.image !== 'string' || body.image.length > 1500000 || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(body.image))throw new ProviderError('Upload a JPEG photo smaller than 1 MB after resizing.',400);
  const image=body.image.slice('data:image/jpeg;base64,'.length);
  const bytes=Buffer.from(image,'base64');
  if(bytes.length<4 || bytes[0]!==255 || bytes[1]!==216 || bytes[2]!==255 || bytes.toString('base64')!==image)throw new ProviderError('The photo is not a valid JPEG.',400);
  return {image,marketplace:body.marketplace};
}
export function ebayImageURL(value) {
  const safe=safeURL(value);if(!safe)return '';
  return new URL(safe).hostname.endsWith('.ebayimg.com') ? safe : '';
}
export function validateSearch(params) {
  const q = (params.get('q') || '').trim(); const mode = params.get('mode') || 'title'; const marketplace = params.get('marketplace') || 'EBAY_IE';
  if (!q || q.length > 180 || !['title','barcode','lego'].includes(mode) || !markets.has(marketplace)) throw new ProviderError('Invalid search. Use a title, barcode or LEGO set number.', 400);
  if (mode === 'barcode' && !validGTIN(q)) throw new ProviderError('Invalid UPC or EAN barcode.', 400);
  if (mode === 'lego' && !/^\d{3,10}(-\d{1,3})?$/.test(q)) throw new ProviderError('Use a LEGO set number, for example 10281-1.', 400);
  return { q, mode, marketplace };
}
export function validateSoldSearch(params) {
  const q=(params.get('q')||'').trim();
  const marketplace=params.get('marketplace')||'EBAY_IE';
  if(!q||q.length>180||!markets.has(marketplace))throw new ProviderError('Enter an item title and supported marketplace.',400);
  return {q,marketplace};
}
export function mapEbay(data) {
  return (data.itemSummaries || []).filter(x => x.buyingOptions?.includes('FIXED_PRICE')).slice(0,20).map(x => {
    let price = null; try { price = parseMoney(x.price?.value, true); } catch {}
    return { id:x.itemId, title:String(x.title || 'Untitled listing'), price, currency:x.price?.currency || 'EUR', condition:String(x.condition || 'Condition not specified'), source:'eBay', url:safeURL(x.itemWebUrl), image:ebayImageURL(x.image?.imageUrl), edition:'' };
  });
}
export function createProviders({ env = process.env, fetcher = fetch, now = Date.now } = {}) {
  let token = null; let tokenPending;
  async function jsonFetch(url, options = {}) {
    let response;
    try { response = await fetcher(url, { ...options, signal:AbortSignal.timeout(12000) }); }
    catch { throw new ProviderError('Catalogue connection timed out. Try again later.', 504); }
    if (!response.ok) {
      if(response.status===404)throw new ProviderError('No matching catalogue item was found.',404);
      if(response.status===429)throw new ProviderError('The catalogue is busy. Please try again later.',429);
      if(response.status===401 || response.status===403)throw new ProviderError('eBay credentials or API access were rejected. Check your production keyset and Browse API access.',502);
      throw new ProviderError('The catalogue provider rejected the request. Check server credentials and API access.');
    }
    try { return await response.json(); } catch { throw new ProviderError('The catalogue returned an invalid response.'); }
  }
  async function getToken() {
    if(token && token.expires > now()+60000)return token.value;
    if(tokenPending)return tokenPending;
    tokenPending=(async()=>{
      const auth=Buffer.from(`${env.EBAY_CLIENT_ID}:${env.EBAY_CLIENT_SECRET}`).toString('base64');
      const data=await jsonFetch('https://api.ebay.com/identity/v1/oauth2/token',{method:'POST',headers:{Authorization:`Basic ${auth}`,'Content-Type':'application/x-www-form-urlencoded'},body:'grant_type=client_credentials&scope=https%3A%2F%2Fapi.ebay.com%2Foauth%2Fapi_scope'});
      if(!data.access_token||!Number.isFinite(data.expires_in))throw new ProviderError('Invalid eBay authentication response.');
      token={value:data.access_token,expires:now()+data.expires_in*1000};return token.value;
    })();
    try{return await tokenPending;}finally{tokenPending=null;}
  }
  return {
    status:()=>({ebay:Boolean(env.EBAY_CLIENT_ID&&env.EBAY_CLIENT_SECRET),rebrickable:Boolean(env.REBRICKABLE_API_KEY)}),
    async searchImage(body) {
      const {image,marketplace}=validateImageSearch(body);
      if(!env.EBAY_CLIENT_ID||!env.EBAY_CLIENT_SECRET)throw new ProviderError('Connect eBay first: put your production Client ID and Client Secret in the local .env file, then restart Cabinet.',503);
      const access=await getToken();
      const url=new URL('https://api.ebay.com/buy/browse/v1/item_summary/search_by_image');
      url.searchParams.set('limit','20');url.searchParams.set('filter','buyingOptions:{FIXED_PRICE}');
      const data=await jsonFetch(url,{method:'POST',headers:{Authorization:`Bearer ${access}`,'X-EBAY-C-MARKETPLACE-ID':marketplace,'Content-Type':'application/json'},body:JSON.stringify({image})});
      return {items:mapEbay(data),searchedAt:new Date(now()).toISOString(),notice:'Visually similar eBay listings, not verified product identities. Match the maker, scale, edition, accessories and packaging. Prices are active asking prices, excluding shipping and tax, not sold values.'};
    },
    async search(params) {
      const {q,mode,marketplace}=validateSearch(params);
      if(mode==='lego') {
        if(!env.REBRICKABLE_API_KEY)throw new ProviderError('LEGO catalogue is not connected. Add a Rebrickable API key on the server, or enter the set manually.',503);
        const number=q.includes('-')?q:`${q}-1`;
        const data=await jsonFetch(`https://rebrickable.com/api/v3/lego/sets/${encodeURIComponent(number)}/`,{headers:{Authorization:`key ${env.REBRICKABLE_API_KEY}`}});
        return {items:[{id:data.set_num,title:String(data.name),edition:`${data.set_num} � ${data.year} � ${data.num_parts} pieces`,price:null,currency:'EUR',condition:'',source:'Rebrickable',url:safeURL(data.set_url)}],notice:'LEGO catalogue metadata from Rebrickable. No price estimate is supplied. Confirm the set and edition.'};
      }
      if(!env.EBAY_CLIENT_ID||!env.EBAY_CLIENT_SECRET)throw new ProviderError('eBay is not connected yet. Add developer credentials on the server, or enter your item manually.',503);
      const access=await getToken();const url=new URL('https://api.ebay.com/buy/browse/v1/item_summary/search');
      url.searchParams.set(mode==='barcode'?'gtin':'q',q);url.searchParams.set('limit','20');url.searchParams.set('filter','buyingOptions:{FIXED_PRICE}');
      const data=await jsonFetch(url,{headers:{Authorization:`Bearer ${access}`,'X-EBAY-C-MARKETPLACE-ID':marketplace}});
      return {items:mapEbay(data),notice:'eBay active asking prices, excluding shipping and tax. These are not completed sales or a valuation. Listings may differ in edition, condition, completeness or quantity.'};
    },
    async soldSearch(params) {
      const {q,marketplace}=validateSoldSearch(params);
      if(!env.COMPSNIPER_API_KEY)throw new ProviderError('Sold pricing is not configured on this server yet. Add COMPSNIPER_API_KEY in Render.',503);
      const url=new URL('https://api.compsniper.com/v1/scrape');
      url.searchParams.set('keyword',q);url.searchParams.set('sold','true');url.searchParams.set('ebaySite',marketplace.replace('EBAY_','').toLowerCase());url.searchParams.set('count','20');
      const data=await jsonFetch(url,{headers:{Authorization:`Bearer ${env.COMPSNIPER_API_KEY}`}});
      const rows=Array.isArray(data.items)?data.items:(Array.isArray(data.results)?data.results:[]);
      const items=rows.map((x,i)=>({id:String(x.itemId||x.id||i),title:String(x.title||'Sold eBay listing'),price:Number.isFinite(Number(x.soldPrice||x.price))?Math.round(Number(x.soldPrice||x.price)*100):null,currency:x.soldCurrency||x.currency||'EUR',condition:String(x.condition||'Condition not specified'),source:'eBay sold (CompSniper)',url:safeURL(x.url||x.itemUrl),image:ebayImageURL(x.thumbnailUrl||x.image),edition:'',soldAt:x.endedAt||x.soldDate||''}));
      return {items,summary:data.summary||null,notice:'Recent sold eBay comps from CompSniper. Best Offer and accessory/bundle matches may require review.'};
    }
  };
}

