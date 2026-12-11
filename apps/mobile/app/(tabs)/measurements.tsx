import { useState } from 'react';
import { cmToInches,inchesToCm,kgToPounds,poundsToKg } from '../../../../app/fuel/model.mjs';
import { change,owned,write } from '../../src/backend';
import { asNumber,localDate } from '../../src/data';
import { useSession } from '../../src/session';
import { Button,Card,Choices,Copy,DataState,Field,Notice,Screen,useAction,useData } from '../../src/ui';

const metrics = [['weight_kg','Weight','lb','kg',poundsToKg,kgToPounds],['waist_cm','Waist','in','cm',inchesToCm,cmToInches],
  ['hips_cm','Hips','in','cm',inchesToCm,cmToInches],['chest_cm','Chest','in','cm',inchesToCm,cmToInches]] as const;

export default function Measurements() {
  const id=useSession().user?.id??'';
  const date=localDate();
  const [unit,setUnit]=useState('US');
  const [input,setInput]=useState<Record<string,string>>({});
  const task=useAction();
  const state=useData(()=>owned('body_measurements',id,'id,measured_on,weight_kg,waist_cm,hips_cm,chest_cm',
    q=>q.order('measured_on',{ascending:false}).limit(30)),`measurements:${id}`);
  const today=state.data?.find(row=>row.measured_on===date);
  function chooseUnit(chosen:string) {
    if(chosen===unit)return;
    setInput(Object.fromEntries(metrics.map(([key,,,,toMetric,toUS])=>{
      const raw=input[key]?.trim();
      const value=Number(raw);
      return [key,raw&&Number.isFinite(value)?String(Number((chosen==='US'?toUS(value):toMetric(value)).toFixed(2))):raw??''];
    })));
    setUnit(chosen);
  }
  function loadToday() {
    setInput(Object.fromEntries(metrics.map(([key,,,,,toUS])=>[key,today?.[key]==null?'':String(Number(
      (unit==='US'?toUS(Number(today[key])):Number(today[key])).toFixed(2)))])));
  }
  return <Screen title="Body measurements" subtitle="Record measurements in your preferred units.">
    <Card title="Today">
      <Choices items={['US','Metric']} value={unit} onChange={chooseUnit}/>
      {today&&<Button label="Load today’s values to edit" secondary action={loadToday}/>}
      {metrics.map(([key,label,us,metric])=><Field key={key} label={`${label} (${unit==='US'?us:metric})`}
        value={input[key]??''} keyboardType="decimal-pad" onChangeText={value=>setInput({...input,[key]:value})}/>)}
      <Button label="Save measurements" disabled={task.busy||state.loading||!!state.error} action={()=>void task.run(async()=>{
        const updates=metrics.flatMap(([key,label,,,toMetric])=>{
          if(!input[key]?.trim())return [];
          const number=asNumber(input[key],label,0.01,2500);
          const value=unit==='US'?toMetric(number):number;
          if(value>1000||value<0.01)throw new Error(`Check ${label.toLowerCase()}: value is outside the recorded range.`);
          return [[key,Number(value.toFixed(2))]];
        });
        if(!updates.length)throw new Error('Enter a measurement before saving.');
        const values=Object.fromEntries(updates);
        if(today)await change('body_measurements',values,{client_id:id,id:today.id});
        else await write('body_measurements',{client_id:id,measured_on:date,...values});
        setInput({});await state.refresh();
      })}/>
      {task.note&&<Notice {...task.note}/>}
    </Card>
    <Card title="History">
      <DataState {...state} empty={!state.data?.length?'No measurements recorded.':undefined}/>
      {state.data?.map(row=><Copy key={row.id}>
        {row.measured_on} · {metrics.flatMap(([key,label,us,metric,,toUS])=>row[key]==null?[]:[
          `${label} ${(unit==='US'?toUS(Number(row[key])):Number(row[key])).toFixed(1)} ${unit==='US'?us:metric}`,
        ]).join(' · ')}
      </Copy>)}
    </Card>
  </Screen>;
}
