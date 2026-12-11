import { router } from 'expo-router';
import { Button,Card,Screen } from '../../src/ui';

export default function Progress() {
  return <Screen title="Progress" subtitle="Review recorded changes and active priorities.">
    <Card title="My progress">
      <Button label="Goals and milestones" action={()=>router.push('/(tabs)/vector')}/>
      <Button label="Biomarker history" secondary action={()=>router.push('/(tabs)/bio')}/>
      <Button label="Nutrition review" secondary action={()=>router.push('/(tabs)/fuel')}/>
      <Button label="Measurements over time" secondary action={()=>router.push('/(tabs)/measurements')}/>
      <Button label="Progress photos" secondary action={()=>router.push('/(tabs)/photos')}/>
    </Card>
    <Card title="Consultant follow-up">
      <Button label="Guidance and private messages" secondary action={()=>router.push('/(tabs)/messages')}/>
    </Card>
  </Screen>;
}
