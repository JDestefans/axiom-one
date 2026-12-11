import { scopedConsentPatch } from '../../../shared/platform.mjs';
import { change,owned,write } from './backend';
import { Button,Copy,DataState,Notice,useAction,useData } from './ui';

const options={
  sharing_consents:{label:'Profile and shared goals',description:'Assigned consultants need MFA and an active assignment.'},
  client_intelligence_consents:{label:'Client intelligence',description:'Requires Profile and shared goals.'},
  bio_consents:{label:'Biological records',description:'Requires Profile and shared goals plus Client intelligence.'},
  fuel_consents:{label:'Nutrition records',description:'Requires Profile and shared goals plus Client intelligence.'},
  guide_consents:{label:'GUIDE',description:'Enables your private assistant. Conversations stay private.'},
} as const;
export type ConsentTable=keyof typeof options;

export function Consent({table,id,column='granted',label,description}:{table:ConsentTable;id:string;column?:string;label?:string;description?:string}) {
  const setting=options[table];
  const state=useData(async()=>{
    const rows=await owned(table,id,column,q=>q.limit(1));
    return rows[0]??null;
  },`consent:${id}:${table}:${column}`);
  const task=useAction();
  const enabled=state.data?.[column]===true;
  return <>
    <Copy>{label??setting.label} · {state.loading?'checking':enabled?'enabled':'disabled'}</Copy>
    <Copy muted>{description??setting.description}</Copy>
    <DataState {...state}/>
    {!state.loading&&!state.error&&<Button label={`${enabled?'Revoke':'Allow'} ${label??setting.label}`} disabled={task.busy}
      secondary action={()=>void task.run(async()=>{
        const patch=scopedConsentPatch(state.data,column,!enabled);
        if(patch.action==='update') await change(table,patch.values,{client_id:id});
        else await write(table,{client_id:id,...patch.values});
        await state.refresh();
      },enabled?'Consent revoked. Subsequent consultant reads will be authorized again.':'Consent saved.')}/>}
    {task.note&&<Notice {...task.note}/>}
  </>;
}
