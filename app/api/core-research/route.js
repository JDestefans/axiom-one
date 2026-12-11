import {createClient} from '@supabase/supabase-js';
import {NextResponse} from 'next/server';
import {catalogs,searchEvidence,topics} from '../../core/research.mjs';

export const runtime='nodejs';
const reply=(data,status=200)=>NextResponse.json(data,{status,headers:{'Cache-Control':'private, no-store'}});
export async function GET(request) {
  const token=request.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9._-]{1,8192})$/i)?.[1];
  if (!token) return reply({error:'Sign in to research evidence.'},401);
  const params=new URL(request.url).searchParams;
  const topic=params.get('topic'),catalog=params.get('catalog');
  if (!Object.hasOwn(topics,topic)||!Object.hasOwn(catalogs,catalog)) return reply({error:'Choose a supported topic and source.'},400);
  const db=createClient(process.env.AXIOM_AI_SUPABASE_URL||process.env.NEXT_PUBLIC_SUPABASE_URL||'https://bwkutvqrkyfbwjbycmcg.supabase.co',
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY||'sb_publishable_FqI1GWyLfeFi6Yk0_PTbeA_hBS3vynN',{
      global:{headers:{Authorization:`Bearer ${token}`}},auth:{persistSession:false,autoRefreshToken:false},
    });
  try {
    const auth=await db.auth.getUser(token);
    if(auth.error||!auth.data?.user?.email_confirmed_at) return reply({error:'Sign in again.'},401);
    const portfolio=await db.rpc('core_portfolio').limit(1);
    if(portfolio.error||!portfolio.data?.length) return reply({error:'CORE research requires an authorized consultant workspace.'},403);
    const reservation=await db.rpc('guide_reserve',{target:portfolio.data[0].client_id,service_name:'core',provider_name:'synthetic'});
    if(reservation.error?.code==='P0003') return reply({error:'Research request limit reached. Try again later.'},429);
    if(reservation.error) return reply({error:'CORE research access unavailable.'},403);
    const items=await searchEvidence(catalog,topic);
    return reply({source:catalogs[catalog],retrievedAt:new Date().toISOString(),items});
  } catch { return reply({error:'The selected source did not return usable results. No citations were generated.'},503); }
}
