export const healthProviders = ['healthkit','health_connect','garmin','whoop','oura','fitbit','cgm'];

const units = {
  steps: 'count',
  resting_heart_rate: 'bpm',
  body_mass: 'kg',
  sleep_duration: 'min',
  blood_glucose: 'mg/dL',
};

export function normalizeHealthSample(provider,sample) {
  if (!healthProviders.includes(provider) || !Object.hasOwn(units,sample.kind)) throw new Error('Unsupported health sample.');
  if (sample.unit!==units[sample.kind] || !Number.isFinite(sample.value) || sample.value<0) throw new Error('Invalid health value or unit.');
  const times=[sample.startAt,sample.endAt];
  const valid=times.every(time=>typeof time==='string'&&/(Z|[+-]\d\d:\d\d)$/.test(time)&&Number.isFinite(Date.parse(time)));
  if(!valid||Date.parse(times[1])<Date.parse(times[0]))throw new Error('Invalid health sample timestamps.');
  const [startAt,endAt]=times.map(time=>new Date(time).toISOString());
  const externalId=typeof sample.externalId==='string'?sample.externalId.trim():null;
  const fingerprint=JSON.stringify([provider,sample.kind,externalId||[startAt,endAt,sample.value,sample.unit]]);
  return {provider,kind:sample.kind,externalId,startAt,endAt,value:sample.value,unit:sample.unit,fingerprint};
}

export function syntheticHealthAdapter(provider) {
  if (!healthProviders.includes(provider)) throw new Error('Unknown synthetic provider.');
  return {
    provider,
    async read(samples,allowedKinds) {
      const records=new Map();
      for(const candidate of samples.filter(sample=>allowedKinds.includes(sample.kind))) {
        const record=normalizeHealthSample(provider,candidate);
        if(!records.has(record.fingerprint))records.set(record.fingerprint,{...record,provenance:'synthetic'});
      }
      return [...records.values()];
    },
  };
}
