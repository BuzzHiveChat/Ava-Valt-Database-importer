import {platformSetFromAny} from "./platforms";
import {searchAviSeek} from "./aviseek";

const STANDARD_HEADERS={
  "Accept":"application/json",
   "User-Agent":"Ava-Valt-Web-Importer/3.1 (public avatar metadata)"
};

const providers = {
  CuteDB: { url:"https://avtr.icu/vrcx", kind:"vrcx" },
  CuteNative: { url:"https://avtr.icu/search", kind:"cute-native" },
  NSVRWorld: { url:"https://vrcavatarsearch.nekosunevr.co.uk/vrchat_world_search", kind:"nsvr-world", limitParam:"limit" },
  PAW: { url:"https://paw-api.amelia.fun/vrcx_search", kind:"vrcx" },
  VRCWB: { url:"https://avatarwbvrcxsearch.worldbalancer.com/vrcx_search", kind:"vrcx" },
  NSVR: { url:"https://vrcavatarsearch.nekosunevr.co.uk/api/v1/avatars/search", kind:"vrcx", limitParam:"limit" },
  AviSeek: { kind:"aviseek" },
  AvtrZip: { url:"https://avtr.zip/v3/avatars/search", kind:"avtr-zip" }
};

const first=(...x)=>x.find(v=>typeof v==="string"&&v.trim())||"";

