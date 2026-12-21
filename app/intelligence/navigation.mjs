export const clientSections = [
  { key:'today', label:'Today', panels:['overview'] },
  { key:'journey', label:'Journey', panels:['journey','intake','wellness','fuel','protocol','weekly'] },
  { key:'guide', label:'GUIDE', panels:['guide'] },
  { key:'progress', label:'Progress', panels:['vector','optimization','bio','measurements','photos'] },
  { key:'coach', label:'Coach', panels:['relationship','messages','profile'] },
];

export function sectionForPanel(panel) {
  return clientSections.find(section=>section.panels.includes(panel))??clientSections[0];
}
