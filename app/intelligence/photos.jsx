import { useEffect, useState } from 'react';
import { db, unwrap } from '../supabase';
import { Feedback, RecordState, useRows, useSave } from './records';
import { localDate } from './model.mjs';

const MAX_SIZE = 5 * 1024 * 1024;
const PAGE = 20;

async function jpegPhoto(file) {
  if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > MAX_SIZE) {
    throw new Error('Choose a JPEG, PNG or WebP image up to 5 MB.');
  }
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('Unable to read this image.'); });
  try {
    const ratio = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * ratio));
    canvas.height = Math.max(1, Math.round(bitmap.height * ratio));
    const context = canvas.getContext('2d', { alpha: false });
    if (!context) throw new Error('Unable to prepare this image.');
    context.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const jpeg = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.85));
    if (!jpeg || jpeg.size > MAX_SIZE) throw new Error('Unable to prepare an image under 5 MB.');
    return jpeg;
  } finally {
    bitmap.close();
  }
}

export default function Photos({ clientId, staffId, sharing }) {
  return staffId ? <SharedPhotos clientId={clientId} staffId={staffId} />
    : <OwnerPhotos clientId={clientId} sharing={sharing} />;
}

function SharedPhotos({clientId,staffId}) {
  const [selected,setSelected]=useState(null);
  const grants=useRows(()=>db.from('progress_photo_shares').select('object_id,object_name')
    .eq('client_id',clientId).eq('consultant_id',staffId).order('created_at',{ascending:false}),
    `shared-photos:${clientId}:${staffId}`,{revalidate:true});
  return <section>
    <h3>Client-shared progress photos</h3>
    <p>Use these images only in the coaching workspace. The client can revoke access.</p>
    <RecordState state={grants} empty="This client has not shared any photos with you."/>
    {!grants.error && grants.rows.map(photo=><article key={photo.object_id}>
      <button onClick={()=>setSelected(selected===photo.object_id?null:photo.object_id)}>
        {selected===photo.object_id?'Close':'View'} photo from {photo.object_name.split('/').at(-1).slice(0,10)}
      </button>
      {selected===photo.object_id && <SharedImage objectId={photo.object_id}/>}
    </article>)}
  </section>;
}

function SharedImage({objectId}) {
  const [image,setImage]=useState(null);
  useEffect(()=>{
    let active=true;
    let url;
    db.functions.invoke('axiom-shared-photo',{body:{objectId}}).then(response=>{
      if(!active) return;
      url=URL.createObjectURL(unwrap(response));
      setImage({url});
    }).catch(()=>{if(active)setImage({error:true});});
    return ()=>{active=false;if(url)URL.revokeObjectURL(url);};
  },[objectId]);
  return image?.url ? <img className="progress-photo" src={image.url} alt="Client-shared progress photo"/>
    : <p role={image?.error?'alert':'status'}>{image?.error?'Unable to open photo. Access may have changed.':'Opening photo…'}</p>;
}

