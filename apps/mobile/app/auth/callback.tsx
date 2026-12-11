import { useEffect,useRef } from 'react';
import * as Linking from 'expo-linking';
import { router,useLocalSearchParams } from 'expo-router';
import { db,recoveryHost,scheme,unwrap } from '../../src/backend';
import { recoveryCode } from '../../src/auth-contract.mjs';
import { useSession } from '../../src/session';
import { Button,Card,Loading,Notice,Screen,useAction } from '../../src/ui';

export default function AuthCallback() {
  const link=Linking.useURL();
  const params=useLocalSearchParams<{code?:string}>();
  const auth=useSession();
  const task=useAction();
  const started=useRef(false);
  useEffect(()=>{
    if(started.current||!auth.ready)return;
    if(!link&&!params.code)return;
    started.current=true;
    void task.run(async()=>{
      const code=recoveryCode(link||`${scheme}://auth/callback?code=${encodeURIComponent(params.code??'')}`,scheme,recoveryHost);
      const data=unwrap(await db.auth.exchangeCodeForSession(code));
      if(!data.session)throw new Error('This secure link did not provide a session.');
      auth.setRecovery(true);
      await auth.refresh();
      router.replace('/');
    });
  },[link,params.code,auth.ready]);
  return <Screen title="Secure account link">
    <Card>{task.note?<Notice {...task.note}/>:<Loading/>}<Button label="Back to sign-in" action={()=>router.replace('/')}/></Card>
  </Screen>;
}
