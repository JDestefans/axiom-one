import { exportClientRecords } from '../shared/client-export.mjs';
import { db } from './supabase';
import { downloadText } from './download';

export default function ClientExport({clientId,run,busy}) {
  return <section aria-label="Client records export">
    <h2>Download your records</h2>
    <p>Save a JSON copy of your workspace records. Photos, original reports and agreement receipts are downloaded separately.</p>
    <button type="button" disabled={busy} onClick={()=>run(async()=>{
      const data=await exportClientRecords(db,clientId);
      downloadText('AXIOM-client-records.json',JSON.stringify(data,null,2),'application/json');
    })}>Download client records</button>
  </section>;
}
