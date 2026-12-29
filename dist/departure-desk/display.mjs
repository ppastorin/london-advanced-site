import { text, width, texture, rule } from './pixels.mjs';
const W=1024, amber='#ffbf32';
const clockFormat=new Intl.DateTimeFormat('en-GB',{timeZone:'Europe/London',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'});
const clock=()=>clockFormat.format(Date.now());
const fit=(s,p,max)=>Math.min(p,p*max/Math.max(1,width(s,p)));
const draw=(ctx,s,x,y,p,max=Infinity,align='left',bright=amber)=>text(ctx,String(s??''),x,y,fit(String(s??''),p,max),align,bright);
function wrap(s,p,max){let rows=[],line='';for(const word of String(s??'').split(' ')){const next=line?line+' '+word:word;if(line&&width(next,p)>max){rows.push(line);line=word;}else line=next;}if(line)rows.push(line);return rows;}
export function stationCalls(row){return (row.callingGroups??[]).flatMap((group,i)=>[...(i?['Train divides / additional portion']:[]),...group.map(c=>c.name+(c.cancelled?' (not calling)':''))]);}
export function status(row){if(row.cancelled)return 'Cancelled';const value=row.expected||'';return /^\d{2}:\d{2}$/.test(value)?`Exp ${value}`:value||'Not confirmed';}
function empty(ctx,h,board,labels){texture(ctx,0,0,W,h,4.7);const message=board?.unavailable?(labels?.unavailable??'Live information unavailable'):board?.loading?(labels?.waiting??'Waiting for live information'):board?.scheduled?(labels?.noScheduled??'No trams scheduled soon'):board?.mode==='platform'?'No platform-confirmed departures':(labels?.empty??'No upcoming services');draw(ctx,message,W/2,h/2-18,5,950,'center');}
export function countdownValue(row,labels){
 if(row.scheduled)return row.scheduled;
 if(!Number.isFinite(row.expectedAt))return '';
 const minutes=Math.ceil((row.expectedAt-Date.now())/60000);
 return minutes<=0?(labels?.due??'Due'):`${minutes} ${labels||minutes===1?'min':'mins'}`;
}
function countdown(ctx,board,labels){const h=236;if(!board.rows?.length){empty(ctx,h,board,labels);}else{
 texture(ctx,0,0,W,h,5.25);const valid=board.rows.filter(r=>!r.expiresAt||r.expiresAt>Date.now());if(!valid.length){empty(ctx,h,board,labels);}else valid.slice(0,3).forEach((r,i)=>{const y=16+i*49;draw(ctx,String(i+1),26,y,5.25,45);draw(ctx,r.destination,85,y,5.25,690);draw(ctx,countdownValue(r,labels),1002,y,5.25,200,'right');});}
 if(board.scheduled&&labels)draw(ctx,labels.scheduled,26,192,3.6,220);
 draw(ctx,clock(),W/2,180,6.6,400,'center');
}
function platform(ctx,board,offset){const h=242;const rows=board.rows??[];if(!rows.length){empty(ctx,h,board);draw(ctx,clock(),1005,206,3.8,250,'right');return;}texture(ctx,0,0,W,h,4.7);const r=rows[0];draw(ctx,'1st',20,13,4.15,78);draw(ctx,`${r.scheduled} ${r.destination}`,114,11,5.05,690);draw(ctx,status(r),1006,16,4.2,190,'right');
 const label='Calling at: ',p=4.2,left=20+width(label,p)+12;draw(ctx,label,20,69,p);const calls=stationCalls(r);const ticker=(calls.length?calls.join(', '):r.detailsAvailable?'No intermediate calling points':'Calling points unavailable')+'     -     ';const len=width(ticker,p)+64;ctx.save();ctx.beginPath();ctx.rect(left,63,1008-left,41);ctx.clip();for(let x=left-offset%len;x<1008;x+=len)draw(ctx,ticker,x,69,p);ctx.restore();
 draw(ctx,r.operator||'',20,111,3.8,670);draw(ctx,clock(),1006,111,3.8,200,'right');rule(ctx,20,149,1006);for(let i=1;i<Math.min(3,rows.length);i++){const item=rows[i],y=161+(i-1)*41;draw(ctx,`${i===1?'2nd':'3rd'}  ${item.scheduled} ${item.destination}`,20,y,4.0,759);draw(ctx,status(item),1006,y,4.0,220,'right');}
}
function concourse(ctx,board,count,elapsed){if(!board.rows?.length){empty(ctx,470,board);return;}ctx.fillStyle='#2c2e2a';ctx.fillRect(0,0,W,470);const gap=7,pw=(W-2-gap*(count-1))/count,body=count===5?1.95:count===4?2.16:2.4,pad=count===5?8:11;
 for(let i=0;i<count;i++){const x=1+i*(pw+gap),right=x+pw-pad,r=board.rows[i],inner=pw-2*pad;ctx.fillStyle='#454643';ctx.fillRect(x,0,pw,436);texture(ctx,x+2,2,pw-4,432,body);if(!r)continue;
  draw(ctx,r.scheduled,x+pad,13,4,inner);const destP=count===5?2.48:count===4?2.75:3.1;let dest=wrap(r.destination,destP,inner);if(dest.length>2){dest=[dest[0],dest.slice(1).join(' ')];}dest.forEach((v,j)=>draw(ctx,v,x+pad,52+j*(7*destP+4),destP,inner));
  draw(ctx,'Platform',x+pad,106,2,inner*.65);draw(ctx,r.platform||'-',right,98,3.8,inner*.32,'right');draw(ctx,status(r),x+pad,132,2.14,inner);rule(ctx,x+pad,154,right);draw(ctx,'Calling at',x+pad,164,2,inner);
  const calls=stationCalls(r),list=(calls.length?calls:r.detailsAvailable?['No intermediate stops']:['Details unavailable']).flatMap(s=>wrap(s,body,inner));const step=7*body+4.4,maxRows=Math.floor((395-187)/step);const pages=Math.max(1,Math.ceil(list.length/maxRows));const page=Math.floor(elapsed/10000)%pages;list.slice(page*maxRows,(page+1)*maxRows).forEach((s,j)=>draw(ctx,s,x+pad,187+j*step,body,inner));if(pages>1)draw(ctx,`${page+1}/${pages}`,right,390,1.5,50,'right');
  rule(ctx,x+pad,404,right);wrap(r.operator,1.6,inner).slice(0,2).forEach((s,j)=>draw(ctx,s,x+pad,411+j*12,1.6,inner));
 }
 texture(ctx,2,443,1020,25,2.3);draw(ctx,'Departures',12,449,2.3,300);draw(ctx,clock(),1011,449,2.3,160,'right');
}
function network(ctx,board){texture(ctx,0,0,W,470,3);if(!board.rows?.length){empty(ctx,470,board);return;}for(let i=0;i<Math.min(11,board.rows.length);i++){const r=board.rows[i],y=12+i*39;draw(ctx,r.line,20,y,3.8,380);draw(ctx,r.status,1004,y,3.6,585,'right');rule(ctx,20,y+33,1004);}}
export const dimensions={tube:236,tram:236,platform:242,concourse:470,status:470};
// One small animator per visible display; the data is never simulated in the live application.
export function createDisplay(canvas,{mode='tube',count=5,tramLabels}={}){
 let ctx=canvas.getContext('2d'),board={mode,loading:true,rows:[]},offset=0,elapsed=0,paused=matchMedia('(prefers-reduced-motion: reduce)').matches,last=performance.now(),frame,lastPaint=0,stopped=false;
 function paint(){const h=dimensions[board.mode]||236;if(canvas.width!==W||canvas.height!==h){canvas.width=W;canvas.height=h;}if(board.mode==='tram')countdown(ctx,board,tramLabels);else if(board.mode==='tube')countdown(ctx,board);else if(board.mode==='platform')platform(ctx,board,offset);else if(board.mode==='concourse')concourse(ctx,board,count,elapsed);else network(ctx,board);}
 function step(now){if(stopped)return;const delta=Math.min(100,now-last);last=now;if(!paused){offset+=delta*.072;elapsed+=delta;}const interval=board.mode==='platform'&&!paused?42:500;if(now-lastPaint>=interval){paint();lastPaint=now;}frame=requestAnimationFrame(step);}
 function summary(){const label=[board.selection?.name,board.mode==='tram'&&board.scheduled?tramLabels?.scheduled:'',board.selection?.platform?`Platform ${board.selection.platform}`:'',...((board.rows??[]).map(r=>[r.scheduled,r.destination||r.line,board.mode==='tram'&&!r.scheduled?countdownValue(r,tramLabels):r.expected||r.status,...stationCalls(r)].filter(Boolean).join(' ')))].filter(Boolean).join('. ');canvas.setAttribute('aria-label',label||'Live transport display');}
 paint();frame=requestAnimationFrame(step);
 return{update(next){const old=board.rows?.[0]?.id;board=next;if(old!==next.rows?.[0]?.id){offset=0;elapsed=0;}summary();paint();},count(value){count=value;paint();},pause(value){paused=value;},isPaused(){return paused;},destroy(){stopped=true;cancelAnimationFrame(frame);}};
}
