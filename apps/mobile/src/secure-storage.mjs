const CHUNK = 450;
const MAX_CHUNKS = 96;

export function createChunkedStorage(storage) {
  const jobs = new Map();
  function run(key, job) {
    const previous = jobs.get(key) ?? Promise.resolve();
    const next = previous.catch(() => {}).then(job);
    jobs.set(key, next);
    void next.finally(() => { if (jobs.get(key) === next) jobs.delete(key); }).catch(() => {});
    return next;
  }
  async function removeChunks(key, version, count) {
    const slot=`${key}.${version}`;
    const stored=Number(await storage.getItem(`${slot}.count`));
    const total=Math.max(count,Number.isInteger(stored)&&stored<=MAX_CHUNKS?stored:0);
    for (let index = 0; index < total; index++) await storage.removeItem(`${slot}.${index}`);
    await storage.removeItem(`${slot}.count`);
  }
  async function meta(key) {
    const raw = await storage.getItem(`${key}.manifest`);
    if (!raw) return null;
    const value = JSON.parse(raw);
    if (!['a','b'].includes(value.version) || !Number.isInteger(value.count) || value.count < 1 || value.count > MAX_CHUNKS) throw new Error('Invalid session storage.');
    return value;
  }
  return {
    getItem(key) {
      return run(key,async()=>{
        const current = await meta(key);
        if (!current) return null;
        const chunks = [];
        for (let index=0;index<current.count;index++) {
          const part = await storage.getItem(`${key}.${current.version}.${index}`);
          if (part === null) return null;
          chunks.push(part);
        }
        return chunks.join('');
      });
    },
    setItem(key,value) {
      return run(key,async()=>{
        const previous=await meta(key);
        const version=previous?.version==='a'?'b':'a';
        const count=Math.max(1,Math.ceil(value.length/CHUNK));
        if(count>MAX_CHUNKS) throw new Error('Session exceeds secure storage capacity.');
        let written=0;
        await removeChunks(key,version,0);
        await storage.setItem(`${key}.${version}.count`,String(count));
        try {
          for(;written<count;written++) await storage.setItem(`${key}.${version}.${written}`,value.slice(written*CHUNK,(written+1)*CHUNK));
          await storage.setItem(`${key}.manifest`,JSON.stringify({version,count}));
        } catch(error) {
          await removeChunks(key,version,written).catch(()=>{});
          throw error;
        }
        if(previous) await removeChunks(key,previous.version,previous.count).catch(()=>{});
      });
    },
    removeItem(key) {
      return run(key,async()=>{
        const previous=await meta(key).catch(()=>null);
        await storage.removeItem(`${key}.manifest`);
        await removeChunks(key,'a',previous?.version==='a'?previous.count:0);
        await removeChunks(key,'b',previous?.version==='b'?previous.count:0);
      });
    },
  };
}
