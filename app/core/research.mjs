export const topics = {
  sleep:'sleep and behavioral interventions',
  activity:'physical activity and adults',
  nutrition:'nutrition and dietary patterns',
  recovery:'physical exercise and recovery',
};
export const catalogs = {
  pubmed:'PubMed', europe:'Europe PMC', trials:'ClinicalTrials.gov', regulatory:'Federal Register · FDA',
};

function clean(value,max=500) {
  return typeof value==='string' ? value.replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,max) : '';
}

async function request(send, address) {
  const result=await send(address,{ signal:AbortSignal.timeout(5500),redirect:'error',
    headers:{Accept:'application/json'},cache:'no-store' });
  if (!result.ok) throw new Error('Source unavailable.');
  return result.json();
}

function design(input='') {
  const types=input.toLowerCase();
  if (/systematic review|meta.analysis/.test(types)) return 'Evidence synthesis';
  if (/randomized|controlled trial/.test(types)) return 'Controlled trial';
  if (/guideline/.test(types)) return 'Published guideline';
  if (/observational|cohort|case.control/.test(types)) return 'Observational study';
  return 'Publication design not established';
}

export async function searchEvidence(catalog, topicKey, send=fetch) {
  if (!Object.hasOwn(catalogs,catalog)||!Object.hasOwn(topics,topicKey)) throw new Error('Unsupported research request.');
  const topic=encodeURIComponent(topics[topicKey]);
  if (catalog==='pubmed') {
    const endpoint='https://eutils.ncbi.nlm.nih.gov/entrez/eutils/';
    const search=await request(send,endpoint+`esearch.fcgi?db=pubmed&retmode=json&retmax=5&term=${topic}`);
    const ids=(search.esearchresult?.idlist??[]).filter(id=>/^\d{1,12}$/.test(id)).slice(0,5);
    if (!ids.length) return [];
    const output=await request(send,endpoint+`esummary.fcgi?db=pubmed&retmode=json&id=${ids.join(',')}`);
    return ids.flatMap(id=>{
      const item=output.result?.[id];
      if (!item?.title) return [];
      return [{id,title:clean(item.title),url:`https://pubmed.ncbi.nlm.nih.gov/${id}/`,date:clean(item.pubdate,40),
        design:design((item.pubtype??[]).join(' ')),summary:clean(item.source),limitation:'Bibliographic metadata only. Read methods and results before applying findings.'}];
    });
  }
  if (catalog==='europe') {
    const output=await request(send,`https://www.ebi.ac.uk/europepmc/webservices/rest/search?query=${topic}&format=json&resultType=core&pageSize=5`);
    return (output.resultList?.result??[]).slice(0,5).flatMap(item=>{
      if (!item.title||!/^\w{1,12}$/.test(item.source??'')||!/^[-\w.]{1,64}$/.test(item.id??'')) return [];
      return [{id:item.id,title:clean(item.title),url:`https://europepmc.org/article/${item.source}/${item.id}`,
        date:clean(item.firstPublicationDate,20),design:design((item.pubTypeList?.pubType??[]).join(' ')),
        summary:clean(item.abstractText),limitation:'Excerpt from the indexed abstract. An index can include preprints and varying evidence quality.'}];
    });
  }
  if (catalog==='trials') {
    const output=await request(send,`https://clinicaltrials.gov/api/v2/studies?query.term=${topic}&pageSize=5`);
    return (output.studies??[]).slice(0,5).flatMap(({protocolSection:section,hasResults})=>{
      const id=section?.identificationModule?.nctId;
      const title=clean(section?.identificationModule?.briefTitle);
      if (!/^NCT\d{8}$/.test(id??'')||!title) return [];
      return [{id,title,url:`https://clinicaltrials.gov/study/${id}`,date:clean(section.statusModule?.studyFirstPostDateStruct?.date,20),
        design:'Trial registration',summary:`Status: ${clean(section.statusModule?.overallStatus,35)||'unavailable'}. Results posted: ${hasResults?'yes':'no or unavailable'}.`,
        limitation:'Registration is not regulatory authorization or evidence of efficacy.'}];
    });
  }
  const output=await request(send,`https://www.federalregister.gov/api/v1/documents.json?per_page=5&conditions%5Bagencies%5D%5B%5D=food-and-drug-administration&conditions%5Bterm%5D=${topic}`);
  return (output.results??[]).slice(0,5).flatMap(item=>{
    if (!item.title||!/^https:\/\/www\.federalregister\.gov\/documents\/[\w/-]+$/.test(item.html_url??'')) return [];
    return [{id:clean(item.document_number,30),title:clean(item.title),url:item.html_url,date:clean(item.publication_date,20),
      design:`Regulatory record · ${clean(item.type,40)||'Document'}`,summary:clean(item.abstract),
      limitation:'Check rule, proposed rule, or notice status and effective date. The item is not individualized guidance.'}];
  });
}
