import {readFileSync} from 'node:fs'
const origin='https://sidequest-csci187-rc121-staging.onrender.com'
for(const path of ['/api/version','/api/catalog','/api/events']){
 try{
  const r=await fetch(origin+path,{signal:AbortSignal.timeout(60000),redirect:'error',headers:{Accept:'application/json','Cache-Control':'no-cache'}})
  if(!r.ok||!(r.headers.get('content-type')??'').includes('json')){console.log(JSON.stringify({path,status:r.status,type:r.headers.get('content-type')}));await r.body?.cancel();continue}
  const data=await r.json()
  if(path==='/api/version')console.log(JSON.stringify({path,status:r.status,commit:data.commit,expectedRelease:'ec14751bed9409ca0ebc65af8d7a37373b67ca35',exactRelease:data.commit==='ec14751bed9409ca0ebc65af8d7a37373b67ca35'}))
  else if(path==='/api/catalog')console.log(JSON.stringify({path,status:r.status,shared:data.shared,unavailableSources:data.unavailableSources??data.unavailable??null,keys:Object.keys(data)}))
  else if(Array.isArray(data)){
   const counts={}
   for(const e of data){
    const key=String(e.id??'').startsWith('da2f880c-2a83-8d1a-8c04-')?'official':String(e.description??'').includes('\nCalendar: ')?'independent':'other'
    counts[key]=(counts[key]??0)+1
   }
   const additions=data.filter(e=>/AI Kitchen|Finals Week Recharge|Winter Internships Fair|Winter Accounting Career Fair|WAVE Workshop/i.test(String(e.title??'')+' '+String(e.hostName??''))).map(e=>({title:e.title,date:e.date,start:e.start,end:e.end,host:e.hostName}))
   console.log(JSON.stringify({path,status:r.status,count:data.length,counts,additions}))
  }else console.log(JSON.stringify({path,status:r.status,shape:typeof data}))
 }catch(e){console.log(JSON.stringify({path,error:e.message}))}
}