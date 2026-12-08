import { useCallback, useEffect, useRef, useState } from "react";
import { Download, Radio, RotateCw, ScanLine, Wallet } from "lucide-react";
import { NETWORK, checkpoint, connect, evaluateGate, explain, feesText, getEvent, observeCall, quote, send, writerFor } from "./chain.js";
import { CONTRACT, DEFAULT_POLICY, EVENT, EXPLORER, REFERENCE, REGIONS, TX_HASH, coord, eventId, policy, reviewUrl, saveJson, stamp } from "./domain.js";
import { MapView } from "./map.jsx";
import { ErrorLine, Heading, Link, Pill, Transaction, useRoute, useTx } from "./ui.jsx";

function Publish({id,cp,reload}){
  const {entries,add}=useTx();
  const [status,setStatus]=useState({});
  const observed=entries.find(item=>item.hash===status.hash);
  const handled=useRef("");
  const pending=status.hash&&!observed?.finalized&&!observed?.canceled;
  useEffect(()=>{
    if(observed?.success&&handled.current!==observed.hash){
      handled.current=observed.hash;
      void reload();
    }
  },[observed?.success,observed?.hash,reload]);
  async function prepare(){
    setStatus({working:"Connecting wallet"});
    try{
      const provider=window.ethereum,account=await connect(provider);
      const current=await checkpoint(id),call=observeCall(id,current.sequence);
      const fees=await quote(writerFor(account,provider),call);
      setStatus({provider,account,call,fees,sequence:current.sequence});
    }catch(error){setStatus({error:explain(error)});}
  }
  async function publish(){
    const request=status;
    setStatus(current=>({...current,working:"Waiting for wallet approval",error:""}));
    let broadcast;
    function capture(hash){
      broadcast=hash.toLowerCase();
      add(broadcast,id);
      setStatus(current=>({...current,working:"",hash:broadcast}));
    }
    try{
      const [account]=await request.provider.request({method:"eth_accounts"});
      const network=await request.provider.request({method:"eth_chainId"});
      if(account?.toLowerCase()!==request.account.toLowerCase()||Number(network)!==NETWORK)
        throw new Error("Wallet account or network changed. Request a new quote.");
      if((await checkpoint(id)).sequence!==request.sequence)throw new Error("Checkpoint changed. Request a new quote.");
      const hash=await send(writerFor(account,request.provider,capture),request.call,request.fees);
      if(TX_HASH.test(hash||""))capture(hash);
      else if(!broadcast)throw new Error("The wallet did not return a transaction hash.");
    }catch(error){setStatus(current=>broadcast?{...current,working:""}:{error:explain(error)});}
  }
  return <section className="panel">
    <div className="section-head"><div><h2>Publish an observation</h2><p>GenLayer validators fetch and compare the preferred USGS solution. Current finalized sequence: {cp.sequence}.</p></div><Wallet size={24}/></div>
    <ErrorLine>{status.error}</ErrorLine>
    {status.account&&!status.hash&&<p className="mono break">Signer {status.account} · {feesText(status.fees?.feeValue)}</p>}
    {status.working&&<p role="status">{status.working}…</p>}
    <div className="actions"><button type="button" className={status.call?"secondary":"primary"} onClick={prepare} disabled={Boolean(status.working||pending)}>{status.call?"Estimate again":"Connect wallet & estimate"}</button>
      {status.call&&!status.hash&&<button className="primary" onClick={publish} disabled={Boolean(status.working)}>Publish on Studio Dev</button>}
      {status.hash&&<Link to="/activity">Track in Activity</Link>}</div>
    {observed&&<Transaction entry={observed}/>}
  </section>;
}

const verdictInfo={
  trigger_eligible:"The finalized observation meets every selected rule.",
  waiting:"The contract is evaluating the policy.",
  awaiting_stability:"The reviewed solution needs another consistent observation. Waiting by itself does not update the checkpoint.",
  awaiting_review:"The preferred event is not yet reviewed by USGS.",
  stale:"The last observation exceeds the selected age limit. Publish a fresh observation to retest.",
  below_threshold:"The recorded magnitude is below the selected threshold.",
  outside_region:"The recorded epicenter is outside the selected bounds.",
  checkpoint_changed:"The finalized sequence changed. Refresh the checkpoint and run the policy again.",
  catalog_deleted:"USGS reported this event as deleted.",
  event_too_old:"The recorded origin predates the selected UTC cutoff.",
  unobserved:"Publish the first observation to build an on-chain checkpoint.",
};

