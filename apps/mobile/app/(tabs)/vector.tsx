import { useState } from 'react';
import { change,owned,write } from '../../src/backend';
import { useSession } from '../../src/session';
import { Button,Card,Choices,Copy,DataState,Field,Notice,Screen,useAction,useData } from '../../src/ui';

const statuses=['proposed','active','paused','completed'] as const;
export default function Vector() {
  const id=useSession().user?.id??'';
  const [title,setTitle]=useState('');
  const [measure,setMeasure]=useState('');
  const [target,setTarget]=useState('');
  const [view,setView]=useState('Active');
  const state=useData(()=>owned('vector_goals',id,'id,title,status,success_measure,target_date,created_at',
    q=>q.order('created_at',{ascending:false}).limit(60)),`vector:${id}`);
  const task=useAction();
  const goals=state.data?.filter(item=>view==='History'||item.status!=='completed')??[];
  return <Screen title="AXIOM//VECTOR" subtitle="Set milestones and review progress on your goals.">
    <Choices items={['Active','History']} value={view} onChange={setView}/>
    <DataState {...state} empty={state.data&&!goals.length?'No goals in this view.':undefined}/>
    {goals.map(item=><Card key={item.id} title={item.title}>
      <Copy>{item.status} {item.target_date?'· milestone '+item.target_date:''}</Copy>
      <Copy muted>{item.success_measure}</Copy>
      <Choices items={statuses} value={item.status} onChange={status=>void task.run(async()=>{
        await change('vector_goals',{status},{id:item.id,client_id:id});await state.refresh();
      },'Goal progress updated.')}/>
    </Card>)}
    <Card title="Propose a goal">
      <Field label="Goal" value={title} onChangeText={setTitle} maxLength={160}/>
      <Field label="How will you measure success?" value={measure} onChangeText={setMeasure} maxLength={1500} multiline/>
      <Field label="Milestone (YYYY-MM-DD, optional)" value={target} onChangeText={setTarget} maxLength={10}/>
      <Button label="Save goal" disabled={task.busy} action={()=>void task.run(async()=>{
        if(!title.trim()||!measure.trim()||(target&&!/^\d{4}-\d{2}-\d{2}$/.test(target)))throw new Error('Enter a goal, success measure, and valid optional date.');
        await write('vector_goals',{client_id:id,title:title.trim(),success_measure:measure.trim(),target_date:target||null});
        setTitle('');setMeasure('');setTarget('');await state.refresh();
      })}/>
      {task.note&&<Notice {...task.note}/>}
    </Card>
  </Screen>;
}
