export const CONTRACT = "0xD1C3A1dBFcbc85446d8B090E34bC0C4516AC9220";
export const WALLET = "0x15E7BefCf18D10563b1f4f5416C7163e879D9e19";
export const EXPLORER = "https://explorer-studio-next.genlayer.com";
export const REPOSITORY = "https://github.com/MIKI4222/seismic-desk";
export const CATALOG = "https://earthquake.usgs.gov/earthquakes/feed/v1.0/summary/";
export const EVENT = "https://earthquake.usgs.gov/earthquakes/eventpage/";
export const DETAIL = "https://earthquake.usgs.gov/fdsnws/event/1/query?format=geojson&eventid=";
export const TX_HASH = /^0x[0-9a-f]{64}$/i;
export const WALLET_ADDRESS = /^0x[0-9a-f]{40}$/i;
export const REFERENCE = {id:"us6000qw60", place:"Kamchatka Peninsula, Russia", magnitude:8.8, longitude:160.2395, latitude:52.4948, time:1753831492483};
export const RECEIPTS = [
  {label:"Second observation · Kamchatka",id:REFERENCE.id,hash:"0xbc38f4a344266af97faaa3936148131fe28df9e71398fa09f28e7307d4a8ed90"},
  {label:"First observation · Kamchatka",id:REFERENCE.id,hash:"0xfa0c2c86be8fd74bfc5cc46464b1dfa64661410faa11ca71031acde474157961"},
  {label:"Deployment",hash:"0x71db4db13da72d2df65388ab756c9b8db523efdd25930c26762e1b904fb3e8bd"},
];
export const REGIONS = {
  world: {name:"Global",bounds:[-180,-90,180,90]},
  northPacific: {name:"Northwest Pacific",bounds:[150,45,175,60]},
  southeastAsia: {name:"Southeast Asia",bounds:[90,15,110,30]},
  dateline: {name:"Across the antimeridian",bounds:[170,-30,-160,35]},
};
export const DEFAULT_POLICY = {magnitude:"7.5", age:"86400", stability:"60", origin:"", bounds:REGIONS.northPacific.bounds.map(String)};

export function eventId(value) {
  const id = value.trim().toLowerCase();
  if (!/^[a-z0-9]{3,32}$/.test(id)) throw new Error("Enter a bare USGS event ID, such as us6000qw60.");
  return id;
}

function scaled(input, decimals, min, max, name) {
  const value = String(input).trim();
  const match = new RegExp(`^(-?)([0-9]{1,3})(?:\\.([0-9]{1,${decimals}}))?$`).exec(value);
  if (!match || Number(value) < min || Number(value) > max) throw new Error(`${name} is outside its supported range or precision.`);
  const number = Number(match[2]) * 10 ** decimals + Number((match[3] || "").padEnd(decimals,"0"));
  return match[1] ? -number : number;
}

function seconds(value, min, max, field) {
  if (!/^\d{1,6}$/.test(value) || Number(value) < min || Number(value) > max) {
    throw new Error(`${field} must be between ${min} and ${max} seconds.`);
  }
  return Number(value);
}

export function policy(input) {
  const [west,south,east,north] = input.bounds.map((value,i)=>scaled(value,4,i%2?-90:-180,i%2?90:180,["West","South","East","North"][i]));
  if (south > north) throw new Error("South must be less than or equal to north.");
  const originMs = input.origin ? Date.parse(input.origin + "T00:00:00Z") : 0;
  if (!Number.isSafeInteger(originMs) || originMs < 0) throw new Error("Enter a valid UTC date on or after 1970.");
  return {bounds:[west,south,east,north], magnitude:scaled(input.magnitude,2,-3,12,"Magnitude"),
    age:seconds(input.age,60,86400,"Maximum checkpoint age"),
    stability:seconds(input.stability,60,604800,"Stability window"), originMs};
}

export function catalogEvent(raw) {
  if (raw?.type !== "Feature" || raw.properties?.type !== "earthquake") return null;
  const {properties:p, geometry:g, id} = raw;
  if (!/^[a-z0-9]{3,32}$/.test(id || "") || g?.type !== "Point" || !Array.isArray(g.coordinates) || !Number.isFinite(p.mag) || !Number.isFinite(p.time)) return null;
  const [longitude,latitude,depth] = g.coordinates;
  if (!Number.isFinite(longitude) || !Number.isFinite(latitude) || Math.abs(longitude)>180 || Math.abs(latitude)>90) return null;
  return {id, place: p.place || id, magnitude:p.mag, time:p.time, longitude,latitude,depth, status:p.status || "unknown"};
}

export const reviewUrl = id => "/review?" + new URLSearchParams({event:id});
export const title = value => value ? value.replaceAll("_"," ").toLowerCase().replace(/^./, c=>c.toUpperCase()) : "Unknown";
export const stamp = ms => Number(ms)>0 ? new Date(Number(ms)).toISOString().replace("T"," ").slice(0,16)+" UTC" : "—";
export const coord = (longitude,latitude) => `${Math.abs(latitude).toFixed(3)}° ${latitude<0?"S":"N"}, ${Math.abs(longitude).toFixed(3)}° ${longitude<0?"W":"E"}`;
export function saveJson(name,value) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(value,null,2)+"\n"],{type:"application/json"}));
  const link=Object.assign(document.createElement("a"),{href:url, download:name});
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
}
