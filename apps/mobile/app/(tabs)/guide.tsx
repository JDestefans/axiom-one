import { useState } from 'react';
import { change,db,owned,portal,unwrap,write } from '../../src/backend';
import { Consent } from '../../src/consent';
import { confirm } from '../../src/confirm';
import { useSession } from '../../src/session';
import { Button,Card,Copy,DataState,Field,Notice,Screen,useAction,useData } from '../../src/ui';

export default function Guide() {
  const id=useSession().user?.id??'';
  const task=useAction();
  const [selected,select]=useState('');
  const [message,setMessage]=useState('');
  const [summary,setSummary]=useState('');
  const state=useData(async()=>({
    threads:await owned('guide_conversations',id,'id,title,mode,created_at',q=>q.order('created_at',{ascending:false}).limit(30)),
    consents:await owned('guide_consents',id,'guide_enabled'),
  }),`guide:${id}`);
  const active=state.data?.threads.find(row=>row.id===selected)??state.data?.threads[0];
  const enabled=state.data?.consents[0]?.guide_enabled===true;
  const thread=useData(async()=>active?{
    turns:await owned('guide_turns',id,'id,message,response',q=>q.eq('conversation_id',active.id).order('created_at',{ascending:false}).limit(30)),
    summaries:await owned('guide_shared_summaries',id,'id,summary,shared',q=>q.eq('conversation_id',active.id)),
    proposals:await owned('guide_proposals',id,'id,kind,habit,approved_at',q=>q.eq('conversation_id',active.id)),
  }:null,`thread:${id}:${active?.id??''}`);
  function create(mode:string) {
    void task.run(async()=>{
      const row=unwrap(await db.from('guide_conversations').insert({
        client_id:id,title:mode==='intake'?'Guided intake':'Wellness conversation',mode,
      }).select('id').single());
      if(!row)throw new Error('Conversation was unavailable.');
      select(row.id);
      await state.refresh();
    },'Private conversation created.');
  }
  function send(topic=undefined as string | undefined,text=message) {
    void task.run(async()=>{
      if(!active||!text.trim())throw new Error('Enter a question first.');
      const session=unwrap(await db.auth.getSession()).session;
      if(!session)throw new Error('Sign in to continue.');
      const response=await fetch(new URL('/api/intelligence',portal),{
        method:'POST',
        headers:{Authorization:`Bearer ${session.access_token}`,'Content-Type':'application/json'},
        body:JSON.stringify({service:'guide',clientId:id,conversationId:active.id,message:text.trim(),topic}),
      });
      if(!response.ok)throw new Error(response.status===429?'GUIDE request limit reached. Try again later.':'GUIDE is unavailable. Check your consent or try again.');
      setMessage('');
      await thread.refresh();
    },'GUIDE responded.');
  }
  return <Screen title="AXIOM//GUIDE" subtitle="Private wellness education and accountability.">
    <Card title="Privacy">
      <Consent table="guide_consents" column="guide_enabled" id={id}/>
      <Button label="Refresh GUIDE access" secondary action={()=>void state.refresh()}/>
      <Copy muted>Shared summaries are separate from your conversation. Revocation blocks future reads. Previously viewed copies and backups may remain.</Copy>
    </Card>
    <DataState {...state}/>
    <Button label="New conversation" disabled={!enabled||task.busy} action={()=>create('chat')}/>
    <Button label="Start guided intake" disabled={!enabled||task.busy} action={()=>create('intake')}/>
    {state.data?.threads.map(row=><Button key={row.id} label={`${row.title} · ${new Date(row.created_at).toLocaleString()}`} secondary={active?.id!==row.id}
      action={()=>{select(row.id);setMessage('');setSummary('');}}/>)}
    {active&&<Card title={active.title}>
      <DataState {...thread} empty={!thread.data?.turns.length?'No messages yet.':undefined}/>
      {thread.data?.turns.slice().reverse().map(turn=><Card key={turn.id}>
        <Copy>You · {turn.message}</Copy>
        <Copy>GUIDE interpretation · {turn.response?.interpretation??'Response unavailable.'}</Copy>
        {(turn.response?.facts??[]).map((fact:any,index:number)=><Copy muted key={index}>{fact.display} · Source: {fact.source}</Copy>)}
      </Card>)}
      <Field label="Ask GUIDE" multiline maxLength={1200} value={message} onChangeText={setMessage}/>
      <Button label="Send to GUIDE" disabled={!enabled||task.busy} action={()=>send(active.mode==='intake'?'intake' :undefined)}/>
      <Button label="Daily check-in" secondary disabled={!enabled||task.busy} action={()=>send('daily','Help me reflect on my daily wellness.')}/>
      <Button label="Weekly progress" secondary disabled={!enabled||task.busy} action={()=>send('weekly','Summarize my recorded progress this week.')}/>
      <Button label="Goal progress" secondary disabled={!enabled||task.busy} action={()=>send('goals','Summarize my goal progress.')}/>
      <Field label="Summary for my consultant" multiline maxLength={1000} value={summary} onChangeText={setSummary}/>
      <Button label="Share this summary" disabled={task.busy||!summary.trim()} action={()=>confirm('Share summary?','Your assigned consultant may read this summary while sharing remains authorized.',()=>void task.run(async()=>{
        await write('guide_shared_summaries',{client_id:id,conversation_id:active.id,summary:summary.trim()});
        setSummary('');await thread.refresh();
      }))}/>
      {thread.data?.summaries.map(row=><Card key={row.id}><Copy>{row.summary}</Copy>{row.shared
        ?<Button label="Revoke summary access" secondary disabled={task.busy} action={()=>void task.run(async()=>{
          await change('guide_shared_summaries',{shared:false},{id:row.id,client_id:id});await thread.refresh();
        })}/>:<Copy muted>Access revoked</Copy>}</Card>)}
      {thread.data?.proposals.map(row=><Card key={row.id}>
        <Copy>{row.kind} · {row.habit??''} · {row.approved_at?'approved':'pending'}</Copy>
        {!row.approved_at&&row.kind==='habit'&&<Button label="Approve this habit" disabled={task.busy} action={()=>confirm('Approve habit?',String(row.habit),()=>void task.run(async()=>{
          unwrap(await db.rpc('guide_approve',{proposal:row.id}));await thread.refresh();
        }))}/>}
        {!row.approved_at&&row.kind!=='habit'&&<Copy muted>Review the full proposed changes in the web portal.</Copy>}
      </Card>)}
      <Button label="Delete this conversation" secondary disabled={task.busy} action={()=>confirm('Delete conversation?', 'The conversation, its proposals and summaries will be removed from the active app.',()=>void task.run(async()=>{
        unwrap(await db.from('guide_conversations').delete().eq('id',active.id).eq('client_id',id));
        select('');setMessage('');setSummary('');await state.refresh();
      }))}/>
    </Card>}
    {task.note&&<Notice {...task.note}/>}
  </Screen>;
}
