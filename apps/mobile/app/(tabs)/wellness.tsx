import { useState } from 'react';
import { asNumber,localDate } from '../../src/data';
import { mondayOf } from '../../../../app/intelligence/model.mjs';
import { change,owned,write } from '../../src/backend';
import { useSession } from '../../src/session';
import { Button,Card,Copy,DataState,Field,Notice,Screen,useAction,useData } from '../../src/ui';

export default function Wellness() {
  const id=useSession().user?.id??'';
  const day=localDate();
  const [sleep,setSleep]=useState('');
  const [energy,setEnergy]=useState('');
  const [mood,setMood]=useState('');
  const [stress,setStress]=useState('');
  const [notes,setNotes]=useState('');
  const [wins,setWins]=useState('');
  const [challenges,setChallenges]=useState('');
  const [next,setNext]=useState('');
  const task=useAction();
  const view=useData(async()=>{
    return {daily:await owned('wellness_entries',id,'recorded_on,sleep_hours,energy,mood,stress,notes',q=>q.order('recorded_on',{ascending:false}).limit(7)),
      weekly:await owned('weekly_checkins',id,'week_of,wins,challenges,next_step',q=>q.order('week_of',{ascending:false}).limit(5))};
  },`wellness:${id}:${day}`);
  const today=view.data?.daily.find(row=>row.recorded_on===day);
  return <Screen title="Wellness check-ins" subtitle="Record observations in your own words.">
    <DataState {...view}/>
    {today&&<Card title="Logged today">
      <Copy>{today.sleep_hours} h sleep · energy {today.energy}/5 · mood {today.mood}/5 · stress {today.stress}/5</Copy>
      <Button label="Load today’s values for editing" secondary action={()=>{setSleep(String(today.sleep_hours));setEnergy(String(today.energy));
        setMood(String(today.mood));setStress(String(today.stress));setNotes(today.notes??'');}}/>
    </Card>}
    <Card title="Daily entry">
      <Field label="Sleep hours" keyboardType="decimal-pad" value={sleep} onChangeText={setSleep}/>
      <Field label="Energy (1–5)" keyboardType="number-pad" value={energy} onChangeText={setEnergy}/>
      <Field label="Mood (1–5)" keyboardType="number-pad" value={mood} onChangeText={setMood}/>
      <Field label="Stress (1–5)" keyboardType="number-pad" value={stress} onChangeText={setStress}/>
      <Field label="Wellness notes" value={notes} onChangeText={setNotes} multiline maxLength={1000}/>
      <Button label="Save daily wellness" disabled={task.busy||view.loading||!!view.error} action={()=>void task.run(async()=>{
        const values={sleep_hours:asNumber(sleep,'sleep',0,24),energy:asNumber(energy,'energy',1,5,true),
          mood:asNumber(mood,'mood',1,5,true),stress:asNumber(stress,'stress',1,5,true),notes:notes.trim()||null};
        if(today)await change('wellness_entries',values,{client_id:id,recorded_on:day});
        else await write('wellness_entries',{client_id:id,recorded_on:day,...values});
        await view.refresh();
      })}/>
      {task.note&&<Notice {...task.note}/>}
    </Card>
    <Card title="Weekly review">
      <Field label="What went well?" value={wins} onChangeText={setWins} multiline maxLength={1500}/>
      <Field label="What was difficult?" value={challenges} onChangeText={setChallenges} multiline maxLength={1500}/>
      <Field label="Next step" value={next} onChangeText={setNext} multiline maxLength={1500}/>
      <Button label="Submit weekly check-in" disabled={task.busy} action={()=>void task.run(async()=>{
        if(!wins.trim()||!challenges.trim()||!next.trim())throw new Error('Complete all three weekly prompts.');
        await write('weekly_checkins',{client_id:id,week_of:mondayOf(),wins:wins.trim(),challenges:challenges.trim(),next_step:next.trim()});
        setWins('');setChallenges('');setNext('');await view.refresh();
      })}/>
      {view.data?.weekly.map(item=><Copy key={item.week_of}>{item.week_of} · {item.next_step}</Copy>)}
    </Card>
  </Screen>;
}
