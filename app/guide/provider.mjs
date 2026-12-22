import { validateProviderOutput } from './model.mjs';
import { SYSTEM_PROMPTS } from './prompts.mjs';

const ANTHROPIC_URL = 'https://api.anthropic.com/v1/messages';
const REMOTE_URL = 'https://api.openai.com/v1/chat/completions';
export function providerConfig(env) {
  if (env.AXIOM_AI_PROVIDER === 'anthropic' && env.AXIOM_AI_ENABLE_PAID === 'true' &&
      env.ANTHROPIC_API_KEY && /^claude-[a-zA-Z0-9.-]{1,72}$/.test(env.AXIOM_AI_MODEL ?? '')) {
    return { kind:'anthropic', model:env.AXIOM_AI_MODEL, secret:env.ANTHROPIC_API_KEY };
  }
  if (env.AXIOM_AI_PROVIDER === 'openai-compatible' && env.AXIOM_AI_ENABLE_PAID === 'true' &&
      env.AXIOM_AI_API_KEY && /^[a-zA-Z0-9_.:-]{1,80}$/.test(env.AXIOM_AI_MODEL ?? '')) {
    return { kind:'openai-compatible', model:env.AXIOM_AI_MODEL, secret:env.AXIOM_AI_API_KEY };
  }
  return { kind:'synthetic', model:'rules-v1' };
}

export function restrictClaudePilot(config, env, actorId, clientId, service) {
  if (config.kind !== 'anthropic') return config;
  if (env.VERCEL_ENV === 'preview' && service === 'guide' && typeof actorId === 'string' &&
      actorId === clientId && actorId === env.AXIOM_CLAUDE_TEST_CLIENT_ID) return config;
  return { kind:'synthetic', model:'rules-v1' };
}

export async function chooseTemplate(config, service, topic, send = fetch) {
  if (config.kind === 'synthetic') return { selection:validateProviderOutput({topic},topic), provider:'synthetic', model:config.model };
  try {
    if (config.kind === 'anthropic') {
      const response = await send(ANTHROPIC_URL, {
        method:'POST', redirect:'error', signal:AbortSignal.timeout(6000),
        headers:{ 'Content-Type':'application/json', 'x-api-key':config.secret, 'anthropic-version':'2023-06-01' },
        body:JSON.stringify({
          model:config.model, max_tokens:80, system:SYSTEM_PROMPTS[service],
          messages:[{role:'user',content:JSON.stringify({allowed_topic:topic})}],
          tools:[{name:'select_template',description:'Return the approved AXIOM topic.',
            input_schema:{type:'object',properties:{topic:{type:'string',enum:[topic]}},
              required:['topic'],additionalProperties:false}}],
          tool_choice:{type:'tool',name:'select_template',disable_parallel_tool_use:true},
        }),
      });
      if (!response.ok) throw new Error('Provider unavailable.');
      const result = await response.json();
      const block = Array.isArray(result.content) && result.content.length === 1 ? result.content[0] : null;
      if (result.stop_reason !== 'tool_use' || block?.type !== 'tool_use' || block.name !== 'select_template' ||
          JSON.stringify(block.input ?? null).length > 300) throw new Error('Provider output missing.');
      return { selection:validateProviderOutput(block.input,topic), provider:config.kind, model:config.model };
    }
    const response = await send(REMOTE_URL,{
      method:'POST', redirect:'error', signal:AbortSignal.timeout(6000),
      headers:{ 'Content-Type':'application/json', Authorization:`Bearer ${config.secret}` },
      body:JSON.stringify({
        model:config.model, store:false, max_completion_tokens:80,
        messages:[
          {role:'system',content:SYSTEM_PROMPTS[service]},
          {role:'user',content:JSON.stringify({allowed_topic:topic})},
        ],
        response_format:{type:'json_schema',json_schema:{
          name:'axiom_template_v1',strict:true,schema:{type:'object',properties:{topic:{type:'string',enum:[topic]}},
            required:['topic'],additionalProperties:false},
        }},
      }),
    });
    if (!response.ok) throw new Error('Provider unavailable.');
    const result = await response.json();
    const content = result.choices?.[0]?.message?.content;
    if (typeof content !== 'string' || content.length>300) throw new Error('Provider output missing.');
    return { selection:validateProviderOutput(JSON.parse(content),topic), provider:config.kind, model:config.model };
  } catch {
    return { selection:validateProviderOutput({topic},topic), provider:'fallback', model:'rules-v1' };
  }
}