function platformSet(x){ return platformSetFromAny(x); }
function normalize(x,metadataProvider){
 if(!x||typeof x!=="object"||Array.isArray(x))return null;
 const a=x?.author||x?.user||{};
 const id=first(x?.id,x?.avatarId,x?.avatar_id,x?.vrcId,x?.vrc_id);
 if(!/^avtr_[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return null;
 const release=first(x.releaseStatus,x.release_status,x.status);
 if((release&&release.toLowerCase()!=="public")||x.private===true||x.searchable===false||x.blacklisted===true||x.unlisted===true||x.deleted===true)return null;
 return {
   id:id.toLowerCase(),
   name:first(x.name,x.displayName,x.display_name,x.avatarName,x.avatar_name,"Unknown Avatar"),
   author:first(x.authorName,x.author_name,x.username,x.userName,a.name,a.username,a.displayName,a.display_name,a.authorName,a.author_name,x.author,x.creatorName,x.creator_name,"Unknown"),
   authorId:first(x.authorId,x.author_id,x.userId,x.user_id,x.creatorId,x.creator_id,a.id,a.vrc_id,a.userId,a.user_id,a.authorId,a.author_id),
   description:first(x.description,x.desc),
   imageUrl:first(x.imageUrl,x.image_url,x.image?.medium,x.image?.large,x.image?.thumb,x.image),
   thumbnailImageUrl:first(x.thumbnailImageUrl,x.thumbnail_image_url,x.thumbnail?.url,x.thumbnail,x.thumbnailUrl,x.thumbnail_url,x.image?.thumb,x.image?.medium),
   releaseStatus:first(x.releaseStatus,x.release_status,x.status,"public"),
   searchable:true,
   platforms:platformSet(x),
   performancePc:first(x.performance?.pc,x.performance?.pc_rating,x.performance?.pcRating,x.performance?.standalonewindows),
   performanceAndroid:first(x.performance?.android,x.performance?.android_rating,x.performance?.androidRating,x.performance?.quest,x.performance?.questRating),
   performanceIos:first(x.performance?.ios,x.performance?.ios_rating,x.performance?.iosRating),
   tags:Array.isArray(x.tags)?x.tags.join(" • "):"",
   createdAt:first(x.created_at,x.createdAt),
   updatedAt:first(x.updated_at,x.updatedAt),
   version:Number(x.version||0),
   metadataProvider:metadataProvider||null
 };
}
function asList(j){
 if(Array.isArray(j)) return j;
 for(const k of ["items","avatars","results","data","docs"]) {
  if(Array.isArray(j?.[k])) return j[k];
  if(j?.[k]&&typeof j[k]==="object") {
   for(const nested of ["items","avatars","results","docs"])if(Array.isArray(j[k][nested]))return j[k][nested];
  }
 }
 return [];
}
function classify(status,body=""){
 const s=String(body).toLowerCase();
 if(status===429) return "rate-limited";
 if(status===401||status===403||s.includes("banned")||s.includes("blocked")) return "blocked";
 return "unavailable";
}
async function one(name,def,{query,limit,mode}){
 const q=(query||"avatar").trim()||"avatar";
 if(def.kind==="avtr-zip"){
  if(!process.env.AVTR_ZIP_API_TOKEN)return {name,state:"unavailable",count:0,error:"API token required: set AVTR_ZIP_API_TOKEN"};
  const found=[],seen=new Set();let cursor="",hasMore=true,partialError="",partialState=null,retryAfter=null;
  const cap=Math.max(1,Math.min(Number(limit)||100,1000));
  for(let page=0;page<Math.ceil(cap/100)&&hasMore;page++){
   const u=new URL(def.url);u.searchParams.set("q",q);u.searchParams.set("limit",String(Math.min(100,cap-found.length)));
   if(cursor)u.searchParams.set("cursor",cursor);
   const headers={...STANDARD_HEADERS,Authorization:`Bearer ${process.env.AVTR_ZIP_API_TOKEN}`};
   let response;try{response=await fetch(u,{headers,cache:"no-store",signal:AbortSignal.timeout(8000)});}
   catch(e){if(found.length){partialError=`Further pages unavailable: ${e.message}`;partialState="unavailable";break;}return {name,state:"unavailable",count:0,error:`network: ${e.message}`};}
   const body=await response.text();
   if(!response.ok){const state=classify(response.status,body);if(found.length){partialError=`Further pages unavailable: HTTP ${response.status}`;partialState=state;retryAfter=response.headers.get("retry-after");break;}return {name,state,count:0,error:`HTTP ${response.status}`,retryAfter:response.headers.get("retry-after")};}
   let data;try{data=JSON.parse(body)}catch{return {name,state:"unavailable",count:0,error:"invalid JSON"};}
   if(data?.success===false||!Array.isArray(data?.items))return {name,state:"unavailable",count:0,error:data?.error||"Unexpected avtr.zip response schema"};
   for(const item of data.items){const avatar=normalize(item,name);if(avatar&&!seen.has(avatar.id)){found.push(avatar);seen.add(avatar.id);}}
   hasMore=data.hasMore===true;cursor=typeof data.nextCursor==="string"?data.nextCursor:"";
   if(hasMore&&!cursor){partialError="API indicated more results without a cursor";partialState="unavailable";break;}
  }
  return {name,state:"working",count:found.length,avatars:found,error:partialError,partialState,retryAfter};
 }
 const u=new URL(def.url);
 if(def.kind==="cute-native"){
  if(mode==="latest")u.pathname="/latest";
  else if(mode==="random")u.pathname="/random";
  else u.searchParams.set("q",q);
 }else if(def.kind==="avtr-zip"){
  u.searchParams.set("q",q);
  u.searchParams.set("limit",String(Math.min(Number(limit)||60,100)));
  if(mode==="latest")u.searchParams.set("q",`${q} sort:newest`.trim());
 }else u.searchParams.set(/^usr_[0-9a-f-]{36}$/i.test(q)?"authorId":"search",q);
 if(def.kind!=="avtr-zip")u.searchParams.set(def.limitParam||"n",String(Math.min(Math.max(Number(limit)||100,1),5000)));
 let r;
 const headers={...STANDARD_HEADERS};
 if(def.kind==="avtr-zip"&&process.env.AVTR_ZIP_API_TOKEN)headers.Authorization=`Bearer ${process.env.AVTR_ZIP_API_TOKEN}`;
 try { r=await fetch(u,{headers,cache:"no-store",signal:AbortSignal.timeout(8000)}); }
 catch(e){ return {name,state:"unavailable",count:0,error:`network: ${e.message}`}; }
 let body;
 try{body=await r.text()}catch(e){return {name,state:"unavailable",count:0,error:`network: ${e.message}`}}
 if(!r.ok) return {name,state:classify(r.status,body),count:0,error:`HTTP ${r.status}`,retryAfter:r.headers.get("retry-after")};
 let data; try{data=JSON.parse(body)}catch{return {name,state:"unavailable",count:0,error:body.trimStart().startsWith("<")?"non-JSON response (website HTML instead of API data)":"invalid JSON"}}
 const raw=asList(data);
 if(!Array.isArray(data)&&!['items','avatars','results','data','docs'].some(k=>Array.isArray(data?.[k])||['items','avatars','results','docs'].some(n=>Array.isArray(data?.[k]?.[n]))))return {name,state:"unavailable",count:0,error:"Unexpected JSON response schema"};
 const exact=/^avtr_[0-9a-f-]{36}$/i.test(q);
 const avatars=raw.map(x=>normalize(x,name)).filter(a=>a&&(!exact||a.id===q.toLowerCase()));
 return {name,state:"working",count:avatars.length,avatars};
}
// Search a sensible amount per provider, then merge fairly. A provider count is
// not the number of cards returned to the UI; show both separately.
export async function searchProviders({query="",mode="search",limit=500,providers:chosen=null,platform="All"}={}){
 const cap=Math.max(1,Math.min(1000,Number(limit)||500));
 const names=Array.isArray(chosen)?[...new Set(chosen.filter(name=>Object.hasOwn(providers,name)))]:Object.keys(providers);
 const queryText=mode==="search"&&String(query||"").trim()?String(query).trim():"avatar";
 const results=await Promise.all(names.map(async name=>{
  const def=providers[name];
  if(def.kind==="aviseek")return searchAviSeek(mode==="search"?String(query||"").trim():"",{limit:cap,mode,platform});
  return one(name,def,{query:queryText,limit:cap,mode});
 }));
 const health=results.filter(Boolean).map(r=>({provider:r.name,state:r.state,count:r.count,confirmed:(r.avatars||[]).filter(a=>a.platforms.length).length,error:r.error||"",partialState:r.partialState||null,retryAfter:r.retryAfter||null}));
 const lists=results.map(r=>r?.state==="working"?r.avatars:[]);
 const merged=new Map();
 const maxLength=Math.max(0,...lists.map(list=>list.length));
 for(let i=0;i<maxLength;i++)for(let j=0;j<lists.length;j++){
  const a=lists[j][i];if(!a)continue;
  const name=results[j].name;
  const old=merged.get(a.id);
  if(!old){merged.set(a.id,{...a,sourceProviders:[name]});continue;}
  const sourceProviders=[...new Set([...(old.sourceProviders||[]),name])];
  const platforms=['PC','Android','iOS'].filter(p=>old.platforms.includes(p)||a.platforms.includes(p));
  const previous=old.platforms.length;
  // Enrichment comes only from matching avatar IDs; never guess compatibility.
  merged.set(a.id,{
   ...old,
   authorId:old.authorId||a.authorId,
   author:old.author==="Unknown"&&a.author!=="Unknown"?a.author:old.author,
   imageUrl:old.imageUrl||a.imageUrl,
   thumbnailImageUrl:old.thumbnailImageUrl||a.thumbnailImageUrl,
   description:old.description||a.description,
   platforms,
   metadataProvider:platforms.length>previous?a.metadataProvider:old.metadataProvider,
   sourceProviders
  });
 }
 let avatars=[...merged.values()];
 if(mode==="random"){
  // Fisher-Yates avoids the biased comparator random sort.
  for(let i=avatars.length-1;i>0;i--){const j=Math.floor(Math.random()*(i+1));[avatars[i],avatars[j]]=[avatars[j],avatars[i]];}
 }
 if(mode==="latest")avatars.sort((a,b)=>String(b.updatedAt||b.createdAt||"").localeCompare(String(a.updatedAt||a.createdAt||"")));
 // Client filters by platform AFTER optional ID verification; do not drop unknown IDs here.
 const totalUnique=avatars.length;
 const totalConfirmed=avatars.filter(a=>a.platforms.length).length;
 // Rank confirmed evidence above unknowns before truncating. Within each group,
 // retain the selected ordering (recent, random or fair provider interleave).
 const rank=a=>platform==="All"?(a.platforms.length?0:1):a.platforms.includes(platform)?0:!a.platforms.length?1:2;
 avatars.sort((a,b)=>rank(a)-rank(b));
 return {
  avatars:avatars.slice(0,cap),totalUnique,totalConfirmed,shown:Math.min(avatars.length,cap),truncated:totalUnique>cap,
  health,notes:health.map(h=>`${h.provider}: ${h.state==="working"?h.count:h.state+(h.error?` (${h.error})`:"")}`)
 };
}
export function providerNames(){return Object.keys(providers)}
