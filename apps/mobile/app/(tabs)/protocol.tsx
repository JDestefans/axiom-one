import { useState } from 'react';
import { owned,write } from '../../src/backend';
import { useSession } from '../../src/session';
import { Button,Card,Choices,Copy,DataState,Field,Notice,Screen,useAction,useData } from '../../src/ui';

export default function Protocol() {
  const id=useSession().user?.id??'';
  const [choice,setChoice]=useState<string|null>(null);
  const [adherence,setAdherence]=useState('as planned');
  const [symptom,setSymptom]=useState('');
  const [outcome,setOutcome]=useState('');
  const state=useData(async()=>{
    const [plans,logs]=await Promise.all([
      owned('protocol_entries',id,'id,title,documentation,created_at',q=>q.order('created_at',{ascending:false}).limit(40)),
      owned('protocol_logs',id,'id,protocol_id,adherence,side_effects,outcome,recorded_at',q=>q.order('recorded_at',{ascending:false}).limit(60)),
    ]);
    return {plans,logs};
  },`protocol:${id}`);
  const task=useAction();
  const selected=state.data?.plans.find(item=>item.id===choice);
  return <Screen title="AXIOM//PROTOCOL" subtitle="Review documented interventions and report what happened.">
    <DataState {...state} empty={state.data&&!state.data.plans.length?'No interventions have been documented.':undefined}/>
    {state.data?.plans.map(item=><Card key={item.id} title={item.title}>
      <Copy>{item.documentation}</Copy>
      <Copy muted>Documented {new Date(item.created_at).toLocaleDateString()}</Copy>
      <Button label={choice===item.id?'Close intervention':'Log adherence and view history'} secondary
        action={()=>{setChoice(choice===item.id?null:item.id);setSymptom('');setOutcome('');}}/>
    </Card>)}
    {selected&&<Card title={`Adherence · ${selected.title}`}>
      <Choices items={['as planned','partial','missed','not applicable']} value={adherence} onChange={setAdherence}/>
      <Field label="Symptoms or side effects" value={symptom} onChangeText={setSymptom} maxLength={1500} multiline/>
      <Field label="Observed outcome" value={outcome} onChangeText={setOutcome} maxLength={1500} multiline/>
      <Copy muted>Use this log for routine observations. Contact the responsible professional for treatment decisions.</Copy>
      <Button label="Save adherence log" disabled={task.busy} action={()=>void task.run(async()=>{
        if(!outcome.trim())throw new Error('Describe the observed outcome.');
        await write('protocol_logs',{client_id:id,protocol_id:selected.id,adherence,side_effects:symptom.trim()||null,outcome:outcome.trim()});
        setSymptom('');setOutcome('');await state.refresh();
      })}/>
      {task.note&&<Notice {...task.note}/>}
      {state.data?.logs.filter(item=>item.protocol_id===selected.id).map(item=><Copy key={item.id}>
        {new Date(item.recorded_at).toLocaleDateString()} · {item.adherence} · {item.outcome}{item.side_effects?' · '+item.side_effects:''}
      </Copy>)}
    </Card>}
  </Screen>;
}
