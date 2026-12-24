import { createClient } from 'npm:@supabase/supabase-js@2.89.0';

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const allowedOrigins = (Deno.env.get('AXIOM_PHOTO_PORTAL_ORIGINS') ?? 'https://axiom-one-claude-pilot.vercel.app').split(',').map(origin=>origin.trim()).filter(Boolean);
const noSession = { persistSession:false, autoRefreshToken:false };

Deno.serve(async request=>{
  const origin=request.headers.get('Origin');
  const headers = new Headers({
    'Cache-Control':'private, no-store',
    'Vary':'Origin, Authorization',
    'X-Content-Type-Options':'nosniff',
  });
  const reply=(status:number,error:string)=>Response.json({error},{status,headers});
  if(!origin || !allowedOrigins.includes(origin)) return reply(403,'Photo viewing is unavailable from this site.');
  headers.set('Access-Control-Allow-Origin',origin);
  headers.set('Access-Control-Allow-Headers','authorization, apikey, content-type, x-client-info');
  headers.set('Access-Control-Allow-Methods','POST, OPTIONS');
  if(request.method==='OPTIONS') return new Response(null,{status:204,headers});
  if(request.method!=='POST') return reply(405,'Method not allowed.');

  try {
    const token=request.headers.get('Authorization')?.match(/^Bearer ([A-Za-z0-9._-]{1,8192})$/i)?.[1];
    if(!token) return reply(401,'Sign in to view this photo.');
    const url=Deno.env.get('SUPABASE_URL');
    const publicKey=Deno.env.get('SUPABASE_ANON_KEY');
    const serviceKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
    if(!url || !publicKey || !serviceKey) return reply(503,'Photo viewing is unavailable.');
    const client=createClient(url,publicKey,{auth:noSession,global:{headers:{Authorization:`Bearer ${token}`}}});
    const {data:{user},error:authError}=await client.auth.getUser(token);
    if(authError || !user?.email_confirmed_at || user.app_metadata?.axiom_temporary_password===true) return reply(401,'Sign in to view this photo.');

    const body=await request.text();
    if(body.length>512) return reply(400,'Invalid photo request.');
    let objectId;
    try { objectId=JSON.parse(body)?.objectId; } catch { return reply(400,'Invalid photo request.'); }
    if(typeof objectId!=='string' || !uuid.test(objectId)) return reply(400,'Invalid photo request.');
    const getGrant=()=>client.from('progress_photo_shares').select('object_name,client_id')
      .eq('object_id',objectId).eq('consultant_id',user.id).maybeSingle();
    const {data:grant,error:grantError}=await getGrant();
    if(grantError || !grant) return reply(404,'Shared photo is unavailable.');
    const [owner,filename,...rest]=grant.object_name.split('/');
    if(owner!==grant.client_id || !filename || rest.length) return reply(404,'Shared photo is unavailable.');

    const admin=createClient(url,serviceKey,{auth:noSession});
    const {data:image,error:downloadError}=await admin.storage.from('client-progress-private').download(grant.object_name);
    const {data:current,error:recheckError}=await getGrant();
    if(downloadError || !image || recheckError || current?.object_name!==grant.object_name || current?.client_id!==grant.client_id) {
      return reply(404,'Shared photo is unavailable.');
    }
    headers.set('Content-Type','application/octet-stream');
    return new Response(image,{headers});
  } catch {
    return reply(503,'Photo viewing is temporarily unavailable.');
  }
});
