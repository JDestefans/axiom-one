import { localDate, mondayOf } from './model.mjs';

const text = (key, label, maxLength, required = false) => ({ key, label, maxLength, required });
const date = (key, label, initial, required = true) => ({ key, label, type: 'date', initial, required });
const number = (key, label, min, max, step = 1, required = true) => ({ key, label, type: 'number', min, max, step, required });

export const sections = {
  profile: {
    title: 'Client profile', table: 'client_details', one: true,
    fields: [
      text('preferred_name', 'Preferred name', 100, true),
      text('pronouns', 'Pronouns', 80), text('time_zone', 'Time zone', 100),
      text('communication_preference', 'Communication preference', 300),
      text('priorities', 'Priorities and interests', 2000),
      text('accessibility_needs', 'Accessibility needs', 1000),
      text('background', 'Relevant background', 2000),
    ],
  },
  vector: {
    title: 'AXIOM//VECTOR', table: 'vector_goals', order: 'created_at', staffWrite: true,
    fields: [
      text('title', 'Goal', 160, true), text('success_measure', 'How will you measure success?', 1500, true),
      date('target_date', 'Target date', undefined, false),
    ],
  },
  protocol: {
    title: 'AXIOM//PROTOCOL', table: 'protocol_entries', order: 'created_at', staffWrite: true, staffOnlyWrite: true,
    fields: [
      text('title', 'Intervention title', 160, true),
      text('documentation', 'Document an existing agreed plan', 3000, true),
    ],
  },
  protocolLog: {
    title: 'Adherence and outcomes', table: 'protocol_logs', order: 'recorded_at',
    fields: [
      { key: 'adherence', label: 'Adherence', options: ['as planned', 'partial', 'missed', 'not applicable'], required: true },
      text('side_effects', 'Side effects or concerns', 1500),
      text('outcome', 'What did you observe?', 1500, true),
    ],
  },
  measurements: {
    title: 'Weight and measurements', table: 'body_measurements', order: 'measured_on', dateKey: 'measured_on',
    fields: [
      date('measured_on', 'Measurement date', localDate),
      number('weight_kg', 'Weight (kg)', 0.01, 1000, 0.01, false),
      number('waist_cm', 'Waist (cm)', 0.01, 1000, 0.01, false),
      number('hips_cm', 'Hips (cm)', 0.01, 1000, 0.01, false),
      number('chest_cm', 'Chest (cm)', 0.01, 1000, 0.01, false),
    ],
  },
  wellness: {
    title: 'Daily wellness', table: 'wellness_entries', order: 'recorded_on', dateKey: 'recorded_on',
    fields: [
      date('recorded_on', 'Day', localDate), number('sleep_hours', 'Sleep (hours)', 0, 24, 0.25),
      number('energy', 'Energy (1 low to 5 high)', 1, 5), number('mood', 'Mood (1 low to 5 high)', 1, 5),
      number('stress', 'Stress (1 low to 5 high)', 1, 5), text('notes', 'Notes', 1000),
    ],
  },
  weekly: {
    title: 'Weekly check-ins', table: 'weekly_checkins', order: 'week_of',
    fields: [
      date('week_of', 'Week starting Monday', mondayOf), text('wins', 'What went well?', 1500, true),
      text('challenges', 'What was difficult?', 1500, true), text('next_step', 'What will you try next?', 1500, true),
    ],
  },
};
