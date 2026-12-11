import { useState } from 'react';
import { owned,write } from '../../src/backend';
import { guidance } from '../../../../app/core/model.mjs';
import { useSession } from '../../src/session';
import { Button,Card,Choices,Copy,DataState,Field,Notice,Screen,useAction,useData } from '../../src/ui';

export default function Messages() {
  const id=useSession().user?.id??'';
  const [index,setIndex]=useState(0);
  const [message,setMessage]=useState('');
  const task=useAction();
  const available=useData(async()=>{
    const [assignments,history,prior,scope,education,summaries]=await Promise.all([
      owned('client_assignments',id,'consultant_id',q=>q.eq('active',true).order('consultant_id')),
      owned('client_messages',id,'consultant_id',q=>q.order('sent_at',{ascending:false}).limit(60)),
      owned('sharing_consents',id,'granted',q=>q.limit(1)),owned('client_intelligence_consents',id,'granted',q=>q.limit(1)),
      owned('core_client_guidance',id,'id,topic,created_at',q=>q.order('created_at',{ascending:false}).limit(10)),
      owned('guide_shared_summaries',id,'id,summary,shared',q=>q.eq('shared',true).order('created_at',{ascending:false}).limit(10)),
    ]);
    const active=assignments.map(row=>String(row.consultant_id));
    return {active,peers:[...new Set([...active,...history.map(row=>String(row.consultant_id))])],
      canShare:prior[0]?.granted===true&&scope[0]?.granted===true,education,summaries};
  },`messages:${id}`);
  const peer=available.data?.peers[index]??available.data?.peers[0];
  const thread=useData(()=>peer?owned('client_messages',id,'id,body,sender_id,sent_at',
    q=>q.eq('consultant_id',peer).order('sent_at',{ascending:false}).limit(40)):Promise.resolve([]),`thread:${id}:${peer}`);
  const canSend=peer&&available.data?.canShare&&available.data.active.includes(peer);
  return <Screen title="Consultant messages" subtitle="Private communication for routine follow-up.">
    <DataState {...available}/>
    {!!available.data?.peers.length&&<Choices items={available.data.peers.map((_,i)=>`Consultant ${i+1}`)}
      value={`Consultant ${index+1}`} onChange={value=>setIndex(Number(value.split(' ').at(-1))-1)}/>}
    <Card title="Conversation">
      <Button label="Refresh messages" secondary action={()=>{void thread.refresh();void available.refresh();}}/>
      <DataState {...thread} empty={thread.data&&!thread.data.length?'No messages in this conversation.':undefined}/>
      {thread.data?.slice().reverse().map(item=><Copy key={item.id}>
        {item.sender_id===id?'You':'Consultant'} · {new Date(item.sent_at).toLocaleString()}{'\n'}{item.body}
      </Copy>)}
      {canSend?<>
        <Field label="Private message" multiline value={message} onChangeText={setMessage} maxLength={2000}/>
        <Button label="Send message" disabled={task.busy} action={()=>void task.run(async()=>{
          if(!message.trim())throw new Error('Enter a message.');
          await write('client_messages',{client_id:id,consultant_id:peer,body:message.trim()});
          setMessage('');await thread.refresh();
        },'Message sent.')}/>
      </>:<Copy muted>Sending requires active assignment and both messaging consent scopes.</Copy>}
      {task.note&&<Notice {...task.note}/>}
    </Card>
    <Card title="Consultant-approved guidance">
      {available.data?.education.map(item=><Copy key={item.id}>{guidance[item.topic as keyof typeof guidance]}</Copy>)}
      {available.data&&!available.data.education.length&&<Copy muted>No guidance shared yet.</Copy>}
    </Card>
    <Card title="My shared progress summaries">
      {available.data?.summaries.map(item=><Copy key={item.id}>{item.summary}</Copy>)}
      <Copy muted>Share or revoke individual summaries in GUIDE.</Copy>
    </Card>
  </Screen>;
}
