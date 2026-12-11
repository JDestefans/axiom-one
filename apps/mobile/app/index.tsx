import { useState } from 'react';
import { Linking } from 'react-native';
import { Redirect } from 'expo-router';
import { pendingAgreements } from '../../../shared/agreements.mjs';
import { betaAdmissionRequired } from '../../../shared/beta.mjs';
import { BetaAdmission,NativeBetaFeedback } from '../src/beta';
import { AgreementCard,type Agreement } from '../src/agreements';
import { validatePassword } from '../../../shared/platform.mjs';
import { db,portal,recoveryRedirect,unwrap } from '../src/backend';
import { useSession } from '../src/session';
import { Button,Card,Copy,Field,Loading,Notice,Screen,useAction } from '../src/ui';

export default function Access() {
  const auth=useSession();
  const [email,setEmail]=useState('');
  const [name,setName]=useState('');
  const [password,setPassword]=useState('');
  const [confirmation,setConfirmation]=useState('');
  const task=useAction();

  if(!auth.ready)return <Screen title="Confirming access"><Loading/></Screen>;
  if(!auth.online)return <Screen title="You’re offline" subtitle="Connect to refresh authorization before opening private records.">
    <Button label="Check session" action={()=>void auth.refresh()}/>
  </Screen>;
  if(auth.locked&&auth.user)return <Screen title="Device locked" subtitle="Device authentication supplements your server session.">
    <Button label="Unlock app" action={()=>void task.run(async()=>{if(!await auth.unlock())throw new Error('Device authentication did not complete.');})}/>
    <Button label="Sign out" secondary action={()=>void task.run(auth.logout)}/>
    {task.note&&<Notice {...task.note}/>}
  </Screen>;
  const pending:Agreement[]=pendingAgreements(auth.agreements);
  const betaBlocked=betaAdmissionRequired(auth.beta);
  if((pending.length||betaBlocked)&&['activation','active'].includes(auth.stage))return <Screen title="Review required agreements">
    {betaBlocked&&auth.beta&&<BetaAdmission entry={auth.beta} refresh={auth.refresh}/>}
    {pending.map(row=><AgreementCard key={row.id} row={row} refresh={auth.refresh}/>)}
    {auth.stage==='active'&&auth.user&&<NativeBetaFeedback id={auth.user.id}/>}
    <Button label="Sign out" secondary action={()=>void task.run(auth.logout)}/>
  </Screen>;
  if(auth.stage==='active')return <Redirect href="/(tabs)/home"/>;

  const changing=['recovery','temporary'].includes(auth.stage);
  const titles:Record<string,string>={ signin:'Client sign-in',activation:'Activate your account',restricted:'Account access',
    recovery:'Set a new password',temporary:'Change temporary password' };

  return <Screen title={titles[auth.stage]??'Client sign-in'} subtitle="Invitation-only client workspace. Use synthetic data during development.">
    <Card>
      {auth.stage==='signin'&&<>
        <Field label="Email" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" autoComplete="email"/>
        <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry
          autoCapitalize="none" autoComplete="current-password"/>
        <Button label="Sign in" disabled={task.busy} action={()=>void task.run(async()=>{
          if(!email.trim()||!password)throw new Error('Enter your invited email and password.');
          const result=await db.auth.signInWithPassword({email:email.trim().toLowerCase(),password});
          setPassword('');
          if(result.error)throw new Error('Sign-in failed. Check your invitation and credentials.');
          await auth.refresh();
        })}/>
        <Button label="Send password recovery link" secondary disabled={task.busy} action={()=>void task.run(async()=>{
          if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim()))throw new Error('Enter your invited email first.');
          unwrap(await db.auth.resetPasswordForEmail(email.trim().toLowerCase(),{redirectTo:recoveryRedirect}));
        },'If the invited account exists, check your inbox for recovery instructions.')}/>
        <Button label="Open web invitation portal" secondary action={()=>void Linking.openURL(portal)}/>
      </>}
      {changing&&<>
        <Copy>Set a new password before continuing.</Copy>
        <Field label="New password" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password"/>
        <Field label="Confirm password" value={confirmation} onChangeText={setConfirmation} secureTextEntry autoComplete="new-password"/>
        <Button label="Save new password" disabled={task.busy} action={()=>void task.run(async()=>{
          const validated=validatePassword(password,confirmation);
          if(auth.stage==='temporary'){
            const {data,error}=await db.functions.invoke('axiom-test-account',{body:{action:'change',password:validated}});
            if(error||data?.status!=='changed')throw new Error('Unable to change the temporary password. Try the web portal if this continues.');
          } else unwrap(await db.auth.updateUser({password:validated}));
          setPassword('');setConfirmation('');auth.setRecovery(false);
          await auth.logout();
        },'Password saved. Sign in again to continue.')}/>
      </>}
      {auth.stage==='activation'&&<>
        <Copy>An active invitation is required. Sharing begins disabled.</Copy>
        <Field label="Display name" value={name} onChangeText={setName} maxLength={100}/>
        <Button label="Activate account" disabled={task.busy} action={()=>void task.run(async()=>{
          if(!name.trim())throw new Error('Enter your display name.');
          unwrap(await db.rpc('activate_client',{display:name.trim()}));
          await auth.refresh();
        },'Account activated.')}/>
      </>}
      {auth.stage==='restricted'&&<Copy>This app is for active client accounts. Consultants can use the web portal and its MFA flow.</Copy>}
      {auth.user&&<Button label="Sign out" secondary action={()=>void task.run(auth.logout)}/>}
      {auth.error&&<><Notice text={auth.error} error/><Button label="Retry session" action={()=>void auth.refresh()}/></>}
      {task.note&&<Notice {...task.note}/>}
    </Card>
  </Screen>;
}
