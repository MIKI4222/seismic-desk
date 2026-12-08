import React,{useEffect,useState} from "react";
import { createRoot } from "react-dom/client";
import { Activity, ClipboardCheck, Globe2, Radio, RotateCw } from "lucide-react";
import "@fontsource-variable/manrope";
import "@fontsource/ibm-plex-mono/400.css";
import { checkpoint, explain, getFeed, receipt } from "./chain.js";
import { CATALOG, CONTRACT, EVENT, EXPLORER, RECEIPTS, REFERENCE, REGIONS, REPOSITORY, TX_HASH, reviewUrl, stamp } from "./domain.js";
import { MapView } from "./map.jsx";
import { ReviewPage } from "./review.jsx";
import { ErrorLine, Frame, Heading, Link, Pill, Router, Transaction, TxProvider, useRoute, useTx } from "./ui.jsx";
import "./style.css";

function useFeed(period,revision=0){
  const [data,setData]=useState();
  useEffect(()=>{
    const controller=new AbortController();
    let active=true;
    const timer=setTimeout(()=>controller.abort(),12000);
    getFeed(period,controller.signal).then(response=>{
      if(active)setData({period,revision,...response});
    },error=>{
      if(active)setData({period,revision,error:explain(error)});
    }).finally(()=>clearTimeout(timer));
    return ()=>{active=false;clearTimeout(timer);controller.abort();};
  },[period,revision]);
  return data?.period===period&&data.revision===revision?data:null;
}

function Home(){
  const feed=useFeed("week");
  const [current,setCurrent]=useState();
  useEffect(()=>{
    let active=true;
    checkpoint(REFERENCE.id).then(cp=>{if(active)setCurrent({cp});},error=>{if(active)setCurrent({error:explain(error)});});
    return ()=>{active=false;};
  },[]);
  const events=feed?.events||[];
  const plot=[...events.filter(x=>x.id!==REFERENCE.id).slice(0,100),REFERENCE];
  return <>
    <section className="hero">
      <div className="hero-copy"><div className="eyebrow"><Radio size={17}/> EARTHQUAKE CATALOG REVIEW</div>
        <h1>From epicenter<br/>to <em>evidence.</em></h1>
        <p>Explore earthquake events from USGS and check which finalized observations meet your region, timing and magnitude rules.</p>
        <div className="actions"><Link to="/catalog" className="primary"><Globe2 size={18}/>Explore live catalog</Link>
          <Link to={reviewUrl(REFERENCE.id)} className="secondary"><ClipboardCheck size={18}/>Review reference event</Link></div>
      </div>
      <div className="hero-plot"><div className="plot-title"><span><Radio size={15}/> EVENT MAP</span><span className="map-indicator">USGS M4.5+</span></div>
        <MapView events={plot} selected={REFERENCE.id} bounds={REGIONS.northPacific.bounds} caption="Natural Earth basemap · recent USGS events and Kamchatka reference"/>
        <div className="plot-foot"><span>REFERENCE · {REFERENCE.id}</span><b>M8.8</b></div>
      </div>
    </section>
    <section className="metrics overview-metrics" aria-label="Catalog and checkpoint status">
      <div><span>USGS events · 7 days</span><b>{feed?.error?"Unavailable":feed?events.length:"Reading…"}</b></div>
      <div><span>Feed generated</span><b>{stamp(feed?.generated)}</b></div>
      <div><span>Kamchatka checkpoint</span><b>{current?.error?"RPC unavailable":current?.cp?`#${current.cp.sequence}`:"Reading…"}</b></div>
      <div><span>Latest reference observation</span><b>{stamp(Number(current?.cp?.checked_at)*1000)}</b></div>
    </section>
    <div className="features">
      <section className="panel"><Globe2 size={24}/><h2>Find a catalog event</h2><p>Filter current USGS events by magnitude, status or place. Select an epicenter on the map or open it from the list.</p><Link to="/catalog">Open the catalog</Link></section>
      <section className="panel"><ClipboardCheck size={24}/><h2>Run a regional policy</h2><p>Check the latest finalized solution and export a JSON decision with the exact inputs and checkpoint used.</p><Link to="/review">Open policy review</Link></section>
      <section className="panel"><Activity size={24}/><h2>Follow consensus</h2><p>Track observation receipts from submission to final execution and view the reference transactions.</p><Link to="/activity">Open activity</Link></section>
    </div>
  </>;
}

