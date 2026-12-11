export const accountClasses = {
  sandbox:'Sandbox',
  private_beta:'Private Beta',
  complimentary:'Complimentary Membership',
  commercial:'Commercial Membership',
};
export const feedbackCategories = {
  bug:'Bug report',
  request:'Feature request',
  general:'General feedback',
  usability:'Usability rating',
  workflow:'Workflow suggestion',
};
export const flagAudiences = {
  internal:'Internal development',
  private_beta:'Private beta',
  selected:'Selected participants',
  general:'General availability',
};

export function betaAdmissionRequired(entry) {
  return entry?.classification === 'private_beta' && !entry.eligible;
}
