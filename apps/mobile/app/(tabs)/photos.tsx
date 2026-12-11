import { useFocusEffect } from 'expo-router';
import { useCallback,useRef,useState } from 'react';
import { Image } from 'react-native';
import { randomUUID } from 'expo-crypto';
import { localDate } from '../../src/data';
import { db,unwrap } from '../../src/backend';
import { confirm } from '../../src/confirm';
import { inlinePhoto,pickPhoto,readBytes } from '../../src/private-files';
import { useSession } from '../../src/session';
import { Button,Card,DataState,Notice,Screen,useAction,useData } from '../../src/ui';

export default function Photos() {
  const id=useSession().user?.id??'';
  const bucket=db.storage.from('client-progress-private');
  const [preview,setPreview]=useState('');
  const request=useRef(0);
  useFocusEffect(useCallback(()=>()=>{request.current++;setPreview('');},[]));
  const photos=useData(async()=>unwrap(await bucket.list(id,{limit:75,sortBy:{column:'name',order:'desc'}})),`photos:${id}`);
  const task=useAction();
  function upload(camera:boolean) {
    void task.run(async()=>{
      const item=await pickPhoto(camera,true);
      if(!item)return;
      const bytes=await readBytes(item,5*1024*1024);
      unwrap(await bucket.upload(`${id}/${localDate()}_${randomUUID()}.jpg`,bytes,{contentType:'image/jpeg',upsert:false,cacheControl:'0'}));
      await photos.refresh();
    },'Photo upload finished.');
  }
  return <Screen title="Private progress photos" subtitle="Only your account can open these photos.">
    <Button label="Take a progress photo" disabled={task.busy} action={()=>upload(true)}/>
    <Button label="Select a progress photo" disabled={task.busy} secondary action={()=>upload(false)}/>
    {preview&&<Card><Image source={{uri:preview}} accessibilityLabel="Selected progress photo" resizeMode="contain" style={{width:'100%',height:300}}/>
      <Button label="Close photo" secondary action={()=>{request.current++;setPreview('');}}/></Card>}
    <DataState {...photos} empty={!photos.data?.length?'No progress photos yet.':undefined}/>
    {photos.data?.map(photo=><Card key={photo.name} title={photo.name.slice(0,10)}>
      <Button label="Open private photo" disabled={task.busy} action={()=>void task.run(async()=>{
        const attempt=++request.current;
        const blob=unwrap(await bucket.download(`${id}/${photo.name}`));
        if(!blob)throw new Error('Photo unavailable.');
        const source=await inlinePhoto(blob);
        if(attempt===request.current)setPreview(source);
      },'Photo opened.')}/>
      <Button label="Delete photo" disabled={task.busy} secondary action={()=>confirm('Delete photo?','This removes the original from your progress photos.',()=>void task.run(async()=>{
        unwrap(await bucket.remove([`${id}/${photo.name}`]));
        request.current++;setPreview('');await photos.refresh();
      }))}/>
    </Card>)}
    {task.note&&<Notice {...task.note}/>}
  </Screen>;
}
