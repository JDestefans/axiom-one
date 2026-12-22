export const goalPaths = Object.freeze([
  { id:'weight', title:'Weight loss', description:'Build consistent habits and review changes over time.',
    measure:'Review my weight trend and consistency with my coach.',
    action:'Record a starting measurement', destination:'measurements', record:'measurements' },
  { id:'muscle', title:'Muscle building', description:'Build a repeatable training, nutrition and recovery routine.',
    measure:'Record training consistency and discuss recovery with my coach.',
    action:'Record food and hydration', destination:'fuel', record:'totals' },
  { id:'focus', title:'Cognitive function', description:'Track how sleep, energy and routines relate to your focus.',
    measure:'Record sleep, energy and my own observations about focus.',
    action:'Log sleep and energy', destination:'wellness', record:'wellness' },
  { id:'stress', title:'Stress reduction', description:'Make room for recovery and notice patterns in daily stress.',
    measure:'Review self-reported stress and the routines that help me recover.',
    action:'Log a stress and recovery check-in', destination:'wellness', record:'wellness' },
]);

export function pathForGoal(goal) {
  return goalPaths.find(path=>path.title===goal?.title);
}
