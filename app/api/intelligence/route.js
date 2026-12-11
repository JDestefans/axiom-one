import { createClient } from '@supabase/supabase-js';
import { NextResponse } from 'next/server';
import { boundedRequest, composeResponse, requestTopic } from '../../guide/model.mjs';
import { guideAuthorization, loadGuideContext } from '../../guide/context.mjs';
import { chooseTemplate, providerConfig } from '../../guide/provider.mjs';
import { PROMPT_VERSION } from '../../guide/prompts.mjs';

export const runtime = 'nodejs';
const reply = (body,status=200) => NextResponse.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
const url=process.env.AXIOM_AI_SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://bwkutvqrkyfbwjbycmcg.supabase.co';
const key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_FqI1GWyLfeFi6Yk0_PTbeA_hBS3vynN';

async function boundedJSON(request) {
  const reader=request.body?.getReader();
  if (!reader) throw new Error('Missing request.');
  const decoder=new TextDecoder();
  let length=0, text='';
  try {
    while (true) {
      const {done,value}=await reader.read();
      if (done) break;
      length+=value.length;
      if (length>10000) throw new Error('Request too large.');
      text+=decoder.decode(value,{stream:true});
    }
    return JSON.parse(text+decoder.decode());
  } finally {
    await reader.cancel().catch(()=>{});
  }
}

export function GET() {
  return reply({available:true,provider:providerConfig(process.env).kind});
}

export async function POST(request) {
  const token=request.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9._-]{1,8192})$/i)?.[1];
  if (!token) return reply({error:'Sign in to use the assistant.'},401);
  let input;
  try { input=boundedRequest(await boundedJSON(request)); }
  catch { return reply({error:'Check the message, conversation and requested capability.'},400); }
  const db=createClient(url,key,{
    global:{headers:{Authorization:`Bearer ${token}`}},
    auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},
  });
  try {
    const verified=await db.auth.getUser(token);
    if (verified.error || !verified.data?.user?.email_confirmed_at) return reply({error:'Sign in again to use the assistant.'},401);
    const {clientId,service,conversationId,message}=input;
    if (service==='guide' && verified.data.user.id!==clientId) return reply({error:'Assistant access unavailable.'},403);
    if (!await guideAuthorization(db,clientId,service)) return reply({error:'Assistant access unavailable.'},403);
    let mode;
    if (service==='guide') {
      const conversation=await db.from('guide_conversations').select('mode').eq('id',conversationId).eq('client_id',clientId).maybeSingle();
      if (conversation.error || !conversation.data) return reply({error:'Conversation unavailable.'},404);
      mode=conversation.data.mode;
    }
    const topic=requestTopic(input,mode);
    let provider=topic==='boundary' ? {kind:'synthetic',model:'rules-v1'} : providerConfig(process.env);
    let reservation=await db.rpc('guide_reserve',{target:clientId,service_name:service,provider_name:provider.kind});
    if (reservation.error?.code==='P0003' && provider.kind!=='synthetic') {
      provider={kind:'synthetic',model:'rules-v1'};
      reservation=await db.rpc('guide_reserve',{target:clientId,service_name:service,provider_name:'synthetic'});
    }
    if (reservation.error?.code==='P0003') return reply({error:'Assistant usage limit reached. Try again later.'},429);
    if (reservation.error || !reservation.data) return reply({error:'Assistant access unavailable.'},403);
    const chosen=await chooseTemplate(provider,service,topic);
    const context=await loadGuideContext(db,clientId,service,topic);
    let intakeStep=0;
    if (topic==='intake') {
      const previous=await db.from('guide_turns').select('id',{head:true,count:'exact'})
        .eq('client_id',clientId).eq('conversation_id',conversationId).eq('response->>topic','intake');
      if (previous.error) throw new Error('Intake history unavailable.');
      intakeStep=previous.count ?? 0;
    }
    const response=composeResponse(chosen.selection.topic,context,{intakeStep,intakePrioritiesAnswered:Boolean(context.intake?.length)});
    if (service==='guide') {
      const saved=await db.from('guide_turns').insert({client_id:clientId,conversation_id:conversationId,message,response,
        provider:chosen.provider,model:chosen.model,prompt_version:PROMPT_VERSION,usage_id:reservation.data});
      if (saved.error) throw new Error('Conversation save unavailable.');
    }
    return reply({response,provenance:{version:PROMPT_VERSION,provider:chosen.provider,model:chosen.model,requestId:reservation.data}});
  } catch {
    return reply({error:'The assistant is temporarily unavailable. Your wellness tools remain available.'},503);
  }
}
