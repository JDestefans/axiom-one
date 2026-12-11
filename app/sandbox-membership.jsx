'use client';

import { useEffect,useState } from 'react';
import { db } from './supabase';

export default function SandboxMembership({admin=false}) {
  const [state,setState] = useState({loading:true});
  const [revision,reload] = useState(0);

  useEffect(()=>{
    let live=true;
    db.rpc(admin?'sandbox_business_summary':'sandbox_membership_account').then(result=>{
      if(live)setState(result.error ? {error:true} : {data:result.data});
    },()=>{if(live)setState({error:true});});
    return ()=>{live=false;};
  },[admin,revision]);

  const data=state.data;
  return <section>
    <h2>{admin?'Business operations sandbox':'Membership sandbox'}</h2>
    <p>Synthetic billing records. No payments are collected.</p>
    {state.loading&&<p role="status">Loading membership…</p>}
    {state.error&&<p role="alert">Membership sandbox is unavailable.</p>}
    {data?.plan&&<p>Configured test plan · {data.plan.amount_minor} minor units · {data.plan.currency}</p>}
    {data&&!data.plan&&<p>No test plan configured.</p>}
    {data&&(admin?<ul>
      <li>Active memberships · {data.active_memberships}</li>
      <li>Past due · {data.past_due}</li>
      <li>Pending invitations · {data.pending_invitations}</li>
      <li>Payments · {data.paid_events}</li>
      <li>Refunds · {data.refund_events}</li>
    </ul>:<>
      <p>Membership state · {data.membership?.status?.replaceAll('_',' ')??'inactive'}</p>
      {data.membership?.access_until&&<p>Recorded access through {new Date(data.membership.access_until).toLocaleDateString()}</p>}
      {data.events?.length>0&&<ul>{data.events.map(event=><li key={event.event_id}>
        {new Date(event.occurred_at).toLocaleDateString()} · {event.event_type.replaceAll('_',' ')}
      </li>)}</ul>}
    </>)}
    <button onClick={()=>{setState({loading:true});reload(revision+1);}}>Refresh membership</button>
  </section>;
}
