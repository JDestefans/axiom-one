import { useState } from 'react';
import { View } from 'react-native';
import { reviewResult } from '../../../../app/bio/model.mjs';
import { change,db,owned,unwrap,write } from '../../src/backend';
import { Consent } from '../../src/consent';
import { localDate } from '../../src/data';
import { checksum,pickDocument,pickPhoto,readBytes } from '../../src/private-files';
import { useSession } from '../../src/session';
import { Button,Card,Copy,DataState,Field,Notice,Screen,useAction,useData,useTheme } from '../../src/ui';

const defaultReading=()=>({raw_name:'glucose',raw_value:'',raw_unit:'mg/dL',date:localDate(),reference_low:'',reference_high:''});
const fields={raw_name:'Biomarker name or code',raw_value:'Result',raw_unit:'Source unit',date:'Collection date (YYYY-MM-DD)',
  reference_low:'Laboratory lower limit (optional)',reference_high:'Laboratory upper limit (optional)'};

export default function Bio() {
  const id=useSession().user?.id??'';
  const theme=useTheme();
  const [input,setInput]=useState(defaultReading);
  const [lab,setLab]=useState('');
  const [report,setReport]=useState<string|null>(null);
  const [marker,setMarker]=useState('glucose');
  const [draft,setDraft]=useState<ReturnType<typeof reviewResult>|null>(null);
  const task=useAction();
  const view=useData(async()=>{
    const [registry,conversions,readings,reports,monitoring]=await Promise.all([
      db.from('bio_registry').select('code,name,aliases,canonical_unit'),
      db.from('bio_unit_conversions').select('biomarker_code,input_unit,factor'),
      owned('bio_observations',id,'id,biomarker_code,canonical_value,canonical_unit,observed_at,laboratory,reference_low,reference_high,raw_unit',q=>q.eq('biomarker_code',marker).order('observed_at',{ascending:false}).limit(30)),
      owned('bio_reports',id,'id,file_name,laboratory,created_at',q=>q.order('created_at',{ascending:false}).limit(20)),
      owned('bio_monitoring',id,'biomarker_code,tracked,baseline,baseline_on',q=>q.eq('biomarker_code',marker)),
    ]);
    return {registry:unwrap(registry)??[],conversions:unwrap(conversions)??[],readings,reports,monitoring};
  },`bio:${id}:${marker}`);
  const tracked=view.data?.monitoring[0];
  const points=view.data?.readings.slice(0,8)??[];
  const scale=Math.max(1,...points.map(item=>Math.abs(Number(item.canonical_value))));
  function upload(camera:boolean) {
    void task.run(async()=>{
      if(!lab.trim())throw new Error('Enter the laboratory first.');
      const item=await (camera?pickPhoto(true):pickDocument());
      if(!item)return;
      const bytes=await readBytes(item,10*1024*1024);
      const signature=new Uint8Array(bytes,0,Math.min(12,bytes.byteLength));
      const prefix=Array.from(signature,byte=>String.fromCharCode(byte)).join('');
      const type=prefix.startsWith('%PDF-')?'application/pdf':signature[0]===255&&signature[1]===216?'image/jpeg':
        prefix.startsWith('\u0089PNG\r\n\u001a\n')?'image/png':prefix.startsWith('RIFF')&&prefix.slice(8)==='WEBP'?'image/webp':null;
      if(!type)throw new Error('Choose a PDF, JPEG, PNG or WebP laboratory report.');
      const hash=await checksum(bytes);
      const table=db.from('bio_reports');
      let record=unwrap(await table.select('id,laboratory').eq('client_id',id).eq('sha256',hash).maybeSingle());
      if(!record)record=unwrap(await table.insert({client_id:id,laboratory:lab.trim(),file_name:item.name.slice(0,255),
        media_type:type,file_bytes:bytes.byteLength,sha256:hash}).select('id,laboratory').single());
      if(!record)throw new Error('Report metadata was unavailable.');
      const bucket=db.storage.from('bio-reports-private');
      const path=`${id}/${record.id}`;
      const result=await bucket.upload(path,bytes,{contentType:type,upsert:false,cacheControl:'0'});
      if(result.error&&!unwrap(await bucket.exists(path)))throw result.error;
      setReport(record.id);setLab(record.laboratory);setDraft(null);await view.refresh();
    },'Report upload finished. Transcribe and confirm each reading below.');
  }
  return <Screen title="AXIOM//BIO" subtitle="Laboratory observations and personal history.">
    <Card title="History">
      <Field label="History biomarker code" value={marker} onChangeText={setMarker} autoCapitalize="none"/>
      <Copy muted>{view.data?.registry.map(item=>item.code).join(' · ')}</Copy>
      <DataState {...view} empty={!points.length?'No readings for this biomarker.':undefined}/>
      {points.slice().reverse().map(row=><View key={row.id} accessibilityLabel={`${row.observed_at.slice(0,10)}: ${row.canonical_value} ${row.canonical_unit}`}>
        <Copy>{row.observed_at.slice(0,10)} · {row.canonical_value} {row.canonical_unit}</Copy>
        <View accessible={false} style={{height:5,width:`${Math.max(3,100*Math.abs(Number(row.canonical_value))/scale)}%`,backgroundColor:theme.accent,borderRadius:5}}/>
        {(row.reference_low!==null||row.reference_high!==null)&&<Copy muted>{row.laboratory} reference limits · {row.reference_low??'unspecified'} to {row.reference_high??'unspecified'} {row.raw_unit}</Copy>}
      </View>)}
      {tracked?.baseline!=null&&<Copy>Personal baseline · {tracked.baseline} recorded {tracked.baseline_on}</Copy>}
      {!!view.data?.registry.some(item=>item.code===marker)&&<Button label={tracked?.tracked?'Stop tracking biomarker':'Track biomarker'} secondary disabled={task.busy} action={()=>void task.run(async()=>{
        if(tracked)await change('bio_monitoring',{tracked:!tracked.tracked},{client_id:id,biomarker_code:marker});
        else await write('bio_monitoring',{client_id:id,biomarker_code:marker,tracked:true});
        await view.refresh();
      })}/>}
    </Card>
    <Card title="Private laboratory reports">
      <Field label="Laboratory" value={lab} maxLength={160} onChangeText={value=>{setLab(value);setReport(null);setDraft(null);}}/>
      <Button label="Select PDF or image" disabled={task.busy} action={()=>upload(false)}/>
      <Button label="Capture report with camera" disabled={task.busy} secondary action={()=>upload(true)}/>
      {view.data?.reports.map(row=><Button label={`Transcribe ${row.file_name}`} key={row.id} secondary={row.id!==report} action={()=>{setReport(row.id);setLab(row.laboratory);setDraft(null);}}/>)}
    </Card>
    <Card title={report?'Transcribe attached report':'Manual biomarker entry'}>
      {Object.entries(fields).map(([key,label])=><Field key={key} label={label} value={input[key as keyof typeof input]}
        maxLength={key==='raw_name'?160:40} onChangeText={value=>{setInput({...input,[key]:value});setDraft(null);}}/>)}
      <Button label="Review result" disabled={task.busy||!view.data} action={()=>void task.run(async()=>{
        if((input.reference_low||input.reference_high)&&!lab.trim())throw new Error('Enter the laboratory for its reference limits.');
        setDraft(reviewResult(input,view.data?.registry??[],view.data?.conversions??[]));
      },'Check the normalized result before confirming.')}/>
      {draft&&<>
        <Copy>{draft.marker.name} · {draft.normalized} {draft.marker.canonical_unit} · {input.date}</Copy>
        <Button label="Confirm and save result" disabled={task.busy} action={()=>void task.run(async()=>{
          const {marker:sourceMarker,normalized,...reading}=draft;
          await write('bio_observations',{...reading,client_id:id,biomarker_code:sourceMarker.code,canonical_value:normalized,
            canonical_unit:sourceMarker.canonical_unit,laboratory:lab.trim()||null,report_id:report,source:report?'report_transcription':'manual'});
          setDraft(null);setInput(defaultReading());setMarker(sourceMarker.code);await view.refresh();
        })}/>
      </>}
    </Card>
    <Card title="Biological data sharing"><Consent id={id} table="bio_consents"/></Card>
    {task.note&&<Notice {...task.note}/>}
  </Screen>;
}