function OwnerPhotos({ clientId, sharing }) {
  const grants=useRows(()=>db.from('progress_photo_shares').select('object_id,consultant_id')
    .eq('client_id',clientId).order('created_at',{ascending:false}),`photo-grants:${clientId}`,{revalidate:true});
  const coaches=useRows(()=>db.rpc('progress_photo_coaches').order('display_name'),`photo-coaches:${clientId}`,{revalidate:true});
  const [limit, setLimit] = useState(PAGE);
  const [revision, setRevision] = useState(0);
  const [list, setList] = useState(null);
  const [selected, setSelected] = useState(null);
  const [image, setImage] = useState(null);
  const { busy, save, status } = useSave();
  const bucket = db.storage.from('client-progress-private');
  const refresh = () => setRevision(value => value + 1);

  useEffect(() => {
    let active = true;
    bucket.list(clientId, { limit: limit + 1, sortBy: { column: 'name', order: 'desc' } })
      .then(response => {
        if (active) setList({ files: unwrap(response).filter(file => file.id) });
      }).catch(() => {
        if (active) setList({ error: true });
      });
    return () => { active = false; };
  }, [clientId, limit, revision]);

  useEffect(() => {
    if (!selected) return;
    let active = true;
    let url;
    bucket.download(`${clientId}/${selected}`).then(response => {
      if (!active) return;
      url = URL.createObjectURL(unwrap(response));
      setImage({ url });
    }).catch(() => {
      if (active) setImage({ error: true });
    });
    return () => {
      active = false;
      if (url) URL.revokeObjectURL(url);
    };
  }, [clientId, selected]);

  return (
    <section>
      <h3>Private progress photographs</h3>
      <p>Photos are optional and private when uploaded. Use them for body-composition or exercise-form coaching. Upload fictional test images only during the pilot.</p>
      <details><summary>Photo rules</summary><p>Upload only relevant images of yourself in suitable clothing. Nudity, sexually explicit content, graphic injuries and images of others are prohibited. Inappropriate uploads may lead to removal, suspension or banning, and termination of coaching services, subject to your agreement and applicable law.</p></details>
      {(grants.error||coaches.error) && <p>Photo sharing is unavailable in this environment. Your private gallery is still available.</p>}
      <form onSubmit={event => {
        event.preventDefault();
        const form = event.currentTarget;
        const file = new FormData(form).get('photo');
        void save(async () => {
          if (!new FormData(form).has('photo_rules')) throw new Error('Confirm that the image follows the photo rules.');
          if (!(file instanceof File) || !file.size) throw new Error('Choose an image first.');
          const jpeg = await jpegPhoto(file);
          unwrap(await bucket.upload(`${clientId}/${localDate()}_${crypto.randomUUID()}.jpg`, jpeg, {
            contentType: 'image/jpeg', upsert: false, cacheControl: '0',
          }));
          form.reset();
          refresh();
        }, 'Photo uploaded.');
      }}>
        <label>Progress image<input type="file" name="photo" accept="image/jpeg,image/png,image/webp" required /></label>
        <label className="check"><input type="checkbox" name="photo_rules" required />This image follows the photo rules.</label>
        <button disabled={busy}>Upload private photo</button>
      </form>
      <Feedback status={status} />
      {!list && <p role="status">Loading photos…</p>}
      {list?.error && <p role="alert">Unable to load photos. <button onClick={refresh}>Try again</button></p>}
      {list?.files?.length === 0 && <p>No photos yet.</p>}
      {list?.files?.slice(0, limit).map(file => (
        <article key={file.id}>
          <div className="actions">
            <button onClick={() => {
              setImage(null);
              setSelected(selected === file.name ? null : file.name);
            }}>{selected === file.name ? 'Hide' : 'View'} photo from {file.name.slice(0, 10)}</button>
            <button disabled={busy} onClick={() => {
              if (!window.confirm('Permanently remove this progress photo?')) return;
              void save(async () => {
                const removed = unwrap(await bucket.remove([`${clientId}/${file.name}`]));
                if (!removed.length) throw new Error('The photo could not be removed.');
                if (selected === file.name) {
                  setSelected(null);
                  setImage(null);
                }
                refresh();
              }, 'Photo removed.');
            }}>Remove photo</button>
          </div>
          {!grants.loading && !grants.error && <details>
            <summary>Manage sharing</summary>
            <p>Revoking a share prevents future access in the app. It cannot recall an image already viewed or captured.</p>
            {grants.rows.filter(grant=>grant.object_id===file.id).map(grant=><p key={grant.consultant_id}>
              {coaches.rows.find(coach=>coach.id===grant.consultant_id)?.display_name ?? 'Previous or unavailable coach'}
              {' '}<button disabled={busy} onClick={()=>void save(async()=>{
                unwrap(await db.from('progress_photo_shares').delete().eq('object_id',file.id).eq('consultant_id',grant.consultant_id));
                grants.refresh();
              },'Coach access revoked.')}>Revoke access</button>
            </p>)}
            {grants.more && <button onClick={grants.loadMore}>Load more shares</button>}
            {sharing && !coaches.error && coaches.rows.length>0 && <form onSubmit={event=>{
              event.preventDefault();
              const coach=new FormData(event.currentTarget).get('coach');
              if(typeof coach!=='string' || !coaches.rows.some(row=>row.id===coach)) return;
              if(!window.confirm('Allow this coach to view this photo?')) return;
              void save(async()=>{
                unwrap(await db.from('progress_photo_shares').insert({
                  object_id:file.id,object_name:`${clientId}/${file.name}`,client_id:clientId,consultant_id:coach,
                }));
                grants.refresh();
              },'Photo shared with your coach.');
            }}>
              <label>Assigned coach<select name="coach" required defaultValue="">
                <option value="">Choose a coach</option>
                {coaches.rows.map(coach=><option key={coach.id} value={coach.id}>{coach.display_name}</option>)}
              </select></label>
              <button disabled={busy}>Share this photo</button>
            </form>}
            {!sharing && <p>Enable profile and coaching-record sharing to share this photo.</p>}
          </details>}
          {selected === file.name && (image?.url
            ? <img className="progress-photo" src={image.url} alt={`Progress photo from ${file.name.slice(0, 10)}`} />
            : <p role={image?.error ? 'alert' : 'status'}>{image?.error ? 'Unable to open photo.' : 'Opening photo…'}</p>)}
        </article>
      ))}
      {list?.files?.length > limit && <button onClick={() => setLimit(count => count + PAGE)}>Load older photos</button>}
    </section>
  );
}
