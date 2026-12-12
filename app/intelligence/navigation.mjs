export const clientSections = [
  { key:'today', label:'Today', panels:['overview','messages'] },
  { key:'track', label:'Track', panels:['wellness','fuel','protocol','measurements','photos','weekly'] },
  { key:'guide', label:'GUIDE', panels:['guide'] },
  { key:'progress', label:'Progress', panels:['vector','optimization','bio'] },
  { key:'profile', label:'Profile', panels:['profile','intake'] },
];

export function sectionForPanel(panel) {
  return clientSections.find(section=>section.panels.includes(panel))??clientSections[0];
}
