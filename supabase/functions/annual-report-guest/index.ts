// Servidor privado: no publicar claves ni service_role en el navegador.
// Configuración del propietario: Authorization: Bearer <Supabase access_token>
// Invitados: contraseña -> token firmado (30 min) -> datos agregados del informe.
import { createClient } from "npm:@supabase/supabase-js@2";
const url = Deno.env.get("SUPABASE_URL")!;
const anon = Deno.env.get("SUPABASE_ANON_KEY")!;
const secret = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
const admin = createClient(url, secret, { auth: { persistSession: false } });
const encoder = new TextEncoder();
const cors = { "Access-Control-Allow-Origin": "*", "Access-Control-Allow-Headers": "authorization,apikey,content-type,x-client-info,x-supabase-api-version", "Access-Control-Allow-Methods": "POST,OPTIONS" };
const json = (value: unknown, status=200) => new Response(JSON.stringify(value), {status,headers:{...cors,"Content-Type":"application/json","Cache-Control":"no-store"}});
const b64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
const unb64 = (value: string) => Uint8Array.from(atob(value.replace(/-/g,"+").replace(/_/g,"/")), c=>c.charCodeAt(0));
const hex = (bytes: Uint8Array) => [...bytes].map(v=>v.toString(16).padStart(2,"0")).join("");
async function hashPassword(password:string,salt:string) {
  const key = await crypto.subtle.importKey("raw",encoder.encode(password),"PBKDF2",false,["deriveBits"]);
  return hex(new Uint8Array(await crypto.subtle.deriveBits({name:"PBKDF2",salt:unb64(salt),iterations:210000,hash:"SHA-256"},key,256)));
}
function safeEqual(a:string,b:string){let diff=a.length^b.length;for(let i=0;i<Math.max(a.length,b.length);i++) diff|=(a.charCodeAt(i)||0)^(b.charCodeAt(i)||0);return diff===0;}
async function sign(payload:string) {
 const key=await crypto.subtle.importKey("raw",encoder.encode(secret),{name:"HMAC",hash:"SHA-256"},false,["sign"]);
 return b64(new Uint8Array(await crypto.subtle.sign("HMAC",key,encoder.encode(payload))));
}
async function ownerFromAuth(req:Request) {
 const token=req.headers.get("authorization")?.replace(/^Bearer /i,"");
 if(!token) return null;
 const client=createClient(url,anon,{auth:{persistSession:false}});
 const {data,error}=await client.auth.getUser(token);
 return error?null:data.user?.id??null;
}
async function getAll(table:string,columns:string,owner:string,clubId:string) {
 const rows:Record<string,unknown>[]=[];
 for(let offset=0;offset<20000;offset+=1000){
  const {data,error}=await admin.from(table).select(columns).eq("owner_id",owner).eq("club_id",clubId).range(offset,offset+999);
  if(error) throw error;
  rows.push(...(data??[]));
  if(!data || data.length<1000) break;
 }
 return rows;
}
Deno.serve(async(req)=>{
 if(req.method==="OPTIONS") return new Response(null,{headers:cors});
 if(req.method!=="POST") return json({error:"Método no permitido"},405);
 let body:Record<string,unknown>;
 try {body=await req.json();} catch {return json({error:"Solicitud inválida"},400);}
 const action=String(body.action??"");
 const clubId=String(body.clubId??"san-lorenzo");
 if(!/^(san-lorenzo|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})$/.test(clubId)) return json({error:"Enlace inválido"},400);
 const owner=String(body.ownerId??"");
 if(!/^[0-9a-f]{8}-[0-9a-f-]{27,36}$/i.test(owner)) return json({error:"Enlace inválido"},400);
 const {data:allowed,error:accessError}=await admin.rpc("professional_allowed",{p_user:owner});
 if(accessError||!allowed) return json({error:"Acceso no habilitado"},403);
 const {data:club,error:clubError}=await admin.from("clubs").select("name,category").eq("owner_id",owner).eq("id",clubId).maybeSingle();
 if(clubError||!club) return json({error:"El informe compartido no está disponible"},403);
 if(action==="configure"){
  const userId=await ownerFromAuth(req);
  if(!userId || userId!==owner) return json({error:"No autorizado"},403);
  const password=String(body.password??"");
  if(password.length<12 || password.length>128) return json({error:"La clave debe tener entre 12 y 128 caracteres"},400);
  const salt=b64(crypto.getRandomValues(new Uint8Array(24)));
  const password_hash=await hashPassword(password,salt);
  const {error}=await admin.from("annual_report_guest_access").upsert({owner_id:owner,club_id:clubId,password_salt:salt,password_hash,enabled:true,failed_attempts:0,locked_until:null,updated_at:new Date().toISOString()},{onConflict:"owner_id,club_id"});
  return error?json({error:"No se pudo configurar"},500):json({ok:true});
 }
 if(action==="disable"){
  const userId=await ownerFromAuth(req);
  if(!userId || userId!==owner) return json({error:"No autorizado"},403);
  const {error}=await admin.from("annual_report_guest_access").update({enabled:false,updated_at:new Date().toISOString()}).eq("owner_id",owner).eq("club_id",clubId);
  return error?json({error:"No se pudo desactivar"},500):json({ok:true});
 }
 const {data:config,error:configError}=await admin.from("annual_report_guest_access").select("*").eq("owner_id",owner).eq("club_id",clubId).maybeSingle();
 if(configError || !config?.enabled) return json({error:"El informe compartido no está disponible"},403);
 if(action==="login"){
  if(config.locked_until && Date.parse(config.locked_until)>Date.now()) return json({error:"Demasiados intentos. Probá más tarde."},429);
  const password=String(body.password??"");
  if(password.length>128) return json({error:"Clave incorrecta"},403);
  const candidate=await hashPassword(password,config.password_salt);
  if(!safeEqual(candidate,config.password_hash)){
   const attempts=Number(config.failed_attempts??0)+1;
   await admin.from("annual_report_guest_access").update({failed_attempts:attempts>=5?0:attempts,locked_until:attempts>=5?new Date(Date.now()+15*60*1000).toISOString():null}).eq("owner_id",owner).eq("club_id",clubId);
   return json({error:"Clave incorrecta"},403);
  }
  await admin.from("annual_report_guest_access").update({failed_attempts:0,locked_until:null}).eq("owner_id",owner).eq("club_id",clubId);
  const payload=b64(encoder.encode(JSON.stringify({owner,clubId,exp:Date.now()+30*60*1000,version:config.updated_at})));
  return json({token:payload+"."+await sign(payload),expiresIn:1800});
 }
 if(action==="report"||action==="individual"){
  const token=String(body.token??"");
  const [payload,signature,extra]=token.split(".");
  if(!payload||!signature||extra||!safeEqual(await sign(payload),signature)) return json({error:"Sesión inválida"},403);
  let claims:{owner:string;clubId?:string;exp:number;version:string};
  try{claims=JSON.parse(new TextDecoder().decode(unb64(payload)));}catch{return json({error:"Sesión inválida"},403);}
  if(claims.owner!==owner || (claims.clubId??"san-lorenzo")!==clubId || claims.exp<Date.now() || claims.version!==config.updated_at) return json({error:"Sesión vencida"},403);
 }
 if(action==="individual"){
  // Informe individual compartido: solo lectura, columnas mínimas.
  // Nunca se envían DNI, teléfono, email, notas generales ni datos de otras secciones.
  try {
   const [players,controls,weights,full,hydration,notes,history]=await Promise.all([
    getAll("players","id,name,position",owner,clubId),
    getAll("controls","id,player_id,date,triceps,subscapular,supraespinal,abdominal,thigh_skinfold,calf_skinfold",owner,clubId),
    getAll("weight_records","id,player_id,date,weight",owner,clubId),
    getAll("full_anthropometries","id,player_id,date,measures,results",owner,clubId),
    getAll("hydration_tests","id,date,entries",owner,clubId),
    getAll("player_nutrition_notes","id,player_id,category,note_date,content,season",owner,clubId),
    getAll("player_sum6_history","player_id,season,initial_sum6,final_sum6",owner,clubId),
   ]);
   const in2026=(row:Record<string,unknown>)=>String(row.date??"").startsWith("2026");
   return json({
    clubName:club.name,clubCategory:club.category,
    players:players.map(p=>({id:Number(p.id),name:String(p.name??""),position:p.position??null})),
    controls:controls.filter(in2026),
    weights:weights.filter(in2026),
    full:full.filter(in2026),
    hydration:hydration.filter(in2026).map(t=>({id:Number(t.id),date:t.date,entries:(Array.isArray(t.entries)?t.entries:[]).map((e:Record<string,unknown>)=>({playerId:Number(e?.playerId),value:typeof e?.value==="number"?e.value:null}))})),
    notes:notes.filter(n=>Number(n.season)===2026),
    targets:[],
    history:history.filter(h=>Number(h.season)===2025),
   });
  }catch{return json({error:"No se pudo consultar el informe"},500);}
 }
 if(action==="report"){
  try {
   const [controls,hydration,weights,notes]=await Promise.all([
    getAll("controls","id,player_id,date,triceps,subscapular,supraespinal,abdominal,thigh_skinfold,calf_skinfold",owner,clubId),
    getAll("hydration_tests","date,entries",owner,clubId),
    getAll("weight_records","date,player_id,weight",owner,clubId),
    admin.from("annual_report_notes").select("interventions,conclusions").eq("owner_id",owner).eq("club_id",clubId).eq("report_year",2026).maybeSingle()
   ]);
   // Solo métricas agregadas: no nombres, DNI, teléfonos, emails ni fichas individuales.
   const monthly=Array.from({length:12},(_,month)=>{
    const prefix="2026-"+String(month+1).padStart(2,"0");
    const latest=new Map<number, {date:string;id:number;sum6:number}>();
    for(const row of controls){
     if(!String(row.date).startsWith(prefix)) continue;
     const raw=["triceps","subscapular","supraespinal","abdominal","thigh_skinfold","calf_skinfold"].map(k=>row[k]);
     if(raw.some(v=>v===null||v===undefined||!Number.isFinite(Number(v)))) continue;
     const values=raw.map(v=>Number(v));
     const playerId=Number(row.player_id), id=Number(row.id), date=String(row.date), sum6=Math.round(values.reduce((a,b)=>a+b,0)*100)/100;
     const previous=latest.get(playerId);
     if(!previous||date>previous.date||(date===previous.date&&id>previous.id)) latest.set(playerId,{date,id,sum6});
    }
    const values=[...latest.values()].map(v=>v.sum6).sort((a,b)=>a-b);
    const n=values.length;
    return {month:month+1,count:n,mean:n?values.reduce((a,b)=>a+b,0)/n:null,median:n?(n%2?values[(n-1)/2]:(values[n/2-1]+values[n/2])/2):null,groups:[values.filter(v=>v<70).length,values.filter(v=>v>=70&&v<=90).length,values.filter(v=>v>90).length]};
   });
   const hydrationDays=hydration.filter(row=>String(row.date).startsWith("2026")).map(row=>{
    const entries=Array.isArray(row.entries)?row.entries:[];
    const values=entries.map((entry:Record<string,unknown>)=>entry?.value).filter((v:unknown)=>typeof v==="number"&&Number.isFinite(v)) as number[];
    return {date:row.date,count:values.length,inTarget:values.filter((v:number)=>v<1020).length};
   }).sort((a,b)=>String(a.date).localeCompare(String(b.date)));
   const weightDays=[...new Set(weights.filter(row=>String(row.date).startsWith("2026")).map(row=>String(row.date)))];
   // Archivos limitados a las carpetas documentales del propietario.
   // URLs firmadas por 15 minutos; nunca se expone la clave del servidor.
   const materials: {kind:string;name:string;url:string}[]=[];
   for(const [bucket,folder,kind,pattern] of [
     ["sl-educational-pdfs","charlas","charlas",/\.pdf$/i],
     ["sl-educational-pdfs","talleres","talleres",/\.pdf$/i],
     ["sl-workshop-photos","talleres","fotos",/\.(jpe?g|png|webp)$/i],
   ] as const){
     const pathPrefix=clubId==="san-lorenzo"?`${owner}/${folder}`:`${owner}/${clubId}/${folder}`;
     const {data:files,error:listError}=await admin.storage.from(bucket).list(pathPrefix,{limit:200});
     if(listError) throw listError;
     const allowed=(files??[]).filter(file=>pattern.test(file.name)).slice(0,100);
     const paths=allowed.map(file=>`${pathPrefix}/${file.name}`);
     if(paths.length){
       const {data:signed,error:signError}=await admin.storage.from(bucket).createSignedUrls(paths,900);
       if(signError) throw signError;
       for(let i=0;i<paths.length;i++){
         const signedUrl=signed?.[i]?.signedUrl;
         if(signedUrl) materials.push({kind,name:allowed[i].name,url:signedUrl});
       }
     }
   }
   return json({clubName:club.name,clubCategory:club.category,year:2026,monthly,hydrationDays,weightDays:weightDays.length,notes:notes.data??{interventions:"",conclusions:""},materials});
  }catch{return json({error:"No se pudo consultar el informe"},500);}
 }
 return json({error:"Acción desconocida"},400);
});
