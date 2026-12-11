import { useColorScheme,View,Text,Pressable,TextInput,ScrollView,StyleSheet,ActivityIndicator, type TextInputProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useCallback,useRef,useState, type ReactNode } from 'react';
import { useFocusEffect } from 'expo-router';
import * as Haptics from 'expo-haptics';
import { secureIssue } from './auth-contract.mjs';

const dark={background:'#07131a',card:'#10232d',ink:'#edf8f6',muted:'#a9c5c6',accent:'#64dfc8',accentInk:'#05221d',line:'#36555f',error:'#ffb9a8'};
const light={background:'#f0f8f7',card:'#ffffff',ink:'#0b2530',muted:'#365963',accent:'#127864',accentInk:'#ffffff',line:'#abc6c9',error:'#8c2b20'};
export function useTheme(){return useColorScheme()==='light'?light:dark;}
export function Screen({title,subtitle,children}:{title:string;subtitle?:string;children:ReactNode}) {
  const t=useTheme();
  return <SafeAreaView edges={['top','left','right']} style={{flex:1,backgroundColor:t.background}}>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.page}>
      <Text style={[styles.brand,{color:t.accent}]}>AXIOM//ONE</Text>
      <Text accessibilityRole="header" style={[styles.title,{color:t.ink}]}>{title}</Text>
      {subtitle&&<Text style={[styles.copy,{color:t.muted}]}>{subtitle}</Text>}
      {children}
    </ScrollView>
  </SafeAreaView>;
}
export function Card({title,children}:{title?:string;children:ReactNode}) {
  const t=useTheme();
  return <View style={[styles.card,{backgroundColor:t.card,borderColor:t.line}]}>
    {title&&<Text accessibilityRole="header" style={{fontSize:19,fontWeight:'700',color:t.ink}}>{title}</Text>}
    {children}
  </View>;
}
export function Copy({children,muted=false}:{children:ReactNode;muted?:boolean}) {
  const t=useTheme();
  return <Text style={[styles.copy,{color:muted?t.muted:t.ink}]}>{children}</Text>;
}
export function Button({label,action,disabled=false,secondary=false}:{label:string;action:()=>void;disabled?:boolean;secondary?:boolean}) {
  const t=useTheme();
  return <Pressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{disabled}} disabled={disabled}
    onPress={()=>{void Haptics.selectionAsync().catch(()=>{});action();}}
    style={({pressed})=>[styles.button,{opacity:disabled?0.5:pressed?0.75:1,backgroundColor:secondary?t.card:t.accent,borderColor:secondary?t.line:t.accent}]}>
    <Text style={{color:secondary?t.ink:t.accentInk,fontWeight:'700',fontSize:15}}>{label}</Text>
  </Pressable>;
}
export function Field({label,...props}:{label:string}&TextInputProps) {
  const t=useTheme();
  return <View style={{gap:5}}>
    <Text style={{color:t.ink,fontWeight:'600',fontSize:15}}>{label}</Text>
    <TextInput accessibilityLabel={label} placeholderTextColor={t.muted}
      {...props} style={[styles.field,{color:t.ink,borderColor:t.line,backgroundColor:t.background},props.multiline&&{minHeight:84,textAlignVertical:'top'}]} />
  </View>;
}
export function Choices({items,value,onChange}:{items:readonly string[];value:string;onChange:(value:string)=>void}) {
  return <View style={styles.choices}>{items.map(item=><Button key={item} label={item} secondary={item!==value} action={()=>onChange(item)} />)}</View>;
}
export function Notice({text,error=false}:{text:string;error?:boolean}) {
  const t=useTheme();
  return <Text accessibilityRole={error?'alert':'text'} accessibilityLiveRegion="polite" style={[styles.copy,{color:error?t.error:t.muted}]}>{text}</Text>;
}
export function Loading(){const t=useTheme();return <ActivityIndicator accessibilityLabel="Loading" color={t.accent}/>;}
export function useAction() {
  const [busy,setBusy]=useState(false);
  const [note,setNote]=useState<{text:string;error:boolean}|null>(null);
  const active=useRef(false);
  async function run(job:()=>Promise<void>,text='Saved.') {
    if(active.current)return;
    active.current=true;setBusy(true);setNote(null);
    try{await job();setNote({text,error:false});}
    catch(failure){setNote({text:failure instanceof Error&&failure.message.length<160?failure.message:secureIssue(failure),error:true});}
    finally{active.current=false;setBusy(false);}
  }
  return {busy,note,run};
}
export function useData<T>(load:()=>Promise<T>,identity:string) {
  const [state,setState]=useState<{data?:T;error?:boolean}>({});
  const sequence=useRef(0);
  const refresh=useCallback(async()=>{
    const attempt=++sequence.current;
    try{const data=await load();if(attempt===sequence.current)setState({data});}
    catch{if(attempt===sequence.current)setState({error:true});}
  },[identity]);
  useFocusEffect(useCallback(()=>{
    setState({});void refresh();return()=>{sequence.current++;};
  },[refresh]));
  return {...state,loading:state.data===undefined&&!state.error,refresh};
}
export function DataState({loading,error,refresh,empty}:{loading:boolean;error?:boolean;refresh:()=>void;empty?:string}) {
  if(loading)return <Loading/>;
  if(error)return <Card><Notice text="Unable to load records." error/><Button label="Try again" action={refresh}/></Card>;
  return empty?<Notice text={empty}/>:null;
}
const styles=StyleSheet.create({
  page:{padding:20,paddingBottom:44,gap:14,width:'100%',maxWidth:760,alignSelf:'center'},
  brand:{fontSize:15,fontWeight:'900',letterSpacing:2.5},
  title:{fontSize:34,fontWeight:'800',letterSpacing:-0.8},
  copy:{fontSize:16,lineHeight:24},
  card:{borderWidth:1,borderRadius:18,padding:16,gap:12},
  button:{minHeight:48,paddingHorizontal:14,paddingVertical:12,borderRadius:12,borderWidth:1,justifyContent:'center',alignItems:'center'},
  field:{minHeight:48,borderWidth:1,borderRadius:10,paddingHorizontal:12,paddingVertical:10,fontSize:16},
  choices:{flexDirection:'row',flexWrap:'wrap',gap:8},
});
