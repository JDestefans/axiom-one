import { useState } from 'react';
import { Platform, Pressable, Text } from 'react-native';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';
import { acceptanceRequest, agreementDownload } from '../../../shared/agreements.mjs';
import { db, unwrap } from './backend';
import { Button, Card, Copy, Notice, useAction, useTheme } from './ui';

export type Agreement = {
  id:string; kind:string; revision:number; title:string; summary:string; content:string;
  mandatory:boolean; effective_at:string; document_sha256:string; accepted_at:string|null; is_current:boolean;
};

export async function shareTextFile(filename:string,text:string,mime='text/plain') {
  if(Platform.OS==='web'){
    const url=URL.createObjectURL(new Blob([text],{type:mime+';charset=utf-8'}));
    const link=document.createElement('a');
    link.download=filename;
    link.href=url;
    link.click();
    setTimeout(()=>URL.revokeObjectURL(url),500);
    return;
  }
  if(!await Sharing.isAvailableAsync())throw new Error('File sharing is unavailable on this device.');
  const file=new File(Paths.cache,filename);
  file.create({overwrite:true});
  try {
    file.write(text);
    await Sharing.shareAsync(file.uri,{mimeType:mime,UTI:mime==='application/json'?'public.json':'public.plain-text',dialogTitle:'Save file'});
  } finally {
    if(file.exists)file.delete();
  }
}

export function AgreementCard({ row, refresh }:{row:Agreement;refresh:()=>Promise<void>}) {
  const [open,setOpen]=useState(false);
  const [checked,setChecked]=useState(false);
  const task=useAction();
  const theme=useTheme();
  return <Card title={`${row.title} · v${row.revision}`}>
    <Copy>{row.summary}</Copy>
    <Button label={open?'Hide full agreement':'Read full agreement'} secondary action={()=>setOpen(!open)}/>
    {open&&<Copy>{row.content}</Copy>}
    {row.accepted_at?<><Copy>Accepted {new Date(row.accepted_at).toLocaleString()}</Copy>
      <Button label="Download accepted agreement" disabled={task.busy} action={()=>void task.run(()=>{
        const {filename,text}=agreementDownload(row);
        return shareTextFile(filename,text);
      },'Download options opened.')}/>
    </>:<>
      <Pressable accessibilityRole="checkbox" accessibilityState={{checked}} style={{minHeight:48,justifyContent:'center'}}
        onPress={()=>setChecked(!checked)}>
        <Text style={{color:theme.ink}}>{checked?'☑':'☐'} I have read and voluntarily accept this version.</Text>
      </Pressable>
      <Button label="Accept this agreement" disabled={!checked||task.busy} action={()=>void task.run(async()=>{
        unwrap(await db.rpc('accept_client_agreement',acceptanceRequest(row,checked)));
        await refresh();
      },'Agreement accepted.')}/>
    </>}
    {task.note&&<Notice {...task.note}/>}
  </Card>;
}
