import { Redirect,Tabs } from 'expo-router';
import { Text } from 'react-native';
import { useSession } from '../../src/session';
import { useTheme } from '../../src/ui';

const tabs=[['home','Today','●'],['guide','Guide','✳'],['bio','Bio','◉'],['fuel','Fuel','◈'],['more','More','▦']] as const;

export default function ClientTabs() {
  const auth=useSession();
  const t=useTheme();
  if(!auth.ready||!auth.online||auth.locked||auth.stage!=='active')return <Redirect href="/"/>;
  return <Tabs screenOptions={{headerShown:false,tabBarStyle:{backgroundColor:t.card,borderTopColor:t.line},
    tabBarActiveTintColor:t.accent,tabBarInactiveTintColor:t.muted}}>
    {tabs.map(([name,title,mark])=><Tabs.Screen key={name} name={name} options={{title,tabBarIcon:({color})=>
      <Text accessibilityElementsHidden style={{color,fontSize:19}}>{mark}</Text>}}/>)}
    {['vector','protocol','messages','account','photos','wellness'].map(name=><Tabs.Screen key={name} name={name} options={{href:null,title:name}}/>)}
  </Tabs>;
}