function CatalogPage(){
  const {go}=useRoute();
  const [period,setPeriod]=useState("week");
  const [minimum,setMinimum]=useState("4.5");
  const [status,setStatus]=useState("all");
  const [text,setText]=useState("");
  const [revision,setRevision]=useState(0);
  const [limit,setLimit]=useState(20);
  const feed=useFeed(period,revision);
  const query=text.trim().toLowerCase();
  const visible=(feed?.events||[]).filter(item=>item.magnitude>=Number(minimum)&&
    (status==="all"||item.status===status)&&(!query||[item.place,item.id].some(field=>field.toLowerCase().includes(query))));
  return <><Heading eyebrow="USGS GEOJSON FEED" name="Live catalog">Browse published earthquake events and open a candidate for GenLayer policy review.</Heading>
    <section className="panel"><div className="section-head"><div><h2>Filter catalog</h2><p>{feed?.generated?`USGS generated this feed at ${stamp(feed.generated)}.`:"Catalog is provided by the USGS Earthquake Hazards Program."}</p></div>
      <button className="secondary" disabled={!feed} onClick={()=>setRevision(n=>n+1)}><RotateCw size={16}/>Refresh USGS</button></div>
      <div className="field-grid">
        <label>Time period<select value={period} onChange={e=>{setPeriod(e.target.value);setLimit(20);}}><option value="week">Past 7 days</option><option value="day">Past 24 hours</option></select></label>
        <label>Minimum magnitude<select value={minimum} onChange={e=>{setMinimum(e.target.value);setLimit(20);}}>{["4.5","5","6","7"].map(x=><option key={x}>{x}</option>)}</select></label>
        <label>USGS status<select value={status} onChange={e=>{setStatus(e.target.value);setLimit(20);}}><option value="all">Any status</option><option value="reviewed">Reviewed</option><option value="automatic">Automatic</option></select></label>
        <label>Find place or event ID<input value={text} placeholder="Japan or us…" onChange={e=>{setText(e.target.value);setLimit(20);}}/></label>
      </div>
      {!feed&&<p className="below" role="status">Loading recent USGS events…</p>}
      <ErrorLine>{feed?.error}</ErrorLine>
    </section>
    <MapView events={visible.slice(0,300)} onSelect={id=>go(reviewUrl(id))} caption="Natural Earth basemap · select an epicenter or use the accessible event table"/>
    <section className="panel"><div className="section-head"><div><h2>Catalog events</h2><p>{feed&&!feed.error?`${visible.length} events match your filters.`:"Live event list"}</p></div><a href={CATALOG+`4.5_${period}.geojson`}>Open feed</a></div>
      {feed&&!feed.error&&(visible.length?<><div className="table-wrap"><table><thead><tr><th>Event and location</th><th>Magnitude</th><th>Origin (UTC)</th><th>USGS status</th><th>Review</th></tr></thead>
        <tbody>{visible.slice(0,limit).map(event=><tr key={event.id}><td><b>{event.place}</b><small className="mono">{event.id}</small></td><td>M{event.magnitude.toFixed(1)}</td>
          <td>{stamp(event.time)}</td><td><Pill value={event.status}/></td><td><Link aria-label={`Review ${event.id}`} to={reviewUrl(event.id)}>Review</Link></td></tr>)}</tbody></table></div>
        {visible.length>limit&&<button className="secondary below" onClick={()=>setLimit(n=>n+20)}>Show more events</button>}</>:<p>No events match these filters.</p>)}
    </section>
  </>;
}

