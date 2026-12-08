import { useEffect, useRef, useState } from "react";

let basemap;
function loadLand(){
  if(!basemap) basemap=fetch("/land.json").then(response=>{
    if(!response.ok) throw new Error("Basemap unavailable");
    return response.json();
  }).catch(error=>{basemap=undefined;throw error;});
  return basemap;
}

function layout(width,height){
  const scale=Math.min(width/360,height/180);
  const originX=width/2,originY=height/2;
  return {scale,x:longitude=>originX+longitude*scale,y:latitude=>originY-latitude*scale};
}
function strokeRing(context,ring,n){
  ring.forEach(([longitude,latitude],i)=>context[i?"lineTo":"moveTo"](n.x(longitude),n.y(latitude)));
  context.closePath();
}
function draw(canvas,land,events,bounds,selected){
  const {width,height}=canvas.getBoundingClientRect();
  if(!width||!height)return;
  const dpr=Math.min(window.devicePixelRatio||1,2);
  canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
  const context=canvas.getContext("2d"),p=layout(width,height);
  context.scale(dpr,dpr);
  context.fillStyle="#151a30";context.fillRect(0,0,width,height);
  context.beginPath();
  for(let lon=-180;lon<=180;lon+=30){context.moveTo(p.x(lon),p.y(90));context.lineTo(p.x(lon),p.y(-90));}
  for(let lat=-90;lat<=90;lat+=30){context.moveTo(p.x(-180),p.y(lat));context.lineTo(p.x(180),p.y(lat));}
  context.strokeStyle="#252d4c";context.lineWidth=1;context.stroke();
  for(const poly of land){
    context.beginPath();
    for(const ring of poly)strokeRing(context,ring,p);
    context.fillStyle="#2c3b64";context.fill("evenodd");
    context.strokeStyle="#50608b";context.lineWidth=.55;context.stroke();
  }
  if(bounds){
    const [west,south,east,north]=bounds;
    const boxes=west<=east?[[west,east]]:[[west,180],[-180,east]];
    for(const [left,right] of boxes){
      context.fillStyle="#e7c2fb20";context.strokeStyle="#e7b8ff";context.lineWidth=1;context.setLineDash([5,3]);
      context.fillRect(p.x(left),p.y(north),(right-left)*p.scale,(north-south)*p.scale);
      context.strokeRect(p.x(left),p.y(north),(right-left)*p.scale,(north-south)*p.scale);
    }
    context.setLineDash([]);
  }
  for(const event of [...events.filter(x=>x.id!==selected),...events.filter(x=>x.id===selected)]){
    const {longitude,latitude,magnitude,id}=event;
    const radius=id===selected?6:Math.max(2,Math.min(5,(magnitude-3)*1.4));
    const x=p.x(longitude),y=p.y(latitude);
    if(id===selected){
      for(const ring of [13,20,29]){
        context.beginPath();context.arc(x,y,ring,0,Math.PI*2);context.strokeStyle="#ffc8db50";context.lineWidth=1;context.stroke();
      }
    }
    context.beginPath();context.arc(x,y,radius,0,Math.PI*2);
    context.fillStyle=id===selected?"#ffe0ea":magnitude>=6?"#ff9dbb":"#b6a8ff";context.fill();
  }
}

export function MapView({events,selected,bounds,onSelect,caption="Natural Earth basemap · USGS epicenters"}){
  const canvas=useRef(null);
  const [land,setLand]=useState([]);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    let active=true;
    loadLand().then(data=>{if(active)setLand(data);},()=>{if(active)setFailed(true);});
    return ()=>{active=false;};
  },[]);
  useEffect(()=>{
    const target=canvas.current;
    const redraw=()=>draw(target,land,events,bounds,selected);
    const observer=new ResizeObserver(redraw);observer.observe(target);redraw();
    return ()=>observer.disconnect();
  },[land,events,bounds,selected]);
  function click(event){
    if(!onSelect)return;
    const rect=event.currentTarget.getBoundingClientRect(),p=layout(rect.width,rect.height);
    const x=event.clientX-rect.left,y=event.clientY-rect.top;
    let nearest,distance=18;
    for(const item of events){
      const candidate=Math.hypot(p.x(item.longitude)-x,p.y(item.latitude)-y);
      if(candidate<distance){distance=candidate;nearest=item;}
    }
    if(nearest)onSelect(nearest.id);
  }
  return <figure className="map">
    <canvas ref={canvas} onClick={click} className={onSelect?"interactive":""} role="img" aria-label={caption}/>
    <figcaption>{failed?"Basemap unavailable · epicenters remain visible":caption}</figcaption>
  </figure>;
}
