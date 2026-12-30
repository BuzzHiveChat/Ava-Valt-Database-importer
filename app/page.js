"use client";
import {useEffect,useRef,useState} from "react";
import {runSelectedPlatformChecks} from "../lib/manualPlatformChecks.mjs";
import {reportedPlatforms,platformReviewCounts,pendingPlatformChecks,knownPlatformAvatars,applyPlatformCheckResults,filterAvatarCards} from "../lib/searchPlatformReview.mjs";
const PROVIDER_INFO={CuteDB:"Legacy VRCX search",CuteNative:"Native API · PC / Quest / iOS codes",PAW:"Community catalog · metadata varies",VRCWB:"WorldBalancer · metadata varies",NSVR:"Public v1 search API",NSVRWorld:"Optional world-format API · test first",AviSeek:"Platform-rich public catalog",AvtrZip:"OAuth API · explicit PC / Quest / iOS performance fields"};
const PLATFORM_FIRST=["AviSeek","CuteNative"];
const HEALTH_LABEL={working:"Responding",unavailable:"Unavailable",blocked:"Access blocked",'rate-limited':"Rate limited",cooldown:"Cooling down"};
export default function Home(){
  const [autoState,setAutoState]=useState(null); const [me,setMe]=useState(null);
  async function loadAutoState(){
    try{const r=await fetch("/api/settings",{cache:"no-store"});if(r.ok)setAutoState(await r.json())}catch{}
  }
  useEffect(()=>{loadAutoState();fetch("/api/me",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(setMe).catch(()=>{});const t=setInterval(loadAutoState,3000);return()=>clearInterval(t)},[]);
  async function requestAutoStop(){
    setStatus("Requesting stop...");
    const r=await fetch("/api/settings",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({enabled:false})});
    const j=await r.json(); if(r.ok){setAutoState(j);setStatus(j.running?"Stop requested — current run will finish safely.":"Automatic importing stopped.")}else setStatus(j.error||"Could not stop importer");
  }
  async function toggleAuto(){
    const target=!(autoState?.enabled);
    const r=await fetch("/api/settings",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({enabled:target})});
    const j=await r.json(); if(r.ok){setAutoState(j);setStatus(target?"Automatic importing enabled.":"Automatic importing stopped.")}else setStatus(j.error||"Could not update importer");
  }
 const [manualProviders,setManualProviders]=useState(null);
 const providerOptions=autoState?.providerEnabled||{};
 const enabledProviders=Object.keys(providerOptions).filter(name=>providerOptions[name]);
 const selectedProviders=manualProviders===null?(enabledProviders.some(name=>PLATFORM_FIRST.includes(name))?enabledProviders.filter(name=>PLATFORM_FIRST.includes(name)):enabledProviders):manualProviders.filter(name=>providerOptions[name]);
 const [stats,setStats]=useState(null),[q,setQ]=useState(""),[platformFilter,setPlatformFilter]=useState("All"),[mode,setMode]=useState("latest"),[results,setResults]=useState([]),[selected,setSelected]=useState({}),[status,setStatus]=useState("Ready.");
 const [resultLimit,setResultLimit]=useState(500),[pageIndex,setPageIndex]=useState(0),[searchSummary,setSearchSummary]=useState(null),[sourceFilter,setSourceFilter]=useState("All");
 const [checkingPlatforms,setCheckingPlatforms]=useState(false),[checkProgress,setCheckProgress]=useState(null);
 const [searching,setSearching]=useState(false),[verifiedOnly,setVerifiedOnly]=useState(false),[autoVerifyMissing,setAutoVerifyMissing]=useState(true);
 const [safeVerifyConfig,setSafeVerifyConfig]=useState(null);
 const [unknownCreatorPreview,setUnknownCreatorPreview]=useState(null);
 const [unknownCreatorBusy,setUnknownCreatorBusy]=useState(false);
 const [unknownCreatorConfirm,setUnknownCreatorConfirm]=useState("");
 const [unknownCreatorMessage,setUnknownCreatorMessage]=useState("");
 useEffect(()=>{fetch("/api/import/verify",{cache:"no-store"}).then(r=>r.ok?r.json():null).then(setSafeVerifyConfig).catch(()=>{})},[]);
 const stopPlatformChecks=useRef(false),platformChecksRunning=useRef(false),searchRunning=useRef(false);
 const [dbError,setDbError]=useState("");
 const load=async()=>{
  try{
   const r=await fetch("/api/db",{cache:"no-store"});
   if(r.status===401){location="/login";return}
   if(!r.ok)throw new Error(`Database request failed (HTTP ${r.status}). Check the GitHub token and database settings in Vercel.`);
   const j=await r.json();
   if(!Number.isFinite(j?.count))throw new Error("The database returned an invalid avatar count.");
   setStats(j);setDbError("");
  }catch(e){setStats(null);setDbError(e.message||"Could not load the avatar database.")}
 };
 useEffect(()=>{load()},[]);
 function platformLabels(a){return reportedPlatforms(a)}
 const selectedUnknown=pendingPlatformChecks(results.filter(a=>selected[a.id]),results.length||1);
 const allUnknown=pendingPlatformChecks(results,results.length||1);
 const allKnown=knownPlatformAvatars(results);
 const counts=platformReviewCounts(results);
 const safeChecksReady=Boolean(safeVerifyConfig?.enabled&&me?.isOwner);
 const safeChecksReason=!me?.isOwner?"Only the owner may run extra lookups.":safeVerifyConfig?.reason||"Enable SAFE_PLATFORM_VERIFY_ENABLED and shared Redis on Vercel to turn on cautious platform lookups.";

 async function checkPlatforms(avatars,{automatic=false}={}){
  if(platformChecksRunning.current)return;
  if(!safeChecksReady){setStatus(`Platform lookups have not started. ${safeChecksReason}`);return;}
  const max=safeVerifyConfig.maxSelection||1000;
  const candidates=pendingPlatformChecks(avatars,max);
  if(!candidates.length){if(!automatic)setStatus("No unchecked avatars selected. Select unknown avatars first.");return;}
  platformChecksRunning.current=true;
  stopPlatformChecks.current=false;
  setCheckingPlatforms(true);
  setCheckProgress({processed:0,total:candidates.length,attempted:0,resolved:0,unresolved:0,deferred:0,batchesFinished:0,batchCount:Math.ceil(candidates.length/safeVerifyConfig.batchSize)});
  setStatus(`${automatic?"Search complete. Auto-checking":"Checking"} ${candidates.length} unknown avatars safely with AviSeek, ${safeVerifyConfig.batchSize} IDs per request and ${Math.round(safeVerifyConfig.intervalMs/1000)}s between batches. Use STOP CHECKING to cancel.`);
  try{
   const done=await runSelectedPlatformChecks({
    avatars:candidates,delayMs:safeVerifyConfig.intervalMs,batchSize:safeVerifyConfig.batchSize,
    shouldStop:()=>stopPlatformChecks.current,
    requestBatch:async batch=>{
      const r=await fetch("/api/import/verify",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({avatars:batch})});
      const j=await r.json();
      if(!r.ok)throw new Error(j.error||`Platform lookup failed (HTTP ${r.status})`);
      return j;
    },
    onBatch:(response,progress)=>{
      setResults(old=>applyPlatformCheckResults(old,response.avatars));
      setCheckProgress(progress);
      setStatus(`Checking platforms: ${progress.processed}/${progress.total} checked • ${progress.resolved} confirmed • ${progress.unresolved} unconfirmed. No missing platforms are guessed.`);
    }
   });
   setCheckProgress(done);
   if(done.error)setStatus(`Platform checks paused after ${done.processed}/${done.total}: ${done.error}. Existing search results are still available.`);
   else if(done.stopped)setStatus(`Stopped platform checks after ${done.processed}/${done.total}. Your confirmed results have been kept.`);
   else setStatus(`Finished ${done.processed} platform checks: ${done.resolved} with confirmed platforms and ${done.unresolved} still without evidence. ${Math.max(0,pendingPlatformChecks(avatars,avatars.length).length-candidates.length)} more may be checked later.`);
  }catch(e){setStatus(`Platform checks paused safely: ${e.message}`);}
  finally{platformChecksRunning.current=false;stopPlatformChecks.current=false;setCheckingPlatforms(false);}
 }
 async function verifySelected(){await checkPlatforms(selectedUnknown);}

 async function search(){
   if(searchRunning.current||platformChecksRunning.current)return;
   if(!selectedProviders.length){setStatus("Select at least one enabled IMPORT provider first.");return;}
   searchRunning.current=true;setSearching(true);setCheckProgress(null);
   setStatus(`Searching ${selectedProviders.join(", ")} for avatars and platform evidence…`);
   try{
    const r=await fetch("/api/import/search",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({query:q,mode,limit:resultLimit,platform:platformFilter,providers:selectedProviders})});
    const j=await r.json();
    if(!r.ok){setStatus(`${j.error||`Search failed (HTTP ${r.status})`}${j.retryAfter?` Try again in ${j.retryAfter}s.`:""}`);return;}
    const found=j.avatars||[];
    const snapshot=platformReviewCounts(found);
    setResults(found);setSelected({});setPageIndex(0);setSearchSummary(j);setSourceFilter("All");
    if(found.length&&!snapshot.verified)setVerifiedOnly(false);
    const summary=`Found ${found.length} avatars • ${snapshot.verified} confirmed platforms • ${snapshot.unknown} missing platform data.`;
    if(!found.length){setStatus("No matching avatars returned. Check the provider diagnostics below or try another query.");return;}
    if(!snapshot.unknown){setStatus(`${summary} All loaded results have platform evidence.`);return;}
    if(!autoVerifyMissing){setStatus(`${summary} Automatic follow-up checks are off. You can enable them above.`);return;}
    if(!safeChecksReady){setStatus(`${summary} Automatic follow-up checks are unavailable until the owner's shared API limiter is configured. You can still show unconfirmed avatars.`);return;}
    await checkPlatforms(found,{automatic:true});
   }catch(e){setStatus(`Provider search failed: ${e.message}`);}
   finally{searchRunning.current=false;setSearching(false);}
 }
 async function add(){if(platformChecksRunning.current){setStatus("Wait for platform checking to finish before adding avatars.");return;}const avatars=results.filter(a=>selected[a.id]);if(!avatars.length)return setStatus("Select at least one avatar.");setStatus("Checking platforms and updating GitHub...");const r=await fetch("/api/import/add",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({avatars})});const j=await r.json();setStatus(r.ok?`Added ${j.added}; updated ${j.updated}; ${j.excludedOrHeld||0} excluded/held for privacy; ${j.quarantined||0} unresolved moved to quarantine; database now ${j.total}.`:j.error);if(r.ok)load()}
 async function autoImport(){
    if(autoState?.running){setStatus("An import is already running.");return}
    setStatus("Starting importer — status will update above while it works...");
    setAutoState(s=>s?{...s,running:true}:s);
    try{
      const r=await fetch("/api/import/auto",{method:"POST"});
      const j=await r.json();
      if(r.ok){
        const b=j.breakdown||{};
        setStatus(`AUTO IMPORT FINISHED: ${j.added||0} added • ${j.newFound||0} new candidates • ${b.resolvedByLookup||0} platform(s) resolved by lookup • ${b.quarantined||0} quarantined • ${j.total||0} live total${j.conflicts?` • ${j.conflicts} GitHub conflict(s) safely retried`:""}.`);
      }else setStatus(j.error);
      if(r.ok)load();
    }catch(e){setStatus("The browser lost the import request. Check importer status; the server may still be finishing it.")}
    finally{loadAutoState()}
  }
  async function remove(){const id=prompt("Avatar ID to remove (avtr_...)");if(!id)return;const r=await fetch("/api/db/remove",{method:"POST",headers:{"Content-Type":"application/json"},body:JSON.stringify({id})});const j=await r.json();setStatus(r.ok?`Removed ${id}. Database now ${j.total}.`:j.error);if(r.ok)load()}
  async function scanUnknownCreators(){
    if(unknownCreatorBusy)return;
    setUnknownCreatorBusy(true);setUnknownCreatorPreview(null);setUnknownCreatorConfirm("");
    setUnknownCreatorMessage("Checking the live GitHub database…");
    try{
      const r=await fetch("/api/db/unknown-creators",{cache:"no-store"});
      const j=await r.json();
      if(!r.ok)throw new Error(j.error||`Scan failed (HTTP ${r.status})`);
      setUnknownCreatorPreview(j);
      setUnknownCreatorMessage(j.found
        ?`Found ${j.found} of ${j.scanned} avatars credited to Unknown. Review the examples below before deleting.`
        :`Checked ${j.scanned} avatars. No unknown creator names found!`);
    }catch(e){setUnknownCreatorMessage(`Scan failed: ${e.message}`);}
    finally{setUnknownCreatorBusy(false);}
  }
  async function deleteUnknownCreators(){
    if(unknownCreatorBusy||!unknownCreatorPreview?.found||unknownCreatorConfirm!=="DELETE UNKNOWN")return;
    if(!window.confirm(`Delete ${unknownCreatorPreview.found} avatars credited to Unknown from the LIVE GitHub database? This does not delete avatars with unknown PC, Android or iOS platforms. You can restore a previous version through GitHub history.`))return;
    setUnknownCreatorBusy(true);setUnknownCreatorMessage("Removing matching avatars from GitHub…");
    try{
      const r=await fetch("/api/db/unknown-creators",{
        method:"POST",headers:{"Content-Type":"application/json"},
        body:JSON.stringify({sha:unknownCreatorPreview.sha,confirm:"DELETE UNKNOWN"})
      });
      const j=await r.json();
      if(!r.ok){
        if(r.status===409){setUnknownCreatorPreview(null);setUnknownCreatorConfirm("");}
        throw new Error(j.error||`Deletion failed (HTTP ${r.status})`);
      }
      setUnknownCreatorPreview(null);setUnknownCreatorConfirm("");
      setUnknownCreatorMessage(`Removed ${j.removed} avatars credited to Unknown. ${j.total} avatars remain in the live database. GitHub keeps this change in commit history.`);
      await load();
    }catch(e){setUnknownCreatorMessage(`Nothing else was deleted: ${e.message}`);}
    finally{setUnknownCreatorBusy(false);}
  }
 const PAGE_SIZE=36;
 const visibleResults=filterAvatarCards(results,{platform:platformFilter,source:sourceFilter,verifiedOnly});
 const pageCount=Math.max(1,Math.ceil(visibleResults.length/PAGE_SIZE));
 const safePage=Math.min(pageIndex,pageCount-1);
 const pageResults=visibleResults.slice(safePage*PAGE_SIZE,(safePage+1)*PAGE_SIZE);
 return <main><h1>Ava-Valt Admin</h1><p><a href="/creator-opt-out">Creator privacy / opt-out information</a></p><div className="muted">Manage the live avatar database without opening Unity. {me&&<>Signed in as <b>{me.isOwner?"OWNER":"HIGH STAFF"}</b>.</>}</div>
 <div className="card"><h2>✨ Quick Import — Discord submissions</h2><p>Paste avatar IDs, fetch their names, manually choose platforms, then save reviewed avatars to GitHub.</p><a className="button secondary" href="/quick-import">OPEN QUICK IMPORT →</a></div>
 <div className="card"><div className={"status "+(autoState?.enabled?"good":"")}><b>{autoState?.stopRequested?"STOP REQUESTED":autoState?.running?`AUTO IMPORT RUNNING — ${autoState?.currentStage||"WORKING"}`:autoState?.enabled?"AUTO IMPORT ON — WAITING FOR NEXT RUN":"AUTO IMPORT OFF"}</b></div><div className="row"><b>{Number.isFinite(stats?.count)?stats.count.toLocaleString():"Unavailable"} avatars online</b><span className="muted">Updated: {stats?.updated||"…"}</span><button onClick={load}>Refresh</button>{dbError&&<span role="alert" className="err">{dbError}</span>}{autoState?.running
 ? (me?.isOwner?<button className="danger" onClick={requestAutoStop} disabled={autoState?.stopRequested}>{autoState?.stopRequested?"STOP REQUESTED — FINISHING":"STOP AFTER THIS RUN"}</button>:null)
 : <button onClick={autoImport}>RUN AUTO IMPORT NOW</button>}
 <a className="button secondary" href="/auto-import">{me?.isOwner?"AUTO IMPORT SETTINGS":"IMPORT STATUS"}</a>{me?.isOwner&&<a className="button secondary" href="/quarantine">PLATFORM QUARANTINE</a>}{me?.isOwner&&<a className="button secondary" href="/platform-review">PLATFORM NEEDS REVIEW</a>}{me?.isOwner&&<a className="button secondary" href="/opt-outs">AVATAR OPT-OUTS</a>}{me?.isOwner&&<button className="danger" onClick={remove}>Remove by ID</button>}</div></div>
 {me?.isOwner&&<section className="card" aria-label="Unknown creator cleanup">
  <h2>🧹 Clean Up “by Unknown” Creators</h2>
  <p className="muted">Scan the <strong>live GitHub avatar database</strong> for avatars credited to <strong>Unknown</strong>. This checks creator names only — it will not delete avatars because their PC, Android or iOS platform is unknown.</p>
  <div className="row"><button type="button" className="secondary" disabled={unknownCreatorBusy} onClick={scanUnknownCreators}>{unknownCreatorBusy?"PLEASE WAIT…":"SCAN LIVE DATABASE"}</button></div>
  <p role="status" aria-live="polite" className="muted">{unknownCreatorMessage||"Nothing will be deleted until you scan, review and confirm."}</p>
  {unknownCreatorPreview?.found>0&&<div style={{background:"#23172f",padding:14,border:"1px solid #674075",borderRadius:12}}>
    <p><strong>{unknownCreatorPreview.found} avatars</strong> match “by Unknown” out of {unknownCreatorPreview.scanned} live avatars.</p>
    <p className="muted" style={{fontSize:13}}>Examples to be removed (showing up to 15):</p>
    <ul style={{maxHeight:220,overflowY:"auto",paddingLeft:20,fontSize:13,lineHeight:1.7}}>
      {unknownCreatorPreview.sample.map((a,i)=><li key={`${a.id}-${i}`}><strong>{a.name}</strong> — by {a.author} <code>{a.id}</code></li>)}
    </ul>
    <p className="muted" style={{fontSize:13}}>This permanently removes the matched records from the current database. GitHub commit history can be used to restore them if necessary. New future imports are not blocked by this cleanup.</p>
    <label style={{display:"block",fontSize:13,marginBottom:8}} htmlFor="unknown-cleanup-confirm">To confirm, type <strong>DELETE UNKNOWN</strong>:</label>
    <div className="row"><input id="unknown-cleanup-confirm" style={{maxWidth:260}} value={unknownCreatorConfirm} disabled={unknownCreatorBusy} onChange={e=>setUnknownCreatorConfirm(e.target.value)} autoComplete="off" placeholder="DELETE UNKNOWN"/>
      <button type="button" className="danger" disabled={unknownCreatorBusy||unknownCreatorConfirm!=="DELETE UNKNOWN"} onClick={deleteUnknownCreators}>DELETE {unknownCreatorPreview.found} UNKNOWN CREATOR AVATARS</button>
    </div>
  </div>}
 </section>}
 <div className="card">
  <div className="searchCardHeading"><div><span className="eyebrow">SOURCE MANAGER</span><h2>Avatar providers</h2></div><span className="sourceCounter">{selectedProviders.length} of {enabledProviders.length} enabled selected</span></div>
  <p className="muted">Search starts with platform-rich API modes. Additional sources can be enabled in <a href="/auto-import">Auto Import Settings</a>. Selection here affects this manual search only.</p>
  <div className="row" style={{marginBottom:10}}>
   <button type="button" className="secondary" onClick={()=>setManualProviders(enabledProviders.filter(name=>PLATFORM_FIRST.includes(name)))}>PLATFORM-FIRST SOURCES</button>
   <button type="button" className="secondary" onClick={()=>setManualProviders(enabledProviders)}>SELECT ALL ENABLED</button>
   <button type="button" className="secondary" disabled={!providerOptions.AviSeek} onClick={()=>setManualProviders(["AviSeek"])}>AVISEEK ONLY</button>
   <button type="button" className="secondary" onClick={()=>setManualProviders([])}>CLEAR PROVIDERS</button>
  </div>
  <div className="providerChooser">
   {Object.entries(providerOptions).map(([name,enabled])=><label key={name} className="providerOption" style={{opacity:enabled?1:.55}}>
    <input type="checkbox" disabled={!enabled||searching||checkingPlatforms} checked={enabled&&selectedProviders.includes(name)} onChange={e=>setManualProviders(e.target.checked?[...selectedProviders,name]:selectedProviders.filter(p=>p!==name))}/>
    <span><strong>{name}</strong><small>{PROVIDER_INFO[name]||"Community catalog"}</small>{!enabled&&<small>Disabled in settings</small>}</span>
   </label>)}
  </div>
  </div>
 <div className="card"><h2>More avatar platform websites</h2>
  <p className="muted">Browse PC, Quest / Android and iOS evidence on these public websites. Open the original catalogs to review source records directly.</p>
  <div className="row"><a className="button secondary" href="https://aviseek.vrchatlegends.com/" target="_blank" rel="noreferrer">OPEN AVISEEK ↗</a>
  <a className="button secondary" href="https://avtr.icu/docs" target="_blank" rel="noreferrer">CUTE AVATAR API ↗</a>
  <a className="button secondary" href="https://vrcavatarsearch.nekosunevr.co.uk/" target="_blank" rel="noreferrer">OPEN NEKOSUNEVR ↗</a></div>
  <p className="muted">AviSeek catalog data provided by <a target="_blank" rel="noreferrer" href="https://aviseek.vrchatlegends.com/">AviSeek / VRChat Legends</a>. Only reported build platforms are imported; missing platforms are not guessed.</p>
 </div>
 <div className="card searchCard"><div className="searchCardHeading"><div><h2>Smart Avatar Search</h2><p className="muted">Find public avatars across selected sources. Results with platform evidence are prioritised, and duplicates are merged by avatar ID.</p></div><span className="searchSafety">{searchSummary?.traffic?.shared?"Shared API protection":"Capped API requests"}</span></div>
 <div className="searchControls"><select value={mode} aria-label="Search mode" disabled={searching||checkingPlatforms} onChange={e=>setMode(e.target.value)}><option value="latest">Latest available</option><option value="random">Random</option><option value="search">Search</option></select><input value={q} disabled={searching||checkingPlatforms} onChange={e=>{setQ(e.target.value);if(e.target.value.trim())setMode("search")}} onKeyDown={e=>{if(e.key==="Enter")search()}} placeholder="Search avatar name, creator or avtr_ ID"/><select aria-label="Show avatars for platform" value={platformFilter} disabled={searching||checkingPlatforms} onChange={e=>{setPlatformFilter(e.target.value);setPageIndex(0)}}><option value="All">All platforms</option><option value="PC">PC</option><option value="Android">Quest / Android</option><option value="iOS">iOS</option></select><select aria-label="Maximum search results" value={resultLimit} disabled={searching||checkingPlatforms} onChange={e=>setResultLimit(Number(e.target.value))}><option value={120}>Up to 120</option><option value={500}>Up to 500</option><option value={1000}>Up to 1000</option></select><button type="button" className="runSearchBtn" disabled={searching||checkingPlatforms||!selectedProviders.length} onClick={search}>{searching?"SEARCHING & CHECKING…":"⌕ SEARCH AVATARS"}</button></div>
 <div className="searchOptions"><label className="searchToggle"><input type="checkbox" checked={verifiedOnly} onChange={e=>{setVerifiedOnly(e.target.checked);setPageIndex(0)}}/><span><strong>Show confirmed platforms only</strong><small>Hide avatars missing evidence. Uncheck to review every match.</small></span></label><label className="searchToggle"><input type="checkbox" checked={autoVerifyMissing} disabled={searching||checkingPlatforms} onChange={e=>setAutoVerifyMissing(e.target.checked)}/><span><strong>Auto-check missing platforms</strong><small>{safeChecksReady?"Automatically checks all loaded unknown IDs in batches of 100. Cached results are reused.":"Requires owner access and shared Redis safety setup. No extra lookup calls until enabled."}</small></span></label></div>
 {results.length>0&&<div className="searchCounts" aria-live="polite"><span>Found <strong>{counts.total}</strong></span><span className="ok">✓ {counts.verified} confirmed</span><span className="muted">? {counts.unknown} without platform data ({allUnknown.length} unchecked)</span>{verifiedOnly&&counts.unknown>0&&<button type="button" className="secondary" onClick={()=>{setVerifiedOnly(false);setPageIndex(0)}}>SHOW UNCONFIRMED ({counts.unknown})</button>}</div>}
 {searchSummary&&<section className="sourceDiagnostics" aria-label="Provider diagnostics"><div className="searchCardHeading"><h3>Source diagnostics</h3><small className="muted">{searchSummary.traffic?.cache==="fresh"?"Fresh search":searchSummary.traffic?.cache?"Cached search":"Search response"} · {searchSummary.totalUnique??results.length} unique matches · {searchSummary.totalConfirmed??counts.verified} with platform evidence before result limit</small></div><div className="sourceHealthGrid">{(searchSummary.health||[]).map(h=><div key={h.provider} className="sourceHealth"><div className="sourceHealthTitle"><strong>{h.provider}</strong><span className={h.state==="working"&&!h.partialState?"ok":"muted"}>{h.partialState?"Partial results":HEALTH_LABEL[h.state]||h.state}</span></div><small>{h.count||0} returned · {h.confirmed??0} with platforms</small>{h.error&&<small className="sourceIssue">{h.error}</small>}</div>)}</div></section>}
 <div className="row"><button type="button" disabled={!safeChecksReady||checkingPlatforms||searching||!allUnknown.length} onClick={()=>checkPlatforms(allUnknown)}>CHECK ALL MISSING ({allUnknown.length})</button><button type="button" className="secondary" disabled={!safeChecksReady||checkingPlatforms||searching||!selectedUnknown.length} onClick={verifySelected}>CHECK SELECTED PLATFORMS ({Math.min(selectedUnknown.length,safeVerifyConfig?.maxSelection||1000)})</button>{checkingPlatforms&&<button type="button" className="secondary" disabled={stopPlatformChecks.current} onClick={()=>{stopPlatformChecks.current=true;setStatus("Stopping safely after the current batch / wait…")}}>STOP CHECKING</button>}<button disabled={searching||checkingPlatforms||!results.some(a=>selected[a.id])} onClick={add}>ADD SELECTED TO GITHUB ({results.filter(a=>selected[a.id]).length})</button></div>
 {!safeChecksReady&&<p className="muted" style={{fontSize:12}}>ℹ️ Extra platform lookups are not enabled: {safeChecksReason} Searches still use the platform metadata already returned by enabled sources. <a href="#platform-setup" onClick={e=>{e.preventDefault();setStatus(`To enable safe checks, configure Upstash Redis in Vercel and set SAFE_PLATFORM_VERIFY_ENABLED=true. See SMART_SEARCH_SETUP.md in the ZIP. ${safeChecksReason}`)}}>How to enable safe checks</a></p>}
 <p className="searchStatus" aria-live="polite">{status}</p>{checkProgress&&<div className="platformCheckProgress" role="status"><progress aria-label="Platform verification progress" value={checkProgress.processed} max={Math.max(1,checkProgress.total)}/><span>{checkProgress.processed} of {checkProgress.total} checked • {checkProgress.resolved} confirmed • {checkProgress.unresolved} unconfirmed</span></div>}
 <p className="muted" style={{fontSize:12}}>Search uses a short cooldown and caches repeated results. Unconfirmed avatars cannot be truthfully labelled PC, Android or iOS without evidence; showing confirmed only is a display filter, not a data deletion. On Vercel, shared Redis provides cross-instance request protection.</p>
 </div>
 <div className="row resultTools"><select aria-label="Filter fetched cards by source" value={sourceFilter} onChange={e=>{setSourceFilter(e.target.value);setPageIndex(0)}}><option value="All">All sources</option>{[...new Set(results.flatMap(a=>a.sourceProviders||[]))].map(name=><option key={name} value={name}>{name} only</option>)}</select><span className="muted">Showing {visibleResults.length?`${safePage*PAGE_SIZE+1}–${Math.min((safePage+1)*PAGE_SIZE,visibleResults.length)}`:"0"} of {visibleResults.length} loaded avatars{searchSummary?.truncated?` (${searchSummary.totalUnique} matching IDs in fetched batches; display limit reached)`:""} • {Object.values(selected).filter(Boolean).length} selected</span>
 <button type="button" className="secondary" disabled={checkingPlatforms||searching||!pageResults.length} onClick={()=>setSelected(s=>({...s,...Object.fromEntries(pageResults.map(a=>[a.id,true]))}))}>SELECT THIS PAGE</button>
 <button type="button" className="secondary" disabled={checkingPlatforms||searching||!allKnown.length} onClick={()=>setSelected(s=>({...s,...Object.fromEntries(allKnown.map(a=>[a.id,true]))}))}>SELECT ALL KNOWN ({allKnown.length})</button>
 <button type="button" className="secondary" disabled={checkingPlatforms||searching||!allUnknown.length} onClick={()=>setSelected(s=>({...s,...Object.fromEntries(allUnknown.map(a=>[a.id,true]))}))}>SELECT UNCHECKED ({allUnknown.length})</button>
 <button type="button" className="secondary" disabled={checkingPlatforms||searching} onClick={()=>setSelected({})}>CLEAR SELECTION</button></div>
 {searchSummary&&!visibleResults.length&&<div className="searchEmpty"><h3>{results.length?"No avatars match these filters":"No avatars returned"}</h3><p className="muted">{results.length?"Reset the filters to see all loaded avatars, including unconfirmed platforms.":"Review source diagnostics above, or try another search term."}</p>{results.length>0&&<button className="secondary" onClick={()=>{setVerifiedOnly(false);setPlatformFilter("All");setSourceFilter("All");setPageIndex(0)}}>RESET RESULT FILTERS</button>}</div>}
 <div className="grid">{pageResults.map(a=><article className="avatar" key={a.id}>
  <label className="avatarCheck" title={`Select ${a.name}`}><input type="checkbox" aria-label={`Select ${a.name}`} disabled={checkingPlatforms||searching} checked={!!selected[a.id]} onChange={e=>setSelected({...selected,[a.id]:e.target.checked})}/></label>
  <div className="avatarTop">{a.thumbnailImageUrl||a.imageUrl?<img src={a.thumbnailImageUrl||a.imageUrl} alt="" loading="lazy" referrerPolicy="no-referrer"/>:<div className="avatarPlaceholder">?</div>}
   <div className="avatarIdentity"><strong>{a.name}</strong><span className="muted">{a.author}</span></div>
  </div>
  <small className="avatarId" title={a.id}>{a.id}</small><div className="avatarActions"><a href={`https://vrchat.com/home/avatar/${a.id}`} target="_blank" rel="noreferrer">Open in VRChat ↗</a><button type="button" className="secondary" onClick={async()=>{try{await navigator.clipboard.writeText(a.id);setStatus(`Copied ${a.id}`)}catch{setStatus("Clipboard unavailable; select and copy the ID on the card.")}}}>Copy ID</button></div>
  <div className="avatarSource">Found in: {(a.sourceProviders?.length?a.sourceProviders:[a.metadataProvider||"Unknown"]).join(" · ")}</div>
  <div className="avatarPlatforms">{platformLabels(a).length?platformLabels(a).map(p=><span className="pill" key={p}>{p}</span>):<span className="unknownPlatform">{a.safePlatformCheckCompleted?"Checked · no platform evidence":"Platform not confirmed · not checked yet"}</span>}</div>
 </article>)}</div>
 {pageCount>1&&<nav className="pageNav" aria-label="Avatar search pages"><button type="button" disabled={pageIndex===0} onClick={()=>setPageIndex(p=>Math.max(0,p-1))}>← Previous</button><span>Page {safePage+1} of {pageCount}</span><button type="button" disabled={pageIndex>=pageCount-1} onClick={()=>setPageIndex(p=>Math.min(pageCount-1,p+1))}>Next →</button></nav>}
 </main>
}