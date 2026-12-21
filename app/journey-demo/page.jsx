'use client';

import { useState } from 'react';
import { phaseDetails } from '../journey/model.mjs';

const personas = [
  {name:'Avery',stage:'Invited',phase:'discover',goal:'Build a sustainable daily routine',actions:['Accept your invitation','Review the required agreements'],next:'Complete activation to open your workspace.'},
  {name:'Morgan',stage:'Onboarding',phase:'discover',goal:'Improve recovery around a variable work schedule',actions:['Finish your guided intake','Add a starting measurement'],next:'Your coach reviews your intake before baseline.'},
  {name:'Jordan',stage:'Baseline day 4',phase:'establish',goal:'Understand your usual training and nutrition habits',actions:['Log food and water','Record sleep and energy','Record your usual measurement'],next:'Continue your usual habits and bring questions to the baseline review.',activity:'Day 4 of 14 · 10 days remaining'},
  {name:'Riley',stage:'Baseline review',phase:'establish',goal:'Improve consistency through travel weeks',actions:['Review your baseline observations','Record questions for your coach'],next:'Your coach reviews measurement variability before proposing targets.'},
  {name:'Casey',stage:'Active fat loss',phase:'execute',goal:'Build a consistent meal and walking routine',actions:['Log your meals','Complete your wellness check-in'],next:'Review weekly consistency with your coach.',activity:'Two meals and one wellness entry recorded yesterday.'},
  {name:'Drew',stage:'Muscle development',phase:'evolve',goal:'Support strength training with consistent meals',actions:['Record today’s meals','Prepare your weekly reflection'],next:'Discuss training recovery before changing targets.',activity:'Training recovery is the next review topic.'},
  {name:'Sydney',stage:'Maintenance',phase:'sustain',goal:'Keep the routines that support energy and training',actions:['Review your upcoming week','Record a routine you want to keep'],next:'Choose a new objective when it fits your priorities.'},
];

export default function JourneyDemo() {
  const [selected,select]=useState(0);
  const [completed,mark]=useState({});
  const persona=personas[selected];
  const [,label,mission]=phaseDetails(persona.phase);
  return <main className="portal-client journey-space">
    <header>AXIOM<span>//</span>ONE <small>SYNTHETIC JOURNEY WALKTHROUGH</small></header>
    <label>Fictional client<select value={selected} onChange={event=>select(Number(event.target.value))}>
      {personas.map((item,index)=><option key={item.name} value={index}>{item.name} · {item.stage}</option>)}
    </select></label>
    <section className="journey-hero">
      <span className="journey-tag">{label} · {persona.stage}</span>
      <h1>Today, {persona.name}</h1>
      <p>{persona.goal}</p>
      {persona.activity && <p>{persona.activity}</p>}
    </section>
    <div className="journey-today"><section className="journey-section">
      <h2>Practice today’s actions</h2>
      <p>{mission}</p>
      <ul className="journey-actions">{persona.actions.map((title,index)=>{
        const key=selected+':'+index;
        return <li key={key}><label className="check">
          <input type="checkbox" checked={Boolean(completed[key])} onChange={event=>mark({...completed,[key]:event.target.checked})}/>{title}
        </label></li>;
      })}</ul>
    </section><aside className="journey-aside"><section className="journey-section"><h2>What happens next</h2><p>{persona.next}</p></section>
      <section className="journey-section"><h2>About this walkthrough</h2><p>These profiles are fictional. Actions reset on reload. Use an authorized synthetic account for authenticated acceptance testing.</p></section></aside></div>
  </main>;
}
