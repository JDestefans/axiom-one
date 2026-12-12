import {createClient} from 'npm:@supabase/supabase-js@2.89.0';
import {portalOrigin} from '../_shared/portal-origin.ts';
const headers={'Content-Type':'application/json','Access-Control-Allow-Origin':portalOrigin,'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS','Cache-Control':'no-store'};
const reply=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers});
Deno.serve(async req=>{if(req.method==='OPTIONS')return new Response(null,{headers});if(req.method!=='POST')return reply(405,{error:'Method not allowed'});try{
const token=req.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];if(!token)return reply(401,{error:'Authentication required'});
const url=Deno.env.get('SUPABASE_URL')!,key=Deno.env.get('SUPABASE_ANON_KEY')!,secret=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
const db=createClient(url,key,{global:{headers:{Authorization:'Bearer '+token}},auth:{persistSession:false,autoRefreshToken:false}});
const {data:{user},error}=await db.auth.getUser(token);if(error||!user||!user.email_confirmed_at)return reply(401,{error:'Verified account required'});
const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
const body=await req.json();
if(body.action==='create'){
if(typeof body.id!=='string'||!/^[0-9a-f-]{36}$/i.test(body.id))return reply(400,{error:'Invalid request'});
const {data:email,error:claim}=await db.rpc('claim_test_request',{target:body.id});if(claim||!email)return reply(403,{error:'Administrator MFA and eligible pending request required'});
const bytes=crypto.getRandomValues(new Uint8Array(24));const password='Ax!9'+Array.from(bytes,b=>b.toString(16).padStart(2,'0')).join('');
const {data:created,error:ce}=await admin.auth.admin.createUser({email,password,email_confirm:true,app_metadata:{axiom_temporary_password:true}});
if(ce||!created.user){await admin.from('enrollment_requests').update({status:'delivery_review'}).eq('id',body.id).eq('status','sending');return reply(409,{error:'Account creation requires review'});}
const {data:saved,error:se}=await admin.from('enrollment_requests').update({status:'sent',invited_user_id:created.user.id,sent_at:new Date().toISOString()}).eq('id',body.id).eq('status','sending').select('id').single();
if(se||!saved)return reply(500,{error:'Account created but linking requires review'});
return reply(200,{email,temporaryPassword:password});
}
if(body.action==='change'){
if(user.app_metadata?.axiom_temporary_password!==true)return reply(403,{error:'Temporary account required'});
const {data:r,error:re}=await admin.from('enrollment_requests').select('id').eq('invited_user_id',user.id).eq('manual_test',true).eq('status','sent').maybeSingle();if(re||!r)return reply(403,{error:'Active test enrollment required'});
if(typeof body.password!=='string'||body.password.length<12||body.password.length>72)return reply(400,{error:'Use 12–72 characters'});
const {error:pe}=await admin.auth.admin.updateUserById(user.id,{password:body.password,app_metadata:{axiom_temporary_password:false}});if(pe)return reply(400,{error:'Password change rejected'});
return reply(200,{status:'changed'});
}
return reply(400,{error:'Unsupported action'});
}catch{return reply(500,{error:'Request failed'});}});
