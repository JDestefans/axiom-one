import {createClient} from 'npm:@supabase/supabase-js@2.89.0';
import {portalOrigin} from '../_shared/portal-origin.ts';
const headers={'Content-Type':'application/json','Access-Control-Allow-Origin':portalOrigin,'Access-Control-Allow-Headers':'authorization, apikey, content-type, x-client-info','Access-Control-Allow-Methods':'POST, OPTIONS'};
const reply=(status:number,data:unknown)=>new Response(JSON.stringify(data),{status,headers});
Deno.serve(async req=>{
 if(req.method==='OPTIONS')return new Response(null,{headers});
 if(req.method!=='POST')return reply(405,{error:'Method not allowed'});
 try{
 const token=req.headers.get('Authorization')?.match(/^Bearer (.+)$/i)?.[1];if(!token)return reply(401,{error:'Authentication required'});
 const url=Deno.env.get('SUPABASE_URL')!, key=Deno.env.get('SUPABASE_ANON_KEY')!, secret=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;
 const userDb=createClient(url,key,{global:{headers:{Authorization:'Bearer '+token}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error}=await userDb.auth.getUser(token);if(error||!user||!user.email_confirmed_at)return reply(401,{error:'Verified account required'});
 const body=await req.json();if(body.action!=='send')return reply(400,{error:'Unsupported action'});
 if(typeof body.id!=='string'||!/^[0-9a-f-]{36}$/i.test(body.id))return reply(400,{error:'Invalid request'});
 const {data:r,error:readError}=await userDb.from('enrollment_requests').select('id,email,consultant_id,status').eq('id',body.id).eq('consultant_id',user.id).eq('status','pending').maybeSingle();
 if(readError||!r)return reply(403,{error:'MFA-authorized pending request required'});
 const admin=createClient(url,secret,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:claimed,error:claimError}=await admin.from('enrollment_requests').update({status:'sending',delivery_started_at:new Date().toISOString()}).eq('id',r.id).eq('consultant_id',user.id).eq('status','pending').select('id').maybeSingle();
 if(claimError||!claimed)return reply(409,{error:'Request unavailable or duplicate delivery'});
 const {data:inv,error:inviteError}=await admin.auth.admin.inviteUserByEmail(r.email,{redirectTo:portalOrigin});
 if(inviteError||!inv.user){await admin.from('enrollment_requests').update({status:'delivery_review'}).eq('id',r.id).eq('status','sending');return reply(502,{error:'Delivery requires administrative review'});}
 const {error:saveError}=await admin.from('enrollment_requests').update({status:'sent',invited_user_id:inv.user.id,sent_at:new Date().toISOString()}).eq('id',r.id).eq('status','sending');
 if(saveError)return reply(502,{error:'Invitation issued; recording requires review'});
 return reply(200,{status:'sent'});
 }catch{return reply(500,{error:'Request failed'});}
});
