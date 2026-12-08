import { createContext, useContext, useEffect, useState } from "react";
import { Activity, BookOpen, CircleDot, Globe2, LayoutGrid, ScanLine } from "lucide-react";
import { CONTRACT, EXPLORER, REPOSITORY, TX_HASH, title } from "./domain.js";
import { explain, receipt } from "./chain.js";

const Routes=createContext(null);
const TxContext=createContext(null);
const STORAGE="seismic-desk:transactions:v1";
export const useRoute=()=>useContext(Routes);
export const useTx=()=>useContext(TxContext);
export function Router({children}){
  const address=()=>window.location.pathname+window.location.search;
  const [location,setLocation]=useState(address);
  useEffect(()=>{
    const pop=()=>setLocation(address());
    window.addEventListener("popstate",pop);
    return ()=>window.removeEventListener("popstate",pop);
  },[]);
  function go(path){
    if(path===location)return;
    window.history.pushState(null,"",path);
    setLocation(path);
    window.scrollTo(0,0);
  }
  return <Routes.Provider value={{location,path:location.split("?")[0],go}}>{children}</Routes.Provider>;
}
export function Link({to,children,...props}){
  const {go}=useRoute();
  return <a href={to} {...props} onClick={event=>{
    if(event.button||event.metaKey||event.ctrlKey||event.shiftKey||event.altKey)return;
    event.preventDefault(); go(to);
  }}>{children}</a>;
}

export function TxProvider({children}){
  const [entries,setEntries]=useState(()=>{
    try {
      const saved=JSON.parse(window.localStorage.getItem(STORAGE)||"[]");
      return Array.isArray(saved)?saved.filter(x=>TX_HASH.test(x?.hash||"")).slice(0,30):[];
    } catch { return []; }
  });
  const pending=entries.filter(x=>!x.finalized&&!x.canceled).map(x=>x.hash).join(",");
  useEffect(()=>{
    try{window.localStorage.setItem(STORAGE,JSON.stringify(entries));}catch{/* keeper still works in memory */}
  },[entries]);
  useEffect(()=>{
    if(!pending)return undefined;
    let active=true,timer;
    async function poll(){
      const updates=await Promise.all(pending.split(",").map(async hash=>{
        try{return [hash,{...await receipt(hash),lookupError:""}];}
        catch(error){return [hash,{lookupError:explain(error)}];}
      }));
      if(!active)return;
      const byHash=new Map(updates);
      setEntries(current=>current.map(entry=>({...entry,...byHash.get(entry.hash)})));
      timer=setTimeout(poll,5500);
    }
    void poll();
    return ()=>{active=false;clearTimeout(timer);};
  },[pending]);
  function add(hash,id){
    if(!TX_HASH.test(hash||""))return;
    hash=hash.toLowerCase();
    setEntries(current=>current.some(x=>x.hash===hash)?current:
      [{hash,id,status:"PENDING",time:new Date().toISOString()},...current].slice(0,30));
  }
  return <TxContext.Provider value={{entries,add}}>{children}</TxContext.Provider>;
}

const navigation=[
  ["/","Overview",LayoutGrid],["/catalog","Live catalog",Globe2],["/review","Policy review",ScanLine],
  ["/activity","Activity",Activity],["/guide","Guide",BookOpen],
];
export function Frame({children}){
  const {path}=useRoute();
  return <div className="app"><a href="#main" className="skip">Skip to content</a>
    <header className="mast"><div className="wide mast-inner">
      <Link to="/" className="brand"><div className="brand-mark"><Activity size={22}/></div>Seismic Desk</Link>
      <div className="network"><CircleDot size={15}/> STUDIO DEV <span> / 61997</span></div>
    </div></header>
    <nav className="navigation" aria-label="Main navigation"><div className="wide nav-inner">
      {navigation.map(([url,label,Icon])=><Link key={url} to={url} aria-current={path.replace(/\/$/,"")===url|| (url==="/"&&path==="/")?"page":undefined}><Icon size={17}/>{label}</Link>)}
    </div></nav>
    <main className="wide content" id="main">{children}</main>
    <footer className="wide footer"><b>Seismic Desk</b><div><a href={REPOSITORY}>Source</a><a href={EXPLORER+"/address/"+CONTRACT}>Contract</a><a href="https://earthquake.usgs.gov/data/software/">USGS data</a></div></footer>
  </div>;
}
export function Heading({eyebrow,name,children}){
  return <header className="heading"><div className="eyebrow">{eyebrow}</div><h1>{name}</h1><p>{children}</p></header>;
}
export function Pill({value}){
  const key=value?.toLowerCase();
  const tone=["reviewed","trigger_eligible","succeeded"].includes(key)?"green":
    ["below_threshold","outside_region","catalog_deleted","failed","canceled"].includes(key)?"pink":"lavender";
  return <span className={`pill ${tone}`}>{title(key)}</span>;
}
export function ErrorLine({children}){return children?<p className="error" role="alert">{children}</p>:null;}
export function Transaction({entry}){
  const state=entry.canceled?"canceled":entry.finalized?(entry.success?"succeeded":"failed"):entry.status;
  return <article className="tx"><div><strong>{entry.label||(entry.id&&`Observation · ${entry.id}`)||"Tracked transaction"}</strong>
    <a href={EXPLORER+"/tx/"+entry.hash} className="mono break">{entry.hash}</a>
    {entry.sender&&<small className="mono break">From {entry.sender}</small>}
    {entry.outcome&&<small>{entry.outcome}</small>}
    {entry.lookupError&&<small role="status">Receipt unavailable · {entry.lookupError}</small>}
  </div><Pill value={state}/></article>;
}
