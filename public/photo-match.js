import { CURRENCIES, CONDITIONS, CATEGORIES, money, safeURL } from './core.js';
export function matchToDraft(match, {photo='',category,condition,usePrice=false,confirmed=false,searchedAt=new Date().toISOString()}={}) {
  if(!confirmed)throw new Error('Confirm the exact maker, scale and edition first.');
  if(!CATEGORIES.includes(category)||!CONDITIONS.includes(condition))throw new Error('Choose a category and opened/sealed packaging.');
  if(usePrice&&(!Number.isSafeInteger(match.price)||match.price<0||!CURRENCIES.includes(match.currency)))throw new Error('This listing has no supported price. Add it without an estimate.');
  const currency=CURRENCIES.includes(match.currency)?match.currency:'EUR';
  const reference=`eBay ${usePrice?'asking-price reference used as my estimate':'catalogue reference'} checked ${searchedAt.slice(0,10)}. ${match.price!==null?`Listing asks ${money(match.price,match.currency)}; `:''}shipping and tax excluded. Seller condition: ${match.condition}. ${safeURL(match.url)}`;
  return {title:String(match.title).slice(0,180),category,condition,grade:'Good',photo:match.image || photo,currency,paid:null,value:usePrice?match.price:null,notes:reference};
}