function ActivityPage(){
  const {entries,add}=useTx();
  const [references,setReferences]=useState([]);
  const [error,setError]=useState("");
  useEffect(()=>{
    let active=true;
    Promise.all(RECEIPTS.map(async item=>{
      try{return {...item,...await receipt(item.hash)};}
      catch(error){return {...item,status:"UNAVAILABLE",lookupError:explain(error)};}
    })).then(rows=>{if(active)setReferences(rows);});
    return ()=>{active=false;};
  },[]);
  return <><Heading eyebrow="TRANSACTION RECEIPTS" name="Activity">Check the full lifecycle of a GenLayer deployment or observation.</Heading>
    <section className="panel"><h2>Track a Studio Dev transaction</h2><form className="lookup" onSubmit={event=>{
      event.preventDefault();
      const hash=String(new FormData(event.currentTarget).get("hash")).trim();
      if(!TX_HASH.test(hash))return setError("Enter a 32-byte transaction hash beginning with 0x.");
      setError("");add(hash);event.currentTarget.reset();
    }}><label>Transaction hash<input name="hash" className="mono" placeholder="0x…" required/></label><button className="primary">Track hash</button></form><ErrorLine>{error}</ErrorLine></section>
    <section className="panel"><h2>Tracked in this browser</h2>{entries.length?entries.map(entry=><Transaction key={entry.hash} entry={entry}/>):<p>Publish an observation or enter a hash to start tracking.</p>}</section>
    <section className="panel"><h2>Public reference receipts</h2>{references.length?references.map(entry=><Transaction key={entry.hash} entry={entry}/>):<p role="status">Reading public receipts…</p>}</section>
  </>;
}

function Guide(){
  return <><Heading eyebrow="REVIEW WORKFLOW" name="Guide">Use catalog evidence to route an event into an internal review queue.</Heading>
    <section className="panel docs"><h2>Review the Kamchatka example</h2><ol>
      <li>Open the <Link to={reviewUrl(REFERENCE.id)}>Kamchatka reference</Link> and leave the default Northwest Pacific preset, M7.5 minimum and 60-second stability window.</li>
      <li>Select <b>Evaluate on GenLayer</b>. A fresh, stable checkpoint returns <code>trigger_eligible</code>. If the latest observation expired, the contract returns <code>stale</code> and you can publish a new observation.</li>
      <li>Set the minimum magnitude to M9.0 to test <code>below_threshold</code>, or choose Southeast Asia at M7.5 to test <code>outside_region</code>.</li>
      <li>Use <b>Export JSON</b> to save the policy, finalized checkpoint and decision. See <Link to="/activity">Activity</Link> for deployment and observation receipts.</li>
    </ol></section>
    <section className="panel docs"><h2>Consensus and region rules</h2><p>The app shows the live USGS catalog for discovery. Its policy decision comes from the deployed GenLayer contract. Validators independently fetch the preferred USGS feature and compare normalized origin, reviewed status, magnitude and epicenter coordinates. Material changes restart the observed stability window.</p>
      <p>A west boundary greater than east crosses the antimeridian. The latest checkpoint must meet the maximum age. Only a later, consistent observation extends the measured stability. The cited test receipts preserve the reference run.</p>
      <p>Seismic Desk supports catalog triage. Follow official agencies for emergency alerts and operational decisions.</p>
      <div className="actions"><a href={EVENT+REFERENCE.id}>USGS reference event</a><a href={EXPLORER+"/address/"+CONTRACT}>Contract explorer</a><a href={REPOSITORY+"/tree/main/contracts"}>Contract source</a></div>
    </section>
    <section className="panel docs"><h2>Publish a new observation</h2><p>Open a preferred event ID, connect a funded Studio Dev wallet and request a fee quote. Confirm the account and transaction in your wallet. Seismic Desk tracks the hash as validators work and refreshes the checkpoint after successful finalization.</p></section>
  </>;
}

function Pages(){
  const {path}=useRoute();
  const route=path.replace(/\/$/,"")||"/";
  const Page={"/":Home,"/catalog":CatalogPage,"/review":ReviewPage,"/activity":ActivityPage,"/guide":Guide}[route];
  return <Frame>{Page?<Page/>:<><Heading eyebrow="SEISMIC DESK" name="Page not found">Choose a page from the navigation.</Heading><Link to="/">Return to overview</Link></>}</Frame>;
}

createRoot(document.getElementById("root")).render(<React.StrictMode><Router><TxProvider><Pages/></TxProvider></Router></React.StrictMode>);
