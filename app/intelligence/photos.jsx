import { useEffect, useState } from 'react';
import { db, unwrap } from '../supabase';
import { Feedback, useSave } from './records';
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

export default function Photos({ clientId }) {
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
      <p>Only you can open these images in the portal. Upload synthetic test images only.</p>
      <form onSubmit={event => {
        event.preventDefault();
        const form = event.currentTarget;
        const file = new FormData(form).get('photo');
        void save(async () => {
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
          {selected === file.name && (image?.url
            ? <img className="progress-photo" src={image.url} alt={`Progress photo from ${file.name.slice(0, 10)}`} />
            : <p role={image?.error ? 'alert' : 'status'}>{image?.error ? 'Unable to open photo.' : 'Opening photo…'}</p>)}
        </article>
      ))}
      {list?.files?.length > limit && <button onClick={() => setLimit(count => count + PAGE)}>Load older photos</button>}
    </section>
  );
}
