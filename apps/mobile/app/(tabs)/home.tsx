import { router } from 'expo-router';
import { owned } from '../../src/backend';
import { approvedPlan,dailyTotals,hourStatus,localDate } from '../../src/data';
import { useSession } from '../../src/session';
import { Button,Card,Copy,DataState,Screen,useData } from '../../src/ui';
import { guidance } from '../../../../app/core/model.mjs';

export default function Today() {
  const {user,profile}=useSession();
  const id=user?.id??'';
  const state=useData(async()=>{
    const day=localDate();
    const [wellness,goals,plan,nutrition,protocol,messages,guide,education]=await Promise.all([
      owned('wellness_entries',id,'recorded_on,energy,mood,sleep_hours',q=>q.eq('recorded_on',day).limit(1)),
      owned('vector_goals',id,'id,title,status,target_date',q=>q.in('status',['active','proposed']).order('created_at',{ascending:false}).limit(5)),
      approvedPlan(id),dailyTotals(id,day),
      owned('protocol_entries',id,'id,title,created_at',q=>q.order('created_at',{ascending:false}).limit(3)),
      owned('client_messages',id,'id,sent_at,sender_id',q=>q.order('sent_at',{ascending:false}).limit(3)),
      hourStatus(id),
      owned('core_client_guidance',id,'id,topic',q=>q.order('created_at',{ascending:false}).limit(2)),
    ]);
    return {wellness:wellness[0],goals,plan,nutrition:nutrition[0],protocol,messages,guide,education};
  },`today:${id}`);
  const data=state.data;
  return <Screen title={`Today${profile?.display_name?', '+profile.display_name:''}`} subtitle="Your recorded wellness, goals, and follow-ups.">
    <DataState {...state}/>
    <Card title="Daily wellness">
      {data?.wellness?<Copy>{data.wellness.sleep_hours} h sleep · energy {data.wellness.energy}/5 · mood {data.wellness.mood}/5</Copy>:
        <Copy muted>No wellness record for today.</Copy>}
      <Button label="Open daily check-in" action={()=>router.push('/(tabs)/wellness')}/>
    </Card>
    <Card title="Goals and progress">
      {data?.goals.map(goal=><Copy key={goal.id}>{goal.title} · {goal.status}{goal.target_date?' · '+goal.target_date:''}</Copy>)}
      {data&&!data.goals.length&&<Copy muted>No proposed or active goals.</Copy>}
      <Button label="Review goals" secondary action={()=>router.push('/(tabs)/vector')}/>
    </Card>
    <Card title="Nutrition and hydration">
      <Copy>{data?.nutrition?.kcal??0} kcal logged{data?.plan?` / ${data.plan.kcal} approved`:''} · {data?.nutrition?.water_ml??0} mL water</Copy>
      {data?.plan&&<Copy>{data.plan.protein_g} g protein target · {data.plan.water_ml} mL water target</Copy>}
      <Button label="Open FUEL" secondary action={()=>router.push('/(tabs)/fuel')}/>
    </Card>
    <Card title="Documented protocols">
      {data?.protocol.map(item=><Copy key={item.id}>{item.title}</Copy>)}
      {data&&!data.protocol.length&&<Copy muted>No documented protocols.</Copy>}
      <Button label="Review protocol records" secondary action={()=>router.push('/(tabs)/protocol')}/>
    </Card>
    <Card title="Consultant follow-up and messages">
      {data?.education.map(item=><Copy key={item.id}>{guidance[item.topic as keyof typeof guidance]}</Copy>)}
      {data?.messages[0]?<Copy muted>Latest conversation activity {new Date(data.messages[0].sent_at).toLocaleString()}</Copy>:
        <Copy muted>No recent messages.</Copy>}
      <Button label="Open private messages" secondary action={()=>router.push('/(tabs)/messages')}/>
    </Card>
    <Card title="GUIDE reflection">
      <Copy>{typeof data?.guide?.response?.interpretation==='string'?data.guide.response.interpretation:'Ask GUIDE about a small next step or a recorded goal.'}</Copy>
      <Button label="Open my GUIDE" secondary action={()=>router.push('/(tabs)/guide')}/>
    </Card>
  </Screen>;
}
