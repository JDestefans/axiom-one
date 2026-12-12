import { validateProviderOutput } from './model.mjs';
import { SYSTEM_PROMPTS } from './prompts.mjs';

const REMOTE_URL = 'https://api.openai.com/v1/chat/completions';
export function providerConfig(env) {
  if (env.AXIOM_AI_PROVIDER === 'openai-compatible' && env.AXIOM_AI_ENABLE_PAID === 'true' &&
      env.AXIOM_AI_API_KEY && /^[a-zA-Z0-9_.:-]{1,80}$/.test(env.AXIOM_AI_MODEL ?? '')) {
    return { kind:'openai-compatible', model:env.AXIOM_AI_MODEL, secret:env.AXIOM_AI_API_KEY };
  }
  return { kind:'synthetic', model:'rules-v1' };
}

export async function chooseTemplate(config, service, topic, send = fetch) {
  if (config.kind === 'synthetic') return { selection:validateProviderOutput({topic},topic), provider:'synthetic', model:config.model };
  try {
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
