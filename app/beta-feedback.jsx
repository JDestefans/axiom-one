'use client';

import { useEffect,useState } from 'react';
import { feedbackCategories } from '../shared/beta.mjs';
import metadata from '../package.json';
import { db,unwrap } from './supabase';

async function prepareScreenshot(file) {
  if (!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>5_000_000) {
    throw new Error('Choose a PNG, JPEG or WebP image of up to 5 MB.');
  }
  const image=await createImageBitmap(file);
  try {
    const scale=Math.min(1,1280/Math.max(image.width,image.height));
    const canvas=document.createElement('canvas');
    canvas.width=Math.max(1,Math.round(image.width*scale));
    canvas.height=Math.max(1,Math.round(image.height*scale));
    canvas.getContext('2d').drawImage(image,0,0,canvas.width,canvas.height);
    const raw=canvas.toDataURL('image/png').split(',')[1];
    if (!raw||raw.length>682668) throw new Error('Crop the screenshot to the part you want reviewed.');
    return raw;
  } finally { image.close(); }
}

export default function BetaFeedback({run,busy}) {
  const [enabled,setEnabled]=useState(false);
  const [category,setCategory]=useState('bug');
  const [detail,setDetail]=useState('');
  const [rating,setRating]=useState('');
  const [permission,setPermission]=useState(false);
  const [file,setFile]=useState(null);
  const [submitted,setSubmitted]=useState(false);
  const [reports,setReports]=useState([]);
  async function refreshReports(){setReports(unwrap(await db.rpc('beta_my_feedback'))??[]);}
  useEffect(()=>{
    let alive=true;
    Promise.all([db.rpc('beta_feature_access',{requested:'beta_feedback',record_usage:false}),db.rpc('beta_my_feedback')])
      .then(([access,history])=>{
        if(!alive)return;
        setEnabled(!access.error&&access.data===true);
        if(!history.error)setReports(history.data??[]);
      },()=>{});
    return ()=>{alive=false;};
  },[]);
  if(!enabled&&!reports.length)return null;
  return <section aria-label="Beta feedback">
    <h2>Beta feedback</h2>
    <p>Send feedback to the beta team. Remove health records, messages and personal details from screenshots before attaching them.</p>
    {enabled&&<form onSubmit={event=>{
      event.preventDefault();
      run(async()=>{
        const screenshot=permission&&file?await prepareScreenshot(file):null;
        unwrap(await db.rpc('beta_submit_feedback',{
          category_value:category,detail_value:detail.trim(),rating_value:rating?Number(rating):null,
          version_value:metadata.version,platform_value:'web',screenshot_value:screenshot,
          screenshot_permission:!!screenshot&&permission,
        }));
        setSubmitted(true);setDetail('');setRating('');setPermission(false);setFile(null);await refreshReports();
      });
    }}>
      <label>Feedback type<select value={category} onChange={event=>setCategory(event.target.value)}>
        {Object.entries(feedbackCategories).map(([value,label])=><option key={value} value={value}>{label}</option>)}
      </select></label>
      <label>Feedback text<textarea value={detail} onChange={event=>setDetail(event.target.value)} required maxLength={1500}/></label>
      <label>Usability rating
        <select value={rating} onChange={event=>setRating(event.target.value)} required={category==='usability'}>
          <option value="">Choose a rating</option>
          {[1,2,3,4,5].map(value=><option key={value} value={value}>{value} of 5</option>)}
        </select>
      </label>
      <label className="check"><input type="checkbox" checked={permission} onChange={event=>{
        setPermission(event.target.checked);
        if(!event.target.checked)setFile(null);
      }}/> I allow authorized beta reviewers to view this optional screenshot.</label>
      {permission&&<label>Optional screenshot<input type="file" accept="image/png,image/jpeg,image/webp"
        onChange={event=>setFile(event.target.files?.[0]??null)}/></label>}
      <button disabled={busy}>Send feedback</button>
    </form>}
    {submitted&&<p role="status">Feedback received.</p>}
    {reports.length>0&&<details><summary>My feedback history</summary>{reports.map(report=><article key={report.id}>
      <p>{feedbackCategories[report.category]} · {report.status} · {new Date(report.submitted_at).toLocaleDateString()}</p>
      {report.has_screenshot&&<button disabled={busy} onClick={()=>run(async()=>{
        unwrap(await db.rpc('beta_withdraw_screenshot',{report:report.id}));
        await refreshReports();
      })}>Withdraw screenshot access</button>}
    </article>)}</details>}
  </section>;
}
