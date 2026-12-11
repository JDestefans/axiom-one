import { useState } from 'react';
import { metrics } from '../../../../app/fuel/model.mjs';
import { db,owned,unwrap,write } from '../../src/backend';
import { approvedPlan,asNumber,dailyTotals,daysAgo,localDate } from '../../src/data';
import { useSession } from '../../src/session';
import { Button,Card,Choices,Copy,DataState,Field,Notice,Screen,useAction,useData } from '../../src/ui';

const meals=['breakfast','lunch','dinner','snack','hydration'];
export default function Fuel() {
  const id=useSession().user?.id??'';
  const date=localDate();
  const [meal,setMeal]=useState('breakfast');
  const [label,setLabel]=useState('');
  const [amounts,setAmounts]=useState<Record<string,string>>({});
  const [saveMeal,setSaveMeal]=useState(false);
  const task=useAction();
  const view=useData(async()=>({
    plan:await approvedPlan(id),
    daily:await dailyTotals(id,daysAgo(6),date),
    library:await owned('fuel_library',id,'id,name,items,kind',q=>q.order('created_at',{ascending:false}).limit(20)),
    entries:await owned('fuel_entries',id,'id,meal,label,kcal,protein_g,water_ml',q=>q.eq('logged_on',date).order('created_at',{ascending:false}).limit(30)),
  }),`fuel:${id}:${date}`);
  const today=view.data?.daily.find(row=>row.logged_on===date);
  return <Screen title="AXIOM//FUEL" subtitle="Food, hydration and approved nutrition targets.">
    <DataState {...view}/>
    <Card title="Today and approved plan">
      {metrics.map(([key,title])=><Copy key={key}>{title} · {today?.[key]??0}{view.data?.plan?.[key]!=null?` / ${view.data.plan[key]} approved`:''}</Copy>)}
      {!view.data?.plan&&<Copy muted>No approved nutrition plan is available.</Copy>}
    </Card>
    <Card title="Food and hydration">
      <Choices items={meals} value={meal} onChange={setMeal}/>
      <Field label="Food, meal or drink" value={label} maxLength={160} onChangeText={setLabel}/>
      {metrics.map(([key,title])=><Field key={key} label={String(title)} keyboardType="decimal-pad" value={amounts[key]??''}
        onChangeText={value=>setAmounts({...amounts,[key]:value})}/>)}
      <Button secondary={!saveMeal} label={saveMeal?'Save as reusable meal: on':'Save as reusable meal: off'} action={()=>setSaveMeal(!saveMeal)}/>
      <Button label="Log entry" disabled={task.busy} action={()=>void task.run(async()=>{
        if(!label.trim())throw new Error('Enter a food, meal or drink name.');
        const values=Object.fromEntries(metrics.map(([key,title,max])=>[key,amounts[key]?.trim()?asNumber(amounts[key],String(title),0,Number(max)):0]));
        if(!Object.values(values).some(value=>value>0))throw new Error('Enter at least one nutritional value.');
        const entry={meal,label:label.trim(),...values};
        await write('fuel_entries',{client_id:id,logged_on:date,...entry});
        setLabel('');setAmounts({});setSaveMeal(false);await view.refresh();
        if(saveMeal) {
          try {await write('fuel_library',{client_id:id,name:entry.label.slice(0,120),kind:'meal',items:[entry]});}
          catch {throw new Error('Entry logged. The reusable meal could not be saved.');}
          await view.refresh();
        }
      })}/>
      {view.data?.entries.map(row=><Copy key={row.id}>{row.label} · {row.meal} · {row.kcal} kcal</Copy>)}
    </Card>
    <Card title="Saved meals and foods">
      {view.data?.library.filter(item=>item.kind!=='plan').map(row=><Button key={row.id} label={`Log ${row.name}`} disabled={task.busy} secondary action={()=>void task.run(async()=>{
        const rows=row.items.map((entry:Record<string,unknown>)=>({...Object.fromEntries(metrics.map(([key])=>[key,entry[key]??0])),
          client_id:id,logged_on:date,meal:entry.meal,label:entry.label}));
        if(rows.length) {
          unwrap(await db.from('fuel_entries').insert(rows));
        }
        await view.refresh();
      })}/>)}
    </Card>
    <Card title="Seven-day logging review">
      {view.data?.daily.map(row=><Copy key={row.logged_on}>{row.logged_on} · {row.kcal} kcal · {row.protein_g} g protein · {row.water_ml} mL water</Copy>)}
      <Copy muted>Only logged amounts are included. A missing day provides no evidence of intake.</Copy>
    </Card>
    {task.note&&<Notice {...task.note}/>}
  </Screen>;
}
