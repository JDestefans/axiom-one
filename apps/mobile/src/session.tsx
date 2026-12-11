import { createContext,useCallback,useContext,useEffect,useRef,useState, type ReactNode } from 'react';
import { AppState, Platform } from 'react-native';
import NetInfo from '@react-native-community/netinfo';
import * as LocalAuthentication from 'expo-local-authentication';
import type { User } from '@supabase/supabase-js';
import { db,deviceStore,unwrap } from './backend';
import type { BetaEntry } from './beta';
import type { Agreement } from './agreements';
import { sessionStage,secureIssue } from './auth-contract.mjs';

type Profile = { id:string; display_name:string; role:string; active:boolean };
type Auth = {
  user:User|null; profile:Profile|null; agreements:Agreement[]; beta:BetaEntry|null; ready:boolean; online:boolean; error:string;
  locked:boolean; biometric:boolean; stage:string;
  refresh:()=>Promise<void>; setRecovery:(value:boolean)=>void; logout:()=>Promise<void>;
  unlock:()=>Promise<boolean>; enableBiometric:(value:boolean)=>Promise<void>;
};
const Context=createContext<Auth|null>(null);
const authKey='axiom.biometric.enabled';

export function SessionProvider({children}:{children:ReactNode}) {
  const [user,setUser]=useState<User|null>(null);
  const [profile,setProfile]=useState<Profile|null>(null);
  const [agreements,setAgreements]=useState<Agreement[]>([]);
  const [beta,setBeta]=useState<BetaEntry|null>(null);
  const [ready,setReady]=useState(false);
  const [error,setError]=useState('');
  const [online,setOnline]=useState(true);
  const [locked,setLocked]=useState(false);
  const [biometric,setBiometric]=useState(false);
  const [recovery,setRecovery]=useState(false);
  const generation=useRef(0);
  const biometricRef=useRef(false);
  const known=useRef(false);
  const owner=useRef<string|null>(null);

  const refresh=useCallback(async()=>{
    const attempt=++generation.current;
    setError('');
    try {
      const session=unwrap(await db.auth.getSession()).session;
      if(!session) {
        if(attempt===generation.current){owner.current=null;setUser(null);setProfile(null);setAgreements([]);setBeta(null);}
        return;
      }
      const verified=unwrap(await db.auth.getUser()).user;
      if(!verified?.email_confirmed_at) throw new Error('Verify your account before continuing.');
      const record=unwrap(await db.from('profiles').select('id,display_name,role,active').eq('id',verified.id).maybeSingle());
      let catalog:Agreement[]=[];
      let entry:BetaEntry|null=null;
      if(verified.app_metadata?.axiom_temporary_password!==true && (!record||record.role==='client'&&record.active)){
        const [documents,admission]=await Promise.all([db.rpc('agreement_catalog'),db.rpc('beta_entry_status')]);
        catalog=unwrap(documents)??[];
        entry=unwrap(admission);
        if(!entry)throw new Error('Enrollment status is unavailable.');
      }
      const useBiometric=Platform.OS!=='web' && await deviceStore.getItem(authKey+'.'+verified.id)==='true';
      if(attempt===generation.current){
        if((!known.current||owner.current!==verified.id)&&useBiometric)setLocked(true);
        known.current=true;
        owner.current=verified.id;
        biometricRef.current=useBiometric;
        setBiometric(useBiometric);
        setUser(verified);
        setProfile(record);
        setAgreements(catalog);setBeta(entry);
      }
    } catch(failure) {
      if(attempt===generation.current){
        setProfile(null);
        setAgreements([]);setBeta(null);
        setUser(null);
        setError(secureIssue(failure));
      }
    } finally {
      if(attempt===generation.current)setReady(true);
    }
  },[]);

  useEffect(()=>{
    void refresh();
    const net=NetInfo.addEventListener(state=>setOnline(state.isConnected!==false && state.isInternetReachable!==false));
    const {data:{subscription}}=db.auth.onAuthStateChange(event=>{
      if(event==='SIGNED_OUT'){
        generation.current++;
        owner.current=null;
        setUser(null);setProfile(null);setAgreements([]);setBeta(null);setRecovery(false);setLocked(false);setBiometric(false);setError('');setReady(true);
        biometricRef.current=false;
      } else {
        if(event==='PASSWORD_RECOVERY')setRecovery(true);
        setTimeout(()=>void refresh(),0);
      }
    });
    const app=AppState.addEventListener('change',change=>{
      if(change==='active'){ db.auth.startAutoRefresh(); void refresh(); }
      else { db.auth.stopAutoRefresh(); if(biometricRef.current)setLocked(true); }
    });
    if (AppState.currentState==='active') db.auth.startAutoRefresh();
    return()=>{generation.current++; subscription.unsubscribe();net();app.remove();db.auth.stopAutoRefresh();};
  },[refresh]);

  async function unlock() {
    if(Platform.OS==='web')return false;
    const result=await LocalAuthentication.authenticateAsync({promptMessage:'Unlock AXIOM ONE',disableDeviceFallback:false});
    if(!result.success)return false;
    await refresh();
    setLocked(false);
    return true;
  }

  async function enableBiometric(enabled:boolean) {
    if(!user || Platform.OS==='web')throw new Error('Device authentication is unavailable in this preview.');
    if(enabled) {
      if(!await LocalAuthentication.hasHardwareAsync()||!await LocalAuthentication.isEnrolledAsync())throw new Error('Set up device authentication in Settings first.');
      const result=await LocalAuthentication.authenticateAsync({promptMessage:'Enable app locking'});
      if(!result.success)throw new Error('Device authentication was canceled.');
      await deviceStore.setItem(authKey+'.'+user.id,'true');
    } else await deviceStore.removeItem(authKey+'.'+user.id);
    biometricRef.current=enabled;
    setBiometric(enabled);
  }

  async function logout() {
    const prior=owner.current;
    const result=await db.auth.signOut({scope:'local'});
    if(result.error) throw result.error;
    if(prior) await deviceStore.removeItem(authKey+'.'+prior);
  }
  return <Context.Provider value={{user,profile,agreements,beta,ready,online,error,locked,biometric,
    stage:sessionStage({user,profile,recovery}),refresh,setRecovery,logout,unlock,enableBiometric}}>{children}</Context.Provider>;
}
export function useSession() {
  const value=useContext(Context);
  if(!value)throw new Error('Session provider required.');
  return value;
}
