import { router } from 'expo-router';
import { Button,Card,Screen } from '../../src/ui';

export default function Track() {
  return <Screen title="Track" subtitle="Record today’s food, wellness and observations.">
    <Card title="Daily entries">
      <Button label="Food and hydration" action={()=>router.push('/(tabs)/fuel')}/>
      <Button label="Wellness and check-ins" secondary action={()=>router.push('/(tabs)/wellness')}/>
      <Button label="Protocol adherence" secondary action={()=>router.push('/(tabs)/protocol')}/>
    </Card>
    <Card title="Measurements and records">
      <Button label="Body measurements" secondary action={()=>router.push('/(tabs)/measurements')}/>
      <Button label="Laboratory records" secondary action={()=>router.push('/(tabs)/bio')}/>
      <Button label="Private progress photos" secondary action={()=>router.push('/(tabs)/photos')}/>
    </Card>
  </Screen>;
}
