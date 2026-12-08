import { createClient, isSuccessful } from "genlayer-js";
import { studioDevnet } from "genlayer-js/chains";
import { TransactionHashVariant } from "genlayer-js/types";
import { CATALOG, CONTRACT, DETAIL, EXPLORER, TX_HASH, WALLET_ADDRESS, catalogEvent } from "./domain.js";

export const NETWORK=studioDevnet.id;
export const RPC=studioDevnet.rpcUrls.default.http[0];
export const reader=createClient({chain:studioDevnet});
const read=(functionName,args)=>reader.readContract({address:CONTRACT,functionName,args,transactionHashVariant:TransactionHashVariant.LATEST_FINAL});
export const checkpoint=id=>read("get_checkpoint",[id]);
export const evaluateGate=(id,sequence,p)=>read("event_gate",[
  id,BigInt(sequence),BigInt(p.originMs),BigInt(p.age),BigInt(p.stability),BigInt(p.magnitude),JSON.stringify(p.bounds),
]);
export const observeCall=(id,sequence)=>({address:CONTRACT,functionName:"observe",args:[id,BigInt(sequence)],leaderOnly:false});

export async function getFeed(period, signal) {
  if (!["day","week"].includes(period)) throw new Error("Unsupported catalog period.");
  const response=await fetch(`${CATALOG}4.5_${period}.geojson`,{signal});
  if(!response.ok) throw new Error(`USGS feed returned HTTP ${response.status}.`);
  const data=await response.json();
  if(!Array.isArray(data.features)) throw new Error("The USGS feed response is incomplete.");
  return {events:data.features.map(catalogEvent).filter(Boolean).sort((a,b)=>b.time-a.time),generated:data.metadata?.generated};
}

export async function getEvent(id,signal) {
  const response=await fetch(DETAIL+encodeURIComponent(id),{signal});
  if(!response.ok) throw new Error(`USGS event lookup returned HTTP ${response.status}.`);
  const item=catalogEvent(await response.json());
  if(item?.id!==id) throw new Error("USGS did not return a matching preferred earthquake ID.");
  return item;
}

export async function connect(provider) {
  if(!provider?.request) throw new Error("Open this page in a browser with an EIP-1193 wallet.");
  const [account]=await provider.request({method:"eth_requestAccounts"});
  if(!WALLET_ADDRESS.test(account||"")) throw new Error("Select a wallet account.");
  if(Number(await provider.request({method:"eth_chainId"}))!==NETWORK) {
    const chainId=`0x${NETWORK.toString(16)}`;
    const switchChain=()=>provider.request({method:"wallet_switchEthereumChain",params:[{chainId}]});
    try { await switchChain(); }
    catch(error) {
      if(error?.code!==4902) throw error;
      await provider.request({method:"wallet_addEthereumChain",params:[{
        chainId,chainName:"GenLayer Studio Dev",nativeCurrency:{name:"Test GEN",symbol:"GEN",decimals:18},
        rpcUrls:[RPC],blockExplorerUrls:[EXPLORER],
      }]});
      if(Number(await provider.request({method:"eth_chainId"}))!==NETWORK) await switchChain();
    }
  }
  return account;
}
export function writerFor(account,provider,onHash) {
  return createClient({chain:studioDevnet,account,provider:{async request(request) {
    const value=await provider.request(request);
    if(request.method==="eth_sendTransaction"&&TX_HASH.test(value||"")) onHash?.(value);
    return value;
  }}});
}
export const quote=async(writer,call)=>(await reader.getCurrentFeePolicy()).enabled ? writer.estimateTransactionFeesForWrite(call) : null;
export const send=(writer,call,fees)=>writer.writeContract({...call,fees:fees?{distribution:fees.distribution,messageAllocations:fees.messageAllocations,feeValue:fees.feeValue}:undefined});
export async function receipt(hash) {
  const tx=await reader.getTransaction({hash});
  const status=tx.statusName || "PENDING";
  const finalized=status==="FINALIZED"||tx.lifecycle?.state==="finalized";
  return {status,finalized,canceled:status==="CANCELED"||tx.lifecycle?.state==="canceled",
    outcome:tx.txExecutionResultName||"",success:finalized&&isSuccessful(tx),sender:tx.from_address||tx.sender||""};
}
export function explain(error) {
  return error?.code===4001?"Wallet request declined.":String(error?.shortMessage||error?.message||error).slice(0,300);
}
export function feesText(value) {
  if(value==null) return "Protocol fees disabled";
  const wei=BigInt(value), unit=10n**18n, fractional=(wei%unit).toString().padStart(18,"0").replace(/0+$/,"");
  return `${wei/unit}${fractional?"."+fractional:""} test GEN`;
}
