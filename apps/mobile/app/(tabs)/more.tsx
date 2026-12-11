import { router } from 'expo-router';
import { Button,Card,Copy,Screen } from '../../src/ui';

export default function More() {
  return <Screen title="Client workspace" subtitle="Goals, communication, and privacy.">
    <Card title="My records">
      <Button label="AXIOM//VECTOR goals" action={()=>router.push('/(tabs)/vector')}/>
      <Button label="AXIOM//PROTOCOL" action={()=>router.push('/(tabs)/protocol')}/>
      <Button label="Daily wellness and check-ins" action={()=>router.push('/(tabs)/wellness')}/>
      <Button label="Private progress photos" secondary action={()=>router.push('/(tabs)/photos')}/>
    </Card>
    <Card title="Consultant and account">
      <Button label="Consultant messages" action={()=>router.push('/(tabs)/messages')}/>
      <Button label="Profile, consent and security" secondary action={()=>router.push('/(tabs)/account')}/>
      <Copy muted>CORE and consultant administrative tools remain in the web portal.</Copy>
    </Card>
  </Screen>;
}
