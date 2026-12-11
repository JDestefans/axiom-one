import { useState } from 'react';
import { Platform } from 'react-native';
import { accountClasses } from '../../../../shared/beta.mjs';
import { NativeBetaFeedback } from '../../src/beta';
import { exportClientRecords } from '../../../../shared/client-export.mjs';
import { change,db,owned,write } from '../../src/backend';
import { Consent } from '../../src/consent';
import { AgreementCard,shareTextFile } from '../../src/agreements';
import { confirm } from '../../src/confirm';
import { useSession } from '../../src/session';
import { Button,Card,Copy,DataState,Field,Notice,Screen,useAction,useData } from '../../src/ui';

export default function Account() {
  const auth=useSession();
  const id=auth.user?.id??'';
  const [name,setName]=useState('');
  const [zone,setZone]=useState('');
  const [editing,edit]=useState(false);
  const task=useAction();
  const details=useData(async()=>(await owned('client_details',id,'preferred_name,time_zone'))[0]??null,`details:${id}`);
  const requests=useData(async()=>(await owned('client_account_deletion_requests',id,'requested_at'))[0]??null,`deletion:${id}`);
  return <Screen title="Account and privacy">
    <Card title="Profile">
      {auth.beta&&<Copy>Account classification · {accountClasses[auth.beta.classification]}</Copy>}
      <DataState {...details}/>
      <Copy>{details.data?.preferred_name??'No preferred name set.'}</Copy>
      <Copy muted>{details.data?.time_zone??''}</Copy>
      <Button label="Edit profile" disabled={details.loading||!!details.error} secondary action={()=>{
        setName(details.data?.preferred_name??'');setZone(details.data?.time_zone??'');edit(true);
      }}/>
      {editing&&<>
        <Field label="Preferred name" maxLength={100} value={name} onChangeText={setName}/>
        <Field label="Time zone" maxLength={100} value={zone} onChangeText={setZone}/>
        <Button label="Save profile" disabled={task.busy||!name.trim()} action={()=>void task.run(async()=>{
          const values={preferred_name:name.trim(),time_zone:zone.trim()||null};
          if(details.data)await change('client_details',values,{client_id:id});
          else await write('client_details',{client_id:id,...values});
          edit(false);await details.refresh();
        })}/>
      </>}
    </Card>
    <Card title="Sharing preferences">
      <Consent id={id} table="sharing_consents"/>
      <Consent id={id} table="client_intelligence_consents"/>
      <Consent id={id} table="bio_consents"/>
      <Consent id={id} table="fuel_consents"/>
      <Consent id={id} table="guide_consents" column="core_enabled" label="CORE context" description="CORE can use eligible shared records. Private GUIDE conversations remain private."/>
    </Card>
    <Card title="Agreements and downloads">
      {auth.agreements.filter(row=>row.accepted_at||row.is_current&&!row.mandatory)
        .map(row=><AgreementCard key={row.id} row={row} refresh={auth.refresh}/>)}
      {!auth.agreements.some(row=>row.accepted_at)&&<Copy muted>No accepted agreements on file.</Copy>}
    </Card>
    <NativeBetaFeedback id={id}/>
    <Card title="Device">
      <Copy muted>Device locking requires a verified server session and enrolled device authentication.</Copy>
      <Button label={auth.biometric?'Disable app lock':'Enable app lock'} disabled={Platform.OS==='web'||task.busy}
        action={()=>void task.run(()=>auth.enableBiometric(!auth.biometric))}/>
      <Button label="Schedule a private reminder" disabled={Platform.OS==='web'||task.busy} secondary action={()=>void task.run(async()=>{
        const notifications=await import('expo-notifications');
        const permission=await notifications.requestPermissionsAsync();
        if(!permission.granted)throw new Error('Notification permission was declined.');
        await notifications.cancelAllScheduledNotificationsAsync();
        await notifications.scheduleNotificationAsync({content:{title:'AXIOM//ONE',body:'Open the app when you have a moment.'},
          trigger:{type:notifications.SchedulableTriggerInputTypes.DAILY,hour:19,minute:0}});
      },'Daily reminder scheduled for 7 p.m. local time.')}/>
      <Button label="Turn reminders off" disabled={Platform.OS==='web'||task.busy} secondary action={()=>void task.run(async()=>{
        const notifications=await import('expo-notifications');
        await notifications.cancelAllScheduledNotificationsAsync();
      },'Reminders turned off.')}/>
    </Card>
    <Card title="Download your records">
      <Copy muted>Save a JSON copy of workspace records. Download photos, original reports and agreements separately.</Copy>
      <Button label="Download client records" disabled={task.busy} secondary action={()=>void task.run(async()=>{
        const data=await exportClientRecords(db,id);
        await shareTextFile('AXIOM-client-records.json',JSON.stringify(data,null,2),'application/json');
      },'Download options opened.')}/>
    </Card>
    <Card title="Account deletion">
      <Copy muted>Submitting a request records it for review. Account access and records remain active during review.</Copy>
      <DataState {...requests}/>
      {requests.data?<Copy>Requested {new Date(requests.data.requested_at).toLocaleDateString()}</Copy>:
        <Button label="Request account deletion" disabled={requests.loading||!!requests.error||task.busy} secondary action={()=>confirm('Request account deletion?','Review and verification are required before deletion.',()=>void task.run(async()=>{
          await write('client_account_deletion_requests',{client_id:id});await requests.refresh();
        },'Deletion request recorded.'))}/>}
    </Card>
    <Button label="Sign out" disabled={task.busy} action={()=>void task.run(async()=>{
      if(Platform.OS!=='web') {
        const notifications=await import('expo-notifications');
        await notifications.cancelAllScheduledNotificationsAsync().catch(()=>{});
      }
      await auth.logout();
    })}/>
    {task.note&&<Notice {...task.note}/>}
  </Screen>;
}