function Inspection({id}){
  const [item,setItem]=useState();
  const [catalogError,setCatalogError]=useState("");
  const [cp,setCheckpoint]=useState();
  const [checkpointError,setCheckpointError]=useState("");
  const [loading,setLoading]=useState(false);
  const [rules,setRules]=useState(id===REFERENCE.id?DEFAULT_POLICY:{...DEFAULT_POLICY,magnitude:"4.5",bounds:REGIONS.world.bounds.map(String)});
  const [preset,setPreset]=useState(id===REFERENCE.id?"northPacific":"world");
  const [result,setResult]=useState();
  const [failure,setFailure]=useState("");
  const [checking,setChecking]=useState(false);
  const reload=useCallback(async()=>{
    setLoading(true);setCheckpointError("");setResult(undefined);
    try{setCheckpoint(await checkpoint(id));}catch(error){setCheckpointError(explain(error));}
    finally{setLoading(false);}
  },[id]);
  useEffect(()=>{
    const controller=new AbortController();
    const timer=setTimeout(()=>controller.abort(),12000);
    getEvent(id,controller.signal).then(setItem,error=>setCatalogError(explain(error))).finally(()=>clearTimeout(timer));
    void reload();
    return ()=>{clearTimeout(timer);controller.abort();};
  },[id,reload]);
  function setRule(name,value){
    setResult(undefined);setFailure("");
    setRules(current=>({...current,[name]:value}));
  }
  async function check(event){
    event.preventDefault();
    setChecking(true);setResult(undefined);setFailure("");
    try{
      const parsed=policy(rules);
      const sequence=cp.sequence;
      const decision=await evaluateGate(id,sequence,parsed);
      setResult({schema:"seismic-desk-review/v1",event:id,network:NETWORK,contract:CONTRACT,state:"latest-final",decision,
        evaluatedAt:new Date().toISOString(),policy:parsed,checkpoint:cp});
    }catch(error){setFailure(explain(error));}
    finally{setChecking(false);}
  }
  let selectedBounds;
  try{selectedBounds=policy(rules).bounds.map(x=>x/10000);}catch{/* show the map without invalid bounds */}
  const point=cp?.status==="reviewed"||cp?.status==="automatic"?
    {id,magnitude:Number(cp.magnitude_centi)/100,latitude:Number(cp.latitude_e4)/10000,longitude:Number(cp.longitude_e4)/10000}:item;
  return <>
    <div className="review-grid">
      <section className="panel checkpoint"><div className="section-head"><div><div className="eyebrow">FINALIZED GENLAYER STATE</div><h2>{item?.place||id}</h2></div>
        <button type="button" className="secondary square" aria-label="Refresh checkpoint" onClick={reload} disabled={loading||checking}><RotateCw size={17}/></button></div>
        <a className="mono" href={EVENT+id}>USGS event · {id}</a>
        {catalogError&&<p className="muted">Live catalog detail unavailable · {catalogError}</p>}
        {loading&&<p role="status">Reading finalized checkpoint…</p>}
        <ErrorLine>{checkpointError}</ErrorLine>
        {cp&&<div className="metrics checkpoint-metrics"><div><span>Status</span><Pill value={cp.status}/></div>
          <div><span>Sequence</span><b>#{cp.sequence}</b></div><div><span>Magnitude</span><b>{cp.magnitude_centi!=null&&cp.status!=="deleted"?`M${(Number(cp.magnitude_centi)/100).toFixed(2)}`:"—"}</b></div>
          <div><span>Observed stability</span><b>{cp.observed_stability_seconds!=null?`${cp.observed_stability_seconds} s`:"—"}</b></div></div>}
        {cp?.sequence!=="0"&&cp&&<dl className="facts"><div><dt>Observed at</dt><dd>{stamp(Number(cp.checked_at)*1000)}</dd></div>
          <div><dt>Catalog revision</dt><dd>{stamp(cp.source_updated_ms)}</dd></div>
          {cp.status!=="deleted"&&point&&<div><dt>Recorded epicenter</dt><dd>{coord(point.longitude,point.latitude)}</dd></div>}</dl>}
      </section>
      <section className="panel outline-map"><div className="eyebrow">EPICENTER & POLICY REGION</div><MapView events={point?[point]:[]} selected={id} bounds={selectedBounds} caption={cp?.status==="reviewed"||cp?.status==="automatic"?"Natural Earth · finalized epicenter · policy bounds":"Natural Earth · USGS epicenter when available"}/></section>
    </div>
    <section className="panel"><div className="section-head"><div><h2>Evaluate policy</h2><p>Read a decision from the contract using the finalized checkpoint, bounds and review window.</p></div><ScanLine size={24}/></div>
      <form onSubmit={check}>
        <fieldset className="stack" disabled={checking||loading||!cp||Boolean(checkpointError)}>
          <div className="field-grid"><label>Minimum magnitude<input type="number" min="-3" max="12" step=".01" value={rules.magnitude} onChange={e=>setRule("magnitude",e.target.value)} required/></label>
            <label>Maximum checkpoint age (s)<input type="number" min="60" max="86400" value={rules.age} onChange={e=>setRule("age",e.target.value)} required/></label>
            <label>Stability window (s)<input type="number" min="60" max="604800" value={rules.stability} onChange={e=>setRule("stability",e.target.value)} required/></label>
            <label>Earliest origin date (UTC)<input type="date" value={rules.origin} onChange={e=>setRule("origin",e.target.value)}/></label></div>
          <label className="region-select">Region preset<select value={preset} onChange={e=>{
            const key=e.target.value;setPreset(key);
            if(REGIONS[key])setRule("bounds",REGIONS[key].bounds.map(String));
          }}>{Object.entries(REGIONS).map(([key,p])=><option key={key} value={key}>{p.name}</option>)}<option value="custom">Custom bounds</option></select></label>
          <div className="field-grid">{["West","South","East","North"].map((name,i)=><label key={name}>{name} (°)<input type="number" step=".0001" value={rules.bounds[i]} required onChange={event=>{
            setPreset("custom");setRule("bounds",rules.bounds.map((value,n)=>i===n?event.target.value:value));
          }}/></label>)}</div>
          <button className="primary fit"><Radio size={17}/>{checking?"Reading decision…":"Evaluate on GenLayer"}</button>
        </fieldset>
      </form>
      <ErrorLine>{failure}</ErrorLine>
      {result&&<div className="decision" role="status"><div><Pill value={result.decision}/><p>{verdictInfo[result.decision]||result.decision} · checkpoint #{result.checkpoint.sequence}</p></div>
        <button className="secondary" onClick={()=>saveJson(`seismic-${id}-review.json`,result)}><Download size={17}/>Export JSON</button></div>}
    </section>
    {cp&&!checkpointError&&<Publish id={id} cp={cp} reload={reload}/>}
  </>;
}

export function ReviewPage(){
  const {location,go}=useRoute();
  const value=new URLSearchParams(location.split("?")[1]).get("event")||"";
  const [error,setError]=useState("");
  let id;
  try{id=value?eventId(value):undefined;}catch{/* invalid direct link still offers search */}
  return <><Heading eyebrow="REGIONAL REVIEW" name="Policy review">Compare a finalized earthquake observation with the policy your review team uses.</Heading>
    <section className="panel"><form key={location} className="lookup" onSubmit={event=>{
      event.preventDefault();
      try{setError("");go(reviewUrl(eventId(String(new FormData(event.currentTarget).get("event")))));}
      catch(error){setError(explain(error));}
    }}><label>Preferred USGS event ID<input name="event" defaultValue={value} placeholder="us6000qw60" required/></label><button className="primary">Open event</button></form>
      <ErrorLine>{error||(value&&!id?"This link has an invalid USGS event ID.":"")}</ErrorLine>
      <div className="actions below"><Link to={reviewUrl(REFERENCE.id)}>Kamchatka reference</Link><Link to="/catalog">Find a live event</Link><a href={EXPLORER+"/address/"+CONTRACT}>View contract</a></div>
    </section>
    {id&&<Inspection key={id} id={id}/>}
  </>;
}
