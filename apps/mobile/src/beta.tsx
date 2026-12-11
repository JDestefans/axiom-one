import { useState } from 'react';
import { Platform,Pressable,Text } from 'react-native';
import Constants from 'expo-constants';
import { accountClasses,feedbackCategories } from '../../../shared/beta.mjs';
import { pickFeedbackScreenshot } from './private-files';
import { db,unwrap } from './backend';
import { Button,Card,Choices,Copy,Field,Notice,useAction,useData,useTheme } from './ui';

export type BetaEntry={classification:keyof typeof accountClasses;adult_confirmed:boolean;release_enabled:boolean;eligible:boolean};

export function BetaAdmission({entry,refresh}:{entry:BetaEntry;refresh:()=>Promise<void>}) {
  const [confirmed,setConfirmed]=useState(false);
  const task=useAction();
  const theme=useTheme();
  return <Card title="Private beta enrollment">
    <Copy>Participation is voluntary and complimentary.</Copy>
    {!entry.release_enabled&&<Copy>Private beta access is pending release approval.</Copy>}
    {!entry.adult_confirmed&&<>
      <Pressable accessibilityRole="checkbox" accessibilityState={{checked:confirmed}}
        style={{minHeight:48,justifyContent:'center'}} onPress={()=>setConfirmed(!confirmed)}>
        <Text style={{color:theme.ink}}>{confirmed?'☑':'☐'} I am at least 18 years old and legally an adult where I live.</Text>
      </Pressable>
      <Button label="Confirm adult eligibility" disabled={!confirmed||task.busy} action={()=>void task.run(async()=>{
        unwrap(await db.rpc('beta_confirm_adult',{affirmed:true}));await refresh();
      },'Adult eligibility recorded.')}/>
    </>}
    {task.note&&<Notice {...task.note}/>}
  </Card>;
}

const categories=Object.values(feedbackCategories);
type FeedbackReceipt={id:string;category:keyof typeof feedbackCategories;status:string;has_screenshot:boolean};
export function NativeBetaFeedback({id}:{id:string}) {
  const [category,setCategory]=useState('Bug report');
  const [detail,setDetail]=useState('');
  const [rating,setRating]=useState('');
  const task=useAction();
  const theme=useTheme();
  const [permission,setPermission]=useState(false);
  const [screenshot,setScreenshot]=useState<string|null>(null);
  const history=useData(async()=>(unwrap(await db.rpc('beta_my_feedback'))??[]) as FeedbackReceipt[],`beta-history:${id}`);
  const access=useData(async()=>unwrap(await db.rpc('beta_feature_access',{requested:'beta_feedback',record_usage:false})),`beta-feedback:${id}`);
  if(access.data!==true&&!history.data?.length)return null;
  return <Card title="Beta feedback">
    {access.data===true&&<>
    <Choices items={categories} value={category} onChange={setCategory}/>
    <Field label="Feedback text" value={detail} onChangeText={setDetail} maxLength={1500} multiline/>
    <Field label="Usability rating (1–5)" value={rating} onChangeText={setRating} maxLength={1} keyboardType="number-pad"/>
    <Copy muted>Leave out health records and personal details.</Copy>
    <Pressable accessibilityRole="checkbox" accessibilityState={{checked:permission}} style={{minHeight:48,justifyContent:'center'}}
      disabled={task.busy} onPress={()=>{setPermission(!permission);if(permission)setScreenshot(null);}}>
      <Text style={{color:theme.ink}}>{permission?'☑':'☐'} I allow authorized beta reviewers to view my optional screenshot.</Text>
    </Pressable>
    {permission&&<Button label={screenshot?'Replace screenshot':'Choose screenshot'} secondary disabled={task.busy}
      action={()=>void task.run(async()=>setScreenshot(await pickFeedbackScreenshot()),'Screenshot selection updated.')}/>}
    {screenshot&&<Copy>Screenshot attached.</Copy>}
    <Button label="Send feedback" disabled={task.busy||!detail.trim()} action={()=>void task.run(async()=>{
      const key=Object.entries(feedbackCategories).find(([,label])=>label===category)?.[0];
      if((rating||key==='usability')&&!/^[1-5]$/.test(rating))throw new Error('Choose a rating from 1 to 5.');
      unwrap(await db.rpc('beta_submit_feedback',{category_value:key,detail_value:detail.trim(),
        rating_value:rating?Number(rating):null,version_value:Constants.expoConfig?.version??'0.0.0',platform_value:Platform.OS,
        screenshot_value:permission?screenshot:null,screenshot_permission:permission&&!!screenshot}));
      setDetail('');setRating('');setScreenshot(null);setPermission(false);await history.refresh();
    },'Feedback received.')}/>
    </>}
    {history.data?.map(report=><Card key={report.id}>
      <Copy>{feedbackCategories[report.category]} · {report.status}</Copy>
      {report.has_screenshot&&<Button label="Withdraw screenshot access" secondary disabled={task.busy}
        action={()=>void task.run(async()=>{
          unwrap(await db.rpc('beta_withdraw_screenshot',{report:report.id}));await history.refresh();
        },'Screenshot removed.')}/>}
    </Card>)}
    {task.note&&<Notice {...task.note}/>}
  </Card>;
}
