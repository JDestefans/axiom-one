import { useState } from 'react';
import { db, unwrap } from '../supabase';
import { Feedback, useSave } from '../intelligence/records';
import { goalPaths } from './goal-paths.mjs';

export default function GoalPicker({clientId,onSaved}) {
  const [selected,setSelected]=useState([]);
  const [review,setReview]=useState(false);
  const {busy,save,status}=useSave();
  const choices=goalPaths.filter(path=>selected.includes(path.id));

  function confirm() {
    void save(async()=>{
      const existing=unwrap(await db.from('vector_goals').select('title').eq('client_id',clientId)
        .in('title',choices.map(choice=>choice.title)).in('status',['active','proposed']));
      const titles=new Set(existing.map(row=>row.title));
      const additions=choices.filter(choice=>!titles.has(choice.title)).map(choice=>({
        client_id:clientId,title:choice.title,success_measure:choice.measure,
      }));
      if(additions.length) unwrap(await db.from('vector_goals').insert(additions));
      onSaved();
    });
  }

  if(review) return <section className="goal-picker">
    <button className="client-back" disabled={busy} onClick={()=>setReview(false)}>← Change goals</button>
    <h2>Review your goals</h2>
    {choices.map(choice=><article key={choice.id}>
      <h3>{choice.title}</h3>
      <p>{choice.action}. {choice.measure}</p>
    </article>)}
    <Feedback status={status}/>
    <button disabled={busy} onClick={confirm}>Save goals</button>
  </section>;

  return <section className="goal-picker">
    <h2>What do you want to work on?</h2>
    <p>Choose all the goals you want to work on together.</p>
    <fieldset>
      <legend>Coaching goals</legend>
      {goalPaths.map(path=><label key={path.id} className="check">
        <input type="checkbox" checked={selected.includes(path.id)}
          onChange={event=>{
            const checked=event.target.checked;
            setSelected(previous=>checked ? [...previous,path.id] : previous.filter(id=>id!==path.id));
          }} />
        <span><strong>{path.title}</strong><br/>{path.description}</span>
      </label>)}
    </fieldset>
    <button disabled={!choices.length} onClick={()=>setReview(true)}>Review goals</button>
  </section>;
}
